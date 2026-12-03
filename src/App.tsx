import { useEffect, useMemo, useState } from 'react';
import { addSelectedPath, MAX_SELECTED_FILES, normalizeSelectedPaths } from './selection';

type Repo = { name: string; full_name: string; private: boolean; default_branch: string; html_url: string; updated_at: string; description?: string };
type TreeItem = { path: string; type: 'blob' | 'tree'; size?: number };
type AuditResult = { summary: string; issues: Array<{ severity: string; file?: string; title: string; detail: string; fix?: string }>; proposedChanges: Array<{ path: string; reason: string; replacement?: string }> };

async function api(path: string, init?: RequestInit) {
  const res = await fetch(path, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) } });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

export function App() {
  const [config, setConfig] = useState<any>(null);
  const [owner, setOwner] = useState('SikoroApps');
  const [repos, setRepos] = useState<Repo[]>([]);
  const [repo, setRepo] = useState('');
  const [branch, setBranch] = useState('');
  const [tree, setTree] = useState<TreeItem[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [goal, setGoal] = useState('Audit for build/runtime/config/security issues and propose concrete fixes.');
  const [loading, setLoading] = useState('');
  const [error, setError] = useState('');
  const [audit, setAudit] = useState<{ filesAudited: string[]; result: AuditResult } | null>(null);
  const [filePath, setFilePath] = useState('');
  const [fileSha, setFileSha] = useState('');
  const [fileContent, setFileContent] = useState('');
  const [commitMsg, setCommitMsg] = useState('chore: apply auditor fix');

  useEffect(() => { api('/api/config').then(c => { setConfig(c); if (c.githubDefaultOwner) setOwner(c.githubDefaultOwner); }).catch(e => setError(e.message)); }, []);

  const blobs = useMemo(() => tree.filter(t => t.type === 'blob').slice(0, 300), [tree]);

  async function loadRepos() {
    setLoading('repos'); setError('');
    try { const d = await api(`/api/github/repos?owner=${encodeURIComponent(owner)}`); setRepos(d.repos); if (d.repos[0]) setRepo(d.repos[0].name); }
    catch (e: any) { setError(e.message); } finally { setLoading(''); }
  }

  async function loadTree() {
    if (!repo) return; setLoading('tree'); setError(''); setAudit(null);
    try {
      const d = await api(`/api/github/tree?owner=${encodeURIComponent(owner)}&repo=${encodeURIComponent(repo)}`);
      setBranch(d.branch); setTree(d.tree); setSelected([]);
    } catch (e: any) { setError(e.message); } finally { setLoading(''); }
  }

  async function loadFile(path: string) {
    setLoading('file'); setError('');
    try {
      const d = await api(`/api/github/file?owner=${encodeURIComponent(owner)}&repo=${encodeURIComponent(repo)}&path=${encodeURIComponent(path)}&ref=${encodeURIComponent(branch)}`);
      setFilePath(d.path); setFileSha(d.sha); setFileContent(d.content); setCommitMsg(`fix: update ${d.path}`);
      setSelected(s => addSelectedPath(s, d.path));
    } catch (e: any) { setError(e.message); } finally { setLoading(''); }
  }

  async function runAudit() {
    if (!repo || selected.length === 0) return; setLoading('audit'); setError('');
    try {
      const d = await api('/api/audit', { method: 'POST', body: JSON.stringify({ owner, repo, ref: branch, paths: selected, goal }) });
      setAudit({ filesAudited: d.filesAudited, result: d.result });
    } catch (e: any) { setError(e.message); } finally { setLoading(''); }
  }

  async function applyFile() {
    if (!repo || !filePath) return; setLoading('apply'); setError('');
    try {
      const d = await api('/api/github/apply', { method: 'POST', body: JSON.stringify({ owner, repo, path: filePath, content: fileContent, message: commitMsg, branch, sha: fileSha }) });
      setFileSha(d.content?.sha || fileSha);
      alert('File committed successfully.');
    } catch (e: any) { setError(e.message); } finally { setLoading(''); }
  }

  return (
    <div className="container">
      <div className="card">
        <h1>AI Repository Auditor</h1>
        <p className="muted">Gemini-powered repository auditing for SikoroApps. Server-side keys only; no credentials are stored in the browser.</p>
        {config && (
          <div className="flex">
            <span className={`status ${config.hasGeminiApiKey ? 'ok' : 'bad'}`}>Gemini key: {config.hasGeminiApiKey ? 'configured' : 'missing'}</span>
            <span className={`status ${config.hasGithubToken ? 'ok' : 'warn'}`}>GitHub token: {config.hasGithubToken ? 'configured' : 'missing (public/read-limited)'}</span>
            <span className={`status ${config.hasSupabaseUrl ? 'ok' : 'warn'}`}>Supabase: {config.hasSupabaseUrl ? 'configured' : 'not configured'}</span>
          </div>
        )}
      </div>

      <div className="card">
        <h2>1. Connect GitHub</h2>
        <div className="row">
          <div><label>Owner / Org</label><input value={owner} onChange={e => setOwner(e.target.value)} /></div>
          <div style={{display:'flex',alignItems:'end'}}><button onClick={loadRepos} disabled={!!loading}>{loading==='repos'?'Loading...':'Load Repositories'}</button></div>
        </div>
        <div className="row" style={{marginTop:12}}>
          <div>
            <label>Repository</label>
            <select value={repo} onChange={e => setRepo(e.target.value)}>
              <option value="">Select repository</option>
              {repos.map(r => <option key={r.full_name} value={r.name}>{r.full_name}{r.private?' (private)':''}</option>)}
            </select>
          </div>
          <div style={{display:'flex',alignItems:'end'}}><button className="secondary" onClick={loadTree} disabled={!repo||!!loading}>{loading==='tree'?'Loading...':'Load Tree'}</button></div>
        </div>
        {branch && <p className="muted">Branch: <strong>{branch}</strong> — {blobs.length} files shown (max 300)</p>}
      </div>

      <div className="card">
        <h2>2. Select files & audit</h2>
        <label>Audit goal</label>
        <textarea value={goal} onChange={e => setGoal(e.target.value)} />
        <div className="row" style={{marginTop:12}}>
          <div>
            <label>Files (click to load; loaded files are selected for audit, max {MAX_SELECTED_FILES})</label>
            <div style={{maxHeight:260,overflow:'auto',border:'1px solid #dbe3ee',borderRadius:8,padding:8}}>
              {blobs.map(f => (
                <div key={f.path} className="flex" style={{justifyContent:'space-between',padding:'2px 0'}}>
                  <a href="#" onClick={e => { e.preventDefault(); loadFile(f.path); }} style={{fontSize:13}}>{f.path}</a>
                  {selected.includes(f.path) && <span className="status ok">selected</span>}
                </div>
              ))}
            </div>
          </div>
          <div>
            <label>Selected ({selected.length}/{MAX_SELECTED_FILES})</label>
            <pre>{selected.join('\n') || 'No files selected'}</pre>
            <button onClick={runAudit} disabled={!!loading || selected.length===0}>{loading==='audit'?'Auditing...':'Run Gemini Audit'}</button>
          </div>
        </div>
      </div>

      {audit && (
        <div className="card">
          <h2>3. Audit result</h2>
          <p><strong>Summary:</strong> {audit.result.summary}</p>
          <h3>Issues</h3>
          {audit.result.issues.length === 0 ? <p className="muted">No issues returned.</p> : (
            <ul>{audit.result.issues.map((i, idx) => <li key={idx}><span className={`status ${i.severity==='high'?'bad':i.severity==='medium'?'warn':'ok'}`}>{i.severity}</span> <strong>{i.title}</strong> {i.file?`(${i.file})`:''} — {i.detail}{i.fix?` Fix: ${i.fix}`:''}</li>)}</ul>
          )}
          <h3 style={{marginTop:12}}>Proposed changes</h3>
          {audit.result.proposedChanges.length === 0 ? <p className="muted">No proposed changes returned.</p> : (
            <ul>{audit.result.proposedChanges.map((c, idx) => <li key={idx}><strong>{c.path}</strong> — {c.reason} {c.replacement ? <button className="secondary" style={{width:'auto',marginLeft:8}} onClick={() => { setFilePath(c.path); setFileContent(c.replacement || ''); setCommitMsg(`fix: apply auditor suggestion for ${c.path}`); }}>Load replacement</button> : null}</li>)}</ul>
          )}
        </div>
      )}

      <div className="card">
        <h2>4. Inspect / apply approved change</h2>
        <p className="muted">This writes to GitHub via the server using <code>GITHUB_TOKEN</code>. Requires Contents: Read/Write. Review before committing.</p>
        <div className="row">
          <div><label>File path</label><input value={filePath} onChange={e => setFilePath(e.target.value)} /></div>
          <div><label>Commit message</label><input value={commitMsg} onChange={e => setCommitMsg(e.target.value)} /></div>
        </div>
        <label style={{marginTop:12}}>File content</label>
        <textarea style={{minHeight:260,fontFamily:'monospace'}} value={fileContent} onChange={e => setFileContent(e.target.value)} />
        <div className="flex" style={{marginTop:12}}>
          <button onClick={applyFile} disabled={!!loading || !filePath}>{loading==='apply'?'Applying...':'Commit file to GitHub'}</button>
          <span className="muted">SHA: {fileSha || 'new file / unknown'}</span>
        </div>
      </div>

      {error && <div className="card"><strong className="status bad">Error</strong> <span>{error}</span></div>}
    </div>
  );
}
