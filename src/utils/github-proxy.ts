/**
 * Optional GitHub reverse proxy for regions where github.com is slow or blocked
 * (mainly mainland China).
 *
 * Design rules:
 *  - Proxy only at the network edge: clone URLs and HTTP requests are rewritten
 *    right before they are used, never stored. Lock files therefore keep the
 *    canonical `https://github.com/owner/repo` form and stay portable.
 *  - Never send credentials through the proxy. `Authorization` headers and
 *    credential helpers are skipped: those requests go direct.
 *  - Every proxied request falls back to a direct connection when the proxy
 *    fails, so a dead mirror degrades instead of breaking installation.
 *
 * Configuration (all optional):
 *  - `SKILLS_GITHUB_PROXY`  proxy base, e.g. `https://v6.gh-proxy.org`.
 *                           Empty string disables the proxy.
 *  - `SKILLS_NO_PROXY=1`    disable the proxy entirely.
 *  - `GITHUB_PROXY_URL`     legacy alias, honored when SKILLS_GITHUB_PROXY is unset.
 */

const DEFAULT_PROXY_BASE = 'https://v6.gh-proxy.org';

/** Proxy prefixes that must stay intact when building `base/https://target`. */
const PROXIED_TARGET_RE = /^https?:\/\//i;

const TRUTHY = new Set(['1', 'true', 'yes', 'on']);

const GITHUB_WEB_PREFIX = 'https://github.com/';
const GITHUB_API_PREFIX = 'https://api.github.com/';
const GITHUB_RAW_PREFIX = 'https://raw.githubusercontent.com/';

/** Resolve the configured proxy base, or `null` when proxying is off. */
export function getGithubProxyBase(): string | null {
  const disabled = (process.env.SKILLS_NO_PROXY ?? '').trim().toLowerCase();
  if (TRUTHY.has(disabled)) return null;

  const configured = process.env.SKILLS_GITHUB_PROXY ?? process.env.GITHUB_PROXY_URL;
  if (configured !== undefined) {
    const trimmed = configured.trim();
    // Explicitly empty disables the proxy.
    if (!trimmed) return null;
    return normalizeBase(trimmed);
  }

  return DEFAULT_PROXY_BASE;
}

function normalizeBase(base: string): string | null {
  if (!/^https?:\/\/[^\s]+$/i.test(base)) return null;
  return base.replace(/\/+$/, '');
}

export function isGithubProxyEnabled(): boolean {
  return getGithubProxyBase() !== null;
}

/** True when `url` is already behind the configured proxy. */
function isAlreadyProxied(url: string, base: string): boolean {
  if (!url.startsWith(`${base}/`)) return false;
  return PROXIED_TARGET_RE.test(url.slice(base.length + 1));
}

function proxify(url: string, prefix: string): string {
  const base = getGithubProxyBase();
  if (!base) return url;
  if (!url.startsWith(prefix)) return url;
  if (isAlreadyProxied(url, base)) return url;
  return `${base}/${url}`;
}

/** Rewrite a `https://github.com/...` URL (clone, tarball, web) for the proxy. */
export function proxifyGithubUrl(url: string): string {
  return proxify(url, GITHUB_WEB_PREFIX);
}

/** Rewrite a `https://api.github.com/...` URL for the proxy. */
export function proxifyApiUrl(url: string): string {
  return proxify(url, GITHUB_API_PREFIX);
}

/** Rewrite a `https://raw.githubusercontent.com/...` URL for the proxy. */
export function proxifyRawUrl(url: string): string {
  return proxify(url, GITHUB_RAW_PREFIX);
}

/**
 * Whether a git clone URL should be routed through the proxy.
 * Anonymous GitHub HTTPS clones only: SSH, GitHub Enterprise hosts, local paths
 * and token-authenticated clones stay direct so credentials never reach a mirror.
 */
export function shouldProxyClone(url: string, authenticated: boolean): boolean {
  if (authenticated) return false;
  if (!isGithubProxyEnabled()) return false;
  if (/^git@|^ssh:\/\//i.test(url)) return false;
  return proxifyGithubUrl(url) !== url;
}

/**
 * Build the ordered list of URLs to try for a git clone: proxy first, then the
 * direct URL as a fallback. Returns `[url]` when proxying does not apply.
 */
export function cloneUrlAttempts(url: string, authenticated: boolean): string[] {
  if (!shouldProxyClone(url, authenticated)) return [url];
  const proxied = proxifyGithubUrl(url);
  return proxied === url ? [url] : [proxied, url];
}
