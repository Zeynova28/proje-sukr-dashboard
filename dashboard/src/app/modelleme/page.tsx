'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PlanGuard } from '@/components/auth/PlanGuard';
import { AppShell } from '@/components/layout/AppShell';
import { DynamicProjectModelingHub } from '@/components/modeling/DynamicProjectModelingHub';
import { supabase, type Project } from '@/lib/supabase';

export default function DynamicModelingPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('projects').select('*').order('created_at', { ascending: true });
      const list = (data ?? []) as Project[];
      setProjects(list);
      setProjectId(list[0]?.id ?? null);
    })();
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
          activeTab="modeling"
          onSelectTab={() => router.push('/panel')}
          title="Dinamik Proje Modelleme & İmalat Takibi"
          subtitle="Sınırsız yapı ağacı, bağımsız blok/kat/mahal editörü, imalat eşleştirme motoru ve 5 görünümlü takip haritası"
          profile={profile}
          onSignOut={handleSignOut}
        >
          <DynamicProjectModelingHub projectId={projectId} />
        </AppShell>
      )}
    </PlanGuard>
  );
}
