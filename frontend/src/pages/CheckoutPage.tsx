import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import api from '../services/api';
import { Clock, ShieldCheck, CreditCard, ChevronLeft, ArrowRight, CheckCircle2 } from 'lucide-react';

interface LocationState {
  holdToken: string;
  expiresAt: string;
  seatIds: string[];
  eventId: string;
}

interface EventDetails {
  title: string;
  date: string;
  startTime: string;
  venue: { name: string; location: string };
}

export const CheckoutPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as LocationState;

  if (!state || !state.holdToken) {
    useEffect(() => {
      navigate('/events');
    }, []);
    return null;
  }

  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [isExpired, setIsExpired] = useState(false);
  const [successBooking, setSuccessBooking] = useState<any>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  // Generate an idempotency key once on component mount
  const idempotencyKeyRef = useRef<string>(crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 15) + '-' + Date.now());

  // Fetch Event details
  const { data: event } = useQuery<EventDetails>({
    queryKey: ['checkoutEvent', state.eventId],
    queryFn: async () => {
      const res = await api.get(`/events/${state.eventId}`);
      return res.data.data;
    },
  });

  // Fetch seat label list
  const { data: seats } = useQuery<any[]>({
    queryKey: ['checkoutSeats', state.eventId],
    queryFn: async () => {
      const res = await api.get(`/events/${state.eventId}/seats`);
      return res.data.data;
    },
  });

  const selectedSeats = seats?.filter(s => state.seatIds.includes(s.id)) || [];
  const totalAmount = selectedSeats.reduce((sum, s) => sum + Number(s.price), 0);

  // Setup Countdown Timer
  useEffect(() => {
    const expiresTime = new Date(state.expiresAt).getTime();

    const updateTimer = () => {
      const diff = expiresTime - Date.now();
      if (diff <= 0) {
        setTimeLeft(0);
        setIsExpired(true);
        clearInterval(timerId);
      } else {
        setTimeLeft(Math.floor(diff / 1000));
      }
    };

    updateTimer();
    const timerId = setInterval(updateTimer, 1000);

    return () => clearInterval(timerId);
  }, [state.expiresAt]);

  const confirmMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post('/bookings', {
        holdToken: state.holdToken,
        idempotencyKey: idempotencyKeyRef.current,
      });
      return res.data.data;
    },
    onSuccess: (data) => {
      setSuccessBooking(data);
    },
    onError: (err: any) => {
      const msg = err.response?.data?.error?.message || 'Failed to complete booking.';
      setServerError(msg);
    },
  });

  // Formatting seconds into MM:SS
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  if (successBooking) {
    const formattedDate = new Date(event?.date || '').toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    return (
      <div className="max-w-xl mx-auto my-12 bg-white border border-slate-200 rounded-2xl shadow-md p-8 text-center space-y-6">
        <div className="flex justify-center">
          <CheckCircle2 className="text-emerald-500 w-16 h-16" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-black text-slate-900">Your booking is confirmed!</h1>
          <p className="text-sm text-slate-500 font-semibold">
            Booking Reference:{' '}
            <span className="text-slate-900 font-extrabold uppercase">
              {successBooking.booking.bookingReference}
            </span>
          </p>
        </div>

        <div className="p-6 bg-slate-50 border border-slate-100 rounded-2xl text-left text-sm space-y-3 font-semibold text-slate-600">
          <p className="text-slate-900 font-bold border-b border-slate-200 pb-2">{event?.title}</p>
          <p>Venue: {event?.venue.name}</p>
          <p>Date: {formattedDate}</p>
          <p>Time: {event?.startTime}</p>
          <p>
            Seats:{' '}
            {selectedSeats.map((s) => `${s.row}${s.number}`).join(', ')}
          </p>
          <p className="text-slate-900 font-bold border-t border-slate-200 pt-2 flex justify-between">
            <span>Total Paid:</span>
            <span>₹{totalAmount.toFixed(2)}</span>
          </p>
        </div>

        {/* QR Code display */}
        {successBooking.ticket && (
          <div className="flex flex-col items-center gap-2.5 border-t border-slate-100 pt-6">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Scan QR Code at Venue Entry
            </p>
            <img
              src={successBooking.ticket.qrPayload}
              alt="Booking QR Ticket"
              className="w-44 h-44 border border-slate-200 rounded-xl p-2 bg-white shadow-inner"
            />
            <p className="text-[10px] text-slate-400 font-medium">
              We have dispatched a confirmation email containing this QR code.
            </p>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3 pt-6 border-t border-slate-100">
          <Link
            to="/bookings"
            className="flex-1 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm rounded-lg shadow-sm transition-colors flex justify-center items-center gap-2"
          >
            My Bookings <ArrowRight size={14} />
          </Link>
          <Link
            to="/events"
            className="flex-1 py-2.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold text-sm rounded-lg transition-colors"
          >
            Browse More Events
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      {/* Back Button */}
      <Link
        to={`/events/${state.eventId}/seats`}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-slate-900 transition-colors"
      >
        <ChevronLeft size={16} /> Choose different seats
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left/Center Pane: Hold Countdown & Payment Simulation */}
        <div className="lg:col-span-2 space-y-6">
          {/* Hold Countdown Header */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 flex items-center justify-between shadow-sm">
            <div className="flex items-center gap-3">
              <Clock className={`w-8 h-8 ${isExpired ? 'text-red-500' : 'text-amber-500 animate-pulse'}`} />
              <div>
                <p className="text-xs font-bold uppercase text-slate-400 tracking-wider">
                  Seats temporary held
                </p>
                <h2 className="text-lg font-black text-slate-900">
                  {isExpired ? 'Hold Expired' : 'Complete Booking Before Expiry'}
                </h2>
              </div>
            </div>

            <div className="text-right">
              <span
                className={`text-2xl font-black font-mono px-3 py-1.5 rounded-lg border shadow-inner ${
                  isExpired
                    ? 'bg-red-50 border-red-200 text-red-600'
                    : 'bg-amber-50 border-amber-200 text-amber-700'
                }`}
              >
                {formatTime(timeLeft)}
              </span>
            </div>
          </div>

          {isExpired && (
            <div className="p-5 bg-red-50 border border-red-200 rounded-2xl text-sm text-red-600 space-y-2">
              <p className="font-bold">Your seat hold has expired.</p>
              <p className="text-xs font-semibold text-red-500">
                To prevent seat hoarding, holds are strictly limited to 10 minutes. These seats have been released and might be selected by other customers.
              </p>
              <Link
                to={`/events/${state.eventId}/seats`}
                className="inline-block px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-lg transition-colors mt-2"
              >
                Re-select Seats
              </Link>
            </div>
          )}

          {serverError && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">
              {serverError}
            </div>
          )}

          {/* Payment simulation */}
          {!isExpired && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-6">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <CreditCard className="text-slate-400" size={20} /> Simulated Payment Gateway
              </h3>
              <p className="text-xs font-semibold text-slate-500 leading-relaxed">
                This is a development simulation. No real credit card details are required. Click "Confirm Booking" below to atomically process this payment simulation on the backend.
              </p>

              <div className="border border-slate-100 rounded-xl p-4 bg-slate-50 flex items-center gap-3">
                <ShieldCheck className="text-emerald-500" size={20} />
                <div className="text-xs text-slate-600 font-semibold">
                  <p className="text-slate-800 font-bold">Secure Mock Checkout</p>
                  <p>Encrypted idempotency key verified at gateway check.</p>
                </div>
              </div>

              <button
                onClick={() => confirmMutation.mutate()}
                disabled={confirmMutation.isPending}
                className="w-full py-3.5 bg-brand-500 hover:bg-brand-600 text-white font-bold text-sm rounded-xl shadow-sm hover:shadow transition-all flex justify-center items-center gap-2 disabled:opacity-50"
              >
                {confirmMutation.isPending ? 'Processing Simulation...' : `Pay ₹${totalAmount.toLocaleString('en-IN')}`}
              </button>
            </div>
          )}
        </div>

        {/* Right Pane: Checkout Order details */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm h-fit space-y-6">
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">Order Summary</h3>

          <div className="space-y-4">
            <div>
              <p className="font-extrabold text-slate-950 text-base">{event?.title}</p>
              <p className="text-xs text-slate-500 mt-1">
                {event?.venue.name} — {event?.venue.location}
              </p>
            </div>

            {/* List of seats */}
            <div className="divide-y divide-slate-100 border-t border-b border-slate-100 py-3">
              {selectedSeats.map((seat) => (
                <div key={seat.id} className="py-2 flex justify-between items-center text-sm font-semibold">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 bg-slate-100 rounded text-xs font-bold uppercase">
                      {seat.row}{seat.number}
                    </span>
                    <span className="text-slate-500 text-xs font-medium">({seat.categoryName})</span>
                  </div>
                  <span className="text-slate-800 font-bold">₹{Number(seat.price).toFixed(2)}</span>
                </div>
              ))}
            </div>

            {/* Total */}
            <div className="flex justify-between items-center font-black text-slate-900 pt-2 text-base">
              <span>Total Price</span>
              <span className="text-xl text-brand-600">₹{totalAmount.toLocaleString('en-IN')}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
