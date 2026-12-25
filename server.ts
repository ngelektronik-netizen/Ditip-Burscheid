import dotenv from 'dotenv';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  const getGitHubConfig = () => {
    const token = process.env.GITHUB_TOKEN?.trim() || '';
    const repo = process.env.GITHUB_REPO?.trim() || '';
    const branch = process.env.GITHUB_BRANCH?.trim() || 'main';
    const validRepo = /^[a-zA-Z0-9_.\-]+\/[a-zA-Z0-9_.\-]+$/.test(repo);
    return {
      configured: Boolean(token && validRepo),
      token,
      repo: validRepo ? repo : '',
      branch,
    };
  };

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/github-status', (_req, res) => {
    const cfg = getGitHubConfig();
    res.json({
      configured: cfg.configured,
      repo: cfg.configured ? cfg.repo : null,
      branch: cfg.configured ? cfg.branch : null,
    });
  });

  app.get('/api/hutbe', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      return res.status(400).json({ ok: false, message: 'Missing url parameter.' });
    }
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return res.status(400).json({ ok: false, message: 'Invalid URL format.' });
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return res.status(400).json({ ok: false, message: 'Only http/https URLs are allowed.' });
    }
    // Block loopback / private metadata hosts
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      host.endsWith('.internal')
    ) {
      return res.status(400).json({ ok: false, message: 'Disallowed host.' });
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const resp = await fetch(parsed.toString(), {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; DitibBurscheid/1.0)',
          Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
        },
      });
      clearTimeout(timeout);
      if (!resp.ok) {
        return res.status(502).json({ ok: false, message: `Remote site returned HTTP ${resp.status}.` });
      }
      const contentType = (resp.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('pdf')) {
        return res.json({
          ok: true,
          url: parsed.toString(),
          isPdf: true,
          title: decodeURIComponent(parsed.pathname.split('/').pop() || 'Cuma Hutbesi'),
          text: '',
        });
      }
      const html = await resp.text();
      const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
      const rawTitle = (titleMatch?.[1] || '').replace(/\s+/g, ' ').trim();
      const cleanText = html
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
        .replace(/<header[\s\S]*?<\/header>/gi, ' ')
        .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
        .replace(/<(br|p|div|li|h[1-6])[^>]*>/gi, '\n')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/&uuml;/gi, 'ü')
        .replace(/&ouml;/gi, 'ö')
        .replace(/&auml;/gi, 'ä')
        .replace(/&szlig;/gi, 'ß')
        .replace(/&Uuml;/gi, 'Ü')
        .replace(/&Ouml;/gi, 'Ö')
        .replace(/&Auml;/gi, 'Ä')
        .replace(/\r/g, '')
        .split('\n')
        .map((l) => l.replace(/\s+/g, ' ').trim())
        .filter((l) => l.length >= 20)
        .slice(0, 60)
        .join('\n\n');

      return res.json({
        ok: true,
        url: parsed.toString(),
        isPdf: false,
        title: rawTitle.slice(0, 180) || 'Cuma Hutbesi / Freitagspredigt',
        text: cleanText.slice(0, 8000),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Fetch error';
      return res.status(502).json({ ok: false, message: `Could not fetch URL: ${msg}` });
    }
  });

  app.post('/api/github-sync', async (req, res) => {
    const cfg = getGitHubConfig();
    if (!cfg.configured) {
      return res.status(200).json({
        ok: false,
        configured: false,
        message: 'GITHUB_TOKEN and GITHUB_REPO are not configured in server secrets.',
      });
    }

    const { payload, commitMessage } = req.body ?? {};
    if (!payload || typeof payload !== 'object') {
      return res.status(400).json({
        ok: false,
        configured: true,
        message: 'Missing backup payload object.',
      });
    }

    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        ok: false,
        configured: true,
        message: 'Authentication required to trigger GitHub sync.',
      });
    }

    const filePath = 'backups/ditib-burscheid-data.json';
    const apiUrl = `https://api.github.com/repos/${cfg.repo}/contents/${filePath}`;
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${cfg.token}`,
      'User-Agent': 'Ditib-Burscheid-App',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
    };

    try {
      // Lookup current file SHA if it already exists
      let existingSha: string | undefined;
      const getResp = await fetch(`${apiUrl}?ref=${encodeURIComponent(cfg.branch)}`, { headers });
      if (getResp.ok) {
        const existingData = (await getResp.json()) as { sha?: string };
        existingSha = existingData.sha;
      } else if (getResp.status !== 404) {
        const errText = await getResp.text();
        return res.status(502).json({
          ok: false,
          configured: true,
          message: `GitHub lookup failed (${getResp.status}): ${errText.slice(0, 180)}`,
        });
      }

      const safeMessage =
        typeof commitMessage === 'string' && commitMessage.trim().length > 0
          ? commitMessage.trim().slice(0, 120)
          : `chore: sync Ditib Burscheid backup (${new Date().toISOString().slice(0, 10)})`;

      const serialized = JSON.stringify(payload, null, 2);
      const contentBase64 = Buffer.from(serialized, 'utf-8').toString('base64');

      const putBody: Record<string, unknown> = {
        message: safeMessage,
        content: contentBase64,
        branch: cfg.branch,
      };
      if (existingSha) {
        putBody.sha = existingSha;
      }

      const putResp = await fetch(apiUrl, {
        method: 'PUT',
        headers,
        body: JSON.stringify(putBody),
      });

      if (!putResp.ok) {
        const errText = await putResp.text();
        return res.status(502).json({
          ok: false,
          configured: true,
          message: `GitHub commit failed (${putResp.status}): ${errText.slice(0, 180)}`,
        });
      }

      const result = (await putResp.json()) as { commit?: { sha?: string; html_url?: string } };
      return res.json({
        ok: true,
        configured: true,
        repo: cfg.repo,
        branch: cfg.branch,
        commitSha: result.commit?.sha || '',
        commitUrl: result.commit?.html_url || '',
        syncedAt: new Date().toISOString(),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      return res.status(500).json({
        ok: false,
        configured: true,
        message: `GitHub sync error: ${msg}`,
      });
    }
  });

  const getNotifyConfig = () => {
    const apiKey = process.env.RESEND_API_KEY?.trim() || '';
    const fromEmail =
      process.env.NOTIFY_FROM_EMAIL?.trim() || 'DITIB-Burscheid <onboarding@resend.dev>';
    return {
      configured: Boolean(apiKey),
      apiKey,
      fromEmail,
    };
  };

  app.get('/api/notify-status', (_req, res) => {
    const cfg = getNotifyConfig();
    res.json({ configured: cfg.configured });
  });

  app.post('/api/notify-announcement', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        ok: false,
        configured: false,
        message: 'Authentication required to send notifications.',
      });
    }

    const { title, body, date, recipients } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim() || typeof body !== 'string' || !body.trim()) {
      return res.status(400).json({
        ok: false,
        configured: false,
        message: 'Missing announcement title or body.',
      });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const cleanRecipients = Array.isArray(recipients)
      ? Array.from(
          new Set(
            recipients
              .filter((r): r is string => typeof r === 'string')
              .map((r) => r.trim().toLowerCase())
              .filter((r) => emailRegex.test(r)),
          ),
        ).slice(0, 500)
      : [];

    const cfg = getNotifyConfig();
    if (!cfg.configured) {
      return res.status(200).json({
        ok: false,
        configured: false,
        sentCount: 0,
        recipientCount: cleanRecipients.length,
        message: 'RESEND_API_KEY not configured in server secrets.',
      });
    }

    if (cleanRecipients.length === 0) {
      return res.status(200).json({
        ok: true,
        configured: true,
        sentCount: 0,
        recipientCount: 0,
        message: 'No valid member email addresses found.',
      });
    }

    const safeTitle = title.trim().slice(0, 180);
    const safeBody = body.trim().slice(0, 2000);
    const safeDate = typeof date === 'string' ? date.slice(0, 20) : '';
    const escapeHtml = (s: string) =>
      s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const html = `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:20px;border:1px solid #e2e5e9;border-radius:12px;">
      <h2 style="color:#E3010B;margin:0 0 8px 0;">DITIB-Burscheid · Duyuru</h2>
      ${safeDate ? `<p style="font-size:12px;color:#525B68;margin:0 0 16px 0;">${escapeHtml(safeDate)}</p>` : ''}
      <h3 style="color:#14181F;margin:0 0 10px 0;">${escapeHtml(safeTitle)}</h3>
      <p style="color:#374151;line-height:1.6;white-space:pre-line;">${escapeHtml(safeBody)}</p>
      <hr style="border:none;border-top:1px solid #e2e5e9;margin:20px 0;" />
      <p style="font-size:11px;color:#6B7280;margin:0;">DITIB-Burscheid Türkisch Islamischer Kultur Verein e. V. · Massiefen 1, 51399 Burscheid</p>
    </div>`;

    try {
      let sentCount = 0;
      const BATCH_SIZE = 45;
      for (let i = 0; i < cleanRecipients.length; i += BATCH_SIZE) {
        const bcc = cleanRecipients.slice(i, i + BATCH_SIZE);
        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfg.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: cfg.fromEmail,
            to: [cfg.fromEmail],
            bcc,
            subject: `[DITIB-Burscheid] ${safeTitle}`,
            text: `${safeTitle}\n${safeDate ? safeDate + '\n' : ''}\n${safeBody}\n\nDITIB-Burscheid Türkisch Islamischer Kultur Verein e. V.`,
            html,
          }),
        });
        if (resp.ok) {
          sentCount += bcc.length;
        }
      }
      return res.json({
        ok: sentCount > 0,
        configured: true,
        sentCount,
        recipientCount: cleanRecipients.length,
        message: sentCount > 0 ? 'Announcement emails sent.' : 'Email provider rejected send request.',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Notification error';
      return res.status(500).json({
        ok: false,
        configured: true,
        sentCount: 0,
        recipientCount: cleanRecipients.length,
        message: msg,
      });
    }
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ditib Burscheid server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
