'use client';

import { useEffect, useState } from 'react';
import { Widget } from '@/components/ui/widget';
import { Badge } from '@/components/ui/badge';
import { LandingFooter, LandingHeader } from '@/components/landing/LandingShell';

interface BlogPostItem {
  id: string;
  title: string;
  category: string;
  status: string;
  date: string;
}

const DEFAULT_POSTS: BlogPostItem[] = [
  {
    id: 'b-1',
    title: 'Blok × Kat Matrisi ile Ağırlıklı İlerleme Takibi',
    category: 'Şantiye Yönetimi',
    status: 'Yayında',
    date: '2026-12-01',
  },
  {
    id: 'b-2',
    title: 'Taşeron Sözleşmeleri ve Hakediş Süreçlerini Dijitalleştirme',
    category: 'Sözleşme & Maliyet',
    status: 'Yayında',
    date: '2026-11-24',
  },
];

export default function BlogPage() {
  const [posts, setPosts] = useState<BlogPostItem[]>(DEFAULT_POSTS);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('proje_sukr_admin_modules_v1');
      if (!raw) return;
      const parsed = JSON.parse(raw) as { posts?: BlogPostItem[] };
      if (Array.isArray(parsed.posts) && parsed.posts.length > 0) {
        const published = parsed.posts.filter((p) => p.status === 'Yayında');
        if (published.length > 0) {
          const id = setTimeout(() => setPosts(published), 0);
          return () => clearTimeout(id);
        }
      }
    } catch {
      // ignore storage parse error
    }
  }, []);

  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50">
      <LandingHeader />

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-12 sm:px-6 sm:py-16">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight sm:text-4xl">Blog & Duyurular</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 sm:text-sm">
            Şantiye yönetimi, ürün güncellemeleri ve saha verimliliği üzerine içerikler.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {posts.map((post, idx) => (
            <Widget key={post.id} index={idx} className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="default">{post.category}</Badge>
                <span className="text-[11px] text-zinc-500">{post.date}</span>
              </div>
              <h2 className="text-base font-semibold">{post.title}</h2>
            </Widget>
          ))}
        </div>
      </main>

      <LandingFooter />
    </div>
  );
}
