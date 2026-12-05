import { motion } from 'motion/react';
import { BadgeCheck, IdCard, MapPin, Phone, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { getMyAccountProfile } from '../lib/endpoints';
import { humanize } from '../lib/format';
import { useApi } from '../lib/useApi';
import { LoadingState } from '../components/States';

/** Personal rider ID card with the selfie saved during account setup. */
export function RiderIdView() {
  const { profile } = useAuth();
  const { data: account, loading } = useApi(getMyAccountProfile, []);

  if (!profile || loading) return <LoadingState label="Loading your rider ID..." />;

  const verified = profile.status === 'verified';
  const name = profile.displayName || account?.displayName || 'Rider';
  const phone = profile.phone || account?.phoneNumber || '';

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-24">
      <div>
        <h2 className="mb-2 font-display text-3xl font-bold text-slate-900">Rider ID Card</h2>
        <p className="font-medium text-slate-500">Your rider details and account photo in one place.</p>
      </div>

      <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="glass-card overflow-hidden rounded-3xl">
        <div className={`h-2 ${verified ? 'bg-[#10B981]' : 'bg-warning'}`} />
        <div className="p-6 sm:p-8">
          <div className="mb-7 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-50 text-primary-600"><IdCard className="h-6 w-6" /></div>
              <div><p className="font-bold text-slate-900">Meal Direct</p><p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Rider identification</p></div>
            </div>
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${verified ? 'bg-success/10 text-success' : 'bg-warning-100 text-warning-700'}`}>
              {verified ? <ShieldCheck className="h-4 w-4" /> : <BadgeCheck className="h-4 w-4" />}{humanize(profile.status)}
            </span>
          </div>

          <div className="grid gap-7 sm:grid-cols-[176px_1fr] sm:items-center">
            <div className="mx-auto flex h-44 w-44 items-center justify-center overflow-hidden rounded-3xl border-4 border-white bg-slate-100 shadow-lg sm:mx-0">
              {account?.avatarUrl ? <img src={account.avatarUrl} alt={`Rider photo of ${name}`} className="h-full w-full object-cover" /> : <div className="flex flex-col items-center gap-2 text-slate-400"><User className="h-14 w-14" /><span className="text-xs font-semibold">No photo saved</span></div>}
            </div>
            <div className="min-w-0 space-y-4">
              <div><p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Rider name</p><h3 className="mt-1 break-words font-display text-3xl font-bold text-slate-900">{name}</h3></div>
              {phone && <div className="flex items-center gap-3 text-sm font-medium text-slate-700"><Phone className="h-4 w-4 shrink-0 text-primary-500" />{phone}</div>}
              <div className="flex items-start gap-3 text-sm font-medium text-slate-700"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary-500" /><span><span className="block text-xs font-semibold uppercase tracking-wider text-slate-400">Campus</span>{profile.campusId}</span></div>
              <div className="border-t border-slate-100 pt-3"><p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Rider ID</p><p className="mt-1 break-all font-mono text-sm font-semibold text-slate-700">{profile.id}</p></div>
            </div>
          </div>
        </div>
      </motion.section>
      {!account?.avatarUrl && <p className="rounded-xl bg-warning-100 p-4 text-sm font-medium text-warning-700">Your account photo has not been saved yet. Take a selfie from your Profile so vendors can recognize you.</p>}
    </div>
  );
}
