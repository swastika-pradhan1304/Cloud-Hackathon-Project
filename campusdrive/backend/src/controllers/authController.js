import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getEnvConfig } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import { isValidEmail } from '../utils/validators.js';

function signToken(user) {
  const { jwtSecret, jwtExpiresIn } = getEnvConfig();
  return jwt.sign({ userId: user.id, email: user.email }, jwtSecret, {
    expiresIn: jwtExpiresIn,
  });
}

export function createAuthController(database) {
  return {
    async signup(req, res, next) {
      try {
        const name = String(req.body?.name || '').trim();
        const email = String(req.body?.email || '').trim().toLowerCase();
        const password = String(req.body?.password || '');

        if (name.length < 2) {
          throw new AppError(400, 'Full name must be at least 2 characters.');
        }
        if (!isValidEmail(email)) {
          throw new AppError(400, 'Please enter a valid email address.');
        }
        if (password.length < 6) {
          throw new AppError(400, 'Password must be at least 6 characters.');
        }

        const existingUser = await database.findUserByEmail(email);
        if (existingUser) {
          throw new AppError(409, 'An account with this email already exists.');
        }

        const passwordHash = await bcrypt.hash(password, 10);
        const user = await database.createUser({ name, email, passwordHash });
        const token = signToken(user);

        res.status(201).json({
          success: true,
          token,
          user,
          tenants: [],
        });
      } catch (err) {
        next(err);
      }
    },

    async login(req, res, next) {
      try {
        const email = String(req.body?.email || '').trim().toLowerCase();
        const password = String(req.body?.password || '');

        if (!isValidEmail(email) || !password) {
          throw new AppError(400, 'Email and password are required.');
        }

        const userWithHash = await database.findUserByEmail(email);
        if (!userWithHash) {
          throw new AppError(401, 'Invalid email or password.');
        }

        const isMatch = await bcrypt.compare(password, userWithHash.password_hash);
        if (!isMatch) {
          throw new AppError(401, 'Invalid email or password.');
        }

        const user = {
          id: userWithHash.id,
          name: userWithHash.name,
          email: userWithHash.email,
          created_at: userWithHash.created_at,
        };

        const tenants = await database.listUserTenants(user.id);
        const token = signToken(user);

        res.json({
          success: true,
          token,
          user,
          tenants,
        });
      } catch (err) {
        next(err);
      }
    },

    async me(req, res, next) {
      try {
        const tenants = await database.listUserTenants(req.user.id);
        res.json({
          success: true,
          user: req.user,
          tenants,
        });
      } catch (err) {
        next(err);
      }
    },
  };
}
