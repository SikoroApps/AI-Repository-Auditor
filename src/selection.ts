export const MAX_SELECTED_FILES = 12;

export function addSelectedPath(selected: string[], path: string, max = MAX_SELECTED_FILES): string[] {
  if (!path || selected.includes(path)) return selected;
  if (selected.length >= max) return selected;
  return [...selected, path];
}

export function normalizeSelectedPaths(paths: string[], max = MAX_SELECTED_FILES): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const path of paths) {
    if (!path || seen.has(path)) continue;
    seen.add(path);
    out.push(path);
    if (out.length >= max) break;
  }
  return out;
}
