"use client";

import { unzipSync, strFromU8 } from "fflate";
import TurndownService from "turndown";
import { readImageFile } from "../image-data";
import { BUNDLE_IMAGE, readBundle, readSingle, type BundleFile } from "./bundle";
import { blobGithub, rawGithub, type GithubBundle } from "./github";
import { buildSite, type BuildOptions } from "./build";
import { refineOptions, refineRequest, type RefineResult } from "./refine";
import type { BlockOf, DocBlock, DocSource } from "./types";
import type { SiteDocument, SiteSource } from "../site";

// Browser side of "문서로 사이트 만들기": reads what the person gives (pasted Markdown, .md files,
// a zip of a vault or a Notion export, a Notion link, a Markdown address), shrinks the images it
// uses and builds the site. Everything except the Notion and URL fetches stays in the browser.

const IMAGE_TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml" };
const MAX_FILES = 600;

async function shrink(blob: Blob, name: string, max = 1600): Promise<string> {
  try { return await readImageFile(new File([blob], name, { type: blob.type }), max); } catch { return ""; }
}

export type Imported = { source: DocSource; images: Map<string, string>; origin: Omit<SiteSource, "syncedAt" | "snapshot"> };

export async function importFiles(files: File[]): Promise<Imported> {
  const texts: BundleFile[] = [];
  const binaries = new Map<string, Blob>();
  let label = "";
  for (const file of files.slice(0, MAX_FILES)) {
    const path = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    if (/\.zip$/i.test(file.name)) {
      label ||= file.name.replace(/\.zip$/i, "").replace(/[ _-]?[0-9a-f]{32}$/i, "").replace(/^Export-[\w-]+$/, "");
      const entries = unzipSync(new Uint8Array(await file.arrayBuffer()));
      // Notion wraps big exports in zips inside the zip.
      const queue = Object.entries(entries);
      for (let i = 0; i < queue.length && i < MAX_FILES * 4; i++) {
        const [name, data] = queue[i];
        if (name.endsWith("/")) continue;
        if (/\.zip$/i.test(name)) { for (const [inner, d] of Object.entries(unzipSync(data))) queue.push([`${name.replace(/\.zip$/i, "")}/${inner}`, d]); continue; }
        if (/\.(md|markdown|mdx|csv|txt)$/i.test(name)) texts.push({ path: name, text: strFromU8(data) });
        else { const ext = name.split(".").pop()!.toLowerCase(); if (IMAGE_TYPES[ext]) binaries.set(name.replace(/\\/g, "/").replace(/^\/+/, ""), new Blob([data as BlobPart], { type: IMAGE_TYPES[ext] })); }
      }
    } else if (/\.(md|markdown|mdx|csv|txt)$/i.test(file.name)) texts.push({ path, text: await file.text() });
    else if (IMAGE_TYPES[file.name.split(".").pop()!.toLowerCase()]) binaries.set(path, file);
  }
  if (!texts.some(f => /\.(md|markdown|mdx|txt)$/i.test(f.path))) throw new Error("no_markdown");
  // .txt files are read as Markdown too.
  const bundle = texts.map(f => /\.txt$/i.test(f.path) ? { ...f, path: f.path.replace(/\.txt$/i, ".md") } : f);
  const used = new Set<string>();
  const notionExport = bundle.some(f => /[0-9a-f]{32}\.(md|csv)$/i.test(f.path));
  const source = readBundle(bundle, { kind: "zip", label, images: used });
  const images = new Map<string, string>();
  // Paths in the bundle were tidied (one wrapping folder removed); match images by their tail.
  const findBlob = (path: string) => binaries.get(path) ?? [...binaries.entries()].find(([k]) => k.endsWith(`/${path}`) || k === path)?.[1];
  for (const path of [...used].slice(0, 120)) { const blob = findBlob(path); if (blob) { const src = await shrink(blob, path); if (src) images.set(path, src); } }
  return { source, images, origin: { kind: "zip", label: notionExport ? `${source.label} (노션 내보내기)` : source.label } };
}

export function importText(text: string): Imported {
  const source = readSingle(text, "markdown");
  return { source, images: new Map(), origin: { kind: "markdown", label: source.label, text: text.slice(0, 400_000) } };
}

