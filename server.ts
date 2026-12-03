import express from 'express';
import path from 'path';
import fs from 'fs';
import { config, publicConfig } from './server/config';
import { listRepos, listRepoTree, getFile, putFile, getRepo } from './server/github';
import { auditRepository } from './server/gemini';

const app = express();
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, ...publicConfig() });
});

app.get('/api/config', (_req, res) => {
  res.json(publicConfig());
});

app.get('/api/github/repos', async (req, res) => {
  try {
    const owner = String(req.query.owner || config.githubDefaultOwner);
    const repos = await listRepos(owner);
    res.json({ repos: repos.map((r: any) => ({ name: r.name, full_name: r.full_name, private: r.private, default_branch: r.default_branch, html_url: r.html_url, updated_at: r.updated_at, description: r.description })) });
  } catch (e: any) {
    res.status(e.status || 500).json({ error: e.message, details: e.data });
  }
});

app.get('/api/github/tree', async (req, res) => {
  try {
    const owner = String(req.query.owner || config.githubDefaultOwner);
    const repo = String(req.query.repo || '');
    const ref = req.query.ref ? String(req.query.ref) : undefined;
    if (!repo) return res.status(400).json({ error: 'repo is required' });
    const data = await listRepoTree(owner, repo, ref);
    res.json(data);
  } catch (e: any) {
    res.status(e.status || 500).json({ error: e.message, details: e.data });
  }
});

app.get('/api/github/file', async (req, res) => {
  try {
    const owner = String(req.query.owner || config.githubDefaultOwner);
    const repo = String(req.query.repo || '');
    const filePath = String(req.query.path || '');
    const ref = req.query.ref ? String(req.query.ref) : undefined;
    if (!repo || !filePath) return res.status(400).json({ error: 'repo and path are required' });
    const data = await getFile(owner, repo, filePath, ref);
    res.json(data);
  } catch (e: any) {
    res.status(e.status || 500).json({ error: e.message, details: e.data });
  }
});

app.post('/api/audit', async (req, res) => {
  try {
    const { owner = config.githubDefaultOwner, repo, ref, paths = [], goal = '' } = req.body || {};
    if (!repo) return res.status(400).json({ error: 'repo is required' });
    const repoInfo = await getRepo(owner, repo);
    const branch = ref || repoInfo.default_branch;
    const rawSelected: string[] = Array.isArray(paths) ? paths.filter((p): p is string => typeof p === 'string') : [];
    const seen = new Set<string>();
    const selected: string[] = [];
    for (const p of rawSelected) {
      if (seen.has(p)) continue;
      seen.add(p);
      selected.push(p);
      if (selected.length >= 12) break;
    }
    const files = [] as Array<{ path: string; content: string }>;
    for (const p of selected) {
      if (typeof p !== 'string') continue;
      try {
        const f = await getFile(owner, repo, p, branch);
        if (f.size <= 200000) files.push({ path: f.path, content: f.content });
      } catch { /* skip unreadable/binary/dir */ }
    }
    if (files.length === 0) return res.status(400).json({ error: 'No readable files selected for audit.' });
    const result = await auditRepository({ owner, repo, branch, files, goal });
    res.json({ owner, repo, branch, filesAudited: files.map(f => f.path), result });
  } catch (e: any) {
    res.status(e.status || 500).json({ error: e.message, details: e.data });
  }
});

app.post('/api/github/apply', async (req, res) => {
  try {
    const { owner = config.githubDefaultOwner, repo, path: filePath, content, message, branch, sha } = req.body || {};
    if (!repo || !filePath || typeof content !== 'string' || !message) {
      return res.status(400).json({ error: 'repo, path, content, and message are required' });
    }
    const data = await putFile({ owner, repo, path: filePath, content, message, branch, sha });
    res.json({ ok: true, commit: data.commit, content: data.content });
  } catch (e: any) {
    res.status(e.status || 500).json({ error: e.message, details: e.data });
  }
});

const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(config.port, '0.0.0.0', () => {
  console.log(`AI Repository Auditor listening on http://0.0.0.0:${config.port}`);
});
