import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  githubToken: process.env.GITHUB_TOKEN || '',
  githubDefaultOwner: process.env.GITHUB_DEFAULT_OWNER || 'SikoroApps',
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
};

export function publicConfig() {
  return {
    nodeEnv: config.nodeEnv,
    githubDefaultOwner: config.githubDefaultOwner,
    hasGeminiApiKey: Boolean(config.geminiApiKey),
    hasGithubToken: Boolean(config.githubToken),
    hasSupabaseUrl: Boolean(config.supabaseUrl),
    hasSupabaseAnonKey: Boolean(config.supabaseAnonKey),
    geminiModel: config.geminiModel,
  };
}
