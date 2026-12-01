import { parseGithub } from "./github";
import { notionPageId } from "./notion";

// The places a site can be made from, shown as badges in "문서로 사이트 만들기". Each takes only
// addresses it can really read: a YouTube channel or an Instagram profile is turned away before the
// button lights up, and an address that belongs to another badge switches to it.
export type SourceKey = "notion" | "github" | "gitlab" | "velog" | "devto" | "docs" | "web" | "files" | "paste";
export type SourceInfo = { key: SourceKey; label: string; placeholder: string; probe: boolean; help: string };

export const SOURCES: SourceInfo[] = [
  { key: "notion", label: "노션", placeholder: "https://내이름.notion.site/페이지-…", probe: false, help: "웹에 게시한 페이지는 주소만으로 돼요. 하위 페이지와 데이터베이스까지 읽어요." },
  { key: "github", label: "깃허브", placeholder: "https://github.com/owner/repo", probe: false, help: "README(없으면 SKILL.md 같은 문서)를 첫 페이지로, README가 링크한 문서를 하위 페이지와 메뉴로 만들어요. 폴더·파일 주소도 돼요." },
  { key: "gitlab", label: "깃랩", placeholder: "https://gitlab.com/group/project", probe: false, help: "프로젝트의 README와 거기서 링크한 문서를 읽어요." },
  { key: "velog", label: "벨로그", placeholder: "아이디 또는 https://velog.io/@아이디", probe: true, help: "최근 글 50개의 목록과 각 글의 원문(마크다운)을 가져와요." },
  { key: "devto", label: "dev.to", placeholder: "아이디 또는 https://dev.to/아이디", probe: true, help: "최근 글 목록과 각 글의 원문(마크다운)을 가져와요." },
  { key: "docs", label: "깃북 · 문서 사이트", placeholder: "https://docs.내서비스.com", probe: true, help: "GitBook · Mintlify · Docusaurus 같은 문서 사이트. llms.txt가 있으면 그 목록대로 원문을 읽어요." },
  { key: "web", label: "웹사이트", placeholder: "https://내사이트.com", probe: true, help: "회사 · 가게 · 포트폴리오처럼 글이 있는 사이트. 본문만 골라 옮기고, 첫 페이지와 두 단계 아래까지 먼저 만들어요." },
  { key: "files", label: "파일 · zip", placeholder: "", probe: false, help: "" },
  { key: "paste", label: "붙여넣기", placeholder: "", probe: false, help: "" },
];
export const sourceInfo = (key: SourceKey) => SOURCES.find(s => s.key === key)!;

// Hosts that hold video, social posts, maps, apps or files rather than documents.
const NOT_DOCUMENTS: [RegExp, string][] = [
  [/(^|\.)(youtube\.com|youtu\.be|vimeo\.com|twitch\.tv|chzzk\.naver\.com|afreecatv\.com|sooplive\.co\.kr|tiktok\.com|netflix\.com|tv\.naver\.com|tv\.kakao\.com)$/, "영상 서비스"],
  [/(^|\.)(instagram\.com|facebook\.com|fb\.com|x\.com|twitter\.com|threads\.net|threads\.com|linkedin\.com|pinterest\.com|reddit\.com|discord\.com|discord\.gg|t\.me|telegram\.me|open\.kakao\.com|pf\.kakao\.com|band\.us)$/, "SNS · 커뮤니티"],
  [/(^|\.)(maps\.google\.com|map\.naver\.com|map\.kakao\.com|naver\.me|kko\.to|maps\.app\.goo\.gl)$|^(www\.)?google\.[a-z.]+$/, "지도 · 검색"],
  [/(^|\.)(figma\.com|canva\.com|miro\.com|drive\.google\.com|docs\.google\.com|dropbox\.com|onedrive\.live\.com|sharepoint\.com|icloud\.com)$/, "디자인 · 파일 보관함"],
  [/(^|\.)(apps\.apple\.com|play\.google\.com|spotify\.com|music\.apple\.com|melon\.com|soundcloud\.com)$/, "앱 · 음악 스토어"],
  [/(^|\.)(coupang\.com|amazon\.[a-z.]+|smartstore\.naver\.com|11st\.co\.kr|gmarket\.co\.kr|aliexpress\.com|ebay\.com)$/, "쇼핑몰"],
  [/(^|\.)(cafe\.naver\.com|loop\.cloud\.microsoft|loop\.microsoft\.com)$/, "로그인이 필요한 서비스"],
];
export function notDocument(host: string): string {
  const h = host.toLowerCase().replace(/^www\./, "");
  return NOT_DOCUMENTS.find(([re]) => re.test(h) || re.test(`www.${h}`))?.[1] ?? "";
}

