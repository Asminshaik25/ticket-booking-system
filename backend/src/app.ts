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
const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:3000',
  // Allow all Vercel deployment URLs (production + preview)
  /https:\/\/ticket-booking-system-frontend.*\.vercel\.app$/,
  // Explicit production URL from env
  process.env.FRONTEND_URL,
].filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (mobile apps, curl, Postman)
    if (!origin) return callback(null, true);
    const isAllowed = allowedOrigins.some((allowed) =>
      typeof allowed === 'string' ? allowed === origin : (allowed as RegExp).test(origin)
    );
    if (isAllowed) {
      callback(null, true);
    } else {
      callback(new Error(`CORS: Origin ${origin} not allowed`));
    }
  },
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
