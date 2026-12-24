'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Bell,
  Camera,
  Check,
  CreditCard,
  KeyRound,
  Moon,
  Shield,
  Sun,
  User,
  Users,
} from 'lucide-react';
import { supabase, type Profile } from '@/lib/supabase';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PermissionsManagerPanel } from '@/components/rbac/PermissionsManagerPanel';
import { PendingTasksPanel } from '@/components/workflow/PendingTasksPanel';
import { resolveUnifiedRole } from '@/lib/rbac';

type SettingsTab = 'profil' | 'abonelik' | 'bildirim' | 'ekip' | 'guvenlik' | 'yetki' | 'bekleyen-isler';

const SETTINGS_TABS: Array<{ id: SettingsTab; label: string; icon: typeof User }> = [
  { id: 'profil', label: 'Profil & Avatar', icon: User },
  { id: 'bekleyen-isler', label: 'Bekleyen İşlerim', icon: Bell },
  { id: 'yetki', label: 'Yetki & Roller', icon: Shield },
  { id: 'abonelik', label: 'Abonelik & Plan', icon: CreditCard },
  { id: 'bildirim', label: 'Bildirim Tercihleri', icon: Bell },
  { id: 'ekip', label: 'Ekip Bilgileri', icon: Users },
  { id: 'guvenlik', label: 'Görünüm & Güvenlik', icon: Shield },
];

const AVATAR_COLORS = [
  '#2563eb', // blue
  '#7c3aed', // violet
  '#059669', // emerald
  '#d97706', // amber
  '#e11d48', // rose
  '#0891b2', // cyan
  '#18181b', // zinc
];

interface NotificationPrefs {
  emailDigest: boolean;
  hakedisApproval: boolean;
  contractExpiry: boolean;
  pozUpdates: boolean;
  taskMentions: boolean;
}

const DEFAULT_PREFS: NotificationPrefs = {
  emailDigest: true,
  hakedisApproval: true,
  contractExpiry: true,
  pozUpdates: true,
  taskMentions: true,
};

interface SettingsViewProps {
  profile: Profile;
  dark: boolean;
  onToggleDark: () => void;
  onProfileUpdated?: (next: Profile) => void;
}

function splitName(fullName: string | null | undefined) {
  const parts = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first: '', last: '' };
  if (parts.length === 1) return { first: parts[0], last: '' };
  return { first: parts.slice(0, -1).join(' '), last: parts[parts.length - 1] };
}

