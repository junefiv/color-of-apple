// Turns a Markdown address into the address of its raw text.
// Only public https hosts: addresses that name this machine or a private network are refused.
const PRIVATE = /^(localhost|.*\.local|.*\.internal|0\.0\.0\.0|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?|\[?f[cd][0-9a-f]{2}:)/i;

export function rawUrl(input: string): URL | null {
  let url: URL;
  try { url = new URL(input.trim()); } catch { return null; }
  if (url.protocol !== "https:" || PRIVATE.test(url.hostname) || /^\d+\.\d+\.\d+\.\d+$/.test(url.hostname) || url.username || url.password) return null;
  // github.com/<o>/<r>/blob/<ref>/<path> → raw.githubusercontent.com/<o>/<r>/<ref>/<path>
  const gh = url.hostname === "github.com" && url.pathname.match(/^\/([^/]+)\/([^/]+)\/blob\/(.+)$/);
  if (gh) return new URL(`https://raw.githubusercontent.com/${gh[1]}/${gh[2]}/${gh[3]}`);
  if (url.hostname === "gist.github.com" && !url.pathname.endsWith("/raw")) return new URL(`${url.href.replace(/\/$/, "")}/raw`);
  if (/(^|\.)hackmd\.io$/.test(url.hostname) && !/\/download$/.test(url.pathname)) return new URL(`${url.origin}${url.pathname.replace(/\/$/, "")}/download`);
  return url;
}

