import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate, Link } from 'react-router-dom';
import { ChevronLeft, CalendarPlus, Landmark } from 'lucide-react';

const createEventFormSchema = z.object({
  title: z.string().min(2, 'Event title must be at least 2 characters long.'),
  type: z.enum(['MOVIE', 'CONCERT']),
  description: z.string().optional(),
  date: z.string().min(1, 'Date is required.'),
  startTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Start time must be in HH:MM format.'),
  endTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, 'End time must be in HH:MM format.'),
  venueId: z.string().uuid('Please select a valid venue.'),
  categoryPrices: z.array(
    z.object({
      categoryName: z.string(),
      price: z.number().positive('Price must be a positive number.'),
    })
  ).min(1, 'At least one category price is required.'),
});

type CreateEventFormData = z.infer<typeof createEventFormSchema>;

export const OrganizerCreateEventPage: React.FC = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  // Fetch Venues
  const { data: venues } = useQuery<any[]>({
    queryKey: ['venuesList'],
    queryFn: async () => {
      const res = await api.get('/venues');
      return res.data.data;
    },
  });

  const {
    register,
    handleSubmit,
    watch,
    control,
    formState: { errors },
  } = useForm<CreateEventFormData>({
    resolver: zodResolver(createEventFormSchema),
    defaultValues: {
      type: 'CONCERT',
      categoryPrices: [],
    },
  });

  const { fields, replace } = useFieldArray({
    control,
    name: 'categoryPrices',
  });

  const selectedVenueId = watch('venueId');

  // Trigger loading venue categories when selectedVenueId changes
  useEffect(() => {
    if (!selectedVenueId || !venues) return;
    const selectedVenue = venues.find((v) => v.id === selectedVenueId);
    if (selectedVenue && selectedVenue.seatCategories) {
      const categoryFields = selectedVenue.seatCategories.map((cat: any) => ({
        categoryName: cat.name,
        price: cat.name === 'Premium' ? 500 : 250, // default placeholders
      }));
      replace(categoryFields);
    }
  }, [selectedVenueId, venues, replace]);

  // Create Event Mutation
  const createMutation = useMutation({
    mutationFn: async (data: CreateEventFormData) => {
      const res = await api.post('/events', data);
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['organiserEvents'] });
      navigate('/organizer');
    },
    onError: (err: any) => {
      const msg = err.response?.data?.error?.message || 'Failed to create event.';
      setServerError(msg);
    },
  });

  const onSubmit = (data: CreateEventFormData) => {
    createMutation.mutate(data);
  };

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      {/* Back Button */}
      <Link
        to="/organizer"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-slate-900 transition-colors"
      >
        <ChevronLeft size={16} /> Back to dashboard
      </Link>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <CalendarPlus className="text-brand-500" size={24} /> Create Event
          </h1>
          <p className="text-slate-500 text-sm mt-1">Configure title, schedule details, and pricing</p>
        </div>

        {serverError && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          {/* Title */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">Event Title</label>
            <input
              type="text"
              {...register('title')}
              placeholder="e.g. Rock Night / Avengers Screening"
              className="w-full px-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent transition-all"
            />
            {errors.title && <p className="text-xs text-red-500 mt-1">{errors.title.message}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Event Type */}
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Event Type</label>
              <select
                {...register('type')}
                className="w-full px-4 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 transition-all"
              >
                <option value="CONCERT">CONCERT</option>
                <option value="MOVIE">MOVIE</option>
              </select>
            </div>

            {/* Venue Selector */}
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Venue Location</label>
              <select
                {...register('venueId')}
                className="w-full px-4 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 transition-all"
              >
                <option value="">Select a venue...</option>
                {venues?.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.location})
                  </option>
                ))}
              </select>
              {errors.venueId && <p className="text-xs text-red-500 mt-1">{errors.venueId.message}</p>}
            </div>
          </div>

          {/* Date, Start Time, End Time */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Date</label>
              <input
                type="date"
                {...register('date')}
                className="w-full px-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 transition-all"
              />
              {errors.date && <p className="text-xs text-red-500 mt-1">{errors.date.message}</p>}
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Start Time (HH:MM)</label>
              <input
                type="text"
                {...register('startTime')}
                placeholder="19:00"
                className="w-full px-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 transition-all"
              />
              {errors.startTime && <p className="text-xs text-red-500 mt-1">{errors.startTime.message}</p>}
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">End Time (HH:MM)</label>
              <input
                type="text"
                {...register('endTime')}
                placeholder="22:00"
                className="w-full px-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 transition-all"
              />
              {errors.endTime && <p className="text-xs text-red-500 mt-1">{errors.endTime.message}</p>}
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">Description</label>
            <textarea
              {...register('description')}
              rows={3}
              placeholder="Provide a detailed description of the event..."
              className="w-full px-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 transition-all"
            />
          </div>

          {/* Seat Pricing Fields (populated dynamically based on venue select) */}
          {fields.length > 0 && (
            <div className="border-t border-slate-100 pt-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Landmark size={16} className="text-slate-400" /> Configure Category Prices
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {fields.map((field, index) => (
                  <div key={field.id} className="p-4 border border-slate-100 bg-slate-50/50 rounded-xl space-y-2">
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">
                      {field.categoryName} Price (₹)
                    </label>
                    <input
                      type="number"
                      {...register(`categoryPrices.${index}.price` as const, { valueAsNumber: true })}
                      placeholder="e.g. 500"
                      className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 transition-all bg-white"
                    />
                    {errors.categoryPrices?.[index]?.price && (
                      <p className="text-xs text-red-500 mt-1">
                        {errors.categoryPrices[index]?.price?.message}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={createMutation.isPending}
            className="w-full py-3 bg-brand-500 hover:bg-brand-600 text-white font-bold text-sm rounded-xl shadow-sm hover:shadow transition-all disabled:opacity-50 mt-6"
          >
            {createMutation.isPending ? 'Creating Event...' : 'Create Event & Initialize Seats'}
          </button>
        </form>
      </div>
    </div>
  );
};
