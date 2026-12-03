import test from 'node:test';
import assert from 'node:assert/strict';
import { publicConfig } from './config';

test('publicConfig does not expose secrets', () => {
  const c = publicConfig() as any;
  assert.equal(typeof c.hasGeminiApiKey, 'boolean');
  assert.equal(typeof c.hasGithubToken, 'boolean');
  assert.equal('geminiApiKey' in c, false);
  assert.equal('githubToken' in c, false);
});
