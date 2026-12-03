import { config } from './config';

const API = 'https://api.github.com';

function headers() {
  const h: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'ai-repository-auditor',
  };
  if (config.githubToken) h.Authorization = `Bearer ${config.githubToken}`;
  return h;
}

async function gh(path: string, init?: RequestInit) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { ...headers(), ...(init?.headers as Record<string, string> | undefined) },
  });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const msg = data?.message || `GitHub API ${res.status}`;
    const err = new Error(msg) as Error & { status?: number; data?: any };
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export async function listRepos(owner: string) {
  const qOwner = encodeURIComponent(owner || config.githubDefaultOwner);
  // Try org repos first, then user repos.
  try {
    return await gh(`/orgs/${qOwner}/repos?per_page=100&type=all&sort=updated`);
  } catch (e: any) {
    if (e.status === 404) return await gh(`/users/${qOwner}/repos?per_page=100&type=all&sort=updated`);
    throw e;
  }
}

export async function getRepo(owner: string, repo: string) {
  return gh(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`);
}

export async function listRepoTree(owner: string, repo: string, ref?: string) {
  const repoInfo = await getRepo(owner, repo);
  const branch = ref || repoInfo.default_branch;
  const data = await gh(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
  return { branch, tree: data.tree || [], truncated: Boolean(data.truncated) };
}

export async function getFile(owner: string, repo: string, path: string, ref?: string) {
  const q = ref ? `?ref=${encodeURIComponent(ref)}` : '';
  const data = await gh(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodeURIComponent(path).replace(/%2F/g, '/')}${q}`);
  if (Array.isArray(data)) throw new Error('Path is a directory');
  const content = data.encoding === 'base64' && typeof data.content === 'string'
    ? Buffer.from(data.content, 'base64').toString('utf8')
    : '';
  return { path: data.path, sha: data.sha, size: data.size, content, encoding: data.encoding };
}

export async function putFile(params: { owner: string; repo: string; path: string; content: string; message: string; branch?: string; sha?: string; }) {
  const { owner, repo, path, content, message, branch, sha } = params;
  const body: any = {
    message,
    content: Buffer.from(content, 'utf8').toString('base64'),
  };
  if (branch) body.branch = branch;
  if (sha) body.sha = sha;
  return gh(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodeURIComponent(path).replace(/%2F/g, '/')}`, {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}
