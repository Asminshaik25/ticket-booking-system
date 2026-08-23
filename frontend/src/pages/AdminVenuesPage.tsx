import React, { useState, useMemo } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate } from 'react-router-dom';
import { LayoutGrid, Armchair, PlusCircle } from 'lucide-react';

const createVenueFormSchema = z.object({
  name: z.string().min(2, 'Venue name must be at least 2 characters long.'),
  location: z.string().min(2, 'Location must be at least 2 characters long.'),
  rowCount: z.number().int().min(1, 'At least 1 row is required.').max(10, 'Maximum 10 rows for demo.'),
  seatsPerRow: z.number().int().min(1, 'At least 1 seat per row is required.').max(12, 'Maximum 12 seats per row for demo.'),
  premiumRows: z.number().int().min(0, 'Cannot be negative.').default(2),
});

type CreateVenueFormData = z.infer<typeof createVenueFormSchema>;

export const AdminVenuesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<CreateVenueFormData>({
    resolver: zodResolver(createVenueFormSchema),
    defaultValues: {
      rowCount: 5,
      seatsPerRow: 8,
      premiumRows: 2,
    },
  });

  const rowCount = watch('rowCount') || 0;
  const seatsPerRow = watch('seatsPerRow') || 0;
  const premiumRows = watch('premiumRows') || 0;

  // Build grid layout details dynamically for JSON structure
  const buildLayoutJSON = (data: CreateVenueFormData) => {
    const rowNames = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
    const rows = [];

    for (let r = 0; r < data.rowCount; r++) {
      const rowName = rowNames[r] || `Row-${r + 1}`;
      const isPremium = r < data.premiumRows;
      const categoryName = isPremium ? 'Premium' : 'Standard';

      const seats = [];
      for (let s = 1; s <= data.seatsPerRow; s++) {
        seats.push({
          number: s,
          categoryName,
          positionX: s * 50,
          positionY: (r + 1) * 60,
        });
      }

      rows.push({
        rowName,
        seats,
      });
    }

    return {
      name: data.name,
      location: data.location,
      seatCategories: [
        { name: 'Premium', description: 'Front premium rows' },
        { name: 'Standard', description: 'Regular back rows' },
      ],
      layout: { rows },
    };
  };

  // Create Venue Mutation
  const createMutation = useMutation({
    mutationFn: async (formData: CreateVenueFormData) => {
      const payload = buildLayoutJSON(formData);
      const res = await api.post('/venues', payload);
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['venuesList'] });
      navigate('/events'); // Redirect to events list or main home
    },
    onError: (err: any) => {
      const msg = err.response?.data?.error?.message || 'Failed to create venue.';
      setServerError(msg);
    },
  });

  const onSubmit = (data: CreateVenueFormData) => {
    createMutation.mutate(data);
  };

  // Visual layout preview mapping
  const previewRowsList = useMemo(() => {
    const list = [];
    const rowNames = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];

    for (let r = 0; r < rowCount; r++) {
      const name = rowNames[r] || `R${r + 1}`;
      const isPremium = r < premiumRows;
      list.push({
        name,
        isPremium,
      });
    }
    return list;
  }, [rowCount, premiumRows]);

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
          <LayoutGrid className="text-brand-500" size={32} /> Venue Manager (Admin)
        </h1>
        <p className="text-slate-500 mt-1">Configure layout dimension templates and categories</p>
      </div>

      {serverError && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">
          {serverError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left column: Builder Configuration Form */}
        <div className="lg:col-span-1 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm h-fit">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
                Venue Name
              </label>
              <input
                type="text"
                {...register('name')}
                placeholder="e.g. IMAX Screen 3"
                className="w-full px-3.5 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 transition-all"
              />
              {errors.name && <p className="text-xs text-red-500 mt-1">{errors.name.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
                Location
              </label>
              <input
                type="text"
                {...register('location')}
                placeholder="e.g. Broadway Center"
                className="w-full px-3.5 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 transition-all"
              />
              {errors.location && <p className="text-xs text-red-500 mt-1">{errors.location.message}</p>}
            </div>

            <div className="border-t border-slate-100 my-4 pt-4 space-y-3">
              <h3 className="text-xs font-black uppercase text-slate-400">Dimensions</h3>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Rows (1-10)
                  </label>
                  <input
                    type="number"
                    {...register('rowCount', { valueAsNumber: true })}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 transition-all"
                  />
                  {errors.rowCount && <p className="text-xs text-red-500 mt-1">{errors.rowCount.message}</p>}
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Seats/Row (1-12)
                  </label>
                  <input
                    type="number"
                    {...register('seatsPerRow', { valueAsNumber: true })}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 transition-all"
                  />
                  {errors.seatsPerRow && <p className="text-xs text-red-500 mt-1">{errors.seatsPerRow.message}</p>}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                  Premium Rows (From Front)
                </label>
                <input
                  type="number"
                  {...register('premiumRows', { valueAsNumber: true })}
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 transition-all"
                />
                {errors.premiumRows && <p className="text-xs text-red-500 mt-1">{errors.premiumRows.message}</p>}
              </div>
            </div>

            <button
              type="submit"
              disabled={createMutation.isPending}
              className="w-full py-2.5 bg-brand-500 hover:bg-brand-600 text-white font-bold text-sm rounded-lg shadow-sm hover:shadow transition-all flex justify-center items-center gap-1.5 disabled:opacity-50"
            >
              <PlusCircle size={16} /> {createMutation.isPending ? 'Saving Layout...' : 'Save Venue Layout'}
            </button>
          </form>
        </div>

        {/* Right column: Dynamic Preview of grid layout */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col items-center justify-center min-h-[300px]">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-6 self-start">
            Layout grid preview
          </h3>

          {rowCount > 0 && seatsPerRow > 0 ? (
            <div className="w-full overflow-x-auto pb-4 flex flex-col items-center">
              <div className="w-full max-w-xs bg-slate-100 text-slate-400 text-center font-bold text-[8px] tracking-widest py-1 rounded-full uppercase mb-8">
                Stage / screen
              </div>

              <div className="inline-grid gap-2 p-4 bg-slate-50 border border-slate-100 rounded-2xl">
                {previewRowsList.map((row, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <span className="w-4 text-center text-[10px] font-black text-slate-400">{row.name}</span>
                    <div className="flex gap-1.5">
                      {Array.from({ length: seatsPerRow }).map((_, seatIdx) => (
                        <span
                          key={seatIdx}
                          className={`w-6 h-6 rounded flex items-center justify-center text-[9px] font-black ${
                            row.isPremium
                              ? 'bg-purple-100 text-purple-700 border border-purple-200'
                              : 'bg-white text-slate-500 border border-slate-200'
                          }`}
                        >
                          {seatIdx + 1}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex gap-4 mt-6 text-[10px] font-bold text-slate-500">
                <div className="flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded bg-white border border-slate-200 inline-block"></span>
                  <span>Standard Category</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded bg-purple-100 border border-purple-200 inline-block"></span>
                  <span>Premium Category</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-slate-400 text-sm font-semibold flex items-center gap-2">
              <Armchair size={18} /> Enter row and seat dimensions to see preview.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
