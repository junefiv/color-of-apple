import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { rawUrl } from "./raw-url";

// Every outside fetch the doc import makes goes through here (server side). It keeps the server from
// being used against private networks or as a free crawler:
// - the host must resolve only to public addresses, checked again on every redirect hop;
// - time and size are capped;
// - pages the crawl found by itself (not the address the person typed) follow the site's robots.txt;
// - each visitor gets a rate limit (best effort per server instance).
export const USER_AGENT = "Mozilla/5.0 (compatible; DocToWeb/1.0)";
const TIMEOUT = 10_000;

function privateAddress(ip: string): boolean {
  const v4 = ip.startsWith("::ffff:") ? ip.slice(7) : ip;
  if (isIP(v4) === 4) {
    const [a, b] = v4.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  const v6 = ip.toLowerCase();
  return v6 === "::" || v6 === "::1" || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6) || /^ff/.test(v6);
}

export async function publicHost(hostname: string): Promise<boolean> {
  const host = hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) return !privateAddress(host);
  try {
    const found = await lookup(host, { all: true, verbatim: true });
    return found.length > 0 && found.every(a => !privateAddress(a.address));
  } catch { return false; }
}

export class FetchRefused extends Error {}

// fetch with redirects followed by hand (at most 4), each hop checked.
export async function safeFetch(input: string | URL, init: RequestInit = {}): Promise<Response> {
  let url = rawUrl(String(input));
  for (let hop = 0; hop < 5; hop++) {
    if (!url || !(await publicHost(url.hostname))) throw new FetchRefused("invalid_url");
    const res = await fetch(url, { ...init, cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(TIMEOUT), headers: { "User-Agent": USER_AGENT, ...(init.headers as Record<string, string> | undefined) } });
    const next = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    if (!next) return res;
    url = rawUrl(new URL(next, url).href);
  }
  throw new FetchRefused("fetch_failed");
}

// Fixed API hosts (dev.to, velog, gitlab): no address check needed, same limits otherwise.
export const apiFetch = (input: string, init: RequestInit = {}) =>
  fetch(input, { ...init, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT), headers: { "User-Agent": USER_AGENT, Accept: "application/json, text/plain;q=0.9, */*;q=0.1", ...(init.headers as Record<string, string> | undefined) } });

// robots.txt: the group for our agent, else for "*"; longest matching rule wins, Allow on a tie.
type Rules = { allow: boolean; path: RegExp; length: number }[];
export function parseRobots(text: string, agent = "doctoweb"): Rules {
  const groups: { agents: string[]; rules: Rules }[] = [];
  let current: { agents: string[]; rules: Rules } | null = null, lastWasAgent = false;
  for (const line of text.split(/\r?\n/)) {
    const m = line.replace(/#.*$/, "").match(/^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i);
    if (!m) continue;
    const key = m[1].toLowerCase(), value = m[2];
    if (key === "user-agent") {
      if (!current || !lastWasAgent) { current = { agents: [], rules: [] }; groups.push(current); }
      current.agents.push(value.toLowerCase()); lastWasAgent = true; continue;
    }
    lastWasAgent = false;
    if (!current || (key !== "allow" && key !== "disallow") || (key === "disallow" && !value)) continue;
    const pattern = value.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$");
    current.rules.push({ allow: key === "allow", path: new RegExp(`^${pattern}`), length: value.length });
  }
  const mine = groups.find(g => g.agents.some(a => a !== "*" && agent.includes(a))) ?? groups.find(g => g.agents.includes("*"));
  return mine?.rules ?? [];
}
export function robotsAllow(rules: Rules, path: string): boolean {
  let best: Rules[number] | null = null;
  for (const r of rules) if (r.path.test(path) && (!best || r.length > best.length || (r.length === best.length && r.allow))) best = r;
  return !best || best.allow;
}
const robotsCache = new Map<string, { rules: Rules; at: number }>();
export async function allowedByRobots(url: URL): Promise<boolean> {
  const cached = robotsCache.get(url.origin);
  let rules = cached && Date.now() - cached.at < 3_600_000 ? cached.rules : null;
  if (!rules) {
    try {
      const res = await safeFetch(`${url.origin}/robots.txt`);
      rules = res.ok && /text\/plain/.test(res.headers.get("content-type") ?? "text/plain") ? parseRobots((await res.text()).slice(0, 200_000)) : [];
    } catch { rules = []; }
    if (robotsCache.size > 500) robotsCache.delete(robotsCache.keys().next().value!);
    robotsCache.set(url.origin, { rules, at: Date.now() });
  }
  return robotsAllow(rules, url.pathname + url.search);
}

// Sliding-window rate limit: a crawl of a whole site fits, a script hammering the endpoint does not.
const hits = new Map<string, number[]>();
export const LIMITS = { windowMs: 10 * 60_000, perWindow: 600, burstMs: 10_000, perBurst: 60 };
export function rateLimited(key: string, now = Date.now()): boolean {
  const list = (hits.get(key) ?? []).filter(t => now - t < LIMITS.windowMs);
  const burst = list.filter(t => now - t < LIMITS.burstMs).length;
  if (list.length >= LIMITS.perWindow || burst >= LIMITS.perBurst) { hits.set(key, list); return true; }
  list.push(now); hits.set(key, list);
  if (hits.size > 5000) hits.delete(hits.keys().next().value!);
  return false;
}
export const visitorOf = (request: Request) => (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || request.headers.get("x-real-ip") || "local";
