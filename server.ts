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
