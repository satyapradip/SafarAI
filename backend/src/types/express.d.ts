import type { TokenPayload } from '@safarai/types';

// Adds the authenticated user, set by `authenticate` (middleware/auth.middleware.ts), to Express's
// Request. Global augmentation of the Express namespace is the @types/express extension point.
declare global {
  namespace Express {
    interface Request {
      user?: TokenPayload;
    }
  }
}

export {};
