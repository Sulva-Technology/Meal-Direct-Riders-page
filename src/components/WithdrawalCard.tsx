import { useRef, useState } from 'react';
import { ApiError } from '../lib/api';
import { getRiderWithdrawalBalance, requestRiderWithdrawal } from '../lib/endpoints';
import { formatKobo } from '../lib/format';
import { useApi } from '../lib/useApi';
import { ErrorState } from './States';
import type { ToastType } from './Toast';

interface Props {
  onWithdrawal: () => void;
  showNotification: (title: string, message: string, type?: ToastType) => void;
}

async function loadBalance() {
  try {
    return await getRiderWithdrawalBalance();
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export function WithdrawalCard({ onWithdrawal, showNotification }: Props) {
  const { data, loading, error, reload } = useApi(loadBalance);
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);

  async function withdraw() {
    if (!data?.canWithdraw || inFlight.current) return;
    inFlight.current = true;
    setSubmitting(true);
    try {
      const result = await requestRiderWithdrawal();
      const amount = formatKobo(result.amountKobo);
      if (result.status === 'success') {
        showNotification('Withdrawal paid', `${amount} was sent to your payout account.`, 'success');
      } else {
        showNotification('Withdrawal processing', `Follow the ${amount} withdrawal in settlement history.`, 'info');
      }
    } catch (err) {
      showNotification('Could not verify withdrawal', err instanceof ApiError ? err.message : 'Check settlement history before trying again.', 'error');
    } finally {
      reload();
      onWithdrawal();
      setConfirming(false);
      setSubmitting(false);
      inFlight.current = false;
    }
  }

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data?.enabled && !data?.processingKobo) return null;

  return (
    <section className="glass-card rounded-3xl p-5 sm:p-6 space-y-4" aria-labelledby="withdrawal-heading">
      <h3 id="withdrawal-heading" className="font-display font-bold text-lg text-slate-900">Withdraw earnings</h3>
      <dl className="grid gap-3 sm:grid-cols-3">
        <div><dt className="text-sm text-slate-500">Available</dt><dd className="font-bold text-slate-900">{formatKobo(data.availableKobo)}</dd></div>
        <div><dt className="text-sm text-slate-500">Pending</dt><dd className="font-bold text-slate-900">{formatKobo(data.pendingKobo)}</dd></div>
        <div><dt className="text-sm text-slate-500">Processing</dt><dd className="font-bold text-slate-900">{formatKobo(data.processingKobo)}</dd></div>
      </dl>
      {data.availableKobo > 0 && data.withdrawalFeeKobo > 0 && (
        <p className="text-sm text-slate-600">
          Withdrawing now: {formatKobo(data.withdrawalFeeKobo)} transfer fee, you receive{' '}
          <span className="font-semibold text-slate-900">{formatKobo(data.receiveKobo)}</span>.
        </p>
      )}
      {data.enabled && !data.canWithdraw && (
        <p className="text-sm text-slate-600">
          {!data.payoutAccountReady
            ? 'An approved payout account is required.'
            : data.availableKobo < data.minimumKobo
              ? `Minimum withdrawal is ${formatKobo(data.minimumKobo)}.`
              : `This is above your daily limit. You can withdraw up to ${formatKobo(data.dailyRemainingKobo ?? 0)} more today; contact support for a larger amount.`}
        </p>
      )}
      {data.canWithdraw && (confirming ? (
        <div className="space-y-3">
          <p className="text-sm text-slate-600">
            Send {formatKobo(data.receiveKobo)} to your approved payout account
            {data.withdrawalFeeKobo > 0 ? ` (${formatKobo(data.withdrawalFeeKobo)} transfer fee deducted)` : ''}?
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" disabled={submitting || loading} onClick={() => void withdraw()}
              className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
              {submitting ? 'Submitting…' : 'Confirm withdrawal'}
            </button>
            <button type="button" disabled={submitting} onClick={() => setConfirming(false)}
              className="rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-700 disabled:opacity-60">
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button type="button" disabled={loading || submitting} onClick={() => setConfirming(true)}
          className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
          Withdraw available balance
        </button>
      ))}
    </section>
  );
}
