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
    const reqLang = typeof req.query.lang === 'string' ? req.query.lang.trim().toLowerCase() : '';
    let rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl && (reqLang === 'tr' || reqLang === 'de')) {
      rawUrl =
        reqLang === 'de'
          ? 'https://www.ditib.de/default1.php?id=11&sid=12&lang=de'
          : 'https://www.ditib.de/default1.php?id=11&sid=12&lang=en';
    }
    if (!rawUrl) {
      return res.status(400).json({ ok: false, error: 'Missing url parameter.' });
    }
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return res.status(400).json({ ok: false, error: 'Invalid URL format.' });
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return res.status(400).json({ ok: false, error: 'Only http/https URLs are allowed.' });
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
      return res.status(400).json({ ok: false, error: 'Disallowed host.' });
    }

    const decodeEntities = (input: string): string => {
      const named: Record<string, string> = {
        '&nbsp;': ' ',
        '&amp;': '&',
        '&quot;': '"',
        '&#39;': "'",
        '&apos;': "'",
        '&lt;': '<',
        '&gt;': '>',
        '&rsquo;': '’',
        '&lsquo;': '‘',
        '&rdquo;': '”',
        '&ldquo;': '“',
        '&bdquo;': '„',
        '&laquo;': '«',
        '&raquo;': '»',
        '&ndash;': '–',
        '&mdash;': '—',
        '&hellip;': '…',
        '&uuml;': 'ü',
        '&Uuml;': 'Ü',
        '&ouml;': 'ö',
        '&Ouml;': 'Ö',
        '&auml;': 'ä',
        '&Auml;': 'Ä',
        '&szlig;': 'ß',
        '&ccedil;': 'ç',
        '&Ccedil;': 'Ç',
        '&acirc;': 'â',
        '&Acirc;': 'Â',
        '&icirc;': 'î',
        '&Icirc;': 'Î',
        '&ucirc;': 'û',
        '&Ucirc;': 'Û',
        '&scedil;': 'ş',
        '&Scedil;': 'Ş',
        '&gbreve;': 'ğ',
        '&Gbreve;': 'Ğ',
        '&yacute;': 'ı',
      };
      return input
        .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
          const code = parseInt(hex, 16);
          return Number.isFinite(code) ? String.fromCodePoint(code) : '';
        })
        .replace(/&#(\d+);/g, (_m, dec) => {
          const code = parseInt(dec, 10);
          return Number.isFinite(code) ? String.fromCodePoint(code) : '';
        })
        .replace(/&[a-zA-Z]+;/g, (ent) => named[ent] ?? ent);
    };

    const htmlToPlainText = (fragment: string): string => {
      return decodeEntities(
        fragment
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style[\s\S]*?<\/style>/gi, ' ')
          .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
          .replace(/<header[\s\S]*?<\/header>/gi, ' ')
          .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
          .replace(/<br\s*\/?>/gi, '\n')
          .replace(/<\/(p|div|li|h[1-6])>/gi, '\n\n')
          .replace(/<(p|div|li|h[1-6])[^>]*>/gi, '\n')
          .replace(/<[^>]+>/g, ''),
      )
        .replace(/\r/g, '')
        .split('\n')
        .map((l) => l.replace(/[ \t]+/g, ' ').trim())
        .filter((l) => l.length > 0)
        .join('\n\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    };

    const fetchPage = async (urlStr: string) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      try {
        const resp = await fetch(urlStr, {
          signal: controller.signal,
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; DitibBurscheid/1.0)',
            Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
          },
        });
        return resp;
      } finally {
        clearTimeout(timeout);
      }
    };

    try {
      const sourceUrl = parsed.toString();
      const isDitibHost = host === 'ditib.de' || host === 'www.ditib.de';
      const isTrRequest =
        reqLang === 'tr' || parsed.searchParams.get('lang')?.toLowerCase() === 'tr';

      // On ditib.de legacy PHP site, Turkish hutbe listing lives under lang=en (lang=tr falls back to German!)
      let listUrlToFetch = sourceUrl;
      if (isDitibHost && isTrRequest && parsed.pathname.includes('default1.php')) {
        const rewritten = new URL(sourceUrl);
        rewritten.searchParams.set('lang', 'en');
        listUrlToFetch = rewritten.toString();
      } else if (isDitibHost && (parsed.pathname === '/' || parsed.pathname.endsWith('/index.php'))) {
        listUrlToFetch =
          reqLang === 'de'
            ? 'https://www.ditib.de/default1.php?id=11&sid=12&lang=de'
            : 'https://www.ditib.de/default1.php?id=11&sid=12&lang=en';
      }

      const firstResp = await fetchPage(listUrlToFetch);
      if (!firstResp.ok) {
        return res.status(502).json({ ok: false, error: `Remote site returned HTTP ${firstResp.status}.` });
      }
      const firstContentType = (firstResp.headers.get('content-type') || '').toLowerCase();
      if (firstContentType.includes('pdf')) {
        return res.json({
          ok: true,
          url: sourceUrl,
          resolvedUrl: listUrlToFetch,
          sourceUrl,
          isPdf: true,
          title: decodeURIComponent(parsed.pathname.split('/').pop() || 'Cuma Hutbesi'),
          text: '',
        });
      }

      let html = await firstResp.text();
      let resolvedUrl = listUrlToFetch;
      let hutbeNumber: number | undefined;
      let listTitle = '';

      // If this is a DITIB hutbe listing page, extract the newest (top) detail_predigt link and follow it!
      if (isDitibHost && !parsed.pathname.includes('detail_predigt')) {
        const targetPattern = isTrRequest || listUrlToFetch.includes('lang=en')
          ? /href=["']((?:https?:\/\/www\.ditib\.de\/)?(?:\.\.\/)?detail_predigt2\.php\?id=(\d+)[^"']*)["'][^>]*>([\s\S]*?)<\/a>/i
          : /href=["']((?:https?:\/\/www\.ditib\.de\/)?(?:\.\.\/)?detail_predigt1\.php\?id=(\d+)[^"']*)["'][^>]*>([\s\S]*?)<\/a>/i;
        const fallbackPattern =
          /href=["']((?:https?:\/\/www\.ditib\.de\/)?(?:\.\.\/)?detail_predigt[12]\.php\?id=(\d+)[^"']*)["'][^>]*>([\s\S]*?)<\/a>/i;

        // Pick the highest hutbe id or the first real titled match in the main list area
        const matches: Array<{ href: string; id: number; label: string }> = [];
        const globalRegex = new RegExp(
          (targetPattern.test(html) ? targetPattern : fallbackPattern).source,
          'gi',
        );
        let m: RegExpExecArray | null;
        while ((m = globalRegex.exec(html)) !== null) {
          const cleanHref = decodeEntities(m[1]).replace(/^\.\.\//, '');
          const idNum = parseInt(m[2], 10);
          const lbl = decodeEntities(m[3].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
          if (Number.isFinite(idNum) && idNum > 0) {
            matches.push({ href: cleanHref, id: idNum, label: lbl });
          }
        }
        if (matches.length > 0) {
          const maxId = Math.max(...matches.map((x) => x.id));
          const best =
            matches.find((x) => x.id === maxId && x.label && !/^\[?(devamı|mehr|weiter|devami)\]?$/i.test(x.label)) ||
            matches.find((x) => x.id === maxId) ||
            matches[0];
          hutbeNumber = best.id;
          if (best.label && !/^\[?(devamı|mehr|weiter|devami)\]?$/i.test(best.label)) {
            listTitle = best.label;
          }
          resolvedUrl = new URL(best.href, 'https://www.ditib.de/').toString();
          const detailResp = await fetchPage(resolvedUrl);
          if (detailResp.ok) {
            html = await detailResp.text();
          }
        }
      }

      // Extract article body for DITIB detail_predigt pages cleanly
      let extractedTitle = listTitle;
      let extractedDate = '';
      let extractedBody = '';

      if (isDitibHost && resolvedUrl.includes('detail_predigt')) {
        const startMatch =
          /<p[^>]*text-align\s*:\s*center[^>]*>[\s\S]*?<strong>([\s\S]*?)<\/strong>[\s\S]*?<\/p>/i.exec(
            html,
          );
        if (startMatch) {
          extractedTitle = decodeEntities(startMatch[1].replace(/<[^>]+>/g, ''))
            .replace(/\s+/g, ' ')
            .trim();
          const dateInHeader = /(\d{2})\.(\d{2})\.(\d{4})/.exec(startMatch[0]);
          if (dateInHeader) {
            extractedDate = `${dateInHeader[3]}-${dateInHeader[2]}-${dateInHeader[1]}`;
          }
          const afterHeader = html.slice(startMatch.index + startMatch[0].length);
          const endMarkers = [
            /<a[^>]*javascript:window\.print\(\)/i,
            /<div\s+class=["']col_5["'][^>]*>\s*\d{4}-\d{2}-\d{2}/i,
            /Alle Rechte vorbehalten/i,
            /<ul\s+class=["']accordion["']/i,
          ];
          let endIdx = afterHeader.length;
          for (const marker of endMarkers) {
            const em = marker.exec(afterHeader);
            if (em && em.index < endIdx) endIdx = em.index;
          }
          const bodyHtml = afterHeader.slice(0, endIdx);
          if (!extractedDate) {
            const isoDateMatch = /(\d{4}-\d{2}-\d{2})/.exec(afterHeader.slice(0, Math.min(afterHeader.length, endIdx + 300)));
            if (isoDateMatch) extractedDate = isoDateMatch[1];
          }
          extractedBody = htmlToPlainText(bodyHtml);
        }
      }

      if (!extractedBody) {
        const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
        if (!extractedTitle) {
          extractedTitle = decodeEntities(titleMatch?.[1] || '').replace(/\s+/g, ' ').trim();
        }
        extractedBody = htmlToPlainText(html)
          .split('\n\n')
          .filter((l) => l.length >= 20)
          .slice(0, 60)
          .join('\n\n');
      }

      const idInResolved = /[?&]id=(\d+)/i.exec(resolvedUrl);
      if (!hutbeNumber && idInResolved) {
        hutbeNumber = parseInt(idInResolved[1], 10);
      }

      return res.json({
        ok: true,
        url: sourceUrl,
        resolvedUrl,
        sourceUrl,
        hutbeNumber,
        date: extractedDate || undefined,
        isPdf: false,
        title: (extractedTitle || 'Cuma Hutbesi / Freitagspredigt').slice(0, 180),
        text: extractedBody.slice(0, 10000),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Fetch error';
      return res.status(502).json({ ok: false, error: `Could not fetch URL: ${msg}` });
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
