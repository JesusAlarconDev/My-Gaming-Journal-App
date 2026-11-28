declare global {
  namespace Express {
    interface Request {
      /** The player the request acts for, set by the `currentUser` middleware. */
      userId: string;
    }
  }
}

export {};
