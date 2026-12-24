'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PlanGuard } from '@/components/auth/PlanGuard';
import { AppShell } from '@/components/layout/AppShell';
import { ProjectTemplatesLibrary } from '@/components/templates/ProjectTemplatesLibrary';
import { supabase, type Project } from '@/lib/supabase';

export default function ProjectTemplatesPage() {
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
          onCreateProject={() => router.push('/sablonlar')}
          onDeleteProject={() => {}}
          activeTab="modeling"
          onSelectTab={() => router.push('/panel')}
          title="Proje Şablonları"
          subtitle="10 inşaat kategorisi, görsel mimari katalog ve 7 adımlı otomatik proje kurulum sihirbazı"
          profile={profile}
          onSignOut={handleSignOut}
        >
          <ProjectTemplatesLibrary />
        </AppShell>
      )}
    </PlanGuard>
  );
}
