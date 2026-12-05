import { Suspense } from 'react';
import { redirect } from 'next/navigation';

async function AdminTabRedirect({ params }: { params: Promise<{ tab: string }> }): Promise<React.ReactNode> {
  const { tab } = await params;
  if (tab === 'settings') {
    redirect('/admin?tab=settings&settingsTab=site&sitePage=identity');
  }
  redirect(`/admin?tab=${encodeURIComponent(tab)}`);
}

export default function AdminTabPage({ params }: { params: Promise<{ tab: string }> }) {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-zinc-500">Yönlendiriliyor...</div>}>
      <AdminTabRedirect params={params} />
    </Suspense>
  );
}
