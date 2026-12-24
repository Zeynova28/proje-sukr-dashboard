'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PlanGuard } from '@/components/auth/PlanGuard';
import { AppShell } from '@/components/layout/AppShell';
import { HakedisManagementDashboard } from '@/components/hakedis/HakedisManagementDashboard';
import { supabase, type Project } from '@/lib/supabase';

export default function HakedisYonetimiPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('projects').select('*').order('created_at', { ascending: false });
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
          onCreateProject={() => router.push('/modelleme')}
          onDeleteProject={() => {}}
          activeTab="hakedis"
          onSelectTab={() => router.push('/panel')}
          title="Hakediş Yönetimi Paneli — KPI, SLA & Kanıt Zinciri"
          subtitle="5 KPI şeridi, %70 kümülatif icmal / %30 SLA kuyruğu & kesinti dağılımı ve 4 kayıt içi kanıt sekmesi"
          profile={profile}
          onSignOut={handleSignOut}
        >
          <HakedisManagementDashboard />
        </AppShell>
      )}
    </PlanGuard>
  );
}
