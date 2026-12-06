'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { HugeiconsIcon } from '@hugeicons/react';
import { LockKeyIcon, Logout01Icon, SparklesIcon } from '@hugeicons/core-free-icons';
import { supabase, type Profile } from '@/lib/supabase';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export function hasPaidAccess(profile: Profile | null): boolean {
  if (!profile) return false;
  if (profile.role === 'admin') return true;
  return profile.plan !== 'free' && profile.plan_status === 'active';
}

export function PlanGuard({
  children,
  requireAdmin = false,
}: {
  children: (profile: Profile) => ReactNode;
  requireAdmin?: boolean;
}) {
  const router = useRouter();
  const routerRef = useRef(router);
  useEffect(() => {
    routerRef.current = router;
  }, [router]);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.user) {
        routerRef.current.replace('/giris');
        return;
      }

      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .single();

      if (!active) return;

      if (error || !data) {
        setErrorMsg(
          error?.message ||
            'Profil bilgisi bulunamadı. Supabase üzerinde profiles tablosunun kurulu olduğundan emin olun.'
        );
        setLoading(false);
        return;
      }

      setProfile(data as Profile);
      setLoading(false);
    };

    load();
    return () => {
      active = false;
    };
  }, []);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.replace('/giris');
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fafafa] dark:bg-zinc-950 text-xs text-zinc-500">
        Oturum ve abonelik planı doğrulanıyor...
      </div>
    );
  }

  if (errorMsg || !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fafafa] dark:bg-zinc-950 p-4">
        <Widget className="w-full max-w-md">
          <WidgetHeader
            icon={<HugeiconsIcon icon={LockKeyIcon} size={16} />}
            title="Erişim Doğrulanamadı"
            subtitle="Profil veya veritabanı hatası"
            tint="red"
          />
          <p className="mt-4 text-xs text-zinc-600 dark:text-zinc-400">{errorMsg}</p>
          <div className="mt-5 flex gap-2">
            <Link href="/" className="flex-1">
              <Button variant="outline" size="sm" className="w-full">
                Ana Sayfa
              </Button>
            </Link>
            <Button variant="default" size="sm" onClick={handleSignOut} className="flex-1">
              Çıkış Yap
            </Button>
          </div>
        </Widget>
      </div>
    );
  }

  if (requireAdmin && profile.role !== 'admin') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fafafa] dark:bg-zinc-950 p-4">
        <Widget className="w-full max-w-md">
          <WidgetHeader
            icon={<HugeiconsIcon icon={LockKeyIcon} size={16} />}
            title="Yetkisiz Erişim"
            subtitle="Yalnızca yöneticiler erişebilir"
            tint="red"
          />
          <p className="mt-4 text-xs text-zinc-600 dark:text-zinc-400">
            Bu sayfayı görüntülemek için <strong>Admin</strong> yetkisine sahip olmanız gerekir.
          </p>
          <div className="mt-5 flex gap-2">
            <Link href="/overview" className="flex-1">
              <Button variant="default" size="sm" className="w-full">
                Panele Dön
              </Button>
            </Link>
          </div>
        </Widget>
      </div>
    );
  }

  if (!hasPaidAccess(profile)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fafafa] dark:bg-zinc-950 p-4">
        <Widget className="w-full max-w-lg">
          <WidgetHeader
            icon={<HugeiconsIcon icon={SparklesIcon} size={16} />}
            title="Ücretli Plan Gerekli"
            subtitle={profile.email}
            tint="amber"
            extra={<Badge variant="warning">Ücretsiz Plan</Badge>}
          />
          <p className="mt-4 text-sm text-zinc-700 dark:text-zinc-300">
            Şantiye Yönetim Paneli yalnızca aktif <strong>Pro</strong> veya{' '}
            <strong>Kurumsal</strong> plana sahip kullanıcıların erişimine açıktır.
          </p>
          <div className="mt-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 p-3.5 text-xs text-zinc-600 dark:text-zinc-400 space-y-1">
            <div>
              <strong>Mevcut Plan:</strong> {profile.plan.toUpperCase()} ({profile.plan_status})
            </div>
            <div>
              Plan aktivasyonu için yöneticinizle iletişime geçin veya ana sayfadan planları
              inceleyin.
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/#planlar" className="flex-1">
              <Button variant="default" size="sm" className="w-full">
                Planları İncele
              </Button>
            </Link>
            <Button variant="outline" size="sm" onClick={handleSignOut}>
              <HugeiconsIcon icon={Logout01Icon} size={14} />
              Çıkış Yap
            </Button>
          </div>
        </Widget>
      </div>
    );
  }

  return <>{children(profile)}</>;
}
