import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Lock, Mail } from 'lucide-react';
import { AuthInput, AuthLayout, AuthSubmitButton } from '../components/auth';
import { ToastType } from '../components/Toast';
import { useAuth } from '../lib/auth';
import { requestPasswordReset } from '../lib/endpoints';
import {
  hasFormErrors,
  isValidEmail,
  validateLoginForm,
  type LoginErrors,
  type LoginField,
  type LoginFormValues,
} from '../lib/authValidation';

interface LoginViewProps {
  showNotification: (title: string, message: string, type?: ToastType) => void;
  onNavigateToCreateAccount?: () => void;
}

export function LoginView({ showNotification, onNavigateToCreateAccount }: LoginViewProps) {
  const { authNotice, clearAuthNotice, login } = useAuth();

  const [values, setValues] = useState<LoginFormValues>({
    email: '',
    password: '',
  });
  const [errors, setErrors] = useState<LoginErrors>({});
  const [touched, setTouched] = useState<Partial<Record<LoginField, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loginSuccess, setLoginSuccess] = useState(false);

  // Surface any one-shot auth notice when landing on login.
  useEffect(() => {
    if (!authNotice) return;
    showNotification(
      authNotice.type === 'error' ? 'Notice' : 'Confirmed',
      authNotice.message,
      authNotice.type,
    );
    clearAuthNotice();
  }, [authNotice, clearAuthNotice, showNotification]);

  const updateField = (field: LoginField, value: string) => {
    const nextValues = { ...values, [field]: value };
    setValues(nextValues);
    if (loginSuccess) setLoginSuccess(false);

    if (submitted || touched[field]) {
      const nextErrors = validateLoginForm(nextValues);
      setErrors((prev) => ({ ...prev, [field]: nextErrors[field] }));
    }
  };

  const handleBlur = (field: LoginField) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const nextErrors = validateLoginForm(values);
    setErrors((prev) => ({ ...prev, [field]: nextErrors[field] }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setSubmitted(true);
    const nextErrors = validateLoginForm(values);
    setErrors(nextErrors);

    if (hasFormErrors(nextErrors)) {
      showNotification('Invalid Input', 'Please check your email address and password.', 'error');
      return;
    }

    setSubmitting(true);
    setLoginSuccess(false);
    try {
      await login(values.email.trim().toLowerCase(), values.password);
      setLoginSuccess(true);
      showNotification('Signed In', 'Welcome back.', 'success');
    } catch (error) {
      showNotification('Sign In Failed', error instanceof Error ? error.message : 'Please check your details and try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    const trimmedEmail = values.email.trim();
    if (!trimmedEmail || !isValidEmail(trimmedEmail)) {
      setTouched((prev) => ({ ...prev, email: true }));
      setErrors((prev) => ({
        ...prev,
        email: !trimmedEmail ? 'Enter your email address to reset your password.' : 'Enter a valid email address.',
      }));
      showNotification('Forgot Password', 'Enter a valid email address above, then try again.', 'info');
      return;
    }

    try {
      await requestPasswordReset(trimmedEmail);
      showNotification('Password Reset', "If an account exists for that email, we've sent a password reset link.", 'info');
    } catch (error) {
      showNotification('Password Reset', error instanceof Error ? error.message : 'Unable to request a reset right now.', 'error');
    }
  };

  return (
    <AuthLayout
      subtitle="Rider Login Portal"
      maxWidthClass="max-w-md"
      footer={
        <p>
          Don&apos;t have an account?{' '}
          <button
            type="button"
            onClick={onNavigateToCreateAccount}
            className="font-semibold text-primary-600 hover:text-primary-700 hover:underline transition-colors cursor-pointer"
          >
            Create an account
          </button>
        </p>
      }
    >
      {loginSuccess && (
        <div
          role="status"
          className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-sm text-emerald-900 flex items-start gap-2.5"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Login form validated</p>
            <p className="text-xs text-emerald-700 mt-0.5">
              You are signed in to your rider account.
            </p>
          </div>
        </div>
      )}

      <form noValidate onSubmit={handleSubmit} className="space-y-6">
        <div className="space-y-4">
          <AuthInput
            id="login-email"
            label="Email Address"
            type="email"
            autoComplete="email"
            value={values.email}
            onChange={(val) => updateField('email', val)}
            onBlur={() => handleBlur('email')}
            placeholder="rider@example.com"
            icon={<Mail className="w-4 h-4" />}
            error={errors.email}
            disabled={submitting}
          />

          <AuthInput
            id="login-password"
            label="Password"
            type="password"
            autoComplete="current-password"
            value={values.password}
            onChange={(val) => updateField('password', val)}
            onBlur={() => handleBlur('password')}
            placeholder="Enter your password"
            icon={<Lock className="w-4 h-4" />}
            error={errors.password}
            showPasswordToggle
            disabled={submitting}
            rightLabelSlot={
              <button
                type="button"
                onClick={handleForgotPassword}
                disabled={submitting}
                className="text-xs font-semibold text-primary-600 hover:text-primary-700 hover:underline focus:outline-none focus:ring-2 focus:ring-primary-500/40 rounded px-1 -mr-1 transition-colors cursor-pointer disabled:opacity-50"
              >
                Forgot Password?
              </button>
            }
          />
        </div>

        <AuthSubmitButton loading={submitting} loadingLabel="Signing in…">
          Login
        </AuthSubmitButton>
      </form>
    </AuthLayout>
  );
}
