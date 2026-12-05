import { Suspense } from 'react';
import { notFound, redirect } from 'next/navigation';

async function ProjectRedirect({ params }: { params: Promise<{ projectCode: string }> }) {
  const { projectCode } = await params;
  if (!/^\d{6,}$/.test(projectCode)) {
    notFound();
  }
  redirect(`/${projectCode}/overview`);
  return null;
}

export default function ProjectRootPage({
  params,
}: {
  params: Promise<{ projectCode: string }>;
}) {
  return (
    <Suspense>
      <ProjectRedirect params={params} />
    </Suspense>
  );
}
