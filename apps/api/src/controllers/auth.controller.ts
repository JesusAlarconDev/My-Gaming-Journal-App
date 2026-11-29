import type {
  AuthResponse,
  ChangePasswordInput,
  LoginInput,
  RegisterInput,
} from '@game-journal/contracts';
import type { RequestHandler, Response } from 'express';
import { ApiError } from '../errors/ApiError';
import type { AuthService, Renewal } from '../services/auth.service';
import { clearRefreshCookie, readRefreshCookie, setRefreshCookie } from './cookies';

/** The refresh token goes in its cookie; the body only carries the access token and the player. */
function answer(res: Response, { accessToken, refreshToken, user }: Renewal, status = 200): void {
  if (refreshToken) setRefreshCookie(res, refreshToken);
  const body: AuthResponse = { accessToken, user };
  res.status(status).json(body);
}

export function authController(auth: AuthService) {
  const register: RequestHandler = async (req, res) => {
    answer(res, await auth.register(req.body as RegisterInput), 201);
  };

  const login: RequestHandler = async (req, res) => {
    answer(res, await auth.login(req.body as LoginInput));
  };

  const refresh: RequestHandler = async (req, res) => {
    const token = readRefreshCookie(req);
    try {
      if (!token) throw new ApiError('unauthorized', 'Sign in to continue');
      answer(res, await auth.refresh(token));
    } catch (error) {
      // A cookie that no longer opens anything is of no use to the browser.
      clearRefreshCookie(res);
      throw error;
    }
  };

  const logout: RequestHandler = async (req, res) => {
    await auth.logout(readRefreshCookie(req));
    clearRefreshCookie(res);
    res.status(204).end();
  };

  const logoutAll: RequestHandler = async (req, res) => {
    await auth.logoutAll(req.userId);
    clearRefreshCookie(res);
    res.status(204).end();
  };

  const changePassword: RequestHandler = async (req, res) => {
    answer(res, await auth.changePassword(req.userId, req.body as ChangePasswordInput));
  };

  return { register, login, refresh, logout, logoutAll, changePassword };
}
