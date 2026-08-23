import express from 'express';
import cors from 'cors';
import { errorHandler } from './middleware/errorHandler';
import authRoutes from './routes/auth.routes';
import venueRoutes from './routes/venue.routes';
import eventRoutes from './routes/event.routes';
import bookingRoutes from './routes/booking.routes';
import waitlistRoutes from './routes/waitlist.routes';
import organizerRoutes from './routes/organizer.routes';

const app = express();

// Standard middlewares
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true,
}));

app.use(express.json());

// API Endpoints
app.use('/api/auth', authRoutes);
app.use('/api/venues', venueRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/waitlist', waitlistRoutes);
app.use('/api/organizer', organizerRoutes);

// Health Check
app.get('/health', (_req, res) => {
  res.status(200).json({ success: true, message: 'SeatFlow API is online and healthy.' });
});

// Error handling middleware
app.use(errorHandler);

export default app;
