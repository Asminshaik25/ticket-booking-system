# SeatFlow

> **Reliable ticket booking for high-demand events.**

SeatFlow is a production-grade ticket booking platform for high-demand events (like concerts and movie screenings). It solves the core concurrency challenges of high-demand sales: preventing double-bookings, managing temporary seat holds, reclaiming abandoned checkout holds automatically, and coordinating an automated waitlist with time-limited booking offers.

## 🚀 Live Demo

- **Frontend**: [ticket-booking-system-frontend-amber.vercel.app](https://ticket-booking-system-frontend-amber.vercel.app)
- **Backend API**: [ticket-booking-system-53ae.onrender.com](https://ticket-booking-system-53ae.onrender.com/health)

### Demo Accounts
| Role | Email | Password |
|------|-------|----------|
| Customer | customer@seatflow.com | password123 |
| Organiser | organiser@seatflow.com | password123 |
| Admin | admin@seatflow.com | password123 |

---

## 1. Problem & Solution

### The Problem
During high-demand ticket sales, thousands of users try to reserve the same seats simultaneously. Standard database CRUD operations create race conditions, leading to double-booked seats. Additionally, users who hold seats but abandon their checkouts leave seat inventory locked and unusable, while cancellations at the last minute leave seats empty despite waiting customers.

### The Solution
SeatFlow resolves this with:
1. **Pessimistic Row-Locking (`FOR UPDATE`)**: Prevents race conditions during simultaneous seat selection.
2. **Server-Authored Expirations (TTL)**: Automatically releases abandoned seat holds back to inventory after 10 minutes.
3. **FIFO Waitlist Queue**: When categories sell out, users join a waitlist. Releasing a seat automatically offers it to the next in line for a limited 5-minute claim window.
4. **WebSocket Updates**: Broadcasts seat map status changes (`AVAILABLE`, `HELD`, `BOOKED`) instantly to all active clients.

---

## 2. Tech Stack

- **Frontend**: React (TypeScript, Vite, Tailwind CSS, TanStack Query, React Router, Socket.IO Client, React Hook Form, Zod)
- **Backend**: Node.js (TypeScript, Express.js, Socket.IO, Prisma ORM)
- **Database**: PostgreSQL (Prisma Client, Row-locking, Transactional Isolation)
- **Testing**: Vitest (Integration concurrency tests)
- **Utilities**: Node-QRCode (QR generation), Bcryptjs (Password hashing)

---

## 3. Project Structure

```
seatflow/
├── docker-compose.yml
├── .env.example
├── README.md
├── system_design.md
├── backend/
│   ├── src/
│   │   ├── config/             # DB Client configuration
│   │   ├── controllers/        # Thin Express controllers
│   │   ├── middleware/         # Auth, Roles, Error & validation middlewares
│   │   ├── routes/             # API routing
│   │   ├── services/           # Decoupled business logic services
│   │   ├── socket/             # Socket.IO connection and broadcast service
│   │   ├── workers/            # Expiry worker scheduler
│   │   ├── app.ts              # Express initialization
│   │   └── server.ts           # Server start & Socket listener
│   ├── prisma/
│   │   ├── schema.prisma       # Database schema
│   │   └── seed.ts             # Realistic seed data script
│   └── tests/
│       └── integration/        # Concurrency race tests
└── frontend/
    ├── src/
    │   ├── components/         # Reusable UI elements
    │   ├── hooks/              # custom auth & socket hooks
    │   ├── pages/              # SPA route pages
    │   ├── services/           # Axios API caller
    │   ├── App.tsx             # Routing & guards
    │   └── main.tsx
    ├── index.html
    └── vite.config.ts
```

---

## 4. Database Schema

The schema relies on standard PostgreSQL entities with explicit indexes and unique constraints:

```mermaid
erDiagram
    User ||--o{ Booking : makes
    User ||--o{ SeatHold : owns
    User ||--o{ WaitlistEntry : joins
    Venue ||--o{ Seat : contains
    SeatCategory ||--o{ Seat : categorizes
    Event ||--o{ ShowSeat : contains
    ShowSeat ||--o? SeatHold : holds
    Booking ||--o{ BookingSeat : includes
    Booking ||--o| Ticket : generates
```

### Critical Keys:
- `Booking(idempotencyKey)`: Prevents double booking on client retry.
- `SeatHold(showSeatId)`: Guarantees a seat has a max of one active hold.
- `ShowSeat(eventId, seatId)`: Uniquely maps seats to specific events.

---

## 5. Local Setup

### Prerequisites
- Node.js (v18+)
- PostgreSQL database instance (local or hosted like Neon/Supabase)

### Setup Steps
1. Clone the repository and install dependencies in the root:
   ```bash
   npm install
   ```

2. Configure environment variables. Duplicate `.env.example` as `.env` and fill in the database credentials:
   ```bash
   cp .env.example .env
   ```

3. Run migrations to create the database schema:
   ```bash
   npm run prisma:migrate --workspace=backend
   ```

4. Populate the database with realistic demo accounts and mock events:
   ```bash
   npm run prisma:seed --workspace=backend
   ```

5. Start the backend API server (runs on port 5000):
   ```bash
   npm run backend:dev
   ```

6. Start the frontend Vite dev server (runs on port 5173):
   ```bash
   npm run frontend:dev
   ```

Open [http://localhost:5173](http://localhost:5173) to view the application.

---

## 6. Seed Accounts & Credentials

For evaluation convenience, the database seed registers the following demo users (password for all accounts is **`password123`**):

- **System Admin (ADMIN)**: `admin@seatflow.com`
  - *Capabilities*: Create venues and design layouts.
- **Event Organiser (ORGANISER)**: `organiser@seatflow.com`
  - *Capabilities*: Create events, specify pricing, view summary and occupancy metrics.
- **John Doe (CUSTOMER)**: `customer@seatflow.com`
  - *Capabilities*: Search events, hold seats, complete checkout, join waitlists.
- **Jane Smith (CUSTOMER)**: `jane@seatflow.com`
  - *Capabilities*: Secondary customer for demonstrating waitlist queue allocations.

---

## 7. Running Integration & Concurrency Tests

The test suite validates the core engineering requirement: simulating two customers simultaneously executing holds on the exact same seat. 

Run the tests inside the backend directory:
```bash
cd backend
npm run test
```

### Tested Scenarios:
- **Simultaneous holds**: Fires parallel `HoldService.holdSeats` requests for the same seat using `Promise.all`. Asserts that exactly one transaction returns `success` and the other is rejected with a `409 Conflict (SEAT_UNAVAILABLE)`.
- **Concurrent Waitlist Queue Assignments**: Verifies that when a seat is released, concurrent queue assignment runs do not offer the seat to multiple users. Asserts that the seat is offered to the earliest `WAITING` user, leaving others waiting.

---

## 8. Deployment Details

- **Frontend**: Deploy to Vercel. Ensure `/api` path and socket connections are proxied to the backend, or update the API client config url to reference the production backend.
- **Backend**: Deploy to Render or Railway. Set environment variables `DATABASE_URL` (to your production database) and `JWT_SECRET`.
- **Database**: Use a hosted PostgreSQL solution (Neon, Supabase, AWS RDS).
