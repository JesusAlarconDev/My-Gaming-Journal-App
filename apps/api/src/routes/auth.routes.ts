import {
  changePasswordInputSchema,
  loginInputSchema,
  registerInputSchema,
} from '@game-journal/contracts';
import { Router } from 'express';
import { authController } from '../controllers/auth.controller';
import { authenticate } from '../middlewares/authenticate';
import type { RateLimits } from '../middlewares/rateLimits';
import { sameOrigin } from '../middlewares/sameOrigin';
import { validateBody } from '../middlewares/validate';
import type { AuthService } from '../services/auth.service';

/** `/api/v1/auth`. Only `logout-all` and `password` need an access token. */
export function authRoutes(auth: AuthService, limits: RateLimits): Router {
  const router = Router();
  const controller = authController(auth);
  const signedIn = authenticate(auth);

  // Tokens must never be kept by a cache.
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.post(
    '/register',
    limits.register,
    sameOrigin,
    validateBody(registerInputSchema),
    controller.register,
  );
  router.post(
    '/login',
    ...limits.login,
    sameOrigin,
    validateBody(loginInputSchema),
    controller.login,
  );
  router.post('/refresh', limits.refresh, sameOrigin, controller.refresh);
  router.post('/logout', sameOrigin, controller.logout);
  router.post('/logout-all', signedIn, sameOrigin, controller.logoutAll);
  router.post(
    '/password',
    signedIn,
    limits.password,
    sameOrigin,
    validateBody(changePasswordInputSchema),
    controller.changePassword,
  );
  return router;
}
