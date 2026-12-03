import test from 'node:test';
import assert from 'node:assert/strict';
import { addSelectedPath, MAX_SELECTED_FILES, normalizeSelectedPaths } from './selection';

test('addSelectedPath adds a path once', () => {
  const once = addSelectedPath([], 'render.yaml');
  assert.deepEqual(once, ['render.yaml']);
});

test('selecting the same file twice results in only one selected entry', () => {
  const once = addSelectedPath([], 'render.yaml');
  const twice = addSelectedPath(once, 'render.yaml');
  assert.deepEqual(twice, ['render.yaml']);
});

test('addSelectedPath respects max selected files', () => {
  const paths = Array.from({ length: MAX_SELECTED_FILES }, (_, i) => `file-${i}.ts`);
  const full = paths.reduce((acc, p) => addSelectedPath(acc, p), [] as string[]);
  const extra = addSelectedPath(full, 'extra.ts');
  assert.equal(extra.length, MAX_SELECTED_FILES);
  assert.equal(extra.includes('extra.ts'), false);
});

test('normalizeSelectedPaths removes duplicates and preserves order', () => {
  const normalized = normalizeSelectedPaths(['a.ts', 'b.ts', 'a.ts', 'render.yaml', 'render.yaml'], 12);
  assert.deepEqual(normalized, ['a.ts', 'b.ts', 'render.yaml']);
});
