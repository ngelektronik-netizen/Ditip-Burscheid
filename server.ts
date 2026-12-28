import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

const DEFAULT_GITHUB_REPO = 'ngelektronik-netizen/Ditip-Burscheid';
const DEFAULT_GITHUB_BRANCH = 'main';
const CLOUDFLARE_WORKER_NAME = 'ditip-burscheid';
const OWNER_ADMIN_EMAILS = new Set([
  'ngelektronik@gmail.com',
  'ngelektronik@googlemail.com',
]);

// Load Firebase client apiKey for server-side ID token verification
let firebaseApiKey = '';
try {
  const fbRaw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf-8');
  const fbJson = JSON.parse(fbRaw) as { apiKey?: string };
  firebaseApiKey = typeof fbJson.apiKey === 'string' ? fbJson.apiKey.trim() : '';
} catch {
  firebaseApiKey = '';
}

const SOURCE_ROOT_ALLOWLIST = new Set([
  '.env.example',
  '.gitignore',
  'bun.lock',
  'eslint.config.mjs',
  'firebase-applet-config.json',
  'firebase-blueprint.json',
  'firestore.rules',
  'index.html',
  'metadata.json',
  'package.json',
  'server.ts',
  'tsconfig.json',
  'vite.config.ts',
  'wrangler.toml',
]);

const SOURCE_DIRS_ALLOWLIST = ['src', 'public'];
const FORBIDDEN_EXTENSIONS = new Set(['.pem', '.key', '.p12', '.pfx', '.log']);

function isForbiddenFileName(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  if (lower.startsWith('.env') && lower !== '.env.example') return true;
  if (lower === '.ds_store') return true;
  const ext = path.extname(lower);
  return FORBIDDEN_EXTENSIONS.has(ext);
}

function computeGitBlobSha(buffer: Buffer): string {
  const header = Buffer.from(`blob ${buffer.length}\0`, 'utf-8');
  return crypto.createHash('sha1').update(header).update(buffer).digest('hex');
}

function walkDirFiles(absDir: string, rootDir: string, out: string[]): void {
  if (!fs.existsSync(absDir)) return;
  const entries = fs.readdirSync(absDir, { withFileTypes: true });
  for (const entry of entries) {
    const absPath = path.resolve(absDir, entry.name);
    if (!absPath.startsWith(rootDir + path.sep)) continue;
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      if (
        entry.name === 'node_modules' ||
        entry.name === '.git' ||
        entry.name === 'dist' ||
        entry.name === 'build' ||
        entry.name === '.aistudio' ||
        entry.name === 'coverage' ||
        entry.name === 'backups'
      ) {
        continue;
      }
      walkDirFiles(absPath, rootDir, out);
    } else if (entry.isFile()) {
      if (isForbiddenFileName(entry.name)) continue;
      const relPath = path.relative(rootDir, absPath).split(path.sep).join('/');
      out.push(relPath);
    }
  }
}

function collectProjectSourceFiles(rootDir: string): Array<{
  relPath: string;
  buffer: Buffer;
  sha: string;
}> {
  const candidateRelPaths: string[] = [];

  for (const rootFile of SOURCE_ROOT_ALLOWLIST) {
    const absPath = path.resolve(rootDir, rootFile);
    if (
      absPath.startsWith(rootDir + path.sep) &&
      fs.existsSync(absPath) &&
      fs.statSync(absPath).isFile()
    ) {
      candidateRelPaths.push(rootFile);
    }
  }

  for (const dir of SOURCE_DIRS_ALLOWLIST) {
    walkDirFiles(path.resolve(rootDir, dir), rootDir, candidateRelPaths);
  }

  // Build text corpus to include only referenced files from public/assets/aistudio/
  const textExts = new Set(['.ts', '.tsx', '.js', '.jsx', '.css', '.html', '.json']);
  let referenceCorpus = '';
  for (const relPath of candidateRelPaths) {
    if (relPath.startsWith('public/assets/aistudio/')) continue;
    if (!textExts.has(path.extname(relPath).toLowerCase())) continue;
    try {
      const absPath = path.resolve(rootDir, relPath);
      if (absPath.startsWith(rootDir + path.sep)) {
        referenceCorpus += '\n' + fs.readFileSync(absPath, 'utf-8');
      }
    } catch {
      // Ignore unreadable files
    }
  }

  const uniquePaths = Array.from(new Set(candidateRelPaths)).sort();
  const files: Array<{ relPath: string; buffer: Buffer; sha: string }> = [];

  for (const relPath of uniquePaths) {
    if (relPath.startsWith('public/assets/aistudio/')) {
      const baseName = path.posix.basename(relPath);
      if (!referenceCorpus.includes(baseName)) {
        continue; // Skip unreferenced temporary chat attachments
      }
    }
    const absPath = path.resolve(rootDir, relPath);
    if (!absPath.startsWith(rootDir + path.sep)) continue;
    const stat = fs.statSync(absPath);
    if (stat.size > 10 * 1024 * 1024) continue; // Skip >10MB files
    const buffer = fs.readFileSync(absPath);
    files.push({
      relPath,
      buffer,
      sha: computeGitBlobSha(buffer),
    });
  }

  return files;
}

