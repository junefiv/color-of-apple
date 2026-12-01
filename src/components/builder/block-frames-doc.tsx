"use client";

import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, Copy, Image as ImageIcon } from "lucide-react";
import type { Config } from "@/lib/block-schema";
import { SectionHeading } from "./cards-frame";
import { MarkdownView, headingsOf } from "./markdown-view";
import { Emph } from "./emphasis";

// Preview frames for the document blocks (src/lib/blocks-doc.ts). Same conventions as the other
// frames: data-edit names the key a click edits, data-image-drop the image slot.
const S = (v: unknown) => typeof v === "string" ? v : "";
const N = (v: unknown) => typeof v === "number" ? v : 0;
const L = (v: unknown) => (Array.isArray(v) ? v : []) as Config[];

function Cover({ src, wide }: { src: string; wide: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element -- inline data URL or the document's own image
  return <span className="bk-media dk-cover" data-wide={wide || undefined} data-image-drop="img:cover" data-edit="cover">{src ? <img src={src} alt="" draggable={false} /> : <><ImageIcon size={18} /><small>표지 이미지를 끌어다 놓으세요</small></>}</span>;
}

// eslint-disable-next-line @next/next/no-img-element -- inline data URL or the document's own image
const Photo = ({ src }: { src: string }) => <img src={src} alt="" draggable={false} />;

export const DOC_BODIES: Record<string, (c: Config, m: boolean) => ReactNode> = {
  brief: c => {
    const points = L(c.points).filter(p => S(p.label));
    return <div className="dk-brief" data-layout={S(c.layout)}>
      <div className="dk-brief-head">{S(c.eyebrow) && <span className="sc-eyebrow" data-edit="eyebrow">{S(c.eyebrow)}</span>}<h2 data-edit="title"><Emph text={S(c.title)} /></h2></div>
      <div className="dk-brief-body">
        {S(c.desc) && <p data-edit="desc"><Emph text={S(c.desc)} /></p>}
        {points.length > 0 && <ul data-edit="points">{points.map((p, i) => <li key={i} data-edit={`points:${i}`}><i aria-hidden /><span><Emph text={S(p.label)} /></span></li>)}</ul>}
        {S(c.cta) && <span className="bk-btn bk-ghost dk-brief-cta" data-edit="cta">{S(c.cta)}<ChevronRight size={15} /></span>}
      </div>
    </div>;
  },
  prose: (c, m) => <div className="dk-prose" data-width={S(c.width)} data-columns={!m && c.columns ? true : undefined}>
    {(S(c.title) || S(c.eyebrow)) && <SectionHeading eyebrow={S(c.eyebrow)} title={S(c.title)} desc={S(c.desc)} more={S(c.more)} align={c.align === "center" ? "center" : "start"} />}
    <div data-edit="md"><MarkdownView md={S(c.md)} lead={Boolean(c.lead)} /></div>
  </div>,

  callout: c => <div className="dk-callout" data-tone={S(c.tone)} data-variant={S(c.variant)} data-width={S(c.width)}>
    {S(c.icon) && <span className="dk-callout-icon" data-edit="icon" aria-hidden>{S(c.icon)}</span>}
    <div>{S(c.title) && <b data-edit="title">{S(c.title)}</b>}<p data-edit="body">{S(c.body)}</p>{S(c.cta) && <span className="dk-callout-cta" data-edit="cta">{S(c.cta)}<ChevronRight size={14} /></span>}</div>
  </div>,

  code: c => {
    const lines = S(c.code).split("\n");
    return <div className="dk-code" data-theme={S(c.theme)} data-width={S(c.width)}>
      {(S(c.title) || c.copy || S(c.lang)) && <div className="dk-code-bar"><span data-edit="title">{S(c.title) || S(c.lang)}</span>{Boolean(c.copy) && <span className="dk-code-copy" aria-hidden><Copy size={13} />복사</span>}</div>}
      <pre data-edit="code"><code>{lines.map((line, i) => <span key={i} className="dk-code-line">{Boolean(c.lines) && <i>{i + 1}</i>}{line || " "}{"\n"}</span>)}</code></pre>
    </div>;
  },

  quote: c => <figure className="dk-quote" data-variant={S(c.variant)} style={{ "--dk-quote-size": `${N(c.size) || 32}px` } as React.CSSProperties}>
    {c.variant === "card" && <span className="bk-media dk-quote-photo" data-image-drop="img:image" data-edit="image">{S(c.image) ? <Photo src={S(c.image)} /> : <ImageIcon size={18} />}</span>}
    <div><blockquote data-edit="text">{S(c.text)}</blockquote>{(S(c.cite) || S(c.role)) && <figcaption><b data-edit="cite">{S(c.cite)}</b>{S(c.role) && <span data-edit="role">{S(c.role)}</span>}</figcaption>}</div>
  </figure>,

  docpage: (c, m) => {
    const md = S(c.md), toc = c.toc && !m ? headingsOf(md).filter(h => h.depth <= 3) : [];
    const nav = L(c.nav), current = N(c.current);
    return <div className="dk-doc" data-sidebar={c.sidebar && !m ? true : undefined} data-toc={toc.length ? true : undefined} data-width={S(c.width)}>
      {Boolean(c.sidebar) && nav.length > 0 && (m
        ? <details className="dk-doc-mnav" data-edit="nav"><summary>{S(nav[current]?.label) || "페이지 목록"}</summary><ul>{nav.map((it, i) => <li key={i} data-depth={S(it.depth)} data-current={i === current || undefined} data-edit={`nav:${i}`}>{S(it.label)}</li>)}</ul></details>
        : <nav className="dk-doc-nav" aria-label="페이지 목록" data-edit="nav"><ul>{nav.map((it, i) => <li key={i} data-depth={S(it.depth)} data-current={i === current || undefined} data-edit={`nav:${i}`}>{S(it.label)}</li>)}</ul></nav>)}
      <article className="dk-doc-main">
        {(S(c.cover) || Boolean(c.coverWide)) && <Cover src={S(c.cover)} wide={Boolean(c.coverWide)} />}
        <header className="dk-doc-head">{S(c.eyebrow) && <small data-edit="eyebrow">{S(c.eyebrow)}</small>}<h1 data-edit="title"><Emph text={S(c.title)} /></h1>{S(c.desc) && <p data-edit="desc">{S(c.desc)}</p>}{S(c.meta) && <span className="dk-doc-meta" data-edit="meta">{S(c.meta)}</span>}</header>
        <div data-edit="md"><MarkdownView md={md} /></div>
        {(S(c.prev) || S(c.next)) && <div className="dk-doc-pager">{S(c.prev) ? <span data-edit="prev"><small><ChevronLeft size={13} />이전</small>{S(c.prev)}</span> : <i />}{S(c.next) && <span data-edit="next" data-next><small>다음<ChevronRight size={13} /></small>{S(c.next)}</span>}</div>}
      </article>
      {toc.length > 0 && <aside className="dk-doc-toc" aria-label="이 페이지 목차"><b>이 페이지</b><ul>{toc.map((h, i) => <li key={i} data-depth={h.depth}><span className="mdv-a" data-href={`#${h.id}`}>{h.text}</span></li>)}</ul></aside>}
    </div>;
  },
};
