'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PlanGuard } from '@/components/auth/PlanGuard';
import { AppShell } from '@/components/layout/AppShell';
import { HakedisWorkspace } from '@/components/hakedis/HakedisWorkspace';
import { supabase, type Project } from '@/lib/supabase';

function HakedisInner({ initialProjectId }: { initialProjectId: string | null }) {
  return <HakedisWorkspace initialProjectId={initialProjectId} />;
}

export default function HakedisHesabiPage() {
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
          title="Hakediş Hesabı — Çarşaf › İcmal › Arka Kapak"
          subtitle="Miktar yalnızca kapalı Yeşil Defter'den, fiyat yalnızca sözleşmeden gelir; elle tutar yazılamaz"
          profile={profile}
          onSignOut={handleSignOut}
        >
          <Suspense fallback={<div className="p-6 text-sm text-zinc-400">Hakediş Hesabı yükleniyor...</div>}>
            <HakedisInner initialProjectId={projectId} />
          </Suspense>
        </AppShell>
      )}
    </PlanGuard>
  );
}
