'use client';

import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Building2,
  Check,
  Crown,
  Mail,
  Pencil,
  Phone,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { AnimatedNumber } from '@/components/ui/animated-number';
import type { Block, CustomerRole, Profile, Project } from '@/lib/supabase';

export interface AgencyMember {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  position: string;
  customerRole: CustomerRole;
  assignedBlock: string;
  status: 'active' | 'invited';
  addedAt: string;
}

export interface AgencyInfo {
  companyName: string;
  taxNo: string;
  phone: string;
  email: string;
  address: string;
}

const ROLE_LABELS: Record<CustomerRole, string> = {
  muteahhit: 'Müteahhit (Team Leader)',
  sef: 'Şef (Yönetici)',
  isci: 'İşçi',
};

export function AgencyManagementView({
  project,
  blocks,
  profile,
  searchQuery = '',
  addModalOpen = false,
  onCloseAddModal,
}: {
  project: Project | undefined;
  blocks: Block[];
  profile: Profile;
  searchQuery?: string;
  addModalOpen?: boolean;
  onCloseAddModal?: () => void;
}) {
  const storageKey = project ? `proje_sukr_agency_${project.id}` : 'proje_sukr_agency_default';

  const [agency, setAgency] = useState<AgencyInfo>({
    companyName: profile.company || `${project?.name ?? 'Şantiye'} Müteahhitlik`,
    taxNo: '',
    phone: '',
    email: profile.email,
    address: project?.location || '',
  });
  const [members, setMembers] = useState<AgencyMember[]>([]);
  const [roleFilter, setRoleFilter] = useState<'all' | CustomerRole>('all');
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  // Member Modal
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<AgencyMember | null>(null);
  const [mFirstName, setMFirstName] = useState('');
  const [mLastName, setMLastName] = useState('');
  const [mEmail, setMEmail] = useState('');
  const [mPhone, setMPhone] = useState('');
  const [mPosition, setMPosition] = useState('');
  const [mRole, setMRole] = useState<CustomerRole>('isci');
  const [mBlock, setMBlock] = useState('Tüm Bloklar');
  const [mStatus, setMStatus] = useState<'active' | 'invited'>('active');

  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const raw = localStorage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as { agency?: AgencyInfo; members?: AgencyMember[] };
          if (parsed.agency) setAgency(parsed.agency);
          if (parsed.members) setMembers(parsed.members);
        } else {
          setMembers([]);
        }
      } catch {
        setMembers([]);
      }
    }, 0);
    return () => clearTimeout(id);
  }, [storageKey]);

  useEffect(() => {
    if (!addModalOpen) return;
    const id = setTimeout(() => {
      setEditingMember(null);
      setMFirstName('');
      setMLastName('');
      setMEmail('');
      setMPhone('');
      setMPosition('');
      setMRole('sef');
      setMBlock('Tüm Bloklar');
      setMStatus('active');
      setMemberModalOpen(true);
      onCloseAddModal?.();
    }, 0);
    return () => clearTimeout(id);
  }, [addModalOpen, onCloseAddModal]);

  const persist = (nextAgency: AgencyInfo, nextMembers: AgencyMember[]) => {
    setAgency(nextAgency);
    setMembers(nextMembers);
    try {
      localStorage.setItem(storageKey, JSON.stringify({ agency: nextAgency, members: nextMembers }));
    } catch {
      // ignore
    }
  };

  const handleSaveAgency = (e: React.FormEvent) => {
    e.preventDefault();
    persist(agency, members);
    setSavedBanner('Ajans / Firma bilgileri kaydedildi.');
    setTimeout(() => setSavedBanner(null), 2500);
  };

  const openEditMember = (m: AgencyMember) => {
    setEditingMember(m);
    setMFirstName(m.firstName);
    setMLastName(m.lastName);
    setMEmail(m.email);
    setMPhone(m.phone);
    setMPosition(m.position);
    setMRole(m.customerRole);
    setMBlock(m.assignedBlock);
    setMStatus(m.status);
    setMemberModalOpen(true);
  };

  const handleSaveMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mFirstName.trim() || !mLastName.trim()) return;
    if (editingMember) {
      const next = members.map((x) =>
        x.id === editingMember.id
          ? {
              ...x,
              firstName: mFirstName.trim(),
              lastName: mLastName.trim(),
              email: mEmail.trim(),
              phone: mPhone.trim(),
              position: mPosition.trim(),
              customerRole: mRole,
              assignedBlock: mBlock,
              status: mStatus,
            }
          : x
      );
      persist(agency, next);
    } else {
      const item: AgencyMember = {
        id: crypto.randomUUID(),
        firstName: mFirstName.trim(),
        lastName: mLastName.trim(),
        email: mEmail.trim(),
        phone: mPhone.trim(),
        position: mPosition.trim(),
        customerRole: mRole,
        assignedBlock: mBlock,
        status: mStatus,
        addedAt: new Date().toISOString(),
      };
      persist(agency, [item, ...members]);
    }
    setMemberModalOpen(false);
  };

  const handleDeleteMember = (id: string) => {
    if (!confirm('Bu ekip üyesi listeden kaldırılsın mı?')) return;
    persist(
      agency,
      members.filter((m) => m.id !== id)
    );
  };

  const counts = useMemo(() => {
    let leaders = 0;
    let chiefs = 0;
    let workers = 0;
    members.forEach((m) => {
      if (m.customerRole === 'muteahhit') leaders += 1;
      else if (m.customerRole === 'sef') chiefs += 1;
      else workers += 1;
    });
    return { total: members.length, leaders, chiefs, workers };
  }, [members]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((m) => {
      if (roleFilter !== 'all' && m.customerRole !== roleFilter) return false;
      if (!q) return true;
      return (
        m.firstName.toLowerCase().includes(q) ||
        m.lastName.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.position.toLowerCase().includes(q) ||
        m.assignedBlock.toLowerCase().includes(q)
      );
    });
  }, [members, roleFilter, searchQuery]);

  return (
    <div className="space-y-5">
      {savedBanner && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
          <Check className="h-4 w-4" />
          <span>{savedBanner}</span>
        </div>
      )}

      {/* Özet KPI Kartları */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Widget index={0} className="!p-4">
          <WidgetHeader
            icon={<Users className="h-4 w-4" />}
            title="Toplam Ekip Üyesi"
            subtitle={project?.name ?? 'Aktif Proje'}
            tint="blue"
            extra={
              <span className="text-xl font-bold">
                <AnimatedNumber value={counts.total} />
              </span>
            }
          />
        </Widget>
        <Widget index={1} className="!p-4">
          <WidgetHeader
            icon={<Crown className="h-4 w-4" />}
            title="Müteahhit (Lider)"
            subtitle="Team Leader"
            tint="purple"
            extra={
              <span className="text-xl font-bold">
                <AnimatedNumber value={counts.leaders} />
              </span>
            }
          />
        </Widget>
        <Widget index={2} className="!p-4">
          <WidgetHeader
            icon={<Building2 className="h-4 w-4" />}
            title="Şef (Yönetici)"
            subtitle="Saha / Teknik Ofis"
            tint="green"
            extra={
              <span className="text-xl font-bold">
                <AnimatedNumber value={counts.chiefs} />
              </span>
            }
          />
        </Widget>
        <Widget index={3} className="!p-4">
          <WidgetHeader
            icon={<Users className="h-4 w-4" />}
            title="İşçi"
            subtitle="Aktif saha personeli"
            tint="amber"
            extra={
              <span className="text-xl font-bold">
                <AnimatedNumber value={counts.workers} />
              </span>
            }
          />
        </Widget>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Ajans / Firma Profili */}
        <Card className="p-4 space-y-3 text-xs lg:col-span-1">
          <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-2.5">
            <span className="font-semibold text-sm">Ajans / Firma Bilgileri</span>
            <Badge variant="default">{profile.plan.toUpperCase()}</Badge>
          </div>

          <form onSubmit={handleSaveAgency} className="space-y-3">
            <div>
              <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                Şirket / Ajans Adı
              </label>
              <input
                type="text"
                value={agency.companyName}
                onChange={(e) => setAgency({ ...agency, companyName: e.target.value })}
                className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                  Vergi No
                </label>
                <input
                  type="text"
                  value={agency.taxNo}
                  onChange={(e) => setAgency({ ...agency, taxNo: e.target.value })}
                  placeholder="10 haneli"
                  className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                  Telefon
                </label>
                <input
                  type="tel"
                  value={agency.phone}
                  onChange={(e) => setAgency({ ...agency, phone: e.target.value })}
                  placeholder="0212..."
                  className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                Kurumsal E-posta
              </label>
              <input
                type="email"
                value={agency.email}
                onChange={(e) => setAgency({ ...agency, email: e.target.value })}
                className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                Adres / Şantiye Ofisi
              </label>
              <textarea
                rows={2}
                value={agency.address}
                onChange={(e) => setAgency({ ...agency, address: e.target.value })}
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 p-2.5"
              />
            </div>
            <Button type="submit" size="sm" className="w-full">
              Firma Bilgilerini Kaydet
            </Button>
          </form>
        </Card>

        {/* Ekip Üyeleri Tablosu */}
        <Card className="overflow-hidden lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 px-4 py-3 text-xs">
            <span className="font-semibold">Şantiye Ekibi & Rol Atamaları ({filtered.length})</span>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'all' | CustomerRole)}
              className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2.5 text-xs"
            >
              <option value="all">Tüm Roller</option>
              <option value="muteahhit">Müteahhit (Team Leader)</option>
              <option value="sef">Şef (Yönetici)</option>
              <option value="isci">İşçi</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-[11px] uppercase text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5">Ad Soyad</th>
                  <th className="px-4 py-2.5">Rol & Pozisyon</th>
                  <th className="px-4 py-2.5">Sorumlu Blok</th>
                  <th className="px-4 py-2.5">İletişim</th>
                  <th className="px-4 py-2.5">Durum</th>
                  <th className="px-4 py-2.5 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-zinc-500">
                      Henüz ekip üyesi eklenmemiş. Sağ üstteki <strong>+ Üye Ekle</strong> butonunu kullanabilirsiniz.
                    </td>
                  </tr>
                ) : (
                  filtered.map((m) => (
                    <tr key={m.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/40">
                      <td className="px-4 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">
                        {m.firstName} {m.lastName}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge
                          variant={
                            m.customerRole === 'muteahhit'
                              ? 'default'
                              : m.customerRole === 'sef'
                                ? 'success'
                                : 'secondary'
                          }
                        >
                          {ROLE_LABELS[m.customerRole]}
                        </Badge>
                        {m.position && (
                          <div className="mt-0.5 text-[11px] text-zinc-500">{m.position}</div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-400">
                        {m.assignedBlock}
                      </td>
                      <td className="px-4 py-2.5 text-[11px] text-zinc-500">
                        {m.email && (
                          <div className="flex items-center gap-1">
                            <Mail className="h-3 w-3" /> {m.email}
                          </div>
                        )}
                        {m.phone && (
                          <div className="flex items-center gap-1">
                            <Phone className="h-3 w-3" /> {m.phone}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge variant={m.status === 'active' ? 'success' : 'warning'}>
                          {m.status === 'active' ? 'Aktif' : 'Davetli'}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button variant="ghost" size="icon" onClick={() => openEditMember(m)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDeleteMember(m.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Üye Ekleme / Düzenleme Modalı */}
      <AnimatePresence>
        {memberModalOpen && (
          <motion.div
            key="agency-member-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMemberModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/55 p-4 backdrop-blur-[2px]"
          >
            <motion.div
              key="agency-member-panel"
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 px-5 py-3.5">
                <h3 className="text-sm font-semibold">
                  {editingMember ? 'Ekip Üyesini Düzenle' : 'Yeni Ekip Üyesi Ekle'}
                </h3>
                <Button type="button" variant="ghost" size="icon" onClick={() => setMemberModalOpen(false)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <form onSubmit={handleSaveMember} className="space-y-3.5 p-5 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-medium">Ad *</label>
                    <input
                      type="text"
                      required
                      value={mFirstName}
                      onChange={(e) => setMFirstName(e.target.value)}
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium">Soyad *</label>
                    <input
                      type="text"
                      required
                      value={mLastName}
                      onChange={(e) => setMLastName(e.target.value)}
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-medium">E-posta</label>
                    <input
                      type="email"
                      value={mEmail}
                      onChange={(e) => setMEmail(e.target.value)}
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium">Telefon</label>
                    <input
                      type="tel"
                      value={mPhone}
                      onChange={(e) => setMPhone(e.target.value)}
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-medium">Müşteri Rolü</label>
                    <select
                      value={mRole}
                      onChange={(e) => setMRole(e.target.value as CustomerRole)}
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
                    >
                      <option value="muteahhit">Müteahhit (Team Leader)</option>
                      <option value="sef">Şef (Yönetici)</option>
                      <option value="isci">İşçi</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-medium">Pozisyon</label>
                    <input
                      type="text"
                      value={mPosition}
                      onChange={(e) => setMPosition(e.target.value)}
                      placeholder="Örn: Kaba İnşaat Şefi"
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-medium">Sorumlu Blok</label>
                    <select
                      value={mBlock}
                      onChange={(e) => setMBlock(e.target.value)}
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
                    >
                      <option value="Tüm Bloklar">Tüm Bloklar</option>
                      {blocks.map((b) => (
                        <option key={b.id} value={b.name}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-medium">Durum</label>
                    <select
                      value={mStatus}
                      onChange={(e) => setMStatus(e.target.value as 'active' | 'invited')}
                      className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-2.5"
                    >
                      <option value="active">Aktif</option>
                      <option value="invited">Davet Bekliyor</option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-end gap-2 border-t border-zinc-100 dark:border-zinc-800 pt-3">
                  <Button type="button" variant="outline" size="sm" onClick={() => setMemberModalOpen(false)}>
                    İptal
                  </Button>
                  <Button type="submit" size="sm">
                    Kaydet
                  </Button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
