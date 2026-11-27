import { useState, type FormEvent } from 'react';
import { CheckCircle2, Lock, Mail, Phone, User, Users } from 'lucide-react';
import { AuthInput, AuthLayout, AuthSelect, AuthSubmitButton } from '../components/auth';
import { ToastType } from '../components/Toast';
import { useAuth } from '../lib/auth';
import {
  hasFormErrors,
  validateCreateAccountForm,
  type CreateAccountErrors,
  type CreateAccountField,
  type CreateAccountFormValues,
  type GenderOption,
} from '../lib/authValidation';

interface CreateAccountViewProps {
  showNotification: (title: string, message: string, type?: ToastType) => void;
  onNavigateToLogin?: () => void;
}

const GENDER_OPTIONS = [
  { value: 'Male', label: 'Male' },
  { value: 'Female', label: 'Female' },
];

const INITIAL_VALUES: CreateAccountFormValues = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  gender: '',
  password: '',
  confirmPassword: '',
};

export function CreateAccountView({ showNotification, onNavigateToLogin }: CreateAccountViewProps) {
  const { signup } = useAuth();
  const [values, setValues] = useState<CreateAccountFormValues>(INITIAL_VALUES);
  const [errors, setErrors] = useState<CreateAccountErrors>({});
  const [touched, setTouched] = useState<Partial<Record<CreateAccountField, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [accountCreated, setAccountCreated] = useState(false);
  const [informationAccurate, setInformationAccurate] = useState(false);

  const updateField = <K extends CreateAccountField>(field: K, value: CreateAccountFormValues[K]) => {
    const nextValues = { ...values, [field]: value };
    setValues(nextValues);
    if (accountCreated) setAccountCreated(false);

    if (submitted || touched[field] || (field === 'password' && (touched.confirmPassword || submitted))) {
      const nextErrors = validateCreateAccountForm(nextValues);
      setErrors((prev) => {
        const updated: CreateAccountErrors = { ...prev };
        if (submitted || touched[field]) {
          updated[field] = nextErrors[field];
        }
        if (field === 'password' && (submitted || touched.confirmPassword)) {
          updated.confirmPassword = nextErrors.confirmPassword;
        }
        return updated;
      });
    }
  };

  const handleBlur = (field: CreateAccountField) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const nextErrors = validateCreateAccountForm(values);
    setErrors((prev) => ({ ...prev, [field]: nextErrors[field] }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setSubmitted(true);
    const nextErrors = validateCreateAccountForm(values);
    setErrors(nextErrors);

    if (hasFormErrors(nextErrors)) {
      showNotification('Check Your Details', 'Please complete all required fields correctly.', 'error');
      return;
    }

    if (!informationAccurate) {
      showNotification('Confirm Your Information', 'Please confirm that the information provided is accurate.', 'error');
      return;
    }

    setSubmitting(true);
    setAccountCreated(false);
    try {
      const result = await signup({
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
        phone: values.phone.trim(),
        gender: values.gender as 'Male' | 'Female',
        email: values.email.trim().toLowerCase(),
        password: values.password,
      });
      setAccountCreated(true);
      showNotification(
        result.needsVerification ? 'Check Your Email' : 'Account Created',
        result.message ?? (result.needsVerification ? 'Your account was created. Check your email to verify it before signing in.' : 'Your account is ready.'),
        'success',
      );
    } catch (error) {
      showNotification('Could Not Create Account', error instanceof Error ? error.message : 'Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      subtitle="Create your Rider account"
      maxWidthClass="max-w-lg"
      footer={
        <p>
          Already have an account?{' '}
          <button
            type="button"
            onClick={onNavigateToLogin}
            className="font-semibold text-primary-600 hover:text-primary-700 hover:underline transition-colors cursor-pointer"
          >
            Log in
          </button>
        </p>
      }
    >
      {accountCreated && (
        <div
          role="status"
          className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-sm text-emerald-900 flex items-start gap-2.5"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Registration details validated</p>
            <p className="text-xs text-emerald-700 mt-0.5">
              Your rider account has been created. Check your email if verification is required.
            </p>
          </div>
        </div>
      )}

      <form noValidate onSubmit={handleSubmit} className="space-y-6">
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <AuthInput
              id="signup-first-name"
              label="First Name"
              type="text"
              autoComplete="given-name"
              value={values.firstName}
              onChange={(val) => updateField('firstName', val)}
              onBlur={() => handleBlur('firstName')}
              placeholder="First name"
              icon={<User className="w-4 h-4" />}
              error={errors.firstName}
              disabled={submitting}
            />

            <AuthInput
              id="signup-last-name"
              label="Last Name"
              type="text"
              autoComplete="family-name"
              value={values.lastName}
              onChange={(val) => updateField('lastName', val)}
              onBlur={() => handleBlur('lastName')}
              placeholder="Last name"
              icon={<User className="w-4 h-4" />}
              error={errors.lastName}
              disabled={submitting}
            />
          </div>

          <AuthInput
            id="signup-email"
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <AuthInput
              id="signup-phone"
              label="Phone Number"
              type="tel"
              autoComplete="tel"
              value={values.phone}
              onChange={(val) => updateField('phone', val)}
              onBlur={() => handleBlur('phone')}
              placeholder="+234 801 234 5678"
              icon={<Phone className="w-4 h-4" />}
              error={errors.phone}
              disabled={submitting}
            />

            <AuthSelect
              id="signup-gender"
              label="Gender"
              value={values.gender}
              onChange={(val) => updateField('gender', val as GenderOption)}
              onBlur={() => handleBlur('gender')}
              options={GENDER_OPTIONS}
              placeholder="Select gender"
              icon={<Users className="w-4 h-4" />}
              error={errors.gender}
              disabled={submitting}
            />
          </div>

          <AuthInput
            id="signup-password"
            label="Password"
            type="password"
            autoComplete="new-password"
            value={values.password}
            onChange={(val) => updateField('password', val)}
            onBlur={() => handleBlur('password')}
            placeholder="Minimum 8 characters"
            icon={<Lock className="w-4 h-4" />}
            error={errors.password}
            showPasswordToggle
            disabled={submitting}
          />

          <AuthInput
            id="signup-confirm-password"
            label="Confirm Password"
            type="password"
            autoComplete="new-password"
            value={values.confirmPassword}
            onChange={(val) => updateField('confirmPassword', val)}
            onBlur={() => handleBlur('confirmPassword')}
            placeholder="Re-enter your password"
            icon={<Lock className="w-4 h-4" />}
            error={errors.confirmPassword}
            showPasswordToggle
            disabled={submitting}
          />
        </div>

        <label htmlFor="signup-information-accurate" className="flex items-start gap-3 text-sm text-slate-700 cursor-pointer">
          <input
            id="signup-information-accurate"
            type="checkbox"
            checked={informationAccurate}
            onChange={(event) => setInformationAccurate(event.target.checked)}
            disabled={submitting}
            required
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
          />
          <span>I confirm that the information provided above is accurate.</span>
        </label>

        <AuthSubmitButton loading={submitting} loadingLabel="Creating Account…">
          Create Account
        </AuthSubmitButton>
      </form>
    </AuthLayout>
  );
}
