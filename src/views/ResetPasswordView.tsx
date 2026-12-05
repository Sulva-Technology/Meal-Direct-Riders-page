import { useState, type FormEvent } from 'react';
import { AuthInput, AuthLayout, AuthSubmitButton } from '../components/auth';
import { ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { MIN_PASSWORD_LENGTH } from '../lib/authValidation';
import { cancelPasswordRecovery } from '../lib/endpoints';

export function ResetPasswordView() {
  const { completePasswordRecovery } = useAuth();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [expired, setExpired] = useState(false);

  const passwordError = password.length < MIN_PASSWORD_LENGTH
    ? `Use at least ${MIN_PASSWORD_LENGTH} characters.`
    : undefined;
  const confirmationError = !confirmation
    ? 'Confirm your new password.'
    : confirmation !== password ? 'Passwords do not match.' : undefined;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || expired) return;
    setSubmitted(true);
    setError('');
    if (passwordError || confirmationError) return;

    setPending(true);
    try {
      await completePasswordRecovery(password);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update your password. Try again.');
      if (err instanceof ApiError && err.status === 401) {
        setExpired(true);
        setPassword('');
        setConfirmation('');
        setSubmitted(false);
      }
    } finally {
      setPending(false);
    }
  }

  async function leave() {
    if (pending) return;
    setPending(true);
    try {
      await cancelPasswordRecovery();
      window.location.replace('/');
    } catch {
      setError('Could not return to sign-in. Try again.');
      setPending(false);
    }
  }

  return (
    <AuthLayout subtitle="Rider account" footer={
      <button type="button" disabled={pending} onClick={() => void leave()}
        className="font-semibold text-primary-700 hover:underline disabled:opacity-60">
        Back to sign-in
      </button>
    }>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <h2 className="text-xl font-display font-bold text-slate-900">Set a new password</h2>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        {!expired && (
          <>
            <AuthInput id="new-password" label="New password" value={password} onChange={setPassword}
              autoComplete="new-password" showPasswordToggle disabled={pending}
              error={submitted ? passwordError : undefined} />
            <AuthInput id="confirm-new-password" label="Confirm new password" value={confirmation} onChange={setConfirmation}
              autoComplete="new-password" showPasswordToggle disabled={pending}
              error={submitted ? confirmationError : undefined} />
            <AuthSubmitButton loading={pending} loadingLabel="Updating password…">Update password</AuthSubmitButton>
          </>
        )}
      </form>
    </AuthLayout>
  );
}
