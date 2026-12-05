'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { KeyRound, Moon, Settings, Sun, User, X } from 'lucide-react';
import { supabase, type Profile } from '@/lib/supabase';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface ProfileSettingsModalProps {
  open: boolean;
  onClose: () => void;
  profile: Profile;
  dark: boolean;
  onToggleDark: () => void;
  onProfileUpdated?: (next: Profile) => void;
}

function splitNameParts(fullName: string | null | undefined): { first: string; last: string } {
  const parts = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first: '', last: '' };
  if (parts.length === 1) return { first: parts[0], last: '' };
  return { first: parts.slice(0, -1).join(' '), last: parts[parts.length - 1] };
}

export function ProfileSettingsModal({
  open,
  onClose,
  profile,
  dark,
  onToggleDark,
  onProfileUpdated,
}: ProfileSettingsModalProps) {
  const initialParts = splitNameParts(profile.full_name);
  const [firstName, setFirstName] = useState(profile.first_name ?? initialParts.first);
  const [lastName, setLastName] = useState(profile.last_name ?? initialParts.last);
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const f = firstName.trim();
      const l = lastName.trim();
      const combined = `${f} ${l}`.trim();

      if (combined && combined !== (profile.full_name ?? '')) {
        const { data, error } = await supabase
          .from('profiles')
          .update({ full_name: combined })
          .eq('id', profile.id)
          .select()
          .single();
        if (error) throw error;
        await supabase.auth.updateUser({
          data: { first_name: f, last_name: l, full_name: combined },
        });
        if (data) {
          onProfileUpdated?.({ ...(data as Profile), first_name: f, last_name: l });
        }
      }

      if (newPassword.trim()) {
        if (newPassword.trim().length < 6) {
          throw new Error('Yeni şifre en az 6 karakter olmalıdır.');
        }
        const { error: pwErr } = await supabase.auth.updateUser({
          password: newPassword.trim(),
        });
        if (pwErr) throw pwErr;
        setNewPassword('');
      }

      setMsg({ type: 'ok', text: 'Profil ve tercihler güncellendi.' });
    } catch (err) {
      setMsg({ type: 'err', text: (err as Error).message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="profile-settings-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => !saving && onClose()}
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/55 p-4 backdrop-blur-[2px]"
        >
          <motion.div
            key="profile-settings-panel"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900">
                  <Settings className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold">Profil & Tercihler</h3>
                  <p className="text-[11px] text-zinc-500">{profile.email}</p>
                </div>
              </div>
              <Button type="button" variant="ghost" size="icon" onClick={onClose}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 p-5 text-xs">
              {msg && (
                <div
                  className={`rounded-lg border px-3 py-2 ${
                    msg.type === 'ok'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300'
                  }`}
                >
                  {msg.text}
                </div>
              )}

              <div className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-800/40 px-3.5 py-2.5">
                <div>
                  <div className="text-[11px] text-zinc-500">Hesap Yetkisi & Plan</div>
                  <div className="font-medium text-zinc-900 dark:text-zinc-100">
                    {profile.role === 'admin' ? 'Yönetici (Admin)' : 'Standart Kullanıcı'}
                  </div>
                </div>
                <Badge variant={profile.role === 'admin' ? 'default' : 'success'}>
                  {profile.plan.toUpperCase()}
                </Badge>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 flex items-center gap-1.5 font-medium text-zinc-700 dark:text-zinc-300">
                    <User className="h-3.5 w-3.5 text-zinc-400" />
                    Ad
                  </label>
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Adınız"
                    className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                    Soyad
                  </label>
                  <input
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Soyadınız"
                    className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1.5 font-medium text-zinc-700 dark:text-zinc-300">
                  <KeyRound className="h-3.5 w-3.5 text-zinc-400" />
                  Yeni Şifre (opsiyonel)
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Değiştirmek istemiyorsanız boş bırakın"
                  className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                />
              </div>

              {/* Tema Tercihi Toggle */}
              <div className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  {dark ? (
                    <Moon className="h-4 w-4 text-amber-400" />
                  ) : (
                    <Sun className="h-4 w-4 text-amber-500" />
                  )}
                  <div>
                    <div className="font-medium text-zinc-800 dark:text-zinc-200">
                      Koyu Tema
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      {dark ? 'Koyu görünüm aktif' : 'Açık görünüm aktif'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={dark}
                  onClick={onToggleDark}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    dark ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-300 dark:bg-zinc-700'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white dark:bg-zinc-900 shadow-xs transition-transform ${
                      dark ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex justify-end gap-2 border-t border-zinc-100 dark:border-zinc-800 pt-3">
                <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={saving}>
                  Kapat
                </Button>
                <Button type="submit" size="sm" disabled={saving}>
                  {saving ? 'Kaydediliyor...' : 'Kaydet'}
                </Button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
