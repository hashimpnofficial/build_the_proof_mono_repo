-- Self-service account deactivation (reversible by signing in again).
ALTER TYPE "UserStatus" ADD VALUE IF NOT EXISTS 'DEACTIVATED';
