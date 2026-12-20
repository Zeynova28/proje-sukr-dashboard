'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase, type Profile, type Project } from '@/lib/supabase';
import { AppShell } from '@/components/layout/AppShell';
import { SettingsView } from '@/components/settings/SettingsView';
import type { DashboardTab } from '@/components/layout/Sidebar';

export default function SettingsPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [dark, setDark] = useState(true);

  useEffect(() => {
    const saved = localStorage.getItem('theme');
    setDark(saved !== 'light');

    (async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        router.replace('/giris');
        return;
      }
      const [{ data: prof }, { data: projs }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', userData.user.id).single(),
        supabase.from('projects').select('*').order('created_at', { ascending: false }),
      ]);
      setProfile((prof as Profile) ?? null);
      const list = (projs ?? []) as Project[];
      setProjects(list);
      if (list.length > 0) setProjectId(list[0].id);
      setLoading(false);
    })();
  }, [router]);

  const toggleDark = () => {
    setDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      localStorage.setItem('theme', next ? 'dark' : 'light');
      return next;
    });
  };

  const handleSelectTab = (tab: DashboardTab) => {
    const activeProject = projects.find((p) => p.id === projectId);
    if (activeProject?.code) {
      router.push(`/${activeProject.code}/${tab}`);
    } else {
      router.push('/overview');
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.replace('/giris');
  };

  return (
    <AppShell
      title="Ayarlar"
      subtitle="Profil, abonelik planı, bildirim tercihleri, ekip ve güvenlik ayarları"
      activeTab="panel"
      onSelectTab={handleSelectTab}
      projects={projects}
      projectId={projectId}
      onSelectProject={setProjectId}
      onCreateProject={() => router.push('/overview')}
      onDeleteProject={() => {}}
      profile={profile}
      onSignOut={handleSignOut}
    >
      {loading ? (
        <div className="py-12 text-center text-xs text-zinc-500">Ayarlar yükleniyor...</div>
      ) : profile ? (
        <SettingsView
          profile={profile}
          dark={dark}
          onToggleDark={toggleDark}
          onProfileUpdated={(next) => setProfile(next)}
        />
      ) : (
        <div className="py-12 text-center text-xs text-zinc-500">Kullanıcı profili bulunamadı.</div>
      )}
    </AppShell>
  );
}
