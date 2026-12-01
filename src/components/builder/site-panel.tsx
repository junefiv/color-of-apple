"use client";

import { useState } from "react";
import { FileText, FolderTree, Link2, Loader2, Plus, RefreshCw, ShieldAlert, ShieldCheck, Sparkles, Trash2, Undo2, Upload } from "lucide-react";
import { needsOwnership, ownershipDone } from "@/lib/doc/ownership";
import { orderedPages, type SiteDocument, type SitePage } from "@/lib/site";
import type { Candidate } from "@/lib/doc/build";
import { kindNames, type LayoutKind, type LayoutNode } from "@/lib/page-layout";

// The site's pages above the layer tree: switch, add, rename, move in the menu, delete; and the
// document the site came from, with the sync button.
const SOURCE_NAMES: Record<string, string> = { notion: "노션", zip: "문서 묶음", markdown: "마크다운", url: "문서 주소", github: "깃허브" };
const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "방금" : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전`; };
const KIND_NOTE: Record<SitePage["kind"], string> = { landing: "소개", doc: "문서", list: "목록", detail: "글", custom: "직접" };

export function SitePanel({ site, active, syncing, ai, onAi, signedIn, onSelect, onAdd, onUpdate, onDelete, onSync, onImport, onUndo, onOwner }: {
  site: SiteDocument; active: string; syncing: string; ai: boolean; onAi: (v: boolean) => void; signedIn: boolean;
  // Set while the site before the last import, sync, reroll or page deletion can be brought back.
  onUndo?: () => void;
  // Opens "내 글인지 확인하기" for a site made from an outside address.
  onOwner?: () => void;
  onSelect: (id: string) => void; onAdd: (parent: string | null) => void; onUpdate: (id: string, patch: Partial<Pick<SitePage, "title" | "path" | "nav">>) => void; onDelete: (id: string) => void; onSync: () => void; onImport: () => void;
}) {
  const list = orderedPages(site);
  const current = site.pages.find(p => p.id === active);
  const [pathDraft, setPathDraft] = useState<{ id: string; value: string } | null>(null);
  const source = site.source;
  return <div className="sp-panel">
    <div className="lb-control-heading"><FolderTree size={14} /><strong>페이지</strong><small>{site.pages.length}개</small><button type="button" className="sp-add" title="새 페이지 추가" onClick={() => onAdd(null)}><Plus size={13} /></button></div>
    {source ? <div className="sp-source">
      <span><FileText size={13} /><b title={source.label}>{SOURCE_NAMES[source.kind] ?? "문서"} · {source.label}</b><small>{ago(source.syncedAt)} 동기화</small></span>
      <div className="sp-source-actions">
        <button type="button" className="sp-sync" disabled={!!syncing} onClick={onSync} title={source.kind === "notion" || source.kind === "url" || source.kind === "github" ? "문서를 다시 읽어 내용만 바꿔요. 고친 디자인은 그대로예요." : "문서 파일을 다시 올리면 내용만 바꿔요. 고친 디자인은 그대로예요."}>
          {syncing ? <Loader2 size={13} className="dk-spin" /> : <RefreshCw size={13} />}{syncing || "동기화"}</button>
        <label className="sp-ai" title={signedIn ? "동기화할 때 AI가 구역 모양과 빈 문구를 다듬어요" : "로그인하면 쓸 수 있어요"}><input type="checkbox" checked={ai && signedIn} disabled={!signedIn} onChange={e => onAi(e.target.checked)} /><Sparkles size={12} />AI</label>
      </div>
    </div> : <button type="button" className="sp-import" onClick={onImport}><Upload size={13} /><span><b>문서로 사이트 만들기</b><small>노션 · 마크다운 · 옵시디언</small></span></button>}
    {source && needsOwnership(source) && onOwner && (ownershipDone(source)
      ? <p className="sp-owner ok"><ShieldCheck size={13} />내 글로 확인됨 · 내보낼 수 있어요</p>
      : <button type="button" className="sp-owner" onClick={onOwner}><ShieldAlert size={13} /><span><b>내 글인지 확인하기</b><small>다른 곳의 글로 만든 사이트는 확인해야 내보낼 수 있어요</small></span></button>)}
    {onUndo && <button type="button" className="sp-undo" onClick={onUndo} title="마지막으로 문서를 불러오거나 동기화 · 다른 배치 · 페이지 삭제를 하기 전 사이트로 돌아가요"><Undo2 size={12} />이전 사이트로 되돌리기</button>}
    <ul className="sp-pages">{list.map(({ page, depth }) => <li key={page.id}>
      <button type="button" className={page.id === active ? "active" : ""} style={{ paddingLeft: 10 + depth * 14 }} onClick={() => onSelect(page.id)}>
        <span className="sp-title">{page.title || "제목 없음"}</span><small>{page.path === "/" ? "첫 페이지" : page.path}</small><i>{KIND_NOTE[page.kind]}</i></button>
    </li>)}</ul>
    {current && <div className="sp-edit">
      <label className="lb-field">페이지 이름<input value={current.title} maxLength={120} onChange={e => onUpdate(current.id, { title: e.target.value })} /></label>
      {current.path !== "/" && <label className="lb-field">주소<span className="sp-path"><small>/</small><input value={pathDraft?.id === current.id ? pathDraft.value : current.path.slice(1)} maxLength={180}
        onChange={e => setPathDraft({ id: current.id, value: e.target.value })} onBlur={() => { if (pathDraft?.id === current.id) { onUpdate(current.id, { path: pathDraft.value }); setPathDraft(null); } }}
        onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} /></span><small className="lb-field-note">주소를 바꾸면 이 페이지로 가는 링크도 함께 바뀌어요.</small></label>}
      {current.path !== "/" && <label className="lb-check"><input type="checkbox" checked={current.nav} onChange={e => onUpdate(current.id, { nav: e.target.checked })} />상단 메뉴에 보이기</label>}
      <div className="sp-edit-actions"><button type="button" onClick={() => onAdd(current.id)}><Plus size={12} />하위 페이지</button>{current.path !== "/" && <button type="button" className="danger" onClick={() => onDelete(current.id)}><Trash2 size={12} />삭제</button>}</div>
    </div>}
  </div>;
}

// Links on the selected layer: any part a click opens (a button, a card, a menu item) can point at a
// page of the site, a section anchor or a web address. Applied when the site is exported.
export function LinkEditor({ node, focusPart, targets, onChange }: { node: LayoutNode; focusPart?: string; targets: { value: string; label: string }[]; onChange: (links: Record<string, string> | undefined) => void }) {
  const links = node.links ?? {};
  const [draft, setDraft] = useState("");
  const set = (key: string, href: string) => { const next = { ...links }; if (href.trim()) next[key] = href.trim(); else delete next[key]; onChange(Object.keys(next).length ? next : undefined); };
  const valid = (v: string) => /^(\/|#|https?:\/\/|mailto:|tel:)/.test(v.trim());
  const part = focusPart && /^[\w-]+(:\d+)?(:[\w-]+)?$/.test(focusPart) && !["frame", "layout", "style", "heading", "md", "nav", "items", "rows"].includes(focusPart) ? focusPart : "";
  const listId = `lb-link-targets-${node.id}`;
  const entries = Object.entries(links);
  return <details className="lb-advanced sp-links" open={entries.length > 0 || !!part}><summary><Link2 size={12} />링크{entries.length ? ` ${entries.length}` : ""}</summary>
    <datalist id={listId}>{targets.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}</datalist>
    {entries.map(([key, href]) => <label key={key} className="lb-field sp-link-row" data-active={key === part || undefined}><span>{partLabel(key)}</span>
      <input list={listId} defaultValue={href} onBlur={e => { if (e.target.value !== href && (valid(e.target.value) || !e.target.value)) set(key, e.target.value); }} />
      <button type="button" aria-label={`${partLabel(key)} 링크 지우기`} onClick={() => set(key, "")}><Trash2 size={12} /></button></label>)}
    {part && !links[part] && <label className="lb-field sp-link-row" data-active><span>{partLabel(part)}</span>
      <input list={listId} value={draft} placeholder="/페이지 · #구역 · https://" onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && valid(draft)) { set(part, draft); setDraft(""); } }} />
      <button type="button" disabled={!valid(draft)} onClick={() => { set(part, draft); setDraft(""); }}><Plus size={12} /></button></label>}
    {!part && !entries.length && <p className="lb-field-note">화면에서 버튼이나 카드를 누른 뒤 여기서 링크를 걸어요.</p>}
  </details>;
}
function partLabel(key: string) {
  const [k, i, sub] = key.split(":");
  const n = i !== undefined ? ` ${Number(i) + 1}` : "";
  const names: Record<string, string> = { primary: "주 버튼", secondary: "보조 버튼", cta: "버튼", more: "더보기", logo: "로고", menu: "메뉴", card: "카드", items: "항목", rows: "행", nav: "목록", play: "재생", prev: "이전", next: "다음", legal: "정책 링크", map: "지도" };
  return `${names[k] ?? k}${n}${sub ? ` · ${sub}` : ""}`;
}

// "다른 모양": the rule candidates for an imported section, best first, with why each fits.
export function ShapePicker({ node, candidates, onPick }: { node: LayoutNode; candidates: Candidate[]; onPick: (kind: LayoutKind) => void }) {
  if (candidates.length < 2) return null;
  return <div className="sp-shapes"><div className="lb-control-heading"><Sparkles size={13} /><strong>문서 구역 · 다른 모양</strong></div>
    <p className="lb-field-note">문서 내용은 그대로 두고 모양만 바꿔요. 고른 모양은 다시 동기화해도 유지돼요.</p>
    <div className="sp-shape-list">{candidates.slice(0, 6).map(c => <button key={c.kind} type="button" aria-pressed={c.kind === node.kind} onClick={() => c.kind !== node.kind && onPick(c.kind)}>
      <b>{kindNames[c.kind] ?? c.kind}</b><small>{c.reason}</small></button>)}</div></div>;
}
