import React, { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link } from 'react-router-dom';
import { Briefcase, User as UserIcon } from 'lucide-react';

const registerFormSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters long.'),
  email: z.string().email('Please enter a valid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters long.'),
  role: z.enum(['CUSTOMER', 'ORGANISER']),
});

type RegisterFormData = z.infer<typeof registerFormSchema>;

export const RegisterPage: React.FC = () => {
  const { register: registerAuth } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedRole, setSelectedRole] = useState<'CUSTOMER' | 'ORGANISER'>('CUSTOMER');

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: {
      role: 'CUSTOMER',
    },
  });

  const onSubmit = async (data: RegisterFormData) => {
    setIsSubmitting(true);
    setServerError(null);
    try {
      await registerAuth(data.name, data.email, data.password, data.role);
    } catch (err: any) {
      const errMsg =
        err.response?.data?.error?.message || 'Registration failed. Email might be in use.';
      setServerError(errMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRoleSelect = (role: 'CUSTOMER' | 'ORGANISER') => {
    setSelectedRole(role);
    setValue('role', role);
  };

  return (
    <div className="max-w-md mx-auto my-12 bg-white border border-slate-200 rounded-2xl shadow-sm p-8">
      <div className="text-center mb-8">
        <h1 className="text-2xl font-bold text-slate-900">Create an Account</h1>
        <p className="text-sm text-slate-500 mt-1">Join SeatFlow to book tickets or list events</p>
      </div>

      {serverError && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">
          {serverError}
        </div>
      )}

      {/* Custom Role Selector Card buttons */}
      <div className="mb-6">
        <label className="block text-sm font-semibold text-slate-700 mb-2">Select Your Role</label>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => handleRoleSelect('CUSTOMER')}
            className={`p-4 border rounded-xl flex flex-col items-center gap-2 transition-all ${
              selectedRole === 'CUSTOMER'
                ? 'border-brand-500 bg-brand-50/50 text-brand-700 ring-2 ring-brand-500/20'
                : 'border-slate-200 hover:bg-slate-50 text-slate-600'
            }`}
          >
            <UserIcon size={20} />
            <span className="text-xs font-bold uppercase tracking-wider">Customer</span>
            <span className="text-[10px] text-slate-400 text-center">Book tickets and join waitlists</span>
          </button>

          <button
            type="button"
            onClick={() => handleRoleSelect('ORGANISER')}
            className={`p-4 border rounded-xl flex flex-col items-center gap-2 transition-all ${
              selectedRole === 'ORGANISER'
                ? 'border-brand-500 bg-brand-50/50 text-brand-700 ring-2 ring-brand-500/20'
                : 'border-slate-200 hover:bg-slate-50 text-slate-600'
            }`}
          >
            <Briefcase size={20} />
            <span className="text-xs font-bold uppercase tracking-wider">Organiser</span>
            <span className="text-[10px] text-slate-400 text-center">Create events and track revenues</span>
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1">Full Name</label>
          <input
            type="text"
            {...register('name')}
            placeholder="John Doe"
            className="w-full px-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent transition-all"
          />
          {errors.name && <p className="text-xs text-red-500 mt-1">{errors.name.message}</p>}
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1">Email Address</label>
          <input
            type="email"
            {...register('email')}
            placeholder="john@example.com"
            className="w-full px-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent transition-all"
          />
          {errors.email && <p className="text-xs text-red-500 mt-1">{errors.email.message}</p>}
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1">Password</label>
          <input
            type="password"
            {...register('password')}
            placeholder="••••••••"
            className="w-full px-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent transition-all"
          />
          {errors.password && <p className="text-xs text-red-500 mt-1">{errors.password.message}</p>}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full py-2.5 bg-brand-500 hover:bg-brand-600 text-white font-semibold text-sm rounded-lg shadow-sm transition-all flex justify-center items-center gap-2 disabled:opacity-50"
        >
          {isSubmitting ? 'Registering...' : 'Register'}
        </button>
      </form>

      <p className="text-center text-sm text-slate-600 mt-6">
        Already have an account?{' '}
        <Link to="/login" className="text-brand-500 hover:text-brand-600 font-semibold">
          Sign In
        </Link>
      </p>
    </div>
  );
};
