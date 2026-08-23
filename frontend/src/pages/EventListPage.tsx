import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { Search, MapPin, Calendar, Film, Music, ArrowRight } from 'lucide-react';

interface Event {
  id: string;
  title: string;
  type: 'MOVIE' | 'CONCERT';
  description: string;
  date: string;
  startTime: string;
  venue: {
    name: string;
    location: string;
  };
  categoryPrices: {
    price: string;
    category: { name: string };
  }[];
}

export const EventListPage: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedType, setSelectedType] = useState<string>('ALL');

  // Fetch events using TanStack Query
  const { data: events, isLoading, error } = useQuery<Event[]>({
    queryKey: ['events', searchTerm, selectedType],
    queryFn: async () => {
      let url = '/events';
      const params: string[] = [];
      if (searchTerm) params.push(`search=${encodeURIComponent(searchTerm)}`);
      if (selectedType !== 'ALL') params.push(`type=${selectedType}`);
      
      if (params.length > 0) {
        url += `?${params.join('&')}`;
      }

      const res = await api.get(url);
      return res.data.data;
    },
  });

  return (
    <div className="space-y-8">
      {/* Header and Search Filters */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Browse Events</h1>
          <p className="text-slate-500 mt-1">Book seats for live concerts and movie screenings</p>
        </div>

        {/* Filter Toolbar */}
        <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
          {/* Search Box */}
          <div className="relative flex-1 sm:w-72">
            <Search className="absolute left-3 top-2.5 text-slate-400" size={18} />
            <input
              type="text"
              placeholder="Search events..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent transition-all"
            />
          </div>

          {/* Type Select buttons */}
          <div className="flex bg-slate-100 p-1 rounded-lg">
            {['ALL', 'MOVIE', 'CONCERT'].map((type) => (
              <button
                key={type}
                onClick={() => setSelectedType(type)}
                className={`px-4 py-1.5 rounded-md text-xs font-semibold uppercase transition-all ${
                  selectedType === type
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {type}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Events Grid Loading and Error States */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="bg-white border border-slate-100 rounded-2xl h-80 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="text-center py-12 text-red-500">
          <p className="font-semibold">Failed to load events. Please try again later.</p>
        </div>
      ) : events && events.length === 0 ? (
        <div className="text-center py-16 bg-white border border-slate-200 rounded-2xl">
          <p className="text-slate-500 font-medium">No events found matching your criteria.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {events?.map((event) => {
            // Find starting price
            const prices = event.categoryPrices.map((cp) => Number(cp.price));
            const startPrice = prices.length > 0 ? Math.min(...prices) : 0;

            const eventDate = new Date(event.date).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            });

            return (
              <div
                key={event.id}
                className="bg-white border border-slate-200 hover:border-slate-300 rounded-2xl shadow-sm hover:shadow transition-all duration-200 overflow-hidden flex flex-col group"
              >
                {/* Event Category Tag Image Banner */}
                <div className="h-44 bg-slate-900 flex items-center justify-center text-white relative">
                  <div className="absolute top-4 right-4 bg-white/10 backdrop-blur-md px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider flex items-center gap-1">
                    {event.type === 'MOVIE' ? <Film size={12} /> : <Music size={12} />}
                    {event.type.toLowerCase()}
                  </div>
                  <span className="text-5xl group-hover:scale-110 transition-transform duration-300">
                    {event.type === 'MOVIE' ? '🍿' : '🎸'}
                  </span>
                </div>

                {/* Event Details */}
                <div className="p-6 flex-1 flex flex-col justify-between">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900 line-clamp-1 mb-2 group-hover:text-brand-500 transition-colors">
                      {event.title}
                    </h2>
                    <p className="text-sm text-slate-500 line-clamp-2 mb-4">
                      {event.description || 'No description provided.'}
                    </p>

                    {/* Metadata */}
                    <div className="space-y-2 text-xs font-semibold text-slate-600 mb-6">
                      <div className="flex items-center gap-2">
                        <Calendar size={14} className="text-slate-400" />
                        <span>
                          {eventDate} @ {event.startTime}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <MapPin size={14} className="text-slate-400" />
                        <span className="line-clamp-1">
                          {event.venue.name}, {event.venue.location}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                    <div>
                      <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                        Starting from
                      </p>
                      <p className="text-lg font-extrabold text-slate-900">
                        ₹{startPrice.toLocaleString('en-IN')}
                      </p>
                    </div>

                    <Link
                      to={`/events/${event.id}/seats`}
                      className="px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-brand-500 rounded-lg transition-colors flex items-center gap-1.5"
                    >
                      Book Seats <ArrowRight size={12} />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
