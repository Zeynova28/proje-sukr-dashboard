'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PlanGuard } from '@/components/auth/PlanGuard';
import { AppShell } from '@/components/layout/AppShell';
import { GreenBookWorkspace } from '@/components/green-book/GreenBookWorkspace';
import { supabase, type Project } from '@/lib/supabase';

function GreenBookInner({ initialProjectId }: { initialProjectId: string | null }) {
  return <GreenBookWorkspace initialProjectId={initialProjectId} />;
}

export default function YesilDefterPage() {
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
          onCreateProject={() => router.push('/zincir')}
          onDeleteProject={() => {}}
          activeTab="contracts"
          onSelectTab={() => router.push('/panel')}
          title="Yeşil Defter — Onaylı Metraj İcmali"
          subtitle="Yalnızca onaylı metrajlardan beslenir; elle imalat girişi yoktur, dönem kapandığında kilitlenir"
          profile={profile}
          onSignOut={handleSignOut}
        >
          <Suspense fallback={<div className="p-6 text-sm text-zinc-400">Yeşil Defter yükleniyor...</div>}>
            <GreenBookInner initialProjectId={projectId} />
          </Suspense>
        </AppShell>
      )}
    </PlanGuard>
  );
}
