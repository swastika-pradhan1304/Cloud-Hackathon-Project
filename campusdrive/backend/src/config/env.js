import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export function getEnvConfig() {
  return {
    port: Number(process.env.PORT) || 5000,
    nodeEnv: process.env.NODE_ENV || 'development',
    jwtSecret: process.env.JWT_SECRET || '',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
    supabaseUrl: process.env.SUPABASE_URL || '',
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
    supabaseStorageBucket: process.env.SUPABASE_STORAGE_BUCKET || 'campusdrive-files',
    frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  };
}

export function validateRequiredEnv() {
  const env = getEnvConfig();
  const missing = [];

  if (!env.jwtSecret || env.jwtSecret.includes('replace_with_')) {
    missing.push('JWT_SECRET');
  }
  if (!env.supabaseUrl || env.supabaseUrl.includes('your-project-id')) {
    missing.push('SUPABASE_URL');
  }
  if (
    !env.supabaseServiceRoleKey ||
    env.supabaseServiceRoleKey.includes('your-supabase-service-role-key')
  ) {
    missing.push('SUPABASE_SERVICE_ROLE_KEY');
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}. Check backend/.env.`
    );
  }
}
