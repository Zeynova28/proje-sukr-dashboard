'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PlanGuard } from '@/components/auth/PlanGuard';
import { AppShell } from '@/components/layout/AppShell';
import { MasterCardsHub } from '@/components/cards/MasterCardsHub';
import { supabase, type Project } from '@/lib/supabase';

export default function MasterCardsPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [dark, setDark] = useState(true);

  useEffect(() => {
    setDark(document.documentElement.classList.contains('dark'));
    (async () => {
      const { data } = await supabase.from('projects').select('*').order('created_at', { ascending: true });
      const list = (data ?? []) as Project[];
      setProjects(list);
      setProjectId(list[0]?.id ?? null);
    })();
  }, []);

  const toggleDark = useCallback(() => {
    setDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      return next;
    });
  }, []);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.replace('/giris');
  };

  return (
    <PlanGuard>
      {(profile) => (
        <AppShell
          projects={projects}
          projectId={projectId}
          onSelectProject={setProjectId}
          onCreateProject={() => router.push('/overview')}
          onDeleteProject={() => {}}
          activeTab="panel"
          onSelectTab={() => router.push('/panel')}
          title="Firma, Cari ve Mahal Kartları"
          subtitle="Şirket bilgileri, işveren/taşeron cari kartları ve Proje > Blok > Kat > Mahal hiyerarşisi"
          profile={profile}
          onSignOut={handleSignOut}
        >
          <MasterCardsHub />
        </AppShell>
      )}
    </PlanGuard>
  );
}
