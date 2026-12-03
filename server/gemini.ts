import { GoogleGenAI } from '@google/genai';
import { config } from './config';

export interface AuditIssue {
  severity: 'high' | 'medium' | 'low';
  file?: string;
  title: string;
  detail: string;
  fix?: string;
}

export interface AuditResult {
  summary: string;
  issues: AuditIssue[];
  proposedChanges: Array<{ path: string; reason: string; replacement?: string }>;
}

function getClient() {
  if (!config.geminiApiKey) throw new Error('GEMINI_API_KEY is not configured on the server.');
  return new GoogleGenAI({ apiKey: config.geminiApiKey });
}

export async function auditRepository(input: {
  owner: string;
  repo: string;
  branch: string;
  files: Array<{ path: string; content: string }>;
  goal?: string;
}) {
  const ai = getClient();
  const fileBlock = input.files.map(f => `FILE: ${f.path}\n\`\`\`\n${f.content.slice(0, 20000)}\n\`\`\``).join('\n\n');
  const prompt = `You are an expert software auditor. Audit the repository files for correctness, security, configuration, build/deploy issues, and missing wiring.
Repository: ${input.owner}/${input.repo}
Branch: ${input.branch}
Goal: ${input.goal || 'Find real bugs, config issues, and missing integration wiring. Propose concrete fixes.'}

Return STRICT JSON with this shape:
{
  "summary": "string",
  "issues": [{"severity":"high|medium|low","file":"optional path","title":"string","detail":"string","fix":"string"}],
  "proposedChanges": [{"path":"string","reason":"string","replacement":"optional full file content when confident"}]
}
Only include replacement when you are confident it is a complete, safe file replacement. Do not invent secrets. Preserve existing functionality.

${fileBlock}`;

  const response = await ai.models.generateContent({
    model: config.geminiModel,
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      temperature: 0.2,
    },
  });
  const text = response.text || '{}';
  try {
    const parsed = JSON.parse(text) as AuditResult;
    return {
      summary: parsed.summary || 'No summary returned.',
      issues: Array.isArray(parsed.issues) ? parsed.issues : [],
      proposedChanges: Array.isArray(parsed.proposedChanges) ? parsed.proposedChanges : [],
    };
  } catch {
    return { summary: text.slice(0, 2000), issues: [], proposedChanges: [] };
  }
}
