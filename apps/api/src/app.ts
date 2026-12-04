import express, { type Express } from 'express';
import helmet from 'helmet';
import { errorHandler } from './middlewares/errorHandler';
import { notFound } from './middlewares/notFound';
import { createRateLimits, type RateLimitSettings } from './middlewares/rateLimits';
import { apiRoutes } from './routes';
import { createAuthService } from './services/auth.service';
import type { CaptureStorage } from './services/captures/storage';
import type { GameCatalogProvider } from './services/catalog/provider';
import { createTokens } from './services/tokens';

export interface AppOptions {
  /** Signs the access tokens (`JWT_SECRET`). */
  jwtSecret: string;
  /** How many attempts the authentication routes allow; tests raise them. */
  rateLimits?: RateLimitSettings;
  /** Where games are searched (ADR-005); tests use a fake one, never the network. */
  catalog: GameCatalogProvider;
  /** Where screenshots are kept (ADR-006); tests use a fake one. */
  captures: CaptureStorage;
}

/**
 * Builds the app without connecting or listening, so tests can use it as it is. There is no CORS:
 * the web reaches the API through its own origin (the Vite proxy), and browsers block every other
 * origin. `trust proxy` stays off, so the address the attempt limits count cannot be faked.
 */
export function createApp({ jwtSecret, rateLimits, catalog, captures }: AppOptions): Express {
  const app = express();
  const auth = createAuthService(createTokens(jwtSecret));
  app.use(helmet());
  app.use(express.json({ limit: '100kb' }));
  app.use('/api/v1', apiRoutes(auth, createRateLimits(rateLimits), catalog, captures));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
