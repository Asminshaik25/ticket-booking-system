import React, { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link } from 'react-router-dom';
import { Shield, Briefcase, User as UserIcon } from 'lucide-react';

const loginFormSchema = z.object({
  email: z.string().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

type LoginFormData = z.infer<typeof loginFormSchema>;

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginFormSchema),
  });

  const onSubmit = async (data: LoginFormData) => {
    setIsSubmitting(true);
    setServerError(null);
    try {
      await login(data.email, data.password);
    } catch (err: any) {
      const errMsg =
        err.response?.data?.error?.message || 'Invalid credentials or connection issue.';
      setServerError(errMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickLogin = (email: string) => {
    setValue('email', email);
    setValue('password', 'password123');
  };

  return (
    <div className="max-w-md mx-auto my-12 bg-white border border-slate-200 rounded-2xl shadow-sm p-8">
      <div className="text-center mb-8">
        <h1 className="text-2xl font-bold text-slate-900">Sign In to SeatFlow</h1>
        <p className="text-sm text-slate-500 mt-1">Access your bookings or manage events</p>
      </div>

      {serverError && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">
          {serverError}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1">Email Address</label>
          <input
            type="email"
            {...register('email')}
            placeholder="name@example.com"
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
          {isSubmitting ? 'Signing In...' : 'Sign In'}
        </button>
      </form>

      <p className="text-center text-sm text-slate-600 mt-6">
        Don't have an account?{' '}
        <Link to="/register" className="text-brand-500 hover:text-brand-600 font-semibold">
          Create Account
        </Link>
      </p>

      {/* Quick Demo Login Credentials Section */}
      <div className="border-t border-slate-100 mt-8 pt-6">
        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">
          Quick Demo Accounts (Autofill)
        </h3>
        <div className="grid grid-cols-1 gap-2.5">
          <button
            onClick={() => handleQuickLogin('customer@seatflow.com')}
            className="w-full flex items-center justify-between p-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-left text-xs transition-colors"
          >
            <div className="flex items-center gap-2">
              <UserIcon size={14} className="text-blue-500" />
              <div>
                <p className="font-semibold text-slate-800">John Doe (Customer)</p>
                <p className="text-[10px] text-slate-500">customer@seatflow.com</p>
              </div>
            </div>
            <span className="text-[10px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-bold">
              Autofill
            </span>
          </button>

          <button
            onClick={() => handleQuickLogin('organiser@seatflow.com')}
            className="w-full flex items-center justify-between p-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-left text-xs transition-colors"
          >
            <div className="flex items-center gap-2">
              <Briefcase size={14} className="text-emerald-500" />
              <div>
                <p className="font-semibold text-slate-800">Event Organiser (Organiser)</p>
                <p className="text-[10px] text-slate-500">organiser@seatflow.com</p>
              </div>
            </div>
            <span className="text-[10px] bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded font-bold">
              Autofill
            </span>
          </button>

          <button
            onClick={() => handleQuickLogin('admin@seatflow.com')}
            className="w-full flex items-center justify-between p-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-left text-xs transition-colors"
          >
            <div className="flex items-center gap-2">
              <Shield size={14} className="text-purple-500" />
              <div>
                <p className="font-semibold text-slate-800">System Admin (Admin)</p>
                <p className="text-[10px] text-slate-500">admin@seatflow.com</p>
              </div>
            </div>
            <span className="text-[10px] bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded font-bold">
              Autofill
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
