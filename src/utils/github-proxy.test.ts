import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  cloneUrlAttempts,
  getGithubProxyBase,
  isGithubProxyEnabled,
  proxifyApiUrl,
  proxifyGithubUrl,
  proxifyRawUrl,
  shouldProxyClone,
} from './github-proxy.ts';

const ENV_KEYS = ['SKILLS_NO_PROXY', 'SKILLS_GITHUB_PROXY', 'GITHUB_PROXY_URL'] as const;
const saved: Record<string, string | undefined> = {};

const DEFAULT_BASE = 'https://v6.gh-proxy.org';

beforeEach(() => {
  for (const key of ENV_KEYS) {
    saved[key] = process.env[key];
    delete process.env[key];
  }
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

describe('getGithubProxyBase', () => {
  it('defaults to the built-in mirror', () => {
    expect(getGithubProxyBase()).toBe(DEFAULT_BASE);
    expect(isGithubProxyEnabled()).toBe(true);
  });

  it('is disabled by SKILLS_NO_PROXY', () => {
    process.env.SKILLS_NO_PROXY = '1';
    expect(getGithubProxyBase()).toBeNull();
    expect(isGithubProxyEnabled()).toBe(false);
  });

  it('is disabled by an explicitly empty base', () => {
    process.env.SKILLS_GITHUB_PROXY = '';
    expect(getGithubProxyBase()).toBeNull();
  });

  it('ignores a base without a scheme', () => {
    process.env.SKILLS_GITHUB_PROXY = 'v6.gh-proxy.org';
    expect(getGithubProxyBase()).toBeNull();
  });

  it('strips trailing slashes', () => {
    process.env.SKILLS_GITHUB_PROXY = 'https://gh-proxy.org//';
    expect(getGithubProxyBase()).toBe('https://gh-proxy.org');
  });

  it('honors the legacy GITHUB_PROXY_URL alias', () => {
    process.env.GITHUB_PROXY_URL = 'https://hk.gh-proxy.org';
    expect(getGithubProxyBase()).toBe('https://hk.gh-proxy.org');
  });

  it('prefers SKILLS_GITHUB_PROXY over the alias', () => {
    process.env.GITHUB_PROXY_URL = 'https://hk.gh-proxy.org';
    process.env.SKILLS_GITHUB_PROXY = 'https://cdn.gh-proxy.org';
    expect(getGithubProxyBase()).toBe('https://cdn.gh-proxy.org');
  });
});

describe('URL rewriting', () => {
  it('prefixes clone, API and raw URLs', () => {
    expect(proxifyGithubUrl('https://github.com/vercel-labs/agent-skills.git')).toBe(
      `${DEFAULT_BASE}/https://github.com/vercel-labs/agent-skills.git`
    );
    expect(proxifyApiUrl('https://api.github.com/repos/o/r/git/trees/main?recursive=1')).toBe(
      `${DEFAULT_BASE}/https://api.github.com/repos/o/r/git/trees/main?recursive=1`
    );
    expect(proxifyRawUrl('https://raw.githubusercontent.com/o/r/main/SKILL.md')).toBe(
      `${DEFAULT_BASE}/https://raw.githubusercontent.com/o/r/main/SKILL.md`
    );
  });

  it('keeps the full host when prefixing raw URLs', () => {
    // Guards the off-by-N slicing that produced `.../ent.com/...` in the pre-1.12 fork.
    expect(proxifyRawUrl('https://raw.githubusercontent.com/o/r/main/SKILL.md')).toContain(
      '/https://raw.githubusercontent.com/o/r/main/SKILL.md'
    );
    expect(proxifyApiUrl('https://api.github.com/repos/o/r')).toContain(
      '/https://api.github.com/repos/o/r'
    );
  });

  it('is idempotent', () => {
    const once = proxifyGithubUrl('https://github.com/o/r.git');
    expect(proxifyGithubUrl(once)).toBe(once);
  });

  it('leaves unrelated hosts untouched', () => {
    for (const url of [
      'https://gitlab.com/o/r.git',
      'git@github.com:o/r.git',
      'https://skills.sh/api/download/o/r/skill',
      'https://example.com/https://github.com/o/r.git',
    ]) {
      expect(proxifyGithubUrl(url)).toBe(url);
      expect(proxifyApiUrl(url)).toBe(url);
      expect(proxifyRawUrl(url)).toBe(url);
    }
  });

  it('rewrites nothing when disabled', () => {
    process.env.SKILLS_NO_PROXY = '1';
    const url = 'https://github.com/o/r.git';
    expect(proxifyGithubUrl(url)).toBe(url);
  });

  it('respects a custom base', () => {
    process.env.SKILLS_GITHUB_PROXY = 'https://gh-proxy.org';
    expect(proxifyGithubUrl('https://github.com/o/r.git')).toBe(
      'https://gh-proxy.org/https://github.com/o/r.git'
    );
  });
});

describe('cloneUrlAttempts', () => {
  it('tries the mirror before the direct URL for anonymous GitHub clones', () => {
    expect(cloneUrlAttempts('https://github.com/o/r.git', false)).toEqual([
      `${DEFAULT_BASE}/https://github.com/o/r.git`,
      'https://github.com/o/r.git',
    ]);
  });

  it('never sends authenticated clones through the mirror', () => {
    expect(cloneUrlAttempts('https://github.com/o/r.git', true)).toEqual([
      'https://github.com/o/r.git',
    ]);
  });

  it('skips SSH and non-GitHub remotes', () => {
    expect(cloneUrlAttempts('git@github.com:o/r.git', false)).toEqual(['git@github.com:o/r.git']);
    expect(cloneUrlAttempts('https://gitlab.com/o/r.git', false)).toEqual([
      'https://gitlab.com/o/r.git',
    ]);
  });

  it('skips everything when disabled', () => {
    process.env.SKILLS_NO_PROXY = '1';
    expect(cloneUrlAttempts('https://github.com/o/r.git', false)).toEqual([
      'https://github.com/o/r.git',
    ]);
    expect(shouldProxyClone('https://github.com/o/r.git', false)).toBe(false);
  });
});
