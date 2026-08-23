import http from 'http';
import dotenv from 'dotenv';
// Load environment variables before any other imports
dotenv.config();

import app from './app';
import { SocketService } from './socket/socket.service';
import { ExpiryWorker } from './workers/expiry.worker';
import { prisma } from './config/db';

let portValue = process.env.PORT || '5000';
portValue = portValue.replace(/['"]/g, '');
let PORT = parseInt(portValue, 10);
if (isNaN(PORT)) {
  PORT = 5000;
}

const server = http.createServer(app);

// Initialize real-time Socket.IO server
SocketService.initialize(server);

// Start background task scheduler for expired holds/offers
ExpiryWorker.start();

async function startServer() {
  try {
    // Verify database connection
    await prisma.$connect();
    console.log('[Database]: Connected successfully to PostgreSQL.');

    server.listen(PORT, () => {
      console.log(`[Server]: SeatFlow API Server is running on port ${PORT}`);
    });
  } catch (error) {
    console.error('[Server]: Failed to start the server:', error);
    process.exit(1);
  }
}

// Graceful shutdown handling
const gracefulShutdown = async () => {
  console.log('\n[Server]: Shutdown signal received. Closing resources...');
  ExpiryWorker.stop();
  server.close(async () => {
    console.log('[Server]: HTTP server closed.');
    await prisma.$disconnect();
    console.log('[Database]: Disconnected from PostgreSQL.');
    process.exit(0);
  });
};

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

startServer();