// The badge an address belongs to, when it is one of the platforms read in their own way.
export function sourceOfUrl(url: URL): SourceKey | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (/(^|\.)notion\.(so|site)$/.test(host)) return "notion";
  if (host === "github.com") return "github";
  if (host === "gitlab.com") return "gitlab";
  if (host === "velog.io") return "velog";
  if (host === "dev.to") return "devto";
  if (/\.gitbook\.io$|^gitbook\.com$|\.mintlify\.app$|\.readthedocs\.io$|^docs\./.test(host)) return "docs";
  return null;
}

export type AddressCheck = { ok: true; url: string; switchTo?: SourceKey } | { ok: false; reason: string };

export function checkAddress(key: SourceKey, raw: string): AddressCheck | null {
  const input = raw.trim();
  if (!input) return null;
  // A bare id for the blog platforms.
  if (key === "velog" && /^@?[\w-]{2,40}$/.test(input)) return { ok: true, url: `https://velog.io/@${input.replace(/^@/, "")}` };
  if (key === "devto" && /^@?[\w-]{2,40}$/.test(input)) return { ok: true, url: `https://dev.to/${input.replace(/^@/, "")}` };
  let url: URL;
  try { url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`); } catch { return { ok: false, reason: "주소 형식이 아니에요. https://로 시작하는 주소를 넣어 주세요." }; }
  const host = url.hostname.toLowerCase();
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host) || /^(localhost|\d+\.\d+\.\d+\.\d+)$/.test(host)) return { ok: false, reason: "공개된 사이트 주소만 읽을 수 있어요." };
  const what = notDocument(host);
  if (what) return { ok: false, reason: `${what}는 글 문서가 아니라서 사이트로 만들 수 없어요. 블로그 · 노션 · 깃허브 · 웹사이트 주소를 넣어 주세요.` };
  const belongs = sourceOfUrl(url);
  // An address of another platform is read by that badge.
  // (A docs host typed under 웹사이트 is fine there: both read it the same way.)
  if (belongs && belongs !== key && !(key === "web" && belongs === "docs")) {
    const there = checkAddress(belongs, url.href);
    return there?.ok ? { ...there, switchTo: belongs } : there;
  }
  switch (key) {
    case "notion": return notionPageId(url.href) ? { ok: true, url: url.href } : { ok: false, reason: "노션 페이지 주소가 아니에요. 노션에서 공유 → 링크 복사로 받은 주소를 넣어 주세요." };
    case "github": return parseGithub(url.href) ? { ok: true, url: url.href } : { ok: false, reason: "깃허브 저장소 주소가 아니에요 (https://github.com/owner/repo)." };
    case "gitlab": return url.pathname.split("/").filter(Boolean).length >= 2 ? { ok: true, url: url.href } : { ok: false, reason: "깃랩 프로젝트 주소가 아니에요 (https://gitlab.com/group/project)." };
    case "velog": return /^\/@[\w-]+/.test(url.pathname) ? { ok: true, url: url.href } : { ok: false, reason: "벨로그 블로그 주소가 아니에요 (velog.io/@아이디)." };
    case "devto": return url.pathname.split("/").filter(Boolean).length >= 1 ? { ok: true, url: url.href } : { ok: false, reason: "dev.to 블로그 주소가 아니에요 (dev.to/아이디)." };
    default: return url.protocol === "https:" || url.protocol === "http:" ? { ok: true, url: url.href.replace(/^http:/, "https:") } : { ok: false, reason: "https 주소만 읽을 수 있어요." };
  }
}

// After a probe read the page: is there enough writing to make a site from?
export function readableEnough(markdown: string): { ok: boolean; title: string; chars: number } {
  const body = markdown.replace(/^---[\s\S]*?---/, "");
  const title = body.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? "";
  const text = body.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[#>*_`|-]/g, " ").replace(/\s+/g, " ").trim();
  const chars = text.length - title.length;
  return { ok: chars >= 160, title, chars };
}
