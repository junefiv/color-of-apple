import { normalizePath } from "./bundle";

// A GitHub address → the repository's README and the Markdown files it links to, read from
// raw.githubusercontent.com (no API token, no rate-limited API). Works for a repository
// (github.com/o/r), a folder (…/tree/<ref>/<dir>) or one file (…/blob/<ref>/<file>.md).
export type GithubTarget = { owner: string; repo: string; ref: string; path: string; file: boolean };
export type GithubBundle = { owner: string; repo: string; ref: string; start: string; files: { path: string; text: string }[] };

export function parseGithub(input: string): GithubTarget | null {
  let url: URL;
  try { url = new URL(input.trim().replace(/^(?!https?:\/\/)/, "https://")); } catch { return null; }
  if (!/^(www\.)?github\.com$/.test(url.hostname)) return null;
  const [owner, repoRaw, kind, ref, ...rest] = url.pathname.split("/").filter(Boolean);
  const repo = repoRaw?.replace(/\.git$/, "");
  if (!owner || !repo || !/^[\w.-]+$/.test(owner) || !/^[\w.-]+$/.test(repo)) return null;
  const path = rest.map(decodeURIComponent).join("/");
  if (kind === "blob" && ref) return { owner, repo, ref, path, file: true };
  if (kind === "tree" && ref) return { owner, repo, ref, path, file: false };
  return { owner, repo, ref: "HEAD", path: "", file: false };
}

export const rawGithub = (t: Pick<GithubTarget, "owner" | "repo" | "ref">, path: string) =>
  `https://raw.githubusercontent.com/${t.owner}/${t.repo}/${t.ref}/${path.split("/").map(encodeURIComponent).join("/")}`;
export const blobGithub = (t: Pick<GithubTarget, "owner" | "repo" | "ref">, path: string) =>
  `https://github.com/${t.owner}/${t.repo}/blob/${t.ref}/${path.split("/").map(encodeURIComponent).join("/")}`;

const README = ["README.md", "readme.md", "Readme.md", "README.markdown", "README.mdx", "index.md", "README"];
const MD = /\.(md|markdown|mdx)$/i;
const LIMITS = { files: 80, bytes: 4_000_000, file: 1_000_000 };
const escapeRe = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Full addresses of files in the same repository (github.com/o/r/blob/<ref>/…, raw…/o/r/<ref>/…)
// are rewritten to root-relative paths, so they are fetched and become pages like relative links.
export function sameRepoRelative(text: string, t: Pick<GithubTarget, "owner" | "repo">): string {
  const repo = `${escapeRe(t.owner)}/${escapeRe(t.repo)}`;
  return text.replace(new RegExp(`https?://(?:www\\.)?(?:github\\.com/${repo}/(?:blob|tree)/[^/\\s)]+|raw\\.githubusercontent\\.com/${repo}/[^/\\s)]+)/`, "gi"), "/");
}

// Relative links to other Markdown files (or folders, read as their README) inside the repository.
export function linkedDocs(text: string, from: string): string[] {
  const dir = from.includes("/") ? from.slice(0, from.lastIndexOf("/")) : "";
  const out: string[] = [];
  for (const m of text.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)|href=["']([^"']+)["']/g)) {
    const href = (m[1] ?? m[2] ?? "").replace(/[?#].*$/, "");
    if (!href || /^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("//")) continue;
    let target: string;
    try { target = normalizePath(href.startsWith("/") ? href : `${dir}/${decodeURI(href)}`); } catch { continue; }
    if (MD.test(target) || !/\.[a-z0-9]{1,5}$/i.test(target)) out.push(target);
  }
  return [...new Set(out)];
}

type Fetcher = (url: string) => Promise<{ ok: boolean; status: number; text: () => Promise<string> }>;

export async function fetchGithubBundle(target: GithubTarget, fetcher: Fetcher = (url) => fetch(url, { cache: "no-store" })): Promise<GithubBundle> {
  let total = 0;
  const read = async (path: string): Promise<string | null> => {
    const res = await fetcher(rawGithub(target, path));
    if (!res.ok) return null;
    let text = await res.text();
    // A git symlink comes back as one line naming the real file: follow it once.
    const pointer = text.trim();
    if (pointer.length < 300 && !pointer.includes("\n") && MD.test(pointer)) {
      const real = normalizePath(`${path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : ""}/${pointer}`);
      const again = await fetcher(rawGithub(target, real));
      if (again.ok) text = await again.text();
    }
    if (text.length > LIMITS.file || total + text.length > LIMITS.bytes) return null;
    total += text.length;
    return sameRepoRelative(text, target);
  };
  // The page to start from: the file given, or the folder's README.
  const dir = target.path.replace(/\/+$/, "");
  let start = "", startText: string | null = null;
  for (const candidate of target.file ? [target.path] : README.map(name => dir ? `${dir}/${name}` : name)) {
    startText = await read(candidate);
    if (startText !== null) { start = candidate; break; }
  }
  if (startText === null) throw new Error("readme_not_found");
  // Linked documents, breadth first, staying inside the repository.
  const files = [{ path: start, text: startText }];
  const seen = new Set([start.toLowerCase()]);
  const queue = linkedDocs(startText, start);
  while (queue.length && files.length < LIMITS.files) {
    const next = queue.shift()!;
    const candidates = MD.test(next) ? [next] : README.slice(0, 3).map(name => `${next}/${name}`);
    for (const path of candidates) {
      if (seen.has(path.toLowerCase())) continue;
      seen.add(path.toLowerCase());
      const text = await read(path);
      if (text === null) continue;
      files.push({ path, text });
      queue.push(...linkedDocs(text, path).filter(p => !seen.has(p.toLowerCase())));
      break;
    }
  }
  return { owner: target.owner, repo: target.repo, ref: target.ref, start, files };
}
