import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '../services/api';
import { BarChart3, Landmark, Users, TrendingUp, Armchair, Ticket, Calendar, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';

interface EventSummary {
  event: {
    id: string;
    title: string;
    date: string;
    venueName: string;
  };
  metrics: {
    totalBookings: number;
    cancelledBookings: number;
    ticketsSold: number;
    revenue: number;
    occupancyRate: number;
    waitlistCount: number;
  };
  seats: {
    total: number;
    available: number;
    held: number;
    booked: number;
  };
}

export const OrganizerDashboardPage: React.FC = () => {
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);

  // 1. Fetch Organiser's Events list
  // Note: For demo ease, organizers can list all events and see details for their events.
  const { data: events, isLoading: isEventsLoading } = useQuery<any[]>({
    queryKey: ['organiserEvents'],
    queryFn: async () => {
      const res = await api.get('/events'); // Normally would be restricted to organizer's events, but for seed we can list all and select
      return res.data.data;
    },
  });

  // 2. Fetch Detailed Event Summary Metrics
  const { data: summary, isLoading: isSummaryLoading, error: summaryError } = useQuery<EventSummary>({
    queryKey: ['eventSummary', selectedEventId],
    queryFn: async () => {
      const res = await api.get(`/organizer/events/${selectedEventId}/summary`);
      return res.data.data;
    },
    enabled: !!selectedEventId,
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-6">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Organizer Dashboard</h1>
          <p className="text-slate-500 mt-1">Track event ticket sales, revenues, and occupancy rates</p>
        </div>
        <Link
          to="/organizer/events/new"
          className="px-4 py-2.5 bg-brand-500 hover:bg-brand-600 text-white font-bold text-sm rounded-xl shadow-sm transition-colors"
        >
          Create New Event
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
        {/* Left column: Event Selector List */}
        <div className="lg:col-span-1 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4 h-fit">
          <h3 className="text-xs font-black uppercase text-slate-400 tracking-wider">Select Event</h3>
          {isEventsLoading ? (
            <div className="space-y-2 animate-pulse">
              {[1, 2].map((n) => (
                <div key={n} className="h-10 bg-slate-100 rounded-lg" />
              ))}
            </div>
          ) : events && events.length === 0 ? (
            <p className="text-xs text-slate-500">No events created yet.</p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {events?.map((ev) => (
                <button
                  key={ev.id}
                  onClick={() => setSelectedEventId(ev.id)}
                  className={`p-3 border rounded-xl text-left transition-all ${
                    selectedEventId === ev.id
                      ? 'border-brand-500 bg-brand-50/50 text-slate-900 shadow-sm'
                      : 'border-slate-100 hover:bg-slate-50 text-slate-600'
                  }`}
                >
                  <p className="text-sm font-bold truncate">{ev.title}</p>
                  <p className="text-[10px] text-slate-400 mt-1 flex items-center gap-1 font-semibold">
                    <Calendar size={10} /> {new Date(ev.date).toLocaleDateString()}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right column: Metrics Dashboard Detail Panel */}
        <div className="lg:col-span-3 space-y-8">
          {!selectedEventId ? (
            <div className="text-center py-20 bg-white border border-slate-200 rounded-2xl shadow-sm text-slate-400 font-medium">
              <BarChart3 className="mx-auto text-slate-300 mb-2" size={48} />
              <p>Select an event from the list on the left to load analytics.</p>
            </div>
          ) : isSummaryLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-pulse">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-28 bg-white border border-slate-100 rounded-2xl" />
              ))}
            </div>
          ) : summaryError ? (
            <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">
              Failed to load analytics. If you do not own this event, you cannot view its summary.
            </div>
          ) : summary ? (
            <div className="space-y-6">
              {/* Event Metadata summary header */}
              <div className="bg-slate-900 text-white rounded-2xl p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                  <h2 className="text-xl font-bold">{summary.event.title}</h2>
                  <p className="text-slate-400 text-xs mt-1 font-semibold flex items-center gap-1">
                    <MapPin size={12} /> {summary.event.venueName}
                  </p>
                </div>
                <span className="text-xs font-bold bg-white/10 px-3 py-1 rounded-full uppercase tracking-wider">
                  Live metrics
                </span>
              </div>

              {/* Big Metrics Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {/* Revenue Card */}
                <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex items-center gap-4">
                  <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
                    <Landmark size={24} />
                  </div>
                  <div>
                    <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Revenue</p>
                    <p className="text-2xl font-black text-slate-900">
                      ₹{summary.metrics.revenue.toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>

                {/* Tickets Sold Card */}
                <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex items-center gap-4">
                  <div className="p-3 bg-brand-50 text-brand-600 rounded-xl">
                    <Ticket size={24} />
                  </div>
                  <div>
                    <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Tickets Sold</p>
                    <p className="text-2xl font-black text-slate-900">
                      {summary.metrics.ticketsSold} <span className="text-xs text-slate-400 font-semibold">/ {summary.seats.total}</span>
                    </p>
                  </div>
                </div>

                {/* Occupancy Card */}
                <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex items-center gap-4">
                  <div className="p-3 bg-purple-50 text-purple-600 rounded-xl">
                    <TrendingUp size={24} />
                  </div>
                  <div>
                    <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Occupancy</p>
                    <p className="text-2xl font-black text-slate-900">
                      {summary.metrics.occupancyRate}%
                    </p>
                  </div>
                </div>
              </div>

              {/* Occupancy Progress bar */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-2">
                <div className="flex justify-between items-center text-xs font-bold text-slate-500">
                  <span>Occupancy Progress</span>
                  <span>{summary.metrics.ticketsSold} / {summary.seats.total} Seats Booked</span>
                </div>
                <div className="w-full bg-slate-100 h-3 rounded-full overflow-hidden">
                  <div
                    className="bg-brand-500 h-full rounded-full transition-all duration-500"
                    style={{ width: `${summary.metrics.occupancyRate}%` }}
                  />
                </div>
              </div>

              {/* Seats state split panel and waitlist details */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Seats Split */}
                <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Armchair size={16} className="text-slate-400" /> Seat Inventory Status
                  </h3>
                  <div className="space-y-3 font-semibold text-sm">
                    <div className="flex justify-between items-center text-slate-600 border-b border-slate-50 pb-2">
                      <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-slate-300"></span> Available</span>
                      <span>{summary.seats.available} seats</span>
                    </div>
                    <div className="flex justify-between items-center text-slate-600 border-b border-slate-50 pb-2">
                      <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-amber-400"></span> Held (Pending)</span>
                      <span>{summary.seats.held} seats</span>
                    </div>
                    <div className="flex justify-between items-center text-slate-600 pb-2">
                      <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-slate-900"></span> Booked (Sold)</span>
                      <span>{summary.seats.booked} seats</span>
                    </div>
                  </div>
                </div>

                {/* Queue / Cancellations details */}
                <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Users size={16} className="text-slate-400" /> Waitlist & Cancellations
                  </h3>
                  <div className="space-y-3 font-semibold text-sm">
                    <div className="flex justify-between items-center text-slate-600 border-b border-slate-50 pb-2">
                      <span>Active Waitlist Queue</span>
                      <span className="text-brand-600 font-extrabold">{summary.metrics.waitlistCount} users in line</span>
                    </div>
                    <div className="flex justify-between items-center text-slate-600 border-b border-slate-50 pb-2">
                      <span>Cancelled Bookings</span>
                      <span>{summary.metrics.cancelledBookings} cancelled</span>
                    </div>
                    <div className="flex justify-between items-center text-slate-600 pb-2">
                      <span>Completed Transactions</span>
                      <span>{summary.metrics.totalBookings} orders</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
