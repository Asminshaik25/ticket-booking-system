import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { LogOut, Ticket, Calendar, BarChart2, ShieldAlert, Clock } from 'lucide-react';

const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout, isAuthenticated } = useAuth();

  return (
    <div className="flex flex-col min-h-screen bg-slate-50">
      {/* Navigation Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            {/* Logo */}
            <div className="flex items-center gap-2">
              <Link to="/" className="flex items-center gap-2">
                <span className="text-2xl">🎟️</span>
                <span className="font-bold text-xl text-slate-900 tracking-tight">
                  Seat<span className="text-brand-500">Flow</span>
                </span>
              </Link>
            </div>

            {/* Navigation links based on authentication state and role */}
            <nav className="hidden md:flex space-x-6">
              {isAuthenticated && user?.role === 'CUSTOMER' && (
                <>
                  <Link to="/events" className="text-slate-600 hover:text-slate-900 flex items-center gap-1.5 font-medium text-sm">
                    <Calendar size={16} /> Events
                  </Link>
                  <Link to="/bookings" className="text-slate-600 hover:text-slate-900 flex items-center gap-1.5 font-medium text-sm">
                    <Ticket size={16} /> My Bookings
                  </Link>
                  <Link to="/waitlist" className="text-slate-600 hover:text-slate-900 flex items-center gap-1.5 font-medium text-sm">
                    <Clock size={16} /> Waitlist
                  </Link>
                </>
              )}
              {isAuthenticated && user?.role === 'ORGANISER' && (
                <>
                  <Link to="/organizer" className="text-slate-600 hover:text-slate-900 flex items-center gap-1.5 font-medium text-sm">
                    <BarChart2 size={16} /> Organizer Panel
                  </Link>
                  <Link to="/organizer/events/new" className="text-slate-600 hover:text-slate-900 font-medium text-sm">
                    Create Event
                  </Link>
                </>
              )}
              {isAuthenticated && user?.role === 'ADMIN' && (
                <>
                  <Link to="/admin" className="text-slate-600 hover:text-slate-900 flex items-center gap-1.5 font-medium text-sm">
                    <ShieldAlert size={16} /> Admin Panel
                  </Link>
                  <Link to="/admin/venues/new" className="text-slate-600 hover:text-slate-900 font-medium text-sm">
                    Create Venue
                  </Link>
                </>
              )}
            </nav>

            {/* User Session status */}
            <div className="flex items-center gap-4">
              {isAuthenticated ? (
                <div className="flex items-center gap-3">
                  <div className="text-right hidden sm:block">
                    <p className="text-sm font-semibold text-slate-800">{user?.name}</p>
                    <p className="text-xs text-slate-500 capitalize">{user?.role.toLowerCase()}</p>
                  </div>
                  <button
                    onClick={logout}
                    className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
                    title="Sign Out"
                  >
                    <LogOut size={20} />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Link
                    to="/login"
                    className="px-3.5 py-2 text-sm font-semibold text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    Log In
                  </Link>
                  <Link
                    to="/register"
                    className="px-3.5 py-2 text-sm font-semibold text-white bg-brand-500 hover:bg-brand-600 rounded-lg shadow-sm transition-colors"
                  >
                    Register
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {children}
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 py-6 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center text-slate-500 text-sm">
          <p>© {new Date().getFullYear()} SeatFlow. Reliable ticket booking for high-demand events.</p>
        </div>
      </footer>
    </div>
  );
};

export default Layout;
