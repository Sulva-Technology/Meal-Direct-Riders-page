import { useState, type ChangeEvent, type FocusEvent, type ReactNode } from 'react';
import { AlertCircle, ArrowRight, ChevronDown, Eye, EyeOff, Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

interface AuthInputProps {
  id: string;
  label: string;
  type?: 'text' | 'email' | 'tel' | 'password';
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  autoComplete?: string;
  icon?: ReactNode;
  error?: string;
  rightLabelSlot?: ReactNode;
  showPasswordToggle?: boolean;
  disabled?: boolean;
  required?: boolean;
}

/** Reusable labelled input with optional icon, password visibility toggle, and inline error state. */
export function AuthInput({
  id,
  label,
  type = 'text',
  value,
  onChange,
  onBlur,
  placeholder,
  autoComplete,
  icon,
  error,
  rightLabelSlot,
  showPasswordToggle = false,
  disabled = false,
  required = true,
}: AuthInputProps) {
  const [passwordVisible, setPasswordVisible] = useState(false);
  const effectiveType = showPasswordToggle ? (passwordVisible ? 'text' : 'password') : type;
  const errorId = `${id}-error`;

  return (
    <div>
      <div className="flex items-center justify-between ml-1 mb-1.5 gap-2">
        <label htmlFor={id} className="text-xs font-semibold text-slate-600 uppercase tracking-wider block">
          {label}
        </label>
        {rightLabelSlot}
      </div>

      <div className="relative">
        {icon && (
          <span className="text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none flex items-center">
            {icon}
          </span>
        )}

        <input
          id={id}
          type={effectiveType}
          value={value}
          onChange={(e: ChangeEvent<HTMLInputElement>) => onChange(e.target.value)}
          onBlur={onBlur ? (_e: FocusEvent<HTMLInputElement>) => onBlur() : undefined}
          placeholder={placeholder}
          autoComplete={autoComplete}
          disabled={disabled}
          required={required}
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={error ? errorId : undefined}
          className={cn(
            'w-full bg-white/70 border rounded-xl py-3 text-sm sm:text-base font-medium text-slate-800 placeholder:text-slate-400 outline-none transition-all disabled:opacity-60 disabled:cursor-not-allowed',
            icon ? 'pl-10' : 'pl-4',
            showPasswordToggle ? 'pr-11' : 'pr-4',
            error
              ? 'border-danger/70 bg-red-50/40 focus:bg-white focus:border-danger focus:ring-2 focus:ring-danger/20'
              : 'border-slate-200/80 hover:border-slate-300/80 focus:bg-white focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25',
          )}
        />

        {showPasswordToggle && (
          <button
            type="button"
            onClick={() => setPasswordVisible((prev) => !prev)}
            disabled={disabled}
            aria-label={passwordVisible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
            aria-pressed={passwordVisible}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100/80 transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500/40 disabled:opacity-50"
          >
            {passwordVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        )}
      </div>

      {error && (
        <p id={errorId} role="alert" className="mt-1.5 ml-1 flex items-center gap-1.5 text-xs font-medium text-danger">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

interface SelectOption {
  value: string;
  label: string;
}

interface AuthSelectProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  options: SelectOption[];
  placeholder?: string;
  icon?: ReactNode;
  error?: string;
  disabled?: boolean;
  required?: boolean;
}

/** Reusable labelled dropdown select matching AuthInput styling and error states. */
export function AuthSelect({
  id,
  label,
  value,
  onChange,
  onBlur,
  options,
  placeholder = 'Select an option',
  icon,
  error,
  disabled = false,
  required = true,
}: AuthSelectProps) {
  const errorId = `${id}-error`;

  return (
    <div>
      <label htmlFor={id} className="text-xs font-semibold text-slate-600 uppercase tracking-wider ml-1 mb-1.5 block">
        {label}
      </label>

      <div className="relative">
        {icon && (
          <span className="text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none flex items-center">
            {icon}
          </span>
        )}

        <select
          id={id}
          value={value}
          onChange={(e: ChangeEvent<HTMLSelectElement>) => onChange(e.target.value)}
          onBlur={onBlur ? (_e: FocusEvent<HTMLSelectElement>) => onBlur() : undefined}
          disabled={disabled}
          required={required}
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={error ? errorId : undefined}
          className={cn(
            'w-full appearance-none bg-white/70 border rounded-xl py-3 pr-10 text-sm sm:text-base font-medium outline-none transition-all disabled:opacity-60 disabled:cursor-not-allowed',
            icon ? 'pl-10' : 'pl-4',
            value ? 'text-slate-800' : 'text-slate-400',
            error
              ? 'border-danger/70 bg-red-50/40 focus:bg-white focus:border-danger focus:ring-2 focus:ring-danger/20'
              : 'border-slate-200/80 hover:border-slate-300/80 focus:bg-white focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25',
          )}
        >
          <option value="" disabled className="text-slate-400">
            {placeholder}
          </option>
          {options.map((opt) => (
            <option key={opt.value} value={opt.value} className="text-slate-800">
              {opt.label}
            </option>
          ))}
        </select>

        <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
      </div>

      {error && (
        <p id={errorId} role="alert" className="mt-1.5 ml-1 flex items-center gap-1.5 text-xs font-medium text-danger">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

interface AuthSubmitButtonProps {
  loading?: boolean;
  disabled?: boolean;
  loadingLabel?: string;
  children: ReactNode;
}

/** Primary submit button with loading spinner and disabled state. */
export function AuthSubmitButton({
  loading = false,
  disabled = false,
  loadingLabel,
  children,
}: AuthSubmitButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <button
      type="submit"
      disabled={isDisabled}
      className="w-full bg-slate-900 hover:bg-slate-800 active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-xl py-3.5 px-4 font-semibold text-sm sm:text-base transition-all flex items-center justify-center gap-2 shadow-lg shadow-slate-900/10 group cursor-pointer"
    >
      {loading ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin" />
          {loadingLabel && <span>{loadingLabel}</span>}
        </>
      ) : (
        <>
          <span>{children}</span>
          <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
        </>
      )}
    </button>
  );
}
