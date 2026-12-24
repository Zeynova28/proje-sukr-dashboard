'use client';

import { useEffect, useMemo, useState } from 'react';
import { Eye, Save, ShieldCheck } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  ALL_ACTIONS,
  ALL_RESOURCES,
  ALL_ROLES,
  DEFAULT_RBAC_MATRIX,
  type RbacAction,
  type RbacResource,
  type RoleOverride,
  type UnifiedRole,
} from '@/lib/rbac';
import {
  DraftStatusBadge,
  FieldError,
  SearchableSelect,
  StateGate,
  useUnsavedChangesGuard,
  type DraftState,
} from '@/components/ui/interactive-form';
import { supabase } from '@/lib/supabase';

const DRAFT_KEY = 'raumops_rbac_matrix_draft_v1';

interface PermissionsManagerPanelProps {
  canManage: boolean;
}

export function PermissionsManagerPanel({ canManage }: PermissionsManagerPanelProps) {
  const [selectedRole, setSelectedRole] = useState<UnifiedRole>('proje_muduru');
  const [previewMode, setPreviewMode] = useState(false);
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [reason, setReason] = useState('');
  const [draftState, setDraftState] = useState<DraftState>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Taslağı otomatik yükle
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { overrides?: Record<string, boolean>; reason?: string };
        if (parsed.overrides) setOverrides(parsed.overrides);
        if (parsed.reason) setReason(parsed.reason);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const diffList = useMemo(() => {
    const items: Array<{ role: UnifiedRole; resource: RbacResource; action: RbacAction; from: boolean; to: boolean }> = [];
    for (const [k, nextVal] of Object.entries(overrides)) {
      const [role, resource, action] = k.split(':') as [UnifiedRole, RbacResource, RbacAction];
      const defVal = Boolean(DEFAULT_RBAC_MATRIX[role]?.[resource]?.[action]?.allowed);
      if (defVal !== nextVal) {
        items.push({ role, resource, action, from: defVal, to: nextVal });
      }
    }
    return items;
  }, [overrides]);

  const hasChanges = diffList.length > 0;
  useUnsavedChangesGuard(hasChanges);

  // Taslak otomatik kaydı
  useEffect(() => {
    if (!hasChanges) return;
    setDraftState('saving');
    const id = window.setTimeout(() => {
      try {
        window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ overrides, reason }));
        setDraftState('saved');
        setLastSavedAt(new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }));
      } catch {
        setDraftState('dirty');
      }
    }, 400);
    return () => window.clearTimeout(id);
  }, [overrides, reason, hasChanges]);

  const getEffective = (role: UnifiedRole, resource: RbacResource, action: RbacAction): boolean => {
    const key = `${role}:${resource}:${action}`;
    if (key in overrides) return overrides[key];
    return Boolean(DEFAULT_RBAC_MATRIX[role]?.[resource]?.[action]?.allowed);
  };

  const toggleCell = (resource: RbacResource, action: RbacAction) => {
    if (!canManage || selectedRole === 'sistem_yoneticisi') return;
    const key = `${selectedRole}:${resource}:${action}`;
    const current = getEffective(selectedRole, resource, action);
    setOverrides((prev) => ({ ...prev, [key]: !current }));
    setFeedback(null);
  };

  const reasonError =
    hasChanges && reason.trim().length < 3
      ? 'Değişiklik gerekçesi en az 3 karakter olmalıdır.'
      : null;

  const handleSave = async () => {
    if (!hasChanges || reasonError) return;
    setSaving(true);
    setFeedback(null);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      const payload: RoleOverride[] = diffList.map((d) => ({
        role_key: d.role,
        resource_key: d.resource,
        action_key: d.action,
        allowed: d.to,
      }));
      const res = await fetch('/api/rbac/permissions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ overrides: payload, reason: reason.trim() }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setFeedback(`Hata: ${json.error || 'Yetkiler kaydedilemedi.'}`);
      } else {
        window.localStorage.removeItem(DRAFT_KEY);
        setDraftState('idle');
        setFeedback(`${diffList.length} yetki değişikliği denetim kaydıyla kaydedildi.`);
      }
    } catch (e) {
      setFeedback(`Hata: ${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <StateGate unauthorized={!canManage}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-amber-500" />
            <div>
              <h3 className="text-sm font-bold">Rol & Yetki Matrisi</h3>
              <p className="text-[11px] text-zinc-500">Varsayılan red / en az yetki. Sistem yöneticisi yetkileri kilitlidir.</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <DraftStatusBadge state={draftState} lastSavedAt={lastSavedAt} />
            <Button
              type="button"
              size="sm"
              variant={previewMode ? 'default' : 'outline'}
              onClick={() => setPreviewMode((v) => !v)}
              className="gap-1.5 text-xs"
            >
              <Eye className="h-3.5 w-3.5" />
              {previewMode ? 'Matrise Dön' : 'Bu Kullanıcı Neyi Görebilir?'}
            </Button>
          </div>
        </div>

        <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
          <label className="block text-xs font-semibold">Düzenlenecek / Önizlenecek Rol</label>
          <SearchableSelect
            value={selectedRole}
            onChange={(v) => setSelectedRole(v as UnifiedRole)}
            placeholder="Rol ara..."
            options={ALL_ROLES.map((r) => ({ value: r.key, label: r.label, sublabel: r.desc }))}
          />
        </Card>

        {previewMode ? (
          <Card className="p-4 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2">
            <div className="text-xs font-bold">
              Önizleme: <Badge variant="secondary">{ALL_ROLES.find((r) => r.key === selectedRole)?.label}</Badge>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {ALL_RESOURCES.map((res) => {
                const allowedActions = ALL_ACTIONS.filter((a) => getEffective(selectedRole, res.key, a.key));
                return (
                  <div key={res.key} className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-2.5 text-xs">
                    <div className="font-semibold">{res.label}</div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {allowedActions.length === 0 ? (
                        <span className="text-[11px] text-rose-500">Erişim Yok (Gizli)</span>
                      ) : (
                        allowedActions.map((a) => (
                          <Badge key={a.key} variant="outline" className="text-[10px]">
                            {a.label}
                          </Badge>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        ) : (
          <Card className="overflow-x-auto border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 text-[11px] text-zinc-500">
                <tr>
                  <th className="px-3 py-2.5">Kaynak / Modül</th>
                  {ALL_ACTIONS.map((a) => (
                    <th key={a.key} className="px-2 py-2.5 text-center">{a.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {ALL_RESOURCES.map((res) => (
                  <tr key={res.key}>
                    <td className="px-3 py-2 font-medium">{res.label}</td>
                    {ALL_ACTIONS.map((a) => {
                      const checked = getEffective(selectedRole, res.key, a.key);
                      const disabled = selectedRole === 'sistem_yoneticisi';
                      return (
                        <td key={a.key} className="px-2 py-2 text-center">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={disabled}
                            aria-label={`${res.label} - ${a.label}`}
                            onChange={() => toggleCell(res.key, a.key)}
                            className="h-4 w-4 accent-amber-500 cursor-pointer disabled:opacity-50"
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}

        {/* Kayıt Öncesi Değişiklik Özeti */}
        {hasChanges && (
          <Card className="p-4 border-amber-500/30 bg-amber-500/5 space-y-3">
            <div className="text-xs font-bold">Kayıt Öncesi Değişiklik Özeti ({diffList.length} değişiklik)</div>
            <ul className="space-y-1 text-[11px]">
              {diffList.map((d) => (
                <li key={`${d.role}:${d.resource}:${d.action}`}>
                  <strong>{d.role}</strong> · {d.resource} · {d.action}:{' '}
                  <span className={d.to ? 'text-emerald-500 font-semibold' : 'text-rose-500 font-semibold'}>
                    {d.from ? 'Açık' : 'Kapalı'} → {d.to ? 'Açık' : 'Kapalı'}
                  </span>
                </li>
              ))}
            </ul>
            <div>
              <label className="block text-[11px] font-semibold mb-1">Değişiklik Gerekçesi (Denetim Kaydı)</label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Örn: Proje müdürüne hakediş onay yetkisi tanımlandı"
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5 text-xs"
              />
              <FieldError error={reasonError} hint="Audit log için zorunludur." />
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" disabled={saving || Boolean(reasonError)} onClick={handleSave} className="gap-1.5 text-xs">
                <Save className="h-3.5 w-3.5" />
                {saving ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet'}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setOverrides({})} className="text-xs">
                Geri Al
              </Button>
            </div>
          </Card>
        )}

        {feedback && <p className="text-xs font-medium text-amber-500">{feedback}</p>}
      </div>
    </StateGate>
  );
}
