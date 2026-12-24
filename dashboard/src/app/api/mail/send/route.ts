import { NextResponse } from 'next/server';
import { requireServerAuth } from '@/lib/serverGuard';

interface SendMailBody {
  to?: string;
  subject?: string;
  html?: string;
  text?: string;
  fromName?: string;
  fromEmail?: string;
}

export async function POST(req: Request) {
  try {
    const auth = await requireServerAuth(req, {
      resource: 'user_role_param',
      action: 'create',
      entityType: 'mail',
    });
    if (!auth.ok) return auth.response;

    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'RESEND_API_KEY ortam değişkeni tanımlı değil. .env.local veya Vercel Environment Variables içine ekleyin.',
        },
        { status: 400 }
      );
    }

    const body = (await req.json()) as SendMailBody;
    const to = body.to?.trim();
    const subject = body.subject?.trim();
    const html = body.html?.trim();
    const text = body.text?.trim();

    if (!to || !subject || (!html && !text)) {
      return NextResponse.json(
        { ok: false, error: 'Alıcı (to), konu (subject) ve içerik zorunludur.' },
        { status: 400 }
      );
    }

    const fromName = body.fromName?.trim() || 'Şantiye Yönetim Sistemi';
    const fromEmail =
      body.fromEmail?.trim() || process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev';

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${fromName} <${fromEmail}>`,
        to: [to],
        subject,
        html: html || `<p>${text}</p>`,
      }),
    });

    const data = (await res.json()) as { id?: string; message?: string };
    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: data.message || `Resend hatası (${res.status})` },
        { status: res.status }
      );
    }

    return NextResponse.json({ ok: true, id: data.id });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: (err as Error).message },
      { status: 500 }
    );
  }
}