async function postJson<T>(url: string, body: unknown, headers: Record<string, string> = {}): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({})) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "failed");
  return data;
}

// A web page's main content as Markdown: scripts, menus, footers and forms go; links and images
// become absolute; the page title becomes the H1.
export function htmlToMarkdown(html: string, base: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const title = doc.querySelector('meta[property="og:title"]')?.getAttribute("content") || doc.querySelector("h1")?.textContent || doc.title || "";
  const description = doc.querySelector('meta[name="description"], meta[property="og:description"]')?.getAttribute("content") ?? "";
  doc.querySelectorAll("script, style, noscript, iframe, form, nav, footer, header, aside, svg, button, [role=navigation], [aria-hidden=true]").forEach(el => el.remove());
  const main = doc.querySelector("main, article, [role=main], #content, .content, .markdown-body") ?? doc.body;
  main.querySelectorAll<HTMLAnchorElement>("a[href]").forEach(a => { try { a.setAttribute("href", new URL(a.getAttribute("href")!, base).href); } catch { a.removeAttribute("href"); } });
  main.querySelectorAll<HTMLImageElement>("img[src]").forEach(img => { try { img.setAttribute("src", new URL(img.getAttribute("src")!, base).href); } catch { img.remove(); } });
  // The H1 becomes the page title, so it is not repeated in the body.
  main.querySelector("h1")?.remove();
  const turndown = new TurndownService({ headingStyle: "atx", codeBlockStyle: "fenced", bulletListMarker: "-", emDelimiter: "*" });
  const NL = String.fromCharCode(10);
  const body = turndown.turndown(main.innerHTML).replace(new RegExp(`${NL}{3,}`, "g"), NL + NL).trim();
  return [`# ${title.trim() || new URL(base).hostname}`, description && !body.includes(description) ? description : "", body].filter(Boolean).join(NL + NL);
}

export async function importUrl(url: string): Promise<Imported> {
  const reply = await postJson<{ text?: string; url?: string; github?: GithubBundle; html?: string }>("/api/doc-to-web/fetch", { url });
  if (reply.github) return importGithub(reply.github, url);
  if (reply.html !== undefined) {
    const source = readSingle(htmlToMarkdown(reply.html, reply.url ?? url), "url");
    return { source, images: new Map(), origin: { kind: "url", label: source.label, url } };
  }
  const text = reply.text ?? "", raw = reply.url ?? url;
  const source = readSingle(text, "url");
  // Relative images in a raw file resolve against its address.
  const base = raw.replace(/[^/]*$/, "");
  const fix = (blocks: DocBlock[]): DocBlock[] => blocks.map(b => b.type === "image" && b.src.startsWith(BUNDLE_IMAGE) ? { ...b, src: new URL(b.src.slice(BUNDLE_IMAGE.length), base).href } as BlockOf<"image"> : b.type === "callout" || b.type === "toggle" ? { ...b, children: fix(b.children) } : b);
  for (const page of Object.values(source.pages)) page.blocks = fix(page.blocks);
  return { source, images: new Map(), origin: { kind: "url", label: source.label, url } };
}

// A repository's README and the documents it links to: links between them become pages and menus,
// relative images load from raw.githubusercontent.com, links to files not fetched open on GitHub.
function importGithub(bundle: GithubBundle, url: string): Imported {
  const used = new Set<string>();
  const source = readBundle(bundle.files, { kind: "github", label: bundle.repo, images: used, root: bundle.start, keepFolders: true, external: path => blobGithub(bundle, path) });
  const images = new Map([...used].map(path => [path, rawGithub(bundle, path)]));
  if (/^readme/i.test(source.pages[source.root]?.title ?? "")) source.pages[source.root].title = bundle.repo;
  source.homepage = `https://github.com/${bundle.owner}/${bundle.repo}`;
  return { source, images, origin: { kind: "github", label: `${bundle.owner}/${bundle.repo}`, url } };
}

