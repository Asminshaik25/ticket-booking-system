import React, { useState, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import api from '../services/api';
import { useSocket } from '../hooks/useSocket';
import { Armchair, ChevronRight } from 'lucide-react';

interface ShowSeat {
  id: string;
  seatId: string;
  row: string;
  number: number;
  categoryId: string;
  categoryName: string;
  positionX: number;
  positionY: number;
  status: 'AVAILABLE' | 'HELD' | 'BOOKED';
  price: number;
  holdExpiresAt: string | null;
}

interface EventDetails {
  id: string;
  title: string;
  type: string;
  date: string;
  startTime: string;
  endTime: string;
  venue: { name: string; location: string };
  categoryPrices: {
    price: string;
    categoryId: string;
    category: { id: string; name: string };
  }[];
}

export const EventSeatsPage: React.FC = () => {
  const { id: eventId } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // 1. Fetch Event Info
  const { data: event } = useQuery<EventDetails>({
    queryKey: ['eventDetails', eventId],
    queryFn: async () => {
      const res = await api.get(`/events/${eventId}`);
      return res.data.data;
    },
    enabled: !!eventId,
  });

  // 2. Fetch ShowSeat Inventory
  const { data: seats, refetch: refetchSeats } = useQuery<ShowSeat[]>({
    queryKey: ['eventSeats', eventId],
    queryFn: async () => {
      const res = await api.get(`/events/${eventId}/seats`);
      return res.data.data;
    },
    enabled: !!eventId,
  });

  // 3. Socket Real-Time Listener
  // We use useSocket to receive live updates from backend and update React Query cache in-place!
  const handleSeatUpdate = useCallback((_data: { eventId: string; seats: { seatId: string; status: 'AVAILABLE' | 'HELD' | 'BOOKED' }[] }) => {
    // Force React Query to update showseat status in cache or trigger refetch
    // Refetching is extremely robust, but we can also manually write updates if wanted.
    // Let's refetch to get authoritative states.
    refetchSeats();
  }, [refetchSeats]);

  useSocket(eventId, handleSeatUpdate);

  // Group seats by row for grid rendering
  const seatsByRow = useMemo(() => {
    if (!seats) return {};
    const groups: Record<string, ShowSeat[]> = {};
    seats.forEach((seat) => {
      if (!groups[seat.row]) groups[seat.row] = [];
      groups[seat.row].push(seat);
    });
    // Sort seats in each row by number
    Object.keys(groups).forEach((row) => {
      groups[row].sort((a, b) => a.number - b.number);
    });
    return groups;
  }, [seats]);

  // Determine if categories are sold out for waitlisting
  const categoryStats = useMemo(() => {
    if (!seats || !event) return {};
    const stats: Record<string, { total: number; bookedOrHeld: number; name: string }> = {};

    seats.forEach((seat) => {
      if (!stats[seat.categoryId]) {
        stats[seat.categoryId] = { total: 0, bookedOrHeld: 0, name: seat.categoryName };
      }
      stats[seat.categoryId].total++;
      if (seat.status === 'BOOKED' || seat.status === 'HELD') {
        stats[seat.categoryId].bookedOrHeld++;
      }
    });

    return stats;
  }, [seats, event]);

  // 4. Mutation for holding seats
  const holdMutation = useMutation({
    mutationFn: async (seatIds: string[]) => {
      const res = await api.post(`/events/${eventId}/holds`, { seatIds });
      return res.data.data;
    },
    onSuccess: (data) => {
      // Clear selection
      setSelectedSeatIds([]);
      // Navigate to checkout with hold details
      navigate('/checkout', {
        state: {
          holdToken: data.holdToken,
          expiresAt: data.expiresAt,
          seatIds: data.seats,
          eventId,
        },
      });
    },
    onError: (err: any) => {
      const msg = err.response?.data?.error?.message || 'Failed to hold seats.';
      setErrorMessage(msg);
    },
  });

  // 5. Mutation for joining waitlist
  const joinWaitlistMutation = useMutation({
    mutationFn: async (categoryId: string) => {
      const res = await api.post(`/events/${eventId}/waitlist`, { categoryId });
      return res.data.data;
    },
    onSuccess: () => {
      setSuccessMessage('Successfully joined the waitlist! You will receive an email offer if a seat opens up.');
      setTimeout(() => setSuccessMessage(null), 5000);
    },
    onError: (err: any) => {
      const msg = err.response?.data?.error?.message || 'Failed to join waitlist.';
      setErrorMessage(msg);
      setTimeout(() => setErrorMessage(null), 5000);
    },
  });

  const handleSeatClick = (seat: ShowSeat) => {
    if (seat.status !== 'AVAILABLE') return;

    setSelectedSeatIds((prev) => {
      if (prev.includes(seat.id)) {
        return prev.filter((id) => id !== seat.id);
      } else {
        if (prev.length >= 10) {
          setErrorMessage('You can hold a maximum of 10 seats at a time.');
          setTimeout(() => setErrorMessage(null), 4000);
          return prev;
        }
        return [...prev, seat.id];
      }
    });
  };

  const selectedSeatsDetails = useMemo(() => {
    if (!seats) return [];
    return seats.filter((s) => selectedSeatIds.includes(s.id));
  }, [seats, selectedSeatIds]);

  const totalAmount = useMemo(() => {
    return selectedSeatsDetails.reduce((sum, s) => sum + Number(s.price), 0);
  }, [selectedSeatsDetails]);

  return (
    <div className="space-y-8">
      {/* Event Details Banner */}
      {event && (
        <div className="bg-slate-950 text-white rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-6 shadow-sm">
          <div>
            <span className="px-3 py-1 bg-brand-500/20 text-brand-300 border border-brand-500/30 rounded-full text-xs font-bold uppercase tracking-wider">
              {event.type}
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-3">{event.title}</h1>
            <p className="text-slate-400 text-sm mt-2">
              {event.venue.name} — {event.venue.location}
            </p>
          </div>
          <div className="border-t md:border-t-0 md:border-l border-slate-800 pt-4 md:pt-0 md:pl-8 text-sm text-slate-400 font-semibold space-y-1">
            <p>Date: {new Date(event.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</p>
            <p>Time: {event.startTime} - {event.endTime}</p>
          </div>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">
          {errorMessage}
        </div>
      )}

      {successMessage && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-600">
          {successMessage}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left/Center: Visual Seat Grid Map */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-6 flex flex-col items-center">
          <h2 className="text-lg font-bold text-slate-900 self-start mb-6">Select Your Seats</h2>

          {/* Screen Projection Indicator */}
          <div className="w-full max-w-md bg-slate-200 text-slate-500 text-center font-bold text-[10px] tracking-[0.2em] py-1.5 rounded-full uppercase mb-16 shadow-inner">
            STAGE / SCREEN
          </div>

          {/* Seat Grid Map Container */}
          <div className="w-full overflow-x-auto pb-4 flex justify-center">
            <div className="inline-grid gap-3 min-w-max p-4 bg-slate-50 rounded-2xl border border-slate-100">
              {Object.keys(seatsByRow).map((row) => (
                <div key={row} className="flex items-center gap-3">
                  {/* Row Label Left */}
                  <span className="w-6 text-center text-xs font-bold text-slate-400">{row}</span>

                  {/* Row Seats */}
                  <div className="flex gap-2.5">
                    {seatsByRow[row].map((seat) => {
                      const isSelected = selectedSeatIds.includes(seat.id);
                      const isBooked = seat.status === 'BOOKED';
                      const isHeld = seat.status === 'HELD';
                      const isPremium = seat.categoryName === 'Premium';

                      let btnClass = 'border-slate-300 text-slate-700 bg-white hover:border-slate-500';
                      if (isBooked) {
                        btnClass = 'bg-slate-300 border-slate-300 text-slate-400 cursor-not-allowed';
                      } else if (isHeld) {
                        btnClass = 'bg-amber-100 border-amber-300 text-amber-800 cursor-not-allowed';
                      } else if (isSelected) {
                        btnClass = 'bg-brand-500 border-brand-500 text-white shadow-sm shadow-brand-500/25';
                      } else if (isPremium) {
                        btnClass = 'border-purple-300 bg-purple-50 text-purple-700 hover:border-purple-500';
                      }

                      return (
                        <button
                          key={seat.id}
                          onClick={() => handleSeatClick(seat)}
                          disabled={isBooked || isHeld}
                          aria-label={`Seat ${seat.row}${seat.number} - ${seat.categoryName} - ₹${seat.price} - ${seat.status}`}
                          className={`w-10 h-10 border rounded-lg text-xs font-extrabold flex items-center justify-center transition-all ${btnClass}`}
                        >
                          {seat.number}
                        </button>
                      );
                    })}
                  </div>

                  {/* Row Label Right */}
                  <span className="w-6 text-center text-xs font-bold text-slate-400">{row}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Seat Grid Legends */}
          <div className="flex flex-wrap justify-center gap-6 mt-8 border-t border-slate-100 pt-6 w-full text-xs font-bold text-slate-500">
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded border border-slate-300 bg-white inline-block"></span>
              <span>Available (Standard)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded border border-purple-300 bg-purple-50 inline-block"></span>
              <span>Available (Premium)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded bg-brand-500 border border-brand-500 inline-block"></span>
              <span>Selected</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded bg-amber-100 border border-amber-300 inline-block"></span>
              <span>Held / Pending</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded bg-slate-300 border border-slate-300 inline-block"></span>
              <span>Booked</span>
            </div>
          </div>
        </div>

        {/* Right Pane: Checkout Summary or Waitlist trigger */}
        <div className="space-y-6">
          {/* Reservation checkout side panel */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900 mb-4">Selected Seats</h2>
            {selectedSeatIds.length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-sm">
                <Armchair className="mx-auto text-slate-300 mb-2" size={32} />
                <p>Click available seats on the map to begin booking.</p>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Seats List */}
                <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto pr-1">
                  {selectedSeatsDetails.map((seat) => (
                    <div key={seat.id} className="py-2.5 flex justify-between items-center text-sm font-semibold">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 bg-slate-100 rounded text-xs font-bold uppercase">
                          {seat.row}{seat.number}
                        </span>
                        <span className="text-slate-500 text-xs font-medium">({seat.categoryName})</span>
                      </div>
                      <span className="text-slate-800">₹{Number(seat.price).toFixed(2)}</span>
                    </div>
                  ))}
                </div>

                {/* Subtotal */}
                <div className="border-t border-slate-100 pt-4 flex justify-between items-center font-bold text-slate-900">
                  <span>Subtotal</span>
                  <span className="text-xl">₹{totalAmount.toFixed(2)}</span>
                </div>

                {/* Reserve Hold CTA */}
                <button
                  onClick={() => holdMutation.mutate(selectedSeatIds)}
                  disabled={holdMutation.isPending}
                  className="w-full py-3 bg-brand-500 hover:bg-brand-600 text-white font-bold text-sm rounded-xl shadow-sm hover:shadow transition-all flex justify-center items-center gap-2 disabled:opacity-50"
                >
                  {holdMutation.isPending ? 'Holding seats...' : 'Hold Seats for 10 min'}
                  <ChevronRight size={16} />
                </button>
              </div>
            )}
          </div>

          {/* Waitlist Panel (Show category statuses) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900 mb-1">Waitlist</h2>
            <p className="text-xs text-slate-500 mb-4">If a category is sold out, join the waitlist to receive offers on cancellations.</p>
            
            <div className="space-y-4">
              {event?.categoryPrices.map((cp) => {
                const stats = categoryStats[cp.categoryId] || { total: 0, bookedOrHeld: 0 };
                const isSoldOut = stats.total > 0 && stats.bookedOrHeld === stats.total;

                return (
                  <div key={cp.categoryId} className="p-3 border border-slate-100 rounded-xl flex items-center justify-between">
                    <div>
                      <p className="text-sm font-bold text-slate-800">{cp.category.name}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">Price: ₹{Number(cp.price).toFixed(0)}</p>
                    </div>
                    {isSoldOut ? (
                      <button
                        onClick={() => joinWaitlistMutation.mutate(cp.categoryId)}
                        disabled={joinWaitlistMutation.isPending}
                        className="px-3.5 py-1.5 text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-lg transition-colors"
                      >
                        Join Waitlist
                      </button>
                    ) : (
                      <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-1 rounded-md uppercase">
                        Available
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