async function verifyFirebaseIdToken(
  authHeader: string,
): Promise<{ ok: true; uid: string; email: string } | { ok: false; status: number; message: string }> {
  if (!authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, message: 'Authentication required.' };
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length < 20) {
    return { ok: false, status: 401, message: 'Invalid authentication token.' };
  }
  if (!firebaseApiKey) {
    return { ok: false, status: 500, message: 'Server auth verification is not configured.' };
  }
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!resp.ok) {
      return { ok: false, status: 401, message: 'Invalid or expired session token.' };
    }
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string }>;
    };
    const user = data.users?.[0];
    if (!user?.localId) {
      return { ok: false, status: 401, message: 'User session could not be verified.' };
    }
    return {
      ok: true,
      uid: user.localId,
      email: (user.email || '').trim().toLowerCase(),
    };
  } catch {
    return { ok: false, status: 502, message: 'Could not verify authentication token.' };
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  const getGitHubConfig = () => {
    const token = process.env.GITHUB_TOKEN?.trim() || '';
    const repo = process.env.GITHUB_REPO?.trim() || DEFAULT_GITHUB_REPO;
    const branch = process.env.GITHUB_BRANCH?.trim() || DEFAULT_GITHUB_BRANCH;
    const validRepo = /^[a-zA-Z0-9_.\-]+\/[a-zA-Z0-9_.\-]+$/.test(repo);
    const validBranch = /^[a-zA-Z0-9_.\-\/]+$/.test(branch) && !branch.includes('..');
    return {
      configured: Boolean(token && validRepo && validBranch),
      token,
      repo: validRepo ? repo : '',
      branch: validBranch ? branch : DEFAULT_GITHUB_BRANCH,
    };
  };

  const githubHeaders = (token: string): Record<string, string> => ({
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'User-Agent': 'Ditib-Burscheid-App',
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json',
  });

  const fetchCommitDeployStatus = async (
    cfg: { token: string; repo: string; branch: string },
    sha: string,
  ): Promise<{
    state: 'waiting' | 'pending' | 'success' | 'failure' | 'permission_missing' | 'unknown';
    workerName: string;
    checkName: string;
    summary: string;
    detailsUrl: string;
    updatedAt: string;
  }> => {
    const base = {
      workerName: CLOUDFLARE_WORKER_NAME,
      checkName: 'Cloudflare Workers',
      detailsUrl: `https://github.com/${cfg.repo}/commit/${sha}`,
      updatedAt: new Date().toISOString(),
    };
    const headers = githubHeaders(cfg.token);

    try {
      const [checksResp, statusResp] = await Promise.all([
        fetch(`https://api.github.com/repos/${cfg.repo}/commits/${sha}/check-runs`, { headers }),
        fetch(`https://api.github.com/repos/${cfg.repo}/commits/${sha}/status`, { headers }),
      ]);

      if (checksResp.status === 403 && statusResp.status === 403) {
        return {
          ...base,
          state: 'permission_missing',
          summary: 'GITHUB_TOKEN için Checks: Read ve Commit statuses: Read izni gerekli.',
        };
      }

      if (checksResp.ok) {
        const data = (await checksResp.json()) as {
          check_runs?: Array<{
            name?: string;
            status?: string;
            conclusion?: string | null;
            html_url?: string;
            details_url?: string;
            completed_at?: string | null;
            started_at?: string | null;
            output?: { title?: string | null; summary?: string | null };
          }>;
        };
        const runs = data.check_runs || [];
        const cfRun =
          runs.find((r) => /cloudflare|wrangler|ditip-burscheid|workers|pages/i.test(r.name || '')) ||
          runs[0];
        if (cfRun) {
          let state: 'waiting' | 'pending' | 'success' | 'failure' = 'pending';
          if (cfRun.status === 'completed') {
            state =
              cfRun.conclusion === 'success' || cfRun.conclusion === 'neutral'
                ? 'success'
                : 'failure';
          }
          return {
            workerName: CLOUDFLARE_WORKER_NAME,
            checkName: cfRun.name || 'Cloudflare Workers',
            state,
            summary:
              cfRun.output?.title ||
              cfRun.output?.summary?.slice(0, 180) ||
              (state === 'success'
                ? 'Cloudflare build ve deploy tamamlandı.'
                : state === 'failure'
                ? `Cloudflare build başarısız (${cfRun.conclusion || 'failure'}).`
                : `Cloudflare build devam ediyor (${cfRun.status || 'queued'}).`),
            detailsUrl: cfRun.details_url || cfRun.html_url || base.detailsUrl,
            updatedAt: cfRun.completed_at || cfRun.started_at || base.updatedAt,
          };
        }
      }

      if (statusResp.ok) {
        const stData = (await statusResp.json()) as {
          state?: string;
          statuses?: Array<{
            context?: string;
            state?: string;
            description?: string;
            target_url?: string;
            updated_at?: string;
          }>;
        };
        const statuses = stData.statuses || [];
        const cfStatus =
          statuses.find((s) =>
            /cloudflare|wrangler|ditip-burscheid|workers|pages/i.test(s.context || ''),
          ) || statuses[0];
        if (cfStatus) {
          const state: 'pending' | 'success' | 'failure' =
            cfStatus.state === 'success'
              ? 'success'
              : cfStatus.state === 'failure' || cfStatus.state === 'error'
              ? 'failure'
              : 'pending';
          return {
            workerName: CLOUDFLARE_WORKER_NAME,
            checkName: cfStatus.context || 'Cloudflare Workers',
            state,
            summary:
              cfStatus.description ||
              (state === 'success'
                ? 'Cloudflare yayınlandı.'
                : state === 'failure'
                ? 'Cloudflare yayını başarısız.'
                : 'Cloudflare yayını bekleniyor.'),
            detailsUrl: cfStatus.target_url || base.detailsUrl,
            updatedAt: cfStatus.updated_at || base.updatedAt,
          };
        }
      }

      return {
        ...base,
        state: 'waiting',
        summary: 'GitHub commit alındı. Cloudflare build başlatılması bekleniyor...',
      };
    } catch (err) {
      return {
        ...base,
        state: 'unknown',
        summary: err instanceof Error ? err.message : 'Durum kontrol edilemedi.',
      };
    }
  };

  let sourceSyncInFlight = false;

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/github-status', (_req, res) => {
    const cfg = getGitHubConfig();
    res.json({
      configured: cfg.configured,
      repo: cfg.repo || DEFAULT_GITHUB_REPO,
      branch: cfg.branch || DEFAULT_GITHUB_BRANCH,
      workerName: CLOUDFLARE_WORKER_NAME,
    });
  });

  const hutbeArchiveCache: Record<string, { fetchedAt: number; ids: number[] }> = {};

  app.get('/api/hutbe', async (req, res) => {
    const reqLang = typeof req.query.lang === 'string' ? req.query.lang.trim().toLowerCase() : '';
    const requestedHutbeIdRaw =
      typeof req.query.hutbeId === 'string' ? req.query.hutbeId.trim() : '';
    const requestedHutbeId = /^\d{1,6}$/.test(requestedHutbeIdRaw)
      ? parseInt(requestedHutbeIdRaw, 10)
      : undefined;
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

    const extractHutbeIdsFromListHtml = (listHtml: string, preferTr: boolean): Array<{ href: string; id: number; label: string }> => {
      const targetPattern = preferTr
        ? /href=["']((?:https?:\/\/www\.ditib\.de\/)?(?:\.\.\/)?detail_predigt2\.php\?id=(\d+)[^"']*)["'][^>]*>([\s\S]*?)<\/a>/i
        : /href=["']((?:https?:\/\/www\.ditib\.de\/)?(?:\.\.\/)?detail_predigt1\.php\?id=(\d+)[^"']*)["'][^>]*>([\s\S]*?)<\/a>/i;
      const fallbackPattern =
        /href=["']((?:https?:\/\/www\.ditib\.de\/)?(?:\.\.\/)?detail_predigt[12]\.php\?id=(\d+)[^"']*)["'][^>]*>([\s\S]*?)<\/a>/i;
      const matches: Array<{ href: string; id: number; label: string }> = [];
      const globalRegex = new RegExp(
        (targetPattern.test(listHtml) ? targetPattern : fallbackPattern).source,
        'gi',
      );
      let m: RegExpExecArray | null;
      while ((m = globalRegex.exec(listHtml)) !== null) {
        const cleanHref = decodeEntities(m[1]).replace(/^\.\.\//, '');
        const idNum = parseInt(m[2], 10);
        const lbl = decodeEntities(m[3].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
        if (Number.isFinite(idNum) && idNum > 0) {
          matches.push({ href: cleanHref, id: idNum, label: lbl });
        }
      }
      return matches;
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

      let html = '';
      let resolvedUrl = listUrlToFetch;
      let hutbeNumber: number | undefined;
      let listTitle = '';
      let availableIds: number[] = [];
      const cacheKey = isTrRequest ? 'tr' : 'de';

      // Direct specific-week fetch when ?hutbeId=<N> is requested on DITIB
      if (isDitibHost && requestedHutbeId && requestedHutbeId > 0) {
        const cached = hutbeArchiveCache[cacheKey];
        if (cached && Date.now() - cached.fetchedAt < 10 * 60 * 1000) {
          availableIds = cached.ids;
        }
        const detailScript = isTrRequest ? 'detail_predigt2.php' : 'detail_predigt1.php';
        const directUrl = `https://www.ditib.de/${detailScript}?id=${requestedHutbeId}`;
        const directResp = await fetchPage(directUrl);
        if (!directResp.ok) {
          return res.status(502).json({
            ok: false,
            error: `Bu hafta (#${requestedHutbeId}) DITIB sitesinde bulunamadı (HTTP ${directResp.status}).`,
          });
        }
        html = await directResp.text();
        resolvedUrl = directUrl;
        hutbeNumber = requestedHutbeId;
      } else {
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

        html = await firstResp.text();

        // If this is a DITIB hutbe listing page, extract available IDs and follow the newest (top) detail_predigt link
        if (isDitibHost && !parsed.pathname.includes('detail_predigt')) {
          const matches = extractHutbeIdsFromListHtml(html, isTrRequest || listUrlToFetch.includes('lang=en'));
          if (matches.length > 0) {
            availableIds = Array.from(new Set(matches.map((x) => x.id))).sort((a, b) => b - a);
            hutbeArchiveCache[cacheKey] = { fetchedAt: Date.now(), ids: availableIds };
            const maxId = availableIds[0];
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

      const latestId = availableIds.length > 0 ? availableIds[0] : hutbeNumber;

      return res.json({
        ok: true,
        url: sourceUrl,
        resolvedUrl,
        sourceUrl,
        hutbeNumber,
        latestId,
        availableIds: availableIds.length > 0 ? availableIds.slice(0, 60) : undefined,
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

    const authCheck = await verifyFirebaseIdToken(req.headers.authorization || '');
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({
        ok: false,
        configured: true,
        message: authCheck.message,
      });
    }

    const filePath = 'backups/ditib-burscheid-data.json';
    const apiUrl = `https://api.github.com/repos/${cfg.repo}/contents/${filePath}`;
    const headers = githubHeaders(cfg.token);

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
      const buffer = Buffer.from(serialized, 'utf-8');
      const localBlobSha = computeGitBlobSha(buffer);

      // Skip commit when backup content is byte-identical
      if (existingSha && existingSha === localBlobSha) {
        return res.json({
          ok: true,
          configured: true,
          skipped: true,
          repo: cfg.repo,
          branch: cfg.branch,
          commitSha: existingSha,
          syncedAt: new Date().toISOString(),
        });
      }

      const contentBase64 = buffer.toString('base64');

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

  app.post('/api/github-source-sync', async (req, res) => {
    const cfg = getGitHubConfig();
    if (!cfg.configured) {
      return res.status(200).json({
        ok: false,
        configured: false,
        repo: cfg.repo || DEFAULT_GITHUB_REPO,
        branch: cfg.branch || DEFAULT_GITHUB_BRANCH,
        workerName: CLOUDFLARE_WORKER_NAME,
        message: 'GITHUB_TOKEN server Secrets bölümünde tanımlı değil.',
      });
    }

    const authCheck = await verifyFirebaseIdToken(req.headers.authorization || '');
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({
        ok: false,
        configured: true,
        message: authCheck.message,
      });
    }
    if (!OWNER_ADMIN_EMAILS.has(authCheck.email)) {
      return res.status(403).json({
        ok: false,
        configured: true,
        message: 'Kaynak kodu GitHub yayını sadece yetkili yönetici hesabıyla yapılabilir.',
      });
    }

    if (sourceSyncInFlight) {
      return res.status(409).json({
        ok: false,
        configured: true,
        message: 'Bir GitHub senkronizasyonu zaten devam ediyor. Lütfen birkaç saniye bekleyin.',
      });
    }

    sourceSyncInFlight = true;
    const headers = githubHeaders(cfg.token);

    try {
      const localFiles = collectProjectSourceFiles(__dirname);
      if (localFiles.length === 0) {
        return res.status(500).json({
          ok: false,
          configured: true,
          message: 'Gönderilecek kaynak dosya bulunamadı.',
        });
      }

      // 1. Read branch HEAD ref
      const refUrl = `https://api.github.com/repos/${cfg.repo}/git/ref/heads/${cfg.branch}`;
      const refResp = await fetch(refUrl, { headers });
      if (!refResp.ok) {
        const errText = await refResp.text();
        return res.status(502).json({
          ok: false,
          configured: true,
          message:
            refResp.status === 404 || refResp.status === 409
              ? `GitHub '${cfg.branch}' branch henüz oluşturulmamış veya boş. Önce depoda bir ilk commit oluşturun.`
              : `GitHub ref okunamadı (${refResp.status}): ${errText.slice(0, 180)}`,
        });
      }
      const refData = (await refResp.json()) as { object?: { sha?: string } };
      const headCommitSha = refData.object?.sha || '';
      if (!headCommitSha) {
        return res.status(502).json({
          ok: false,
          configured: true,
          message: 'GitHub HEAD commit SHA alınamadı.',
        });
      }

      // 2. Read base commit -> base tree SHA
      const commitResp = await fetch(
        `https://api.github.com/repos/${cfg.repo}/git/commits/${headCommitSha}`,
        { headers },
      );
      if (!commitResp.ok) {
        const errText = await commitResp.text();
        return res.status(502).json({
          ok: false,
          configured: true,
          message: `GitHub commit okunamadı (${commitResp.status}): ${errText.slice(0, 180)}`,
        });
      }
      const commitData = (await commitResp.json()) as { tree?: { sha?: string } };
      const baseTreeSha = commitData.tree?.sha || '';
      if (!baseTreeSha) {
        return res.status(502).json({
          ok: false,
          configured: true,
          message: 'GitHub tree SHA alınamadı.',
        });
      }

      // 3. Read recursive tree to compare exact Git blob SHA-1 hashes
      const treeResp = await fetch(
        `https://api.github.com/repos/${cfg.repo}/git/trees/${baseTreeSha}?recursive=1`,
        { headers },
      );
      if (!treeResp.ok) {
        const errText = await treeResp.text();
        return res.status(502).json({
          ok: false,
          configured: true,
          message: `GitHub dosya ağacı okunamadı (${treeResp.status}): ${errText.slice(0, 180)}`,
        });
      }
      const remoteTreeData = (await treeResp.json()) as {
        truncated?: boolean;
        tree?: Array<{ path?: string; type?: string; sha?: string }>;
      };
      const remoteBlobShas = new Map<string, string>();
      for (const item of remoteTreeData.tree || []) {
        if (item.type === 'blob' && item.path && item.sha) {
          remoteBlobShas.set(item.path, item.sha);
        }
      }

      const localPathSet = new Set(localFiles.map((f) => f.relPath));
      const changedFiles = localFiles.filter((f) => remoteBlobShas.get(f.relPath) !== f.sha);

      // Only prune deleted files inside managed source dirs (NEVER touch backups/ or unrelated files)
      const deletedPaths: string[] = [];
      if (!remoteTreeData.truncated) {
        for (const remotePath of remoteBlobShas.keys()) {
          const isManagedDir =
            remotePath.startsWith('src/') ||
            (remotePath.startsWith('public/') && !remotePath.startsWith('public/assets/aistudio/'));
          if (isManagedDir && !localPathSet.has(remotePath)) {
            deletedPaths.push(remotePath);
          }
        }
      }

      // 4. Skip creating a redundant commit when everything already matches
      if (changedFiles.length === 0 && deletedPaths.length === 0) {
        const cloudflare = await fetchCommitDeployStatus(cfg, headCommitSha);
        return res.json({
          ok: true,
          configured: true,
          skipped: true,
          reason: 'no_changes',
          repo: cfg.repo,
          branch: cfg.branch,
          workerName: CLOUDFLARE_WORKER_NAME,
          commitSha: headCommitSha,
          commitUrl: `https://github.com/${cfg.repo}/commit/${headCommitSha}`,
          changedCount: 0,
          deletedCount: 0,
          totalFiles: localFiles.length,
          changedFiles: [],
          cloudflare,
          syncedAt: new Date().toISOString(),
        });
      }

      // 5. Upload ONLY changed/added blobs (concurrency = 4)
      const uploadedTreeEntries: Array<{
        path: string;
        mode: '100644';
        type: 'blob';
        sha: string | null;
      }> = [];

      const CONCURRENCY = 4;
      for (let i = 0; i < changedFiles.length; i += CONCURRENCY) {
        const batch = changedFiles.slice(i, i + CONCURRENCY);
        const results = await Promise.all(
          batch.map(async (file) => {
            const blobResp = await fetch(`https://api.github.com/repos/${cfg.repo}/git/blobs`, {
              method: 'POST',
              headers,
              body: JSON.stringify({
                content: file.buffer.toString('base64'),
                encoding: 'base64',
              }),
            });
            if (!blobResp.ok) {
              const errText = await blobResp.text();
              throw new Error(`Blob yüklenemedi (${file.relPath}): HTTP ${blobResp.status} ${errText.slice(0, 120)}`);
            }
            const blobData = (await blobResp.json()) as { sha?: string };
            if (!blobData.sha) {
              throw new Error(`Blob SHA alınamadı: ${file.relPath}`);
            }
            return {
              path: file.relPath,
              mode: '100644' as const,
              type: 'blob' as const,
              sha: blobData.sha,
            };
          }),
        );
        uploadedTreeEntries.push(...results);
      }

      for (const delPath of deletedPaths) {
        uploadedTreeEntries.push({
          path: delPath,
          mode: '100644',
          type: 'blob',
          sha: null,
        });
      }

      // 6. Create new tree based on baseTreeSha (preserves backups/ and unmanaged files)
      const createTreeResp = await fetch(`https://api.github.com/repos/${cfg.repo}/git/trees`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          base_tree: baseTreeSha,
          tree: uploadedTreeEntries,
        }),
      });
      if (!createTreeResp.ok) {
        const errText = await createTreeResp.text();
        return res.status(502).json({
          ok: false,
          configured: true,
          message: `GitHub tree oluşturulamadı (${createTreeResp.status}): ${errText.slice(0, 180)}`,
        });
      }
      const newTree = (await createTreeResp.json()) as { sha?: string };
      if (!newTree.sha) {
        return res.status(502).json({
          ok: false,
          configured: true,
          message: 'Yeni GitHub tree SHA alınamadı.',
        });
      }

      // 7. Create a single atomic commit
      const rawMsg =
        typeof req.body?.commitMessage === 'string' ? req.body.commitMessage.trim() : '';
      const safeCommitMessage =
        rawMsg.length > 0
          ? rawMsg.slice(0, 140)
          : `chore: update Ditib Burscheid source (${changedFiles.length} changed, ${deletedPaths.length} deleted)`;

      const createCommitResp = await fetch(`https://api.github.com/repos/${cfg.repo}/git/commits`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: safeCommitMessage,
          tree: newTree.sha,
          parents: [headCommitSha],
        }),
      });
      if (!createCommitResp.ok) {
        const errText = await createCommitResp.text();
        return res.status(502).json({
          ok: false,
          configured: true,
          message: `GitHub commit oluşturulamadı (${createCommitResp.status}): ${errText.slice(0, 180)}`,
        });
      }
      const newCommit = (await createCommitResp.json()) as { sha?: string; html_url?: string };
      if (!newCommit.sha) {
        return res.status(502).json({
          ok: false,
          configured: true,
          message: 'Yeni GitHub commit SHA alınamadı.',
        });
      }

      // 8. Fast-forward branch ref (never force-push)
      const updateRefResp = await fetch(
        `https://api.github.com/repos/${cfg.repo}/git/refs/heads/${cfg.branch}`,
        {
          method: 'PATCH',
          headers,
          body: JSON.stringify({
            sha: newCommit.sha,
            force: false,
          }),
        },
      );
      if (!updateRefResp.ok) {
        const errText = await updateRefResp.text();
        return res.status(502).json({
          ok: false,
          configured: true,
          message: `GitHub '${cfg.branch}' branch güncellenemedi (${updateRefResp.status}): ${errText.slice(0, 180)}`,
        });
      }

      const cloudflare = await fetchCommitDeployStatus(cfg, newCommit.sha);
      return res.json({
        ok: true,
        configured: true,
        skipped: false,
        repo: cfg.repo,
        branch: cfg.branch,
        workerName: CLOUDFLARE_WORKER_NAME,
        commitSha: newCommit.sha,
        commitUrl: newCommit.html_url || `https://github.com/${cfg.repo}/commit/${newCommit.sha}`,
        changedCount: changedFiles.length,
        deletedCount: deletedPaths.length,
        totalFiles: localFiles.length,
        changedFiles: changedFiles.slice(0, 12).map((f) => f.relPath),
        cloudflare,
        syncedAt: new Date().toISOString(),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      return res.status(500).json({
        ok: false,
        configured: true,
        message: `Kaynak kodu GitHub senkronizasyon hatası: ${msg}`,
      });
    } finally {
      sourceSyncInFlight = false;
    }
  });

  app.get('/api/github-deploy-status', async (req, res) => {
    const cfg = getGitHubConfig();
    if (!cfg.configured) {
      return res.status(200).json({
        ok: false,
        configured: false,
        message: 'GITHUB_TOKEN server Secrets bölümünde tanımlı değil.',
      });
    }

    const authCheck = await verifyFirebaseIdToken(req.headers.authorization || '');
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({
        ok: false,
        configured: true,
        message: authCheck.message,
      });
    }
    if (!OWNER_ADMIN_EMAILS.has(authCheck.email)) {
      return res.status(403).json({
        ok: false,
        configured: true,
        message: 'Bu durum sadece yönetici hesabıyla görüntülenebilir.',
      });
    }

    const sha = typeof req.query.sha === 'string' ? req.query.sha.trim() : '';
    if (!/^[a-f0-9]{7,40}$/i.test(sha)) {
      return res.status(400).json({
        ok: false,
        configured: true,
        message: 'Geçersiz commit SHA.',
      });
    }

    const cloudflare = await fetchCommitDeployStatus(cfg, sha);
    return res.json({
      ok: true,
      configured: true,
      repo: cfg.repo,
      branch: cfg.branch,
      commitSha: sha,
      cloudflare,
    });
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
