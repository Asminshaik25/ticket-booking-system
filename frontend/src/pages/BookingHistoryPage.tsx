import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { Ticket, Calendar, MapPin, XCircle, Eye } from 'lucide-react';

interface Booking {
  id: string;
  bookingReference: string;
  status: 'CONFIRMED' | 'CANCELLED';
  totalAmount: string;
  createdAt: string;
  cancelledAt: string | null;
  event: {
    title: string;
    date: string;
    startTime: string;
    venue: { name: string; location: string };
  };
  bookingSeats: {
    price: string;
    showSeat: {
      seat: { row: string; number: number };
    };
  }[];
  ticket: {
    qrPayload: string;
    qrReference: string;
  } | null;
}

export const BookingHistoryPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Fetch Booking History
  const { data: bookings, isLoading, error } = useQuery<Booking[]>({
    queryKey: ['bookingsHistory'],
    queryFn: async () => {
      const res = await api.get('/bookings');
      return res.data.data;
    },
  });

  // Cancel Booking Mutation
  const cancelMutation = useMutation({
    mutationFn: async (bookingId: string) => {
      const res = await api.post(`/bookings/${bookingId}/cancel`);
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bookingsHistory'] });
      // If modal is open, update local state or close
      setSelectedBooking(null);
    },
    onError: (err: any) => {
      const msg = err.response?.data?.error?.message || 'Failed to cancel booking.';
      setErrorMsg(msg);
      setTimeout(() => setErrorMsg(null), 5000);
    },
  });

  const handleCancelClick = (bookingId: string) => {
    if (window.confirm('Are you sure you want to cancel this booking? This will immediately release your seats and trigger waitlist offers for other users. This action cannot be undone.')) {
      cancelMutation.mutate(bookingId);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
          <Ticket className="text-brand-500" size={32} /> Booking History
        </h1>
        <p className="text-slate-500 mt-1">Review your tickets and cancellation rules</p>
      </div>

      {errorMsg && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">
          {errorMsg}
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
          Failed to load booking history. Please try again.
        </div>
      ) : bookings && bookings.length === 0 ? (
        <div className="text-center py-16 bg-white border border-slate-200 rounded-2xl">
          <p className="text-slate-500 font-medium">You have not booked any tickets yet.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings?.map((booking) => {
            const isConfirmed = booking.status === 'CONFIRMED';
            const eventDate = new Date(booking.event.date).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            });
            const seatCodes = booking.bookingSeats.map(
              (bs) => `${bs.showSeat.seat.row}${bs.showSeat.seat.number}`
            );

            return (
              <div
                key={booking.id}
                className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-6 shadow-sm hover:border-slate-300 transition-colors"
              >
                {/* Event & Seat Details */}
                <div className="space-y-3 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-sm font-black text-slate-800 uppercase tracking-wide">
                      {booking.bookingReference}
                    </span>
                    <span
                      className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border ${
                        isConfirmed
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-red-50 border-red-200 text-red-700'
                      }`}
                    >
                      {booking.status}
                    </span>
                  </div>

                  <h2 className="text-xl font-bold text-slate-900 leading-tight">
                    {booking.event.title}
                  </h2>

                  <div className="flex flex-wrap gap-4 text-xs font-semibold text-slate-500">
                    <span className="flex items-center gap-1">
                      <Calendar size={14} className="text-slate-400" /> {eventDate} @{' '}
                      {booking.event.startTime}
                    </span>
                    <span className="flex items-center gap-1">
                      <MapPin size={14} className="text-slate-400" /> {booking.event.venue.name}
                    </span>
                    <span className="flex items-center gap-1">
                      🎟️ Seats: {seatCodes.join(', ')}
                    </span>
                  </div>
                </div>

                {/* Right side: Pricing and actions */}
                <div className="flex items-center justify-between md:justify-end w-full md:w-auto gap-8 border-t md:border-t-0 border-slate-100 pt-4 md:pt-0">
                  <div className="text-left md:text-right">
                    <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                      Total Paid
                    </p>
                    <p className="text-lg font-black text-slate-900">
                      ₹{Number(booking.totalAmount).toLocaleString('en-IN')}
                    </p>
                  </div>

                  <div className="flex gap-2">
                    {isConfirmed && booking.ticket && (
                      <button
                        onClick={() => setSelectedBooking(booking)}
                        className="px-3.5 py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-lg shadow-sm transition-colors flex items-center gap-1.5"
                      >
                        <Eye size={14} /> View Ticket
                      </button>
                    )}
                    {isConfirmed && (
                      <button
                        onClick={() => handleCancelClick(booking.id)}
                        disabled={cancelMutation.isPending}
                        className="px-3 py-2 text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors flex items-center gap-1"
                      >
                        <XCircle size={14} /> Cancel
                      </button>
                    )}
                    {!isConfirmed && booking.cancelledAt && (
                      <span className="text-xs text-slate-400 font-semibold italic">
                        Cancelled on:{' '}
                        {new Date(booking.cancelledAt).toLocaleDateString('en-US')}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Ticket Modal popup */}
      {selectedBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white border border-slate-200 rounded-3xl shadow-xl w-full max-w-md p-6 relative animate-in fade-in zoom-in duration-200">
            <button
              onClick={() => setSelectedBooking(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 text-lg font-bold w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 transition-colors"
            >
              ✕
            </button>

            <div className="text-center space-y-4">
              <span className="text-2xl">🎟️</span>
              <h2 className="text-xl font-black text-slate-900">Your QR Entry Ticket</h2>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Booking Reference: {selectedBooking.bookingReference}
              </p>
            </div>

            <div className="my-6 p-4 bg-slate-50 border border-slate-100 rounded-2xl text-left text-xs font-semibold text-slate-600 space-y-2">
              <p className="text-slate-900 font-bold border-b border-slate-200 pb-1.5">
                {selectedBooking.event.title}
              </p>
              <p>Venue: {selectedBooking.event.venue.name}</p>
              <p>
                Date:{' '}
                {new Date(selectedBooking.event.date).toLocaleDateString('en-US', {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </p>
              <p>Time: {selectedBooking.event.startTime}</p>
              <p>
                Seats:{' '}
                {selectedBooking.bookingSeats
                  .map((bs) => `${bs.showSeat.seat.row}${bs.showSeat.seat.number}`)
                  .join(', ')}
              </p>
            </div>

            {selectedBooking.ticket && (
              <div className="flex flex-col items-center gap-3">
                <img
                  src={selectedBooking.ticket.qrPayload}
                  alt="Booking Ticket QR"
                  className="w-48 h-48 border border-slate-200 rounded-2xl p-2 bg-white shadow-inner"
                />
                <p className="text-[10px] text-slate-400 font-semibold text-center leading-relaxed">
                  Present this QR code on your mobile device at the venue gate for check-in validation.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
