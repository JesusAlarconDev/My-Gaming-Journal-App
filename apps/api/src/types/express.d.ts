declare global {
  namespace Express {
    interface Request {
      /** The player the request acts for, set by the `authenticate` middleware. */
      userId: string;
      /** The session of its access token, set by the `authenticate` middleware. */
      sessionId: string;
    }
  }
}

export {};
