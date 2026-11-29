import type { ChangePasswordInput, LoginInput, RegisterInput, User } from '@game-journal/contracts';
import { createContext, useContext } from 'react';

export type SessionState =
  | { status: 'restoring' }
  | { status: 'signedIn'; user: User }
  /** `expired`: the session ended on its own, not because the player signed out. */
  | { status: 'signedOut'; reason?: 'expired' };

export interface SessionControl {
  session: SessionState;
  /** Each one rejects with the service's error, so the form can say what went wrong. */
  login(input: LoginInput): Promise<void>;
  register(input: RegisterInput): Promise<void>;
  logout(): Promise<void>;
  logoutAll(): Promise<void>;
  changePassword(input: ChangePasswordInput): Promise<void>;
}

export const SessionContext = createContext<SessionControl | null>(null);

/** Who is signed in and how to sign in or out. Only inside `SessionProvider`. */
export function useSession(): SessionControl {
  const control = useContext(SessionContext);
  if (!control) throw new Error('useSession must be used inside SessionProvider');
  return control;
}
