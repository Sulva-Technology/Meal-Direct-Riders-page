import { useState } from 'react';
import { motion } from 'motion/react';
import { BadgeCheck, Camera, Clock, Hourglass, ShieldAlert, Store, User } from 'lucide-react';
import { SelfieDialog } from '../components/SelfieCapture';
import { ErrorState, LoadingState } from '../components/States';
import { ToastType } from '../components/Toast';
import { useAuth } from '../lib/auth';
import { getMyAccountProfile, listAssignments } from '../lib/endpoints';
import { humanize } from '../lib/format';
import { useApi } from '../lib/useApi';
import type { ViewState } from '../types';
import type { ProfileRecord, RiderAssignmentSummary } from '../types/api';

interface ShowToVendorViewProps {
  navigate: (view: ViewState) => void;
  showNotification: (title: string, message: string, type?: ToastType) => void;
}

const ACTIVE = ['assigned', 'accepted', 'arrived_at_vendor'];

async function loadIdentity(): Promise<{ account: ProfileRecord | null; batch: RiderAssignmentSummary | null }> {
  const [account, { data }] = await Promise.all([getMyAccountProfile(), listAssignments({ limit: 20 })]);
  const batch = data.find((a) => a.status === 'arrived_at_vendor') ?? data.find((a) => a.status === 'accepted') ?? data.find((a) => ACTIVE.includes(a.status)) ?? null;
  return { account, batch };
}

/** Full-screen ID card the rider holds up at the vendor counter. */
export function ShowToVendorView({ showNotification }: ShowToVendorViewProps) {
  const { profile } = useAuth();
  const { data, loading, error, reload } = useApi(loadIdentity, []);
  const [taking, setTaking] = useState(false);

  if (loading) return <LoadingState label="Loading your ID..." />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!profile) return null;

  const photo = data?.account?.avatarUrl ?? null;
  const batch = data?.batch ?? null;
  const verified = profile.status === 'verified';

  return (
    <div className="mx-auto max-w-md space-y-5 pb-24">
      <div className="mb-2">
        <h2 className="mb-2 font-display text-3xl font-bold text-slate-900">Show to Vendor</h2>
        <p className="font-medium text-slate-500">Hold this up at the counter so the vendor can confirm you are the assigned rider.</p>
      </div>

      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="glass-card overflow-hidden rounded-3xl text-center">
        <div className={`h-2 ${verified ? 'bg-[#10B981]' : 'bg-warning'}`} />
        <div className="space-y-4 p-6">
          {photo ? (
            <img src={photo} alt={`Selfie of ${profile.displayName}`} className="mx-auto h-56 w-56 rounded-3xl border-4 border-white object-cover shadow-lg" />
          ) : (
            <div className="mx-auto flex h-56 w-56 flex-col items-center justify-center gap-2 rounded-3xl border-4 border-dashed border-slate-200 bg-slate-50 text-slate-400">
              <User className="h-12 w-12" />
              <span className="px-4 text-sm font-semibold">No selfie yet</span>
            </div>
          )}

          <div>
            <h3 className="font-display text-3xl font-bold text-slate-900">{profile.displayName || 'Rider'}</h3>
            <div className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold ${verified ? 'bg-success/10 text-success' : 'bg-warning-100 text-warning-700'}`}>
              {verified ? <BadgeCheck className="h-4 w-4" /> : <Hourglass className="h-4 w-4" />}
              {verified ? 'Verified Meal Direct rider' : `Not verified yet (${humanize(profile.status)})`}
            </div>
          </div>

          {batch ? (
            <div className="rounded-2xl border border-slate-100 bg-white/60 p-4 text-left text-sm">
              <p className="mb-2 text-[11px] font-semibold uppercase text-slate-400">Collecting for</p>
              <p className="flex items-center gap-2 font-bold text-slate-900"><Store className="h-4 w-4 text-primary-500" />{batch.vendorDisplayName}</p>
              <p className="mt-1 flex items-center gap-2 text-slate-600"><Clock className="h-4 w-4 text-slate-400" />{batch.deliveryTime || batch.deliverySlotName} · {batch.orderCount} orders</p>
              <p className="mt-1 break-all text-xs text-slate-400">Batch {batch.batchId}</p>
            </div>
          ) : (
            <p className="rounded-2xl bg-slate-50 p-3 text-sm font-medium text-slate-500">No active pickup right now.</p>
          )}
        </div>
      </motion.div>

      {!photo && (
        <p className="flex items-start gap-2 rounded-xl bg-warning-100 p-3 text-sm font-medium text-warning-700">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          Vendors cannot recognise you without a selfie. Take one now.
        </p>
      )}

      <button onClick={() => setTaking(true)} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-semibold text-white">
        <Camera className="h-4 w-4" /> {photo ? 'Retake selfie' : 'Take selfie'}
      </button>

      {taking && (
        <SelfieDialog
          onClose={() => setTaking(false)}
          onDone={() => {
            setTaking(false);
            showNotification('Selfie saved', 'Vendors will see your new photo.', 'success');
            reload();
          }}
        />
      )}
    </div>
  );
}
