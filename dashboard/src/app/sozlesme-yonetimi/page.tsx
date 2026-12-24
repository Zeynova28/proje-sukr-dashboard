'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PlanGuard } from '@/components/auth/PlanGuard';
import { AppShell } from '@/components/layout/AppShell';
import { UnifiedChainWorkspace } from '@/components/chain/UnifiedChainWorkspace';
import { supabase, type Project } from '@/lib/supabase';

export default function ContractManagementPage() {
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
          activeTab="contracts"
          onSelectTab={() => router.push('/panel')}
          title="Sözleşme ve Metraj Zinciri"
          subtitle="Proje › Sözleşme › Sözleşme Pozu › Mahal › Metraj › Onay (gerçek veritabanı)"
          profile={profile}
          onSignOut={handleSignOut}
        >
          <UnifiedChainWorkspace initialProjectId={projectId} />
        </AppShell>
      )}
    </PlanGuard>
  );
}
