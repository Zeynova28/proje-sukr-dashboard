'use client';

import { useState } from 'react';
import { Widget } from '@/components/ui/widget';
import { Button } from '@/components/ui/button';
import { LandingFooter, LandingHeader } from '@/components/landing/LandingShell';

export default function IletisimPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) return;
    try {
      const raw = localStorage.getItem('proje_sukr_admin_modules_v1');
      const parsed = raw ? (JSON.parse(raw) as { contacts?: unknown[] }) : {};
      const contacts = Array.isArray(parsed.contacts) ? parsed.contacts : [];
      contacts.unshift({
        id: `c-${Date.now()}`,
        name: name.trim(),
        email: email.trim(),
        subject: subject.trim() || 'Genel İletişim',
        message: message.trim(),
        date: new Date().toISOString().slice(0, 10),
        read: false,
      });
      localStorage.setItem(
        'proje_sukr_admin_modules_v1',
        JSON.stringify({ ...parsed, contacts })
      );
    } catch {
      // ignore storage error
    }
    setSent(true);
    setName('');
    setEmail('');
    setSubject('');
    setMessage('');
  };

  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50">
      <LandingHeader />

      <main className="mx-auto max-w-3xl space-y-8 px-4 py-12 sm:px-6 sm:py-16">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight sm:text-4xl">İletişim</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 sm:text-sm">
            Sorularınız, kurumsal teklif talepleriniz veya destek için bize mesaj bırakabilirsiniz.
          </p>
        </div>

        <Widget index={0}>
          {sent ? (
            <div className="space-y-3 py-6 text-center">
              <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                Mesajınız alındı! En kısa sürede sizinle iletişime geçeceğiz.
              </p>
              <Button variant="outline" size="sm" onClick={() => setSent(false)}>
                Yeni Mesaj Gönder
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium">Ad Soyad *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Örn. Ahmet Yılmaz"
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium">E-posta *</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ornek@firma.com"
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-medium">Konu</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Takım planı / demo talebi"
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium">Mesajınız *</label>
                <textarea
                  required
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Mesajınızı yazın..."
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 py-2 text-xs"
                />
              </div>
              <Button type="submit" variant="default" size="md">
                Mesaj Gönder
              </Button>
            </form>
          )}
        </Widget>
      </main>

      <LandingFooter />
    </div>
  );
}
