// Writing platforms that keep a post's Markdown original behind an API: their address alone gives the
// Markdown (better than reading the rendered page). A profile address gives a listing page whose links
// the crawl follows to each post. Server side only (called from the fetch route).
export type PlatformDoc = { text: string; url: string };
type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

const NL = "\n";
const front = (fields: Record<string, string | undefined>) => {
  const lines = Object.entries(fields).filter(([, v]) => v && v.trim()).map(([k, v]) => `${k}: ${JSON.stringify(v!.trim())}`);
  return lines.length ? ["---", ...lines, "---", ""].join(NL) : "";
};
const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();
const listing = (title: string, intro: string, image: string, heading: string, items: { title: string; href: string; text: string }[]) =>
  front({ description: intro, image }) + [`# ${title}`, intro, `## ${heading}`, items.map(i => `- [${i.title.replace(/[[\]]/g, "")}](${i.href})${i.text ? ` — ${oneLine(i.text).slice(0, 140)}` : ""}`).join(NL)].filter(Boolean).join(NL + NL);

// dev.to/<user> and dev.to/<user>/<slug>
async function devto(url: URL, get: Fetcher): Promise<PlatformDoc | null> {
  const [user, slug, extra] = url.pathname.split("/").filter(Boolean);
  if (!user || extra || /^(t|tags|search|settings|enter|dashboard|top|latest|api|about|faq|privacy|terms|code-of-conduct|contact|sponsors)$/i.test(user)) return null;
  if (slug) {
    const res = await get(`https://dev.to/api/articles/${encodeURIComponent(user)}/${encodeURIComponent(slug)}`);
    if (!res.ok) return null;
    const a = await res.json() as { title?: string; description?: string; cover_image?: string | null; body_markdown?: string; url?: string };
    if (typeof a.body_markdown !== "string") return null;
    // The article's own frontmatter (title:, published:) is the platform's; the body follows it.
    const body = a.body_markdown.replace(/^---[\s\S]*?---\s*/, "");
    return { text: front({ description: a.description, image: a.cover_image ?? "" }) + `# ${a.title ?? slug}${NL}${NL}${body}`, url: a.url ?? url.href };
  }
  const res = await get(`https://dev.to/api/articles?username=${encodeURIComponent(user)}&per_page=60`);
  if (!res.ok) return null;
  const list = await res.json() as { title: string; description: string; path: string; user?: { name?: string; profile_image?: string } }[];
  if (!Array.isArray(list) || !list.length) return null;
  const name = list[0].user?.name || user;
  return { text: listing(name, "", list[0].user?.profile_image ?? "", "글", list.map(a => ({ title: a.title, href: `https://dev.to${a.path}`, text: a.description }))), url: `https://dev.to/${user}` };
}

// velog.io/@<user> (or /posts) and velog.io/@<user>/<slug>
async function velog(url: URL, get: Fetcher): Promise<PlatformDoc | null> {
  const [handle, slugRaw, extra] = url.pathname.split("/").filter(Boolean);
  if (!handle?.startsWith("@")) return null;
  const username = decodeURIComponent(handle.slice(1));
  const ask = async <T,>(query: string, variables: Record<string, unknown>): Promise<T | null> => {
    const res = await get("https://v3.velog.io/graphql", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query, variables }) });
    if (!res.ok) return null;
    const data = await res.json() as { data?: T };
    return data.data ?? null;
  };
  if (slugRaw && slugRaw !== "posts" && slugRaw !== "series" && slugRaw !== "about" && !extra) {
    const slug = decodeURIComponent(slugRaw);
    const data = await ask<{ post: { title: string; body: string; short_description: string; thumbnail: string | null } | null }>(
      "query($username: String!, $slug: String!) { post(input: { username: $username, url_slug: $slug }) { title body short_description thumbnail } }", { username, slug });
    if (!data?.post) return null;
    const p = data.post;
    return { text: front({ description: p.short_description, image: p.thumbnail ?? "" }) + `# ${p.title}${NL}${NL}${p.body}`, url: `https://velog.io/@${username}/${encodeURIComponent(slug)}` };
  }
  if (slugRaw && slugRaw !== "posts") return null;
  const data = await ask<{ posts: { title: string; url_slug: string; short_description: string }[] | null; user: { profile: { display_name: string; short_bio: string; thumbnail: string | null } } | null }>(
    "query($username: String!) { posts(input: { username: $username, limit: 50 }) { title url_slug short_description } user(input: { username: $username }) { profile { display_name short_bio thumbnail } } }", { username });
  if (!data?.posts?.length) return null;
  const profile = data.user?.profile;
  return { text: listing(profile?.display_name || username, profile?.short_bio ?? "", profile?.thumbnail ?? "", "글", data.posts.map(p => ({ title: p.title, href: `https://velog.io/@${username}/${encodeURIComponent(p.url_slug)}`, text: p.short_description }))), url: `https://velog.io/@${username}` };
}

// gitlab.com/<group…>/<project> (its README) and …/-/blob/<ref>/<path> (that file, raw)
async function gitlab(url: URL, get: Fetcher): Promise<PlatformDoc | null> {
  const [project, rest = ""] = url.pathname.replace(/^\/+|\/+$/g, "").split("/-/");
  if (!project || project.split("/").length < 2) return null;
  const blob = rest.match(/^(?:blob|raw)\/(.+)$/);
  const candidates = blob ? [`https://gitlab.com/${project}/-/raw/${blob[1]}`] : rest ? [] : ["README.md", "readme.md", "README.markdown", "index.md"].map(name => `https://gitlab.com/${project}/-/raw/HEAD/${name}`);
  for (const raw of candidates) {
    const res = await get(raw);
    if (!res.ok) continue;
    const text = await res.text();
    if (/^\s*</.test(text)) continue;
    return { text, url: raw };
  }
  return null;
}

export function platformOf(url: URL): "devto" | "velog" | "gitlab" | null {
  const host = url.hostname.replace(/^www\./, "");
  return host === "dev.to" ? "devto" : host === "velog.io" ? "velog" : host === "gitlab.com" ? "gitlab" : null;
}

export async function platformDoc(url: URL, get: Fetcher): Promise<PlatformDoc | null> {
  const kind = platformOf(url);
  if (kind === "devto") return devto(url, get);
  if (kind === "velog") return velog(url, get);
  if (kind === "gitlab") return gitlab(url, get);
  return null;
}