export async function importNotion(url: string, token: string): Promise<Imported> {
  const { source } = await postJson<{ source: DocSource }>("/api/doc-to-web/notion", { url, token });
  // Images came back as full-size data URLs; shrink them to what the builder stores.
  const cache = new Map<string, string>();
  const small = async (src: string) => {
    if (!src.startsWith("data:")) return src;
    if (!cache.has(src)) cache.set(src, await shrink(await (await fetch(src)).blob(), "notion-image"));
    return cache.get(src)!;
  };
  const fix = async (blocks: DocBlock[]): Promise<DocBlock[]> => Promise.all(blocks.map(async b => {
    if (b.type === "image") return { ...b, src: await small(b.src) };
    if (b.type === "database") return { ...b, rows: await Promise.all(b.rows.map(async r => ({ ...r, cover: await small(r.cover) }))) };
    if (b.type === "callout" || b.type === "toggle") return { ...b, children: await fix(b.children) };
    if (b.type === "columns") return { ...b, columns: await Promise.all(b.columns.map(fix)) };
    return b;
  }));
  for (const page of Object.values(source.pages)) { page.cover = await small(page.cover); page.blocks = await fix(page.blocks); }
  return { source, images: new Map(), origin: { kind: "notion", label: source.label, url, token } };
}

// Asks the AI pass for better block picks and empty copy; without it (signed out, no key, an error)
// the rule result stands and `ai` reports why.
export async function refine(source: DocSource, idToken: string | null): Promise<{ options: Pick<BuildOptions, "suggested" | "copy">; description: string; ai: "used" | string }> {
  if (!idToken) return { options: {}, description: "", ai: "sign_in_required" };
  const request = refineRequest(source);
  try {
    const { result } = await postJson<{ result: RefineResult }>("/api/doc-to-web/refine", request, { Authorization: `Bearer ${idToken}` });
    const { description, ...options } = refineOptions(request, result);
    return { options, description, ai: "used" };
  } catch (error) { return { options: {}, description: "", ai: error instanceof Error ? error.message : "ai_failed" }; }
}

export function siteFrom(imported: Imported, options: BuildOptions = {}): SiteDocument {
  const images = (src: string) => src.startsWith(BUNDLE_IMAGE) ? imported.images.get(src.slice(BUNDLE_IMAGE.length)) ?? "" : src;
  const site = buildSite(imported.source, { ...options, images });
  // The snapshot keeps the document (with images already inlined) for redrawing sections later.
  const inlined = JSON.parse(JSON.stringify(imported.source).replace(/"bundle:([^"]+)"/g, (_, p: string) => JSON.stringify(imported.images.get(JSON.parse(`"${p}"`)) ?? ""))) as DocSource;
  return { ...site, source: { ...imported.origin, syncedAt: Date.now(), snapshot: inlined } };
}

export const IMPORT_ERRORS: Record<string, string> = {
  no_markdown: "마크다운(.md) 파일을 찾지 못했어요. 노션은 ‘Markdown & CSV’로 내보낸 zip을 올려 주세요.",
  invalid_page: "노션 페이지 주소를 확인해 주세요.",
  notion_token_required: "노션 통합(Integration) 토큰이 필요해요.",
  notion_unauthorized: "토큰이 맞지 않아요. 노션 통합의 ‘내부 통합 시크릿’을 다시 복사해 주세요.",
  notion_not_shared: "그 페이지를 통합에 연결하지 않았어요. 노션 페이지 ⋯ → 연결 → 내 통합을 추가해 주세요.",
  notion_rate_limited: "노션이 잠시 요청을 막았어요. 1분 뒤 다시 시도해 주세요.",
  notion_failed: "노션에서 읽지 못했어요. 잠시 후 다시 시도해 주세요.",
  invalid_url: "https로 시작하는 공개 주소만 가져올 수 있어요.",
  not_found: "그 주소에 문서가 없어요.",
  not_markdown: "웹페이지가 아니라 마크다운 원문 주소가 필요해요. 깃허브는 저장소 주소를 그대로 넣으면 돼요.",
  readme_not_found: "그 저장소(폴더)에서 README를 찾지 못했어요. 공개 저장소인지, 주소가 맞는지 확인해 주세요.",
  too_large: "문서가 너무 커요 (2MB까지).",
  fetch_failed: "문서를 가져오지 못했어요.",
};
