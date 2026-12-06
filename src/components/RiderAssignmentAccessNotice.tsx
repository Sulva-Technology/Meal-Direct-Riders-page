import { Clock3, ShieldAlert } from 'lucide-react';
import type { RiderStatus } from '../types/api';

export function RiderAssignmentAccessNotice({ status }: { status: RiderStatus }) {
  const pending = status === 'pending';
  const Icon = pending ? Clock3 : ShieldAlert;
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 px-5 py-16 text-center">
      <div className={`flex h-16 w-16 items-center justify-center rounded-full ${pending ? 'bg-warning-100 text-warning-700' : 'bg-danger/10 text-danger'}`}>
        <Icon className="h-8 w-8" />
      </div>
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900">
          {pending ? 'Account verification in progress' : 'Rider account unavailable'}
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          {pending
            ? 'The Meal Direct team is reviewing your account. Assignments will appear after it is verified.'
            : 'Your rider account cannot access assignments right now. Contact Meal Direct support for help.'}
        </p>
      </div>
    </div>
  );
}