export function SettingsView({
  profile,
  dark,
  onToggleDark,
  onProfileUpdated,
}: SettingsViewProps) {
  const [tab, setTab] = useState<SettingsTab>('profil');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  // Profil & Avatar
  const parts = splitName(profile.full_name);
  const [firstName, setFirstName] = useState(profile.first_name ?? parts.first);
  const [lastName, setLastName] = useState(profile.last_name ?? parts.last);
  const [company, setCompany] = useState(profile.company ?? '');
  const [position, setPosition] = useState(profile.position ?? '');
  const [avatarColor, setAvatarColor] = useState(AVATAR_COLORS[0]);
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(null);

  // Bildirimler
  const [prefs, setPrefs] = useState<NotificationPrefs>(DEFAULT_PREFS);

  // Ekip
  const [team, setTeam] = useState<Profile[]>([]);

  // Güvenlik
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    try {
      const savedColor = localStorage.getItem(`raumops_avatar_color_${profile.id}`);
      if (savedColor) setAvatarColor(savedColor);
      const savedImg = localStorage.getItem(`raumops_avatar_img_${profile.id}`);
      if (savedImg) setAvatarDataUrl(savedImg);
      const savedPrefs = localStorage.getItem(`raumops_notif_prefs_${profile.id}`);
      if (savedPrefs) setPrefs({ ...DEFAULT_PREFS, ...JSON.parse(savedPrefs) });
    } catch {
      // ignore localStorage errors
    }
  }, [profile.id]);

  useEffect(() => {
    if (tab !== 'ekip') return;
    supabase
      .from('profiles')
      .select('id,email,full_name,first_name,last_name,role,customer_role,company,position,plan,plan_status')
      .order('full_name')
      .limit(100)
      .then(({ data }) => {
        setTeam((data ?? []) as Profile[]);
      });
  }, [tab]);

  const showNotice = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 4500);
  };

  const initials = `${firstName || profile.full_name || profile.email} ${lastName}`
    .trim()
    .split(/\s+/)
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) {
      showNotice('err', 'Avatar görseli en fazla 1.5 MB olmalıdır.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      setAvatarDataUrl(result);
      localStorage.setItem(`raumops_avatar_img_${profile.id}`, result);
      showNotice('ok', 'Avatar görseli güncellendi.');
    };
    reader.readAsDataURL(file);
  };

  const handlePickColor = (color: string) => {
    setAvatarColor(color);
    setAvatarDataUrl(null);
    localStorage.setItem(`raumops_avatar_color_${profile.id}`, color);
    localStorage.removeItem(`raumops_avatar_img_${profile.id}`);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const f = firstName.trim();
      const l = lastName.trim();
      const combined = `${f} ${l}`.trim();

      const { data, error } = await supabase
        .from('profiles')
        .update({
          first_name: f,
          last_name: l,
          full_name: combined || profile.full_name,
          company: company.trim(),
          position: position.trim(),
        })
        .eq('id', profile.id)
        .select()
        .single();

      if (error) throw error;
      await supabase.auth.updateUser({
        data: { first_name: f, last_name: l, full_name: combined },
      });
      if (data) onProfileUpdated?.(data as Profile);
      showNotice('ok', 'Profil bilgileriniz kaydedildi.');
    } catch (err) {
      showNotice('err', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleSavePrefs = () => {
    localStorage.setItem(`raumops_notif_prefs_${profile.id}`, JSON.stringify(prefs));
    showNotice('ok', 'Bildirim tercihleriniz kaydedildi.');
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      showNotice('err', 'Yeni şifre en az 6 karakter olmalıdır.');
      return;
    }
    if (newPassword !== confirmPassword) {
      showNotice('err', 'Şifreler birbiriyle eşleşmiyor.');
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword('');
      setConfirmPassword('');
      showNotice('ok', 'Şifreniz başarıyla güncellendi.');
    } catch (err) {
      showNotice('err', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const planLabel = (profile.plan || 'free').toUpperCase();
  const planStatus = profile.plan_status === 'active' ? 'Aktif' : profile.plan_status || 'Standart';

  return (
    <div className="space-y-5">
      {/* Üst Sekme Çubuğu (Inside Pages) */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-zinc-200 dark:border-zinc-800">
        {SETTINGS_TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`relative flex items-center gap-2 whitespace-nowrap px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'text-zinc-950 dark:text-white'
                  : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
              {active && (
                <span className="absolute inset-x-1 bottom-0 h-[2.5px] rounded-t-full bg-amber-500" />
              )}
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
            notice.type === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* 1. PROFİL & AVATAR */}
      {tab === 'profil' && (
        <form onSubmit={handleSaveProfile} className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="p-5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4">
            <div className="text-sm font-bold">Profil Fotoğrafı & Avatar</div>
            <div className="flex flex-col items-center gap-3 py-2">
              {avatarDataUrl ? (
                <img
                  src={avatarDataUrl}
                  alt="Avatar"
                  className="h-24 w-24 rounded-full object-cover ring-2 ring-zinc-200 dark:ring-zinc-700"
                />
              ) : (
                <div
                  className="flex h-24 w-24 items-center justify-center rounded-full text-2xl font-bold text-white shadow-sm"
                  style={{ backgroundColor: avatarColor }}
                >
                  {initials}
                </div>
              )}

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800">
                <Camera className="h-3.5 w-3.5" /> Fotoğraf Yükle
                <input type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
              </label>

              <div className="flex items-center gap-2 pt-1">
                {AVATAR_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => handlePickColor(c)}
                    className="flex h-6 w-6 items-center justify-center rounded-full ring-2 ring-offset-2 ring-offset-white dark:ring-offset-zinc-900 transition cursor-pointer"
                    style={{ backgroundColor: c, outlineColor: c }}
                    title="Avatar rengi seç"
                  >
                    {!avatarDataUrl && avatarColor === c && <Check className="h-3 w-3 text-white" />}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-zinc-500 text-center">
                JPG, PNG veya WebP • Maks. 1.5 MB
              </p>
            </div>
          </Card>

          <Card className="p-5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4 lg:col-span-2">
            <div className="text-sm font-bold">Kişisel Bilgiler</div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <label className="flex flex-col gap-1">
                <span className="text-zinc-500 font-medium">Ad</span>
                <input
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="h-9 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-zinc-500 font-medium">Soyad</span>
                <input
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="h-9 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3"
                />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="text-zinc-500 font-medium">E-posta Adresi</span>
                <input
                  value={profile.email || ''}
                  disabled
                  className="h-9 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-950/60 px-3 text-zinc-500 cursor-not-allowed"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-zinc-500 font-medium">Şirket / Kurum</span>
                <input
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="Firma adı"
                  className="h-9 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-zinc-500 font-medium">Görev / Ünvan</span>
                <input
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  placeholder="Örn: Proje Müdürü"
                  className="h-9 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3"
                />
              </label>
            </div>
            <div className="flex justify-end pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <Button type="submit" disabled={saving} className="bg-amber-500 hover:bg-amber-600 text-zinc-950 font-semibold text-xs">
                {saving ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet'}
              </Button>
            </div>
          </Card>
        </form>
      )}

      {/* 2. ABONELİK & PLAN */}
      {tab === 'abonelik' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="p-5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3 lg:col-span-2">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-bold">Mevcut Abonelik Planınız</div>
                <div className="text-xs text-zinc-500 mt-0.5">Tüm RaumOps ERP modülleri için erişim durumu</div>
              </div>
              <Badge variant={profile.plan_status === 'active' || profile.role === 'admin' ? 'success' : 'secondary'}>
                {profile.role === 'admin' ? 'Admin (Tam Erişim)' : planStatus}
              </Badge>
            </div>
            <div className="flex items-baseline gap-2 pt-2">
              <span className="text-3xl font-extrabold tracking-tight text-amber-500">{planLabel}</span>
              <span className="text-xs text-zinc-500">plan</span>
            </div>
            <ul className="grid grid-cols-1 gap-2 pt-2 text-xs text-zinc-600 dark:text-zinc-300 sm:grid-cols-2">
              <li className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-emerald-500" /> Çok projeli şantiye yönetimi</li>
              <li className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-emerald-500" /> Akıllı Poz Kütüphanesi & Dedektifi</li>
              <li className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-emerald-500" /> Sözleşme & Hakediş modülü</li>
              <li className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-emerald-500" /> PDF / Excel raporlama</li>
            </ul>
            <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800">
              <Link href="/planlar">
                <Button size="sm" className="bg-amber-500 hover:bg-amber-600 text-zinc-950 font-semibold text-xs">
                  Planları İncele / Yükselt
                </Button>
              </Link>
            </div>
          </Card>

          <Card className="p-5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2 text-xs">
            <div className="text-sm font-bold">Hesap Özeti</div>
            <div className="flex justify-between py-1.5 border-b border-zinc-100 dark:border-zinc-800">
              <span className="text-zinc-500">Rol</span>
              <span className="font-semibold">{profile.role === 'admin' ? 'Yönetici (Admin)' : profile.customer_role || 'Kullanıcı'}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-zinc-100 dark:border-zinc-800">
              <span className="text-zinc-500">Kullanıcı Kodu</span>
              <span className="font-mono">{profile.user_code || '-'}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-zinc-500">E-posta</span>
              <span className="truncate max-w-[160px]">{profile.email}</span>
            </div>
          </Card>
        </div>
      )}

      {/* 3. BİLDİRİM TERCİHLERİ */}
      {tab === 'bildirim' && (
        <Card className="p-5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4">
          <div className="text-sm font-bold">Bildirim Tercihleri</div>
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
            {([
              ['emailDigest', 'Günlük E-posta Özeti', 'Şantiye ilerleme ve kritik aksiyonların günlük özeti'],
              ['hakedisApproval', 'Hakediş Onay Bildirimleri', 'Yeni hakediş onay beklediğinde veya onaylandığında uyar'],
              ['contractExpiry', 'Sözleşme & Teminat Uyarıları', 'Vadesi 30 günden az kalan sözleşme ve teminat mektupları'],
              ['pozUpdates', 'Poz & Fiyat Güncelleme Uyarıları', 'Resmî kaynaklarda yeni fiyat kitabı yayımlandığında bildir'],
              ['taskMentions', 'Görev & Ekip Atamaları', 'Size yeni bir görev veya yorum atandığında bildir'],
            ] as const).map(([key, title, desc]) => (
              <div key={key} className="flex items-center justify-between gap-4 py-3">
                <div>
                  <div className="font-semibold text-zinc-900 dark:text-zinc-100">{title}</div>
                  <div className="text-[11px] text-zinc-500">{desc}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setPrefs((p) => ({ ...p, [key]: !p[key] }))}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer ${
                    prefs[key] ? 'bg-amber-500' : 'bg-zinc-300 dark:bg-zinc-700'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      prefs[key] ? 'left-[22px]' : 'left-0.5'
                    }`}
                  />
                </button>
              </div>
            ))}
          </div>
          <div className="flex justify-end pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <Button size="sm" onClick={handleSavePrefs} className="bg-amber-500 hover:bg-amber-600 text-zinc-950 font-semibold text-xs">
              Tercihleri Kaydet
            </Button>
          </div>
        </Card>
      )}

      {/* 4. EKİP BİLGİLERİ */}
      {tab === 'ekip' && (
        <Card className="p-5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-bold">Ekip Üyeleri ({team.length})</div>
              <div className="text-xs text-zinc-500">Sistemde kayıtlı aktif kullanıcılar ve rolleri</div>
            </div>
            {profile.role === 'admin' && (
              <Link href="/admin">
                <Button size="sm" variant="outline" className="text-xs">
                  Admin Panelinde Yönet
                </Button>
              </Link>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500">
                <tr>
                  <th className="py-2 pr-3">Ad Soyad</th>
                  <th className="py-2 pr-3">E-posta</th>
                  <th className="py-2 pr-3">Şirket / Görev</th>
                  <th className="py-2">Rol</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {team.length === 0 ? (
                  <tr><td colSpan={4} className="py-6 text-center text-zinc-500">Ekip bilgisi yükleniyor...</td></tr>
                ) : (
                  team.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2.5 pr-3 font-semibold">{m.full_name || `${m.first_name || ''} ${m.last_name || ''}`.trim() || '-'}</td>
                      <td className="py-2.5 pr-3 text-zinc-500">{m.email}</td>
                      <td className="py-2.5 pr-3">{m.company || '-'} {m.position ? `• ${m.position}` : ''}</td>
                      <td className="py-2.5">
                        <Badge variant={m.role === 'admin' ? 'warning' : 'outline'}>
                          {m.role === 'admin' ? 'Admin' : m.customer_role || 'Kullanıcı'}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 5. GÖRÜNÜM & GÜVENLİK */}
      {tab === 'guvenlik' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="p-5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4">
            <div className="text-sm font-bold">Görünüm ve Tema</div>
            <div className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 p-4">
              <div className="text-xs">
                <div className="font-semibold">Arayüz Teması</div>
                <div className="text-zinc-500 mt-0.5">{dark ? 'Koyu tema (Zinc) aktif' : 'Açık tema aktif'}</div>
              </div>
              <Button variant="outline" size="sm" onClick={onToggleDark} className="gap-1.5 text-xs">
                {dark ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5" />}
                {dark ? 'Açık Temaya Geç' : 'Koyu Temaya Geç'}
              </Button>
            </div>
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 text-xs space-y-1">
              <div className="font-semibold">Bölgesel Formatlar</div>
              <div className="text-zinc-500">Dil: Türkçe (`tr-TR`) • Para Birimi: TRY (`₺`) • Saat Dilimi: Europe/Istanbul</div>
            </div>
          </Card>

          <Card className="p-5 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold">
              <KeyRound className="h-4 w-4 text-amber-500" /> Şifre Değiştir
            </div>
            <form onSubmit={handleChangePassword} className="space-y-3 text-xs">
              <label className="flex flex-col gap-1">
                <span className="text-zinc-500">Yeni Şifre</span>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="En az 6 karakter"
                  className="h-9 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-zinc-500">Yeni Şifre (Tekrar)</span>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Yeni şifreyi tekrar girin"
                  className="h-9 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3"
                />
              </label>
              <Button type="submit" disabled={saving} className="bg-amber-500 hover:bg-amber-600 text-zinc-950 font-semibold text-xs">
                {saving ? 'Güncelleniyor...' : 'Şifreyi Güncelle'}
              </Button>
            </form>
          </Card>
        </div>
      )}

      {/* 6. YETKİ & ROLLER */}
      {tab === 'yetki' && (
        <PermissionsManagerPanel
          canManage={resolveUnifiedRole(profile) === 'sistem_yoneticisi' || profile.role === 'admin'}
        />
      )}

      {/* 7. BEKLEYEN İŞLERİM & BİLDİRİMLER */}
      {tab === 'bekleyen-isler' && <PendingTasksPanel />}
    </div>
  );
}
