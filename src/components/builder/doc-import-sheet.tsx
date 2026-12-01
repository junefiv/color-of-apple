"use client";

import { useEffect, useRef, useState } from "react";
import { BookOpen, CircleAlert, CircleCheck, ClipboardPaste, CodeXml, FileArchive, GitBranch, GitFork, Globe, Loader2, NotebookText, Palette, PenLine, Sparkles, X } from "lucide-react";
import { IMPORT_ERRORS, importFiles, importNotion, importSite, importText, probeAddress, refine, siteFrom, type Imported } from "@/lib/doc/client";
import type { SiteCrawl } from "@/lib/doc/crawl";
import { checkAddress, SOURCES, sourceInfo, type SourceKey } from "@/lib/doc/sources";
import type { SiteDocument } from "@/lib/site";

// "문서로 사이트 만들기": a Notion page, a folder or zip of Markdown (Obsidian, GitHub, Notion's own
// export), a Markdown address, or pasted text becomes a whole site — home, sub-pages, menus —
// painted in the palette already picked. Rules lay it out; the optional AI pass refines the picks.
// One badge per place a site can come from; each opens its own form.
const ICONS: Record<SourceKey, typeof Globe> = { notion: NotebookText, github: GitBranch, gitlab: GitFork, velog: PenLine, devto: CodeXml, docs: BookOpen, web: Globe, files: FileArchive, paste: ClipboardPaste };
const URL_SOURCES = new Set<SourceKey>(["notion", "github", "gitlab", "velog", "devto", "docs", "web"]);
type Probe = { url: string; state: "checking" | "ok" | "bad"; note: string };
const SAMPLE = `# 모퉁이 **꽃집**

동네 골목의 작은 꽃집이에요. **계절 꽃**으로 매일 아침 다발을 만들어요.

[예약 문의](mailto:hello@example.com)

## 이런 **꽃**을 만들어요

### 💐 꽃다발
기념일과 선물용 꽃다발.

### 🌿 정기 구독
2주마다 집으로 계절 꽃을 보내요.

### 🎁 행사 장식
작은 모임과 결혼식 장식.

## 자주 묻는 질문

> [!faq]- 당일 주문도 되나요?
> 오후 2시 전 주문은 당일에 만들어요.

> [!faq]- 배송도 하나요?
> 서울 전 지역에 배송해요.

## 오시는 길

주소: 서울특별시 마포구 와우산로 00
전화: 02-000-0000
영업시간: 매일 10:00 – 20:00
`;

