import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ApiError, getSession, refreshSession, setUnauthorizedHandler } from './api';
import {
  getMeSession,
  getRiderProfile,
  riderLogin,
  riderSignup,
  type RiderSignupPayload,
  logout as apiLogout,
  setRiderAvailability,
  onboardRider as apiOnboardRider,
  getPasswordRecovery,
  updateRecoveredPassword,
} from './endpoints';
import { disablePushNotifications } from './pushNotifications';
import type { ProfileRecord, RiderProfile, OnboardRiderBody } from '../types/api';

/** A 404 / NOT_FOUND from /rider/profile means the rider is authenticated but
 *  hasn't created a profile yet — they need onboarding, not a logout. */
function isMissingProfile(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 404 || err.code === 'NOT_FOUND');
}

function canUseSessionProfileFallback(err: unknown): boolean {
  return (
    err instanceof ApiError &&
    (err.status === 403 || err.status === 404 || err.code === 'FORBIDDEN' || err.code === 'NOT_FOUND')
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function getRiderProfileFromSession() {
  const session = await getMeSession();
  return {
    profile: session.riderProfiles[0] ?? null,
    hasRiderRole: session.roles.includes('rider'),
    accountProfile: session.profile ?? null,
  };
}

interface AuthContextValue {
  profile: RiderProfile | null;
  onboardingProfile: ProfileRecord | null;
  status: 'loading' | 'authenticated' | 'onboarding' | 'permission_denied' | 'unauthenticated' | 'password_recovery';
  // One-shot message from the email-confirmation callback (success or error), shown on the login screen.
  authNotice: { message: string; type: 'success' | 'error' } | null;
  clearAuthNotice: () => void;
  login: (email: string, password: string) => Promise<void>;
  signup: (payload: RiderSignupPayload) => Promise<{ needsVerification: boolean; message?: string }>;
  completeOnboarding: (body: OnboardRiderBody) => Promise<void>;
  completePasswordRecovery: (password: string) => Promise<void>;
  logout: () => Promise<void>;
  setProfile: (p: RiderProfile) => void;
  toggleAvailability: (available: boolean) => Promise<RiderProfile>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const PASSWORD_RECOVERY_PATH = '/reset-password';
const EXPIRED_RECOVERY_MESSAGE = 'This password reset link is invalid or has expired. Request a new one from sign-in.';

// Supabase redirects email confirmation / password reset back to /auth/callback with
// the session in the URL hash (#access_token=...&refresh_token=...&type=signup), or an
// #error_description=... on failure. Consume it once: hand the tokens to the BFF (which
// moves them into httpOnly cookies), then scrub the hash + path so the token never
// lingers in the address bar and a refresh can't replay it.
async function consumeAuthCallback(): Promise<{ error?: string; authed?: boolean; recovery?: boolean }> {
  const onCallback = window.location.pathname.startsWith('/auth/callback');
  const rawHash = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
  const params = new URLSearchParams(rawHash);
  const accessToken = params.get('access_token') ?? undefined;
  const refreshToken = params.get('refresh_token') ?? undefined;
  const expiresIn = Number(params.get('expires_in')) || undefined;
  const error = params.get('error_description') ?? params.get('error') ?? undefined;
  const recovery = params.get('type') === 'recovery';

  if (!onCallback && !accessToken && !error) return {};

  window.history.replaceState(null, '', '/');

  if (error) return { error };
  if (accessToken && (recovery || refreshToken)) {
    try {
      const res = await fetch('/api/auth/callback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(recovery
          ? { type: 'recovery', accessToken, expiresIn }
          : { accessToken, refreshToken, expiresIn }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && recovery && json?.data?.recovery) {
        window.history.replaceState(null, '', PASSWORD_RECOVERY_PATH);
        return { recovery: true };
      }
      if (res.ok && json?.data?.authed) return { authed: true };
    } catch {
      // Fall through to the appropriate email-link error.
    }
    return { error: recovery
      ? 'Could not open the password reset link. Reopen it from your email to try again.'
      : 'We could not complete sign-in from this link. Please sign in again.' };
  }
  if (recovery) return { error: EXPIRED_RECOVERY_MESSAGE };
  return {};
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<RiderProfile | null>(null);
  const [onboardingProfile, setOnboardingProfile] = useState<ProfileRecord | null>(null);
  const [status, setStatus] = useState<AuthContextValue['status']>('loading');
  const [authNotice, setAuthNotice] = useState<AuthContextValue['authNotice']>(null);
  const bootstrapStarted = useRef(false);
  const clearAuthNotice = useCallback(() => setAuthNotice(null), []);

  const finishLogout = useCallback((notice?: AuthContextValue['authNotice']) => {
    // Clear the httpOnly cookies via the BFF (fire-and-forget); local state below
    // is what drives the UI back to the login screen.
    void fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
    setProfile(null);
    setOnboardingProfile(null);
    if (notice) setAuthNotice(notice);
    setStatus('unauthenticated');
  }, []);

  // Load the rider profile and settle into the right state: authenticated when it
  // exists, onboarding when the rider hasn't created one yet, logged-out otherwise.
  const loadProfileOrOnboard = useCallback(async (): Promise<void> => {
    try {
      const p = await getRiderProfile();
      setProfile(p);
      setStatus('authenticated');
    } catch (err) {
      if (canUseSessionProfileFallback(err)) {
        const session = await getRiderProfileFromSession();
        if (session.profile) {
          setProfile(session.profile);
          setStatus('authenticated');
          return;
        }
        if (!session.hasRiderRole) {
          void fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
          setProfile(null);
          setStatus('permission_denied');
          return;
        }
        setOnboardingProfile(session.accountProfile);
      }
      if (isMissingProfile(err)) {
        setStatus('onboarding');
      } else {
        finishLogout();
      }
    }
  }, [finishLogout]);

  // When refresh fails anywhere, drop to login.
  useEffect(() => {
    setUnauthorizedHandler(() => finishLogout({ message: 'Session expired. Sign in again to continue.', type: 'error' }));
  }, [finishLogout]);

  // Bootstrap an existing session.
  useEffect(() => {
    if (bootstrapStarted.current) return;
    bootstrapStarted.current = true;
    void (async () => {
      const { error, authed: fromCallback, recovery } = await consumeAuthCallback();
      if (recovery) {
        setStatus('password_recovery');
        return;
      }
      if (window.location.pathname === PASSWORD_RECOVERY_PATH) {
        try {
          await getPasswordRecovery();
          setStatus('password_recovery');
        } catch (err) {
          if (err instanceof ApiError && err.status === 401) {
            window.history.replaceState(null, '', '/');
            setAuthNotice({ message: EXPIRED_RECOVERY_MESSAGE, type: 'error' });
            setStatus('unauthenticated');
          } else {
            setStatus('password_recovery');
          }
        }
        return;
      }
      if (error) {
        setAuthNotice({ message: error, type: 'error' });
      }
      // The httpOnly session cookie is the source of truth; ask the BFF whether
      // one exists (the callback above may have just set it).
      const authed = fromCallback || (await getSession()).authed;
      if (authed) {
        await loadProfileOrOnboard();
      } else {
        setStatus('unauthenticated');
      }
    })().catch(() => {
      setAuthNotice({ message: 'Could not load your account. Sign in again to retry.', type: 'error' });
      setStatus('unauthenticated');
    });
  }, [loadProfileOrOnboard]);

  const completePasswordRecovery = useCallback(async (password: string) => {
    await updateRecoveredPassword(password);
    window.history.replaceState(null, '', '/');
    setProfile(null);
    setAuthNotice({ message: 'Password updated. Sign in with your new password.', type: 'success' });
    setStatus('unauthenticated');
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const result = await riderLogin(email, password);
      if (!result.authed) {
        throw new ApiError(401, 'NOT_CONFIRMED', 'Your account is not confirmed yet. Check your email for the link.');
      }
      await loadProfileOrOnboard();
    },
    [loadProfileOrOnboard],
  );

  const signup = useCallback(
    async (payload: RiderSignupPayload) => {
      const result = await riderSignup(payload);
      // Some backends auto-confirm and return a session; others require email verification.
      if (result.authed) {
        await loadProfileOrOnboard();
        return { needsVerification: false, message: result.message };
      }
      return { needsVerification: true, message: result.message };
    },
    [loadProfileOrOnboard],
  );

  const completeOnboarding = useCallback(
    async (body: OnboardRiderBody) => {
      const { rider, tokenRefreshRequired } = await apiOnboardRider(body);
      // The fresh rider_id claim isn't in the current access token yet; refresh so the
      // follow-up reads see it (the backend flags this via tokenRefreshRequired). Even then,
      // /rider/profile can be stricter for a just-created pending rider, so fall back to /me,
      // which includes riderProfiles for the session.
      if (tokenRefreshRequired) await refreshSession();
      for (let attempt = 0; attempt < 4; attempt += 1) {
        try {
          const p = await getRiderProfile();
          setProfile(p);
          setStatus('authenticated');
          return;
        } catch (err) {
          if (!canUseSessionProfileFallback(err)) throw err;
          await sleep(400 * (attempt + 1));
          const retrySession = await getRiderProfileFromSession();
          if (retrySession.profile) {
            setProfile(retrySession.profile);
            setStatus('authenticated');
            return;
          }
        }
      }
      setProfile(rider);
      setStatus('authenticated');
    },
    [],
  );

  const logout = useCallback(async () => {
    // Delete the device token while the access token is still valid, before we clear it.
    await disablePushNotifications().catch(() => {});
    try {
      await apiLogout();
    } catch {
      /* ignore network errors on logout */
    }
    finishLogout();
  }, [finishLogout]);

  const toggleAvailability = useCallback(async (available: boolean) => {
    if (!profile) throw new ApiError(0, 'NO_PROFILE', 'Rider profile is not loaded.');

    const previousProfile = profile;
    setProfile({ ...profile, available });

    try {
      // The backend response carries the persisted `available` — trust it as-is.
      const updated = await setRiderAvailability(available);
      setProfile(updated);
      return updated;
    } catch (err) {
      setProfile(previousProfile);
      throw err;
    }
  }, [profile]);

  const value = useMemo<AuthContextValue>(
    () => ({
      profile,
      onboardingProfile,
      status,
      authNotice,
      clearAuthNotice,
      login,
      signup,
      completeOnboarding,
      completePasswordRecovery,
      logout,
      setProfile,
      toggleAvailability,
    }),
    [profile, onboardingProfile, status, authNotice, clearAuthNotice, login, signup, completeOnboarding, completePasswordRecovery, logout, toggleAvailability],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
