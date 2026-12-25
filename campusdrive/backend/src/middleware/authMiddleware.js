import jwt from 'jsonwebtoken';
import { getEnvConfig } from '../config/env.js';
import { AppError } from './errorHandler.js';

export function createAuthMiddleware(database) {
  return async function requireAuth(req, _res, next) {
    try {
      const authHeader = req.headers.authorization || '';
      if (!authHeader.startsWith('Bearer ')) {
        throw new AppError(401, 'Authentication required. Please log in.');
      }

      const token = authHeader.slice(7).trim();
      if (!token) {
        throw new AppError(401, 'Authentication token is missing.');
      }

      const { jwtSecret } = getEnvConfig();
      let payload;
      try {
        payload = jwt.verify(token, jwtSecret);
      } catch {
        throw new AppError(401, 'Invalid or expired authentication token.');
      }

      const user = await database.findUserById(payload.userId);
      if (!user) {
        throw new AppError(401, 'User account no longer exists.');
      }

      req.user = user;
      next();
    } catch (err) {
      next(err);
    }
  };
}
