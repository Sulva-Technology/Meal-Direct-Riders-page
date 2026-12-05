import { useState } from 'react';
import { motion } from 'motion/react';
import { BadgeCheck, Camera, Phone, ShieldAlert, User, MapPin } from 'lucide-react';
import { SelfieDialog } from '../components/SelfieCapture';
import { ErrorState, LoadingState } from '../components/States';
import { ToastType } from '../components/Toast';
import { useAuth } from '../lib/auth';
import { getMyAccountProfile, listCampuses } from '../lib/endpoints';
import { useApi } from '../lib/useApi';
import { humanize } from '../lib/format';
import type { ViewState } from '../types';

interface ShowToVendorViewProps {
  navigate: (view: ViewState) => void;
  showNotification: (title: string, message: string, type?: ToastType) => void;
}

const loadIdentity = () => getMyAccountProfile();
// Campus name is nice-to-have: a failure here must never block the ID card.
const loadCampuses = () => listCampuses().then((r) => r.data).catch(() => []);

function Field({ label, children, icon }: { label: string; children: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">{icon}{label}</p>
      <p className="mt-0.5 break-words text-base font-semibold text-slate-900">{children}</p>
    </div>
  );
}

/** Authenticated rider identification card, shown to vendors at pickup. */
export function ShowToVendorView({ showNotification }: ShowToVendorViewProps) {
  const { profile } = useAuth();
  const { data, loading, error, reload } = useApi(loadIdentity, []);
  const { data: campuses } = useApi(loadCampuses, []);
  const [taking, setTaking] = useState(false);

  if (loading) return <LoadingState label="Loading your ID..." />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!profile) return null;

  const photo = data?.avatarUrl ?? null;
  const gender = profile.gender ?? data?.gender ?? null;
  const name = profile.displayName || data?.displayName || 'Rider';
  const phone = profile.phone || data?.phoneNumber || null;
  const campus = campuses?.find((c) => c.id === profile.campusId)?.name ?? null;
  const verified = profile.status === 'verified' && profile.active;
  const shortId = profile.id.replace(/-/g, '').slice(0, 8).toUpperCase();

  return (
    <div className="mx-auto max-w-md space-y-5 pb-24">
      <div className="mb-2">
        <h2 className="mb-2 font-display text-3xl font-bold text-slate-900">Rider ID Card</h2>
        <p className="font-medium text-slate-500">Show this to the vendor before collecting food.</p>
      </div>

      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-xl">
        <div className={`flex items-center justify-between px-6 py-4 text-white ${verified ? 'bg-[#10B981]' : 'bg-amber-500'}`}>
          <div>
            <p className="font-display text-lg font-extrabold leading-none">Meal Direct</p>
            <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.2em] opacity-90">Official Rider ID</p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1 text-xs font-bold">
            {verified ? <BadgeCheck className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />}
            {verified ? 'Verified' : humanize(profile.status)}
          </span>
        </div>

        <div className="space-y-5 p-6">
          {photo ? (
            <img src={photo} alt={`Profile photo of ${name}`} className="mx-auto h-52 w-52 rounded-3xl border-4 border-white object-cover shadow-lg" />
          ) : (
            <div className="mx-auto flex h-52 w-52 flex-col items-center justify-center gap-2 rounded-3xl border-4 border-white bg-slate-100 text-slate-400 shadow-inner" aria-label="Default rider profile placeholder">
              <User className="h-16 w-16" />
              <span className="text-xs font-semibold">No photo yet</span>
            </div>
          )}

          <div className="text-center">
            <h3 className="break-words font-display text-3xl font-bold text-slate-900">{name}</h3>
            <p className="mt-1 text-sm font-semibold text-slate-500">Delivery Rider</p>
          </div>

          <div className="grid grid-cols-2 gap-4 border-t border-dashed border-slate-200 pt-5">
            <Field label="Gender">{gender ?? 'Not provided'}</Field>
            <Field label="Phone" icon={<Phone className="h-3 w-3" />}>{phone ?? 'Not provided'}</Field>
            <Field label="Campus" icon={<MapPin className="h-3 w-3" />}>{campus ?? '—'}</Field>
            <Field label="Rider ID"><span className="font-mono tracking-wider">{shortId}</span></Field>
          </div>

          <div className="rounded-2xl bg-slate-50 px-4 py-3 text-center text-xs font-medium text-slate-500">
            Vendors: match the face on this card to the person collecting the order.
          </div>
        </div>
      </motion.div>

      {!verified && (
        <p className="rounded-xl bg-amber-50 p-3 text-center text-sm font-medium text-amber-800">
          Your account is not verified yet, so vendors may refuse to release orders.
        </p>
      )}
      {!photo && (
        <p className="text-center text-sm font-medium text-slate-500">Add a selfie so vendors can recognise you.</p>
      )}

      <button onClick={() => setTaking(true)} className="mx-auto flex min-h-11 w-full max-w-md items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-semibold text-white">
        <Camera className="h-4 w-4" /> {photo ? 'Retake selfie' : 'Take selfie'}
      </button>

      {taking && (
        <SelfieDialog
          onClose={() => setTaking(false)}
          onDone={() => {
            setTaking(false);
            showNotification('Selfie saved', 'Your rider ID card now uses your updated photo.', 'success');
            reload();
          }}
        />
      )}
    </div>
  );
}