export function DocImportSheet({ signedIn, getToken, replacing, onDone, onImported, syncKind, initialText, onClose }: {
  signedIn: boolean; getToken: () => Promise<string | null>; replacing: boolean; onDone: (site: SiteDocument, note: string, crawl?: SiteCrawl) => void; onClose: () => void;
  // Sync mode: the document is read again here (files and pasted text cannot be re-read by themselves) and handed back for merging.
  onImported?: (imported: Imported, ai: boolean) => Promise<void>; syncKind?: "zip" | "markdown"; initialText?: string;
}) {
  const [source, setSource] = useState<SourceKey>(syncKind === "markdown" ? "paste" : syncKind === "zip" ? "files" : "notion");
  const [addresses, setAddresses] = useState<Partial<Record<SourceKey, string>>>({});
  const [switched, setSwitched] = useState("");
  const [probe, setProbe] = useState<Probe | null>(null);
  const [token, setToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [text, setText] = useState(initialText ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const [ai, setAi] = useState(signedIn);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [busy, onClose]);
  useEffect(() => { folder.current?.setAttribute("webkitdirectory", ""); }, []);

  const info = sourceInfo(source);
  const address = addresses[source] ?? "";
  const check = URL_SOURCES.has(source) ? checkAddress(source, address) : null;
  const switchTo = check?.ok ? check.switchTo : undefined;
  // An address that belongs to another badge moves there.
  useEffect(() => {
    if (!switchTo) return;
    // The badge left behind is emptied, so going back to it does not bounce here again.
    setAddresses(a => ({ ...a, [source]: "", [switchTo]: address }));
    setSource(switchTo);
    setSwitched(`${sourceInfo(switchTo).label} 주소라서 ${sourceInfo(switchTo).label}(으)로 읽을게요`);
  }, [switchTo, address, source]);
  // Badges whose addresses vary (블로그, 문서 사이트, 웹사이트) are read once first: the button lights up
  // only when there is real writing to build from.
  const target = check?.ok && !switchTo && info.probe ? check.url : "";
  useEffect(() => {
    if (!target) { setProbe(null); return; }
    let live = true;
    setProbe({ url: target, state: "checking", note: "" });
    const timer = window.setTimeout(() => {
      void probeAddress(target).then(r => { if (live) setProbe({ url: target, state: r.ok ? "ok" : "bad", note: r.ok ? r.title : r.reason }); });
    }, 450);
    return () => { live = false; window.clearTimeout(timer); };
  }, [target]);

  const ready = source === "files" ? files.length > 0 : source === "paste" ? !!text.trim()
    : !!check?.ok && !switchTo && (!info.probe || (probe?.url === check.url && probe.state === "ok"));
  async function run() {
    setError(""); setBusy("문서를 읽는 중이에요…");
    try {
      let crawl: SiteCrawl | undefined;
      const url = check?.ok ? check.url : "";
      const imported: Imported = source === "files" ? await importFiles(files) : source === "paste" ? importText(text)
        : source === "notion" ? await importNotion(url, token.trim())
        : await importSite(url, p => setBusy(p.pages ? `페이지 ${p.pages}개 읽었어요 · 링크를 따라가는 중이에요…` : "첫 페이지를 읽는 중이에요…")).then(r => { crawl = r.crawl; return r.imported; });
      if (onImported) { setBusy("문서와 맞춰 보는 중이에요…"); await onImported(imported, ai); return; }
      const pages = Object.keys(imported.source.pages).length;
      let options = {}, description = "", aiNote = "";
      if (ai) {
        setBusy(`페이지 ${pages}개를 배치하고 AI로 다듬는 중이에요…`);
        const refined = await refine(imported.source, await getToken());
        options = refined.options; description = refined.description;
        aiNote = refined.ai === "used" ? " · AI로 다듬었어요" : refined.ai === "ai_unavailable" ? " · AI 정리는 지금 꺼져 있어 규칙으로만 배치했어요" : refined.ai === "sign_in_required" ? " · 로그인하면 AI로 다듬을 수 있어요" : " · AI 정리는 건너뛰고 규칙으로 배치했어요";
      } else setBusy(`페이지 ${pages}개를 배치하는 중이에요…`);
      const site = siteFrom(imported, options);
      const more = crawl && crawl.phase === "background" ? " · 더 깊은 페이지는 둘러보는 동안 이어서 만들어요" : "";
      onDone(description ? { ...site, description } : site, `‘${site.name}’ 사이트를 만들었어요 · 페이지 ${site.pages.length}개${aiNote}${more}`, crawl);
    } catch (e) {
      const code = e instanceof Error ? e.message : "";
      if (code === "notion_private") setShowToken(true);
      setError(IMPORT_ERRORS[code] ?? "문서를 읽지 못했어요. 파일이나 주소를 확인해 주세요.");
    } finally { setBusy(""); }
  }
  const status = !check ? null
    : !check.ok ? <p className="dk-src-status bad" role="alert"><CircleAlert size={13} />{check.reason}</p>
    : !info.probe ? <p className="dk-src-status ok"><CircleCheck size={13} />{switched || "주소가 맞아요"}</p>
    : probe?.url !== check.url ? null
    : probe.state === "checking" ? <p className="dk-src-status"><Loader2 size={13} className="dk-spin" />읽을 수 있는 글이 있는지 확인하는 중이에요…</p>
    : probe.state === "ok" ? <p className="dk-src-status ok"><CircleCheck size={13} />{switched ? `${switched} · ` : ""}읽을 수 있어요{probe.note ? ` · ‘${probe.note}’` : ""}</p>
    : <p className="dk-src-status bad" role="alert"><CircleAlert size={13} />{probe.note}</p>;

  return <div className="lb-start-sheet" role="dialog" aria-label="문서로 사이트 만들기" onClick={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
    <div className="lb-start-card dk-import">
      <div className="lb-start-head">
        <h2>{onImported ? "문서 다시 올리기" : "문서로 사이트 만들기"}</h2>
        <p>{onImported ? "고친 문서를 다시 올리면 바뀐 내용만 사이트에 반영해요. 직접 바꾼 디자인과 고른 모양은 그대로예요." : <>어디에 쓴 글인지 고르고 주소를 넣으면, 첫 페이지와 하위 페이지, 메뉴까지 그 구조 그대로 사이트로 만들어요.{replacing ? " 지금 만들던 사이트는 새 사이트로 바뀌어요." : ""}</>}</p>
        <button type="button" aria-label="닫기" disabled={!!busy} onClick={onClose}><X size={15} /></button>
      </div>
      <div className="dk-src-badges" role="radiogroup" aria-label="가져올 곳">{SOURCES.filter(t => !syncKind || (syncKind === "zip" ? t.key === "files" : t.key === "paste" || t.key === "files")).map(t => {
        const Icon = ICONS[t.key];
        return <button key={t.key} type="button" role="radio" aria-checked={source === t.key} onClick={() => { setSource(t.key); setError(""); setSwitched(""); }}><Icon size={14} />{t.label}</button>;
      })}</div>
      {URL_SOURCES.has(source) && <div className="dk-import-pane">
        <label className="lb-start-name"><span>{source === "velog" || source === "devto" ? `${info.label} 아이디나 블로그 주소` : `${info.label} 주소`}</span>
          <input type="text" inputMode="url" autoComplete="off" spellCheck={false} value={address} placeholder={info.placeholder} onChange={e => { setAddresses(a => ({ ...a, [source]: e.target.value })); setSwitched(""); setError(""); }} />
          {status}
          <small>{info.help}</small></label>
        {source === "notion" && <>
          <p className="dk-import-alt">공개 페이지 만들기: 노션 페이지 오른쪽 위 <b>공유 → 게시 → 웹에 게시</b>를 켜고 링크를 복사해 넣어요. 게시하지 않은 페이지는 아래 토큰으로 읽어요.</p>
        {/* Where the token comes from: shown open until a token is pasted. */}
        <details className="dk-import-guide" open={showToken} onToggle={e => setShowToken((e.currentTarget as HTMLDetailsElement).open)}>
          <summary>비공개 페이지라면 · 통합 토큰으로 읽기 <small>2분이면 돼요</small></summary>
          <label className="lb-start-name"><span>통합 토큰 <small>(내부 통합 시크릿)</small></span><input type="password" value={token} autoComplete="off" placeholder="ntn_… 또는 secret_…" onChange={e => setToken(e.target.value)} />
            {token.trim() && !/^(ntn_|secret_)/.test(token.trim()) ? <small className="dk-import-warn">노션 토큰은 보통 <code>ntn_</code>이나 <code>secret_</code>으로 시작해요. 아래 3번의 ‘내부 통합 시크릿’을 복사했는지 확인해 주세요.</small>
              : <small>이 브라우저에만 저장돼 다시 동기화할 때 써요. 우리 서버는 노션에 읽기 요청을 보낼 때만 거쳐 가고 보관하지 않아요.</small>}</label>
          <ol className="dk-import-steps">
            <li><a href="https://www.notion.so/profile/integrations" target="_blank" rel="noopener noreferrer">노션 통합 페이지 열기 ↗</a> (notion.so/profile/integrations). 사이트로 만들 페이지가 있는 워크스페이스로 로그인돼 있어야 해요.</li>
            <li><b>+ 새 통합(New integration)</b>을 눌러 이름은 아무거나(예: 내 웹사이트), 워크스페이스를 고르고 유형은 <b>내부(Internal)</b>로 저장해요.</li>
            <li>만든 통합의 <b>구성(Configuration)</b> 화면에서 <b>내부 통합 시크릿(Internal Integration Secret)</b> → 표시 → 복사해요. <code>ntn_</code>으로 시작하는 긴 글자예요. 위 칸에 붙여 넣어요.</li>
            <li>같은 화면의 <b>기능(Capabilities)</b>은 <b>콘텐츠 읽기</b>만 켜 두면 충분해요. 수정·입력 권한은 꺼도 돼요.</li>
            <li>사이트로 만들 노션 페이지를 열고 오른쪽 위 <b>⋯ → 연결(Connections) → 방금 만든 통합</b>을 찾아 추가해요. 하위 페이지와 데이터베이스는 함께 연결돼요.</li>
            <li>같은 페이지에서 <b>공유 → 링크 복사</b>로 주소를 받아 위 칸에 넣고 ‘사이트 만들기’를 눌러요.</li>
          </ol>
        </details>
        </>}
        {source === "web" && <p className="dk-import-alt">유튜브 · 인스타그램 · 지도 · 쇼핑몰처럼 글 문서가 아닌 곳은 만들 수 없어요. 같은 사이트 안의 링크만 따라가요.</p>}
      </div>}
      {source === "files" && <div className="dk-import-pane">
        <div className="dk-import-drop" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); setFiles(Array.from(e.dataTransfer.files)); }}>
          <FileArchive size={26} strokeWidth={1.4} />
          <b>{files.length ? files.length === 1 ? files[0].name : `파일 ${files.length}개` : ".md 파일이나 zip을 여기에 끌어다 놓으세요"}</b>
          <small>노션 ‘Markdown &amp; CSV’ 내보내기 · 옵시디언 볼트 · 깃허브 docs 폴더 · .md 여러 개</small>
          <div className="dk-import-pick"><button type="button" onClick={() => picker.current?.click()}>파일 고르기</button><button type="button" onClick={() => folder.current?.click()}>폴더 고르기</button></div>
          <input ref={picker} type="file" hidden multiple accept=".md,.markdown,.mdx,.txt,.zip,.csv,image/*" onChange={e => setFiles(Array.from(e.target.files ?? []))} />
          <input ref={folder} type="file" hidden multiple onChange={e => setFiles(Array.from(e.target.files ?? []))} />
        </div>
        <p className="dk-import-alt">폴더가 페이지 구조가 돼요. <code>index.md</code>나 <code>README.md</code>가 첫 페이지, 같은 폴더의 다른 문서는 하위 페이지예요. 파일 이름 앞 숫자(<code>01-</code>)로 순서를 정할 수 있어요.</p>
      </div>}
      {source === "paste" && <div className="dk-import-pane">
        <label className="lb-start-name"><span>마크다운</span><textarea rows={12} value={text} placeholder={"# 제목\n\n소개 문장\n\n## 섹션\n\n### 항목"} onChange={e => setText(e.target.value)} /></label>
        <button type="button" className="dk-import-sample" onClick={() => setText(SAMPLE)}>예시 문서 넣어 보기</button>
      </div>}
      <div className="dk-import-foot">
        <p className="dk-import-palette"><Palette size={14} />색은 지금 고른 팔레트로 칠해져요. 만든 뒤에 팔레트를 바꾸면 사이트 전체가 함께 바뀌어요.</p>
        <label className="lb-check"><input type="checkbox" checked={ai} disabled={!signedIn} onChange={e => setAi(e.target.checked)} /><Sparkles size={13} />AI로 배치 다듬기{!signedIn && <small> · 로그인 후 쓸 수 있어요</small>}</label>
        {error && <p className="dk-import-error" role="alert">{error}</p>}
        <button type="button" className="lb-start-surprise dk-import-go" disabled={!ready || !!busy} onClick={run}>
          {busy ? <Loader2 size={20} className="dk-spin" aria-hidden /> : <Sparkles size={20} aria-hidden />}
          <span><b>{busy || (onImported ? "동기화하기" : "사이트 만들기")}</b>{!busy && <small>문서의 제목·목록·표·토글·이미지를 보고 알맞은 구역으로 배치해요.</small>}</span>
        </button>
      </div>
    </div>
  </div>;
}
