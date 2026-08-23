import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './hooks/useAuth';
import Layout from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { EventListPage } from './pages/EventListPage';
import { EventSeatsPage } from './pages/EventSeatsPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { BookingHistoryPage } from './pages/BookingHistoryPage';
import { WaitlistPage } from './pages/WaitlistPage';
import { OrganizerDashboardPage } from './pages/OrganizerDashboardPage';
import { OrganizerCreateEventPage } from './pages/OrganizerCreateEventPage';
import { AdminVenuesPage } from './pages/AdminVenuesPage';

// Private Route Guard
const PrivateRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="w-8 h-8 border-4 border-brand-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return isAuthenticated ? <>{children}</> : <Navigate to="/login" replace />;
};

// Role-Based Route Guard
const RoleRoute: React.FC<{ children: React.ReactNode; roles: ('CUSTOMER' | 'ORGANISER' | 'ADMIN')[] }> = ({
  children,
  roles,
}) => {
  const { user, isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="w-8 h-8 border-4 border-brand-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  if (!roles.includes(user.role)) {
    // Redirect to default dashboard based on their actual role
    if (user.role === 'ADMIN') return <Navigate to="/admin" replace />;
    if (user.role === 'ORGANISER') return <Navigate to="/organizer" replace />;
    return <Navigate to="/events" replace />;
  }

  return <>{children}</>;
};

const App: React.FC = () => {
  return (
    <AuthProvider>
      <Layout>
        <Routes>
          {/* Public Routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/events" element={<EventListPage />} />
          <Route path="/" element={<Navigate to="/events" replace />} />

          {/* Customer Protected Routes */}
          <Route
            path="/events/:id/seats"
            element={
              <PrivateRoute>
                <RoleRoute roles={['CUSTOMER']}>
                  <EventSeatsPage />
                </RoleRoute>
              </PrivateRoute>
            }
          />
          <Route
            path="/checkout"
            element={
              <PrivateRoute>
                <RoleRoute roles={['CUSTOMER']}>
                  <CheckoutPage />
                </RoleRoute>
              </PrivateRoute>
            }
          />
          <Route
            path="/bookings"
            element={
              <PrivateRoute>
                <RoleRoute roles={['CUSTOMER']}>
                  <BookingHistoryPage />
                </RoleRoute>
              </PrivateRoute>
            }
          />
          <Route
            path="/waitlist"
            element={
              <PrivateRoute>
                <RoleRoute roles={['CUSTOMER']}>
                  <WaitlistPage />
                </RoleRoute>
              </PrivateRoute>
            }
          />

          {/* Organizer Protected Routes */}
          <Route
            path="/organizer"
            element={
              <PrivateRoute>
                <RoleRoute roles={['ORGANISER']}>
                  <OrganizerDashboardPage />
                </RoleRoute>
              </PrivateRoute>
            }
          />
          <Route
            path="/organizer/events/new"
            element={
              <PrivateRoute>
                <RoleRoute roles={['ORGANISER']}>
                  <OrganizerCreateEventPage />
                </RoleRoute>
              </PrivateRoute>
            }
          />

          {/* Admin Protected Routes */}
          <Route
            path="/admin"
            element={
              <PrivateRoute>
                <RoleRoute roles={['ADMIN']}>
                  <AdminVenuesPage />
                </RoleRoute>
              </PrivateRoute>
            }
          />
          <Route
            path="/admin/venues/new"
            element={
              <PrivateRoute>
                <RoleRoute roles={['ADMIN']}>
                  <AdminVenuesPage />
                </RoleRoute>
              </PrivateRoute>
            }
          />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/events" replace />} />
        </Routes>
      </Layout>
    </AuthProvider>
  );
};

export default App;
export { PrivateRoute, RoleRoute };
