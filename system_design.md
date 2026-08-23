# SeatFlow System Design Write-Up

## 1. Architecture Overview
SeatFlow utilizes a modern three-tier architecture: a React SPA frontend, an Express.js API backend with WebSockets (Socket.IO) for real-time updates, and a PostgreSQL database accessed via Prisma ORM. A scheduled background worker handles TTL (Time-To-Live) operations.

---

## 2. Seat Inventory Model
Rather than calculating seat availability dynamically from raw booking histories—which becomes slow and complex under heavy query load—SeatFlow maintains a dedicated **per-event seat inventory** (`ShowSeat` entity). 
When an organizer creates an event, the system copies the physical venue seat configuration into a set of `ShowSeat` records for that specific event. Each `ShowSeat` acts as a discrete inventory unit that stores its current state (`AVAILABLE`, `HELD`, `BOOKED`), its specific price (copied from event-category configurations), and its hold expiration timestamp (`holdExpiresAt`). 

---

## 3. Concurrency Strategy
Ticketing platforms experience extreme load spikes where thousands of users race to book the same hot seats. Standard transactional operations without isolation safeguards result in double-booking race conditions.

To prevent this, SeatFlow enforces **Pessimistic Row-Level Locking** at the database level inside transactional blocks:
1. When a hold request is initiated, the backend starts a transaction and executes:
   ```sql
   SELECT id, status, "holdExpiresAt"
   FROM "ShowSeat"
   WHERE "eventId" = ? AND id IN (...)
   FOR UPDATE;
   ```
2. The `FOR UPDATE` clause instructs PostgreSQL to acquire exclusive row-level locks on the matching seats. Any concurrent transactions attempting to read (with `FOR UPDATE`) or write to these rows are blocked, queueing up behind the first transaction.
3. The system checks the status of all returned rows. A seat is available if `status === 'AVAILABLE'` or if `status === 'HELD' && holdExpiresAt < NOW()`.
4. If *any* seat fails this check, the transaction immediately rolls back and returns a `SEAT_UNAVAILABLE` error code.
5. If all seats are valid, the transaction updates their status to `HELD`, sets their `holdExpiresAt` timestamp, records the lock in `SeatHold` table, and commits.
6. Row-level locks are released upon commit/rollback, allowing the next queued request to execute its safety check.

---

## 4. Hold & TTL Mechanism
Holds are given a strict, configurable time limit (default: 10 minutes) stored in the database (`holdExpiresAt`). 

A lightweight background worker runs every 15 seconds to automatically reclaim expired seats. Running in its own transactional context, it finds all seats with `status = 'HELD' AND holdExpiresAt < NOW()`, resets them to `AVAILABLE`, deletes the associated `SeatHold` records, and broadcasts the status change via Socket.IO to connected clients. 

This persisted-timestamp design prevents in-memory timer loss on server crashes or restarts and works reliably across multiple horizontal backend nodes.

---

## 5. Waitlist & Auto-Assignment
When a seat category (e.g., *Premium*) for a published event is sold out, customers can join a FIFO (First-In, First-Out) waitlist. 

When a booking is cancelled or a waitlist offer expires, the system releases the seats. Rather than releasing them back to the general public, it triggers an automated queue processor:
1. The freed seat is locked `FOR UPDATE`.
2. The queue processor fetches the earliest customer in line for that event and category using:
   ```sql
   SELECT id, "userId"
   FROM "WaitlistEntry"
   WHERE "eventId" = ? AND "categoryId" = ? AND "status" = 'WAITING'
   ORDER BY "createdAt" ASC
   LIMIT 1
   FOR UPDATE SKIP LOCKED;
   ```
3. The `SKIP LOCKED` clause prevents concurrent worker processes from blocking on or double-offering the same waitlist record, enabling safe parallel queue processing.
4. The matching `WaitlistEntry` is updated to `OFFERED`, the seat status is updated to `HELD` with an expiration window (5 minutes), and a `SeatHold` mapping is created for that waitlist user.
5. The transaction commits, and an asynchronous email notification is dispatched.

If the user does not claim the offer before `offerExpiresAt`, the background worker marks the entry as `EXPIRED`, resets the seat to `AVAILABLE`, and triggers the assignment loop for the next user in the queue.

---

## 6. Failure Scenarios & Idempotency
- **Duplicate Submissions**: Networks retry, and users double-click submit buttons. To prevent duplicate booking creation, the database enforces a unique constraint on `Booking(idempotencyKey)`. Confirmations are queried outside the transaction first; if found, the existing booking is replayed. If a duplicate slips past, the database transaction fails on the unique constraint, preventing duplicate booking seats.
- **Notification Failures**: Third-party email API calls are slow and can fail. To prevent database connection pool bottlenecks, **all email and QR generation calls are executed outside the database transaction block** after a commit. A failed email does not roll back a confirmed booking.
