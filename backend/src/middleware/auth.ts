import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AuthenticationError, AuthorizationError } from '../utils/errors';

// Extend Express Request interface to include req.user
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        role: 'CUSTOMER' | 'ORGANISER' | 'ADMIN';
      };
    }
  }
}

const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-jwt-key-seatflow-2026-development';

export const authenticate = (req: Request, _res: Response, next: NextFunction): void => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new AuthenticationError('Authentication token missing or invalid format.'));
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as {
      id: string;
      email: string;
      role: 'CUSTOMER' | 'ORGANISER' | 'ADMIN';
    };

    req.user = decoded;
    next();
  } catch (error) {
    next(new AuthenticationError('Invalid or expired authentication token.'));
  }
};

export const requireRole = (allowedRoles: ('CUSTOMER' | 'ORGANISER' | 'ADMIN')[]) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new AuthenticationError());
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(new AuthorizationError('You do not have permission to access this resource.'));
    }

    next();
  };
};
