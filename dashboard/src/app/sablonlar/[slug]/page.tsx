'use client';

import { Suspense, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { PlanGuard } from '@/components/auth/PlanGuard';
import { AppShell } from '@/components/layout/AppShell';
import { TemplateDetailView } from '@/components/templates/TemplateDetailView';
import { SYSTEM_PROJECT_TEMPLATES, type RichProjectTemplate } from '@/lib/projectTemplatesEngine';
import { supabase, type Project } from '@/lib/supabase';

function TemplateDetailInner() {
  const router = useRouter();
  const params = useParams<{ slug: string }>();
  const slug = params?.slug || '';
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [template, setTemplate] = useState<RichProjectTemplate | null>(
    () => SYSTEM_PROJECT_TEMPLATES.find((t) => t.slug === slug) ?? null
  );

  useEffect(() => {
    (async () => {
      const [{ data: projData }, { data: sess }] = await Promise.all([
        supabase.from('projects').select('*').order('created_at', { ascending: true }),
        supabase.auth.getSession(),
      ]);
      const list = (projData ?? []) as Project[];
      setProjects(list);
      setProjectId(list[0]?.id ?? null);

      const token = sess.session?.access_token;
      if (slug) {
        const res = await fetch(`/api/templates/${encodeURIComponent(slug)}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const json = await res.json();
        if (json.ok && json.template) setTemplate(json.template);
      }
    })();
  }, [slug]);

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
          title={template ? template.name : 'Şablon Detayı'}
          subtitle="Yapı organizasyonu, mahal şablonları, imalat kategorileri ve takip yöntemleri"
          profile={profile}
          onSignOut={handleSignOut}
        >
          {template ? (
            <TemplateDetailView template={template} />
          ) : (
            <div className="p-8 text-center text-sm text-zinc-400">Şablon bulunamadı.</div>
          )}
        </AppShell>
      )}
    </PlanGuard>
  );
}

export default function TemplateDetailPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-zinc-950 text-xs text-zinc-400">Şablon yükleniyor...</div>}>
      <TemplateDetailInner />
    </Suspense>
  );
}
