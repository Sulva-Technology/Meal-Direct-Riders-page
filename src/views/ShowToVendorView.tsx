import { useState } from 'react';
import { motion } from 'motion/react';
import { Camera, User } from 'lucide-react';
import { SelfieDialog } from '../components/SelfieCapture';
import { ErrorState, LoadingState } from '../components/States';
import { ToastType } from '../components/Toast';
import { useAuth } from '../lib/auth';
import { getMyAccountProfile } from '../lib/endpoints';
import { useApi } from '../lib/useApi';
import type { ViewState } from '../types';
import type { ProfileRecord } from '../types/api';

interface ShowToVendorViewProps {
  navigate: (view: ViewState) => void;
  showNotification: (title: string, message: string, type?: ToastType) => void;
}

const loadIdentity = () => getMyAccountProfile();

/** Authenticated rider identification card. */
export function ShowToVendorView({ showNotification }: ShowToVendorViewProps) {
  const { profile } = useAuth();
  const { data, loading, error, reload } = useApi(loadIdentity, []);
  const [taking, setTaking] = useState(false);

  if (loading) return <LoadingState label="Loading your ID..." />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!profile) return null;

  const photo = data?.avatarUrl ?? null;
  const gender = profile.gender ?? data?.gender ?? null;
  const name = profile.displayName || data?.displayName || 'Rider';

  return (
    <div className="mx-auto max-w-md space-y-5 pb-24">
      <div className="mb-2">
        <h2 className="mb-2 font-display text-3xl font-bold text-slate-900">Rider Identification Card</h2>
        <p className="font-medium text-slate-500">Your rider profile and identification details.</p>
      </div>

      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="overflow-hidden rounded-3xl border border-slate-100 bg-white text-center shadow-lg">
        <div className="h-2 bg-[#10B981]" />
        <div className="space-y-5 p-6 sm:p-8">
          {photo ? (
            <img src={photo} alt={`Profile photo of ${name}`} className="mx-auto h-56 w-56 rounded-3xl border-4 border-white object-cover shadow-lg" />
          ) : (
            <div className="mx-auto flex h-56 w-56 items-center justify-center rounded-3xl border-4 border-white bg-slate-100 text-slate-400 shadow-inner" aria-label="Default rider profile placeholder">
              <User className="h-20 w-20" />
            </div>
          )}

          <div className="space-y-4 border-t border-slate-100 pt-5 text-left">
            <div><p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Full name</p><h3 className="mt-1 break-words font-display text-3xl font-bold text-slate-900">{name}</h3></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Gender</p><p className="mt-1 text-base font-semibold text-slate-800">{gender ?? 'Not provided'}</p></div>
              <div><p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Rider ID</p><p className="mt-1 break-all font-mono text-sm font-semibold text-slate-800">{profile.id}</p></div>
            </div>
          </div>
        </div>
      </motion.div>

      {!photo && (
        <p className="text-center text-sm font-medium text-slate-500">No profile photo is saved yet. You can add one from Profile.</p>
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
