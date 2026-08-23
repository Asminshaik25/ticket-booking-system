import React, { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { Clock, Calendar, Check, XCircle, Armchair } from 'lucide-react';

interface WaitlistEntry {
  id: string;
  status: 'WAITING' | 'OFFERED' | 'BOOKED' | 'EXPIRED' | 'CANCELLED';
  createdAt: string;
  offerExpiresAt: string | null;
  offeredSeatId: string | null;
  event: {
    id: string;
    title: string;
    date: string;
    startTime: string;
    venue: { name: string; location: string };
  };
  category: {
    name: string;
  };
  offeredSeat: {
    id: string;
    seat: { row: string; number: number };
  } | null;
}

// Live Countdown Timer component for offered waitlist seats
const OfferTimer: React.FC<{ expiresAt: string; onExpire: () => void }> = ({ expiresAt, onExpire }) => {
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  useEffect(() => {
    const expiryTime = new Date(expiresAt).getTime();

    const updateTimer = () => {
      const diff = expiryTime - Date.now();
      if (diff <= 0) {
        setSecondsLeft(0);
        onExpire();
      } else {
        setSecondsLeft(Math.floor(diff / 1000));
      }
    };

    updateTimer();
    const intervalId = setInterval(updateTimer, 1000);

    return () => clearInterval(intervalId);
  }, [expiresAt, onExpire]);

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const timeString = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;

  return (
    <span className="font-mono bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-1 rounded text-xs font-bold flex items-center gap-1.5 w-fit">
      <Clock size={12} className="animate-pulse" /> Expires in {timeString}
    </span>
  );
};

export const WaitlistPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Generate an idempotency key for claim requests
  const idempotencyKeyRef = useRef<string>(crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 15) + '-' + Date.now());

  // Fetch user waitlist entries
  const { data: waitlist, isLoading, error } = useQuery<WaitlistEntry[]>({
    queryKey: ['waitlistEntries'],
    queryFn: async () => {
      const res = await api.get('/waitlist');
      return res.data.data;
    },
  });

  // Leave Waitlist Mutation
  const leaveMutation = useMutation({
    mutationFn: async (entryId: string) => {
      const res = await api.post(`/waitlist/${entryId}/cancel`);
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['waitlistEntries'] });
      setSuccessMsg('Successfully left the waitlist.');
      setTimeout(() => setSuccessMsg(null), 4000);
    },
    onError: (err: any) => {
      const msg = err.response?.data?.error?.message || 'Failed to cancel waitlist entry.';
      setErrorMsg(msg);
      setTimeout(() => setErrorMsg(null), 5000);
    },
  });

  // Claim Ticket Mutation
  const claimMutation = useMutation({
    mutationFn: async (entryId: string) => {
      const res = await api.post(`/waitlist/${entryId}/claim`, {
        idempotencyKey: idempotencyKeyRef.current,
      });
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['waitlistEntries'] });
      setSuccessMsg('Ticket claimed successfully! Proceed to Bookings to view your QR ticket.');
      setTimeout(() => setSuccessMsg(null), 5000);
      // Generate a new idempotency key for next operations
      idempotencyKeyRef.current = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 15) + '-' + Date.now();
    },
    onError: (err: any) => {
      const msg = err.response?.data?.error?.message || 'Failed to claim waitlist offer.';
      setErrorMsg(msg);
      setTimeout(() => setErrorMsg(null), 5000);
    },
  });

  const handleLeaveClick = (id: string) => {
    if (window.confirm('Are you sure you want to leave this waitlist? If you have an active offer, it will expire and be released to the next person.')) {
      leaveMutation.mutate(id);
    }
  };

  const handleClaimClick = (id: string) => {
    claimMutation.mutate(id);
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
          <Clock className="text-brand-500" size={32} /> Waitlist Manager
        </h1>
        <p className="text-slate-500 mt-1">Monitor queue position and claim cancel-release offers</p>
      </div>

      {errorMsg && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-600">
          {successMsg}
        </div>
      )}

      {isLoading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="bg-white border border-slate-100 rounded-2xl h-36 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="text-center py-12 text-red-500 font-semibold">
          Failed to load waitlist queue. Please try again.
        </div>
      ) : waitlist && waitlist.length === 0 ? (
        <div className="text-center py-16 bg-white border border-slate-200 rounded-2xl">
          <p className="text-slate-500 font-medium">You are not on the waitlist for any events.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {waitlist?.map((entry) => {
            const isWaiting = entry.status === 'WAITING';
            const isOffered = entry.status === 'OFFERED';
            const isBooked = entry.status === 'BOOKED';
            const isExpired = entry.status === 'EXPIRED';

            const eventDate = new Date(entry.event.date).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            });

            return (
              <div
                key={entry.id}
                className={`bg-white border rounded-2xl p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-6 shadow-sm transition-all duration-200 ${
                  isOffered ? 'border-amber-300 ring-2 ring-amber-500/10' : 'border-slate-200'
                }`}
              >
                {/* Event & Category details */}
                <div className="space-y-2.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="px-2.5 py-0.5 bg-slate-100 rounded text-xs font-bold text-slate-600 uppercase border border-slate-200">
                      {entry.category.name} Category
                    </span>
                    <span
                      className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border ${
                        isWaiting
                          ? 'bg-blue-50 border-blue-200 text-blue-700'
                          : isOffered
                          ? 'bg-amber-50 border-amber-200 text-amber-700 animate-pulse'
                          : isBooked
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-slate-50 border-slate-200 text-slate-500'
                      }`}
                    >
                      {entry.status}
                    </span>
                  </div>

                  <h2 className="text-xl font-bold text-slate-900 leading-tight">
                    {entry.event.title}
                  </h2>

                  <div className="flex flex-wrap gap-4 text-xs font-semibold text-slate-500">
                    <span className="flex items-center gap-1">
                      <Calendar size={14} className="text-slate-400" /> {eventDate} @{' '}
                      {entry.event.startTime}
                    </span>
                    <span className="flex items-center gap-1">
                      📍 {entry.event.venue.name}
                    </span>
                    <span className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">
                      Joined Waitlist: {new Date(entry.createdAt).toLocaleDateString()}
                    </span>
                  </div>

                  {/* Active offer details section */}
                  {isOffered && entry.offeredSeat && entry.offerExpiresAt && (
                    <div className="mt-4 p-4 border border-amber-200 bg-amber-50/30 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <p className="text-xs font-extrabold text-slate-500 uppercase tracking-wide flex items-center gap-1">
                          <Armchair size={12} className="text-amber-600" /> Offered Seat
                        </p>
                        <p className="text-sm font-black text-slate-800">
                          Row {entry.offeredSeat.seat.row}, Seat {entry.offeredSeat.seat.number}
                        </p>
                      </div>

                      <OfferTimer
                        expiresAt={entry.offerExpiresAt}
                        onExpire={() => queryClient.invalidateQueries({ queryKey: ['waitlistEntries'] })}
                      />
                    </div>
                  )}
                </div>

                {/* Actions Panel */}
                <div className="flex flex-wrap gap-2 w-full md:w-auto justify-end pt-4 md:pt-0 border-t md:border-t-0 border-slate-100">
                  {isOffered && (
                    <button
                      onClick={() => handleClaimClick(entry.id)}
                      disabled={claimMutation.isPending}
                      className="px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shadow-sm transition-colors flex items-center gap-1.5 w-full sm:w-auto justify-center"
                    >
                      <Check size={14} /> {claimMutation.isPending ? 'Claiming...' : 'Claim Ticket'}
                    </button>
                  )}

                  {(isWaiting || isOffered) && (
                    <button
                      onClick={() => handleLeaveClick(entry.id)}
                      disabled={leaveMutation.isPending}
                      className="px-3.5 py-2 text-xs font-bold text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors flex items-center gap-1 w-full sm:w-auto justify-center"
                    >
                      <XCircle size={14} /> Leave Queue
                    </button>
                  )}

                  {isBooked && (
                    <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg flex items-center gap-1">
                      ✓ Claimed & Booked
                    </span>
                  )}

                  {isExpired && (
                    <span className="text-xs font-semibold text-slate-400 italic">
                      Offer expired and released
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
