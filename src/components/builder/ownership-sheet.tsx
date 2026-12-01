"use client";

import { useState } from "react";
import { Copy, Loader2, ShieldCheck, X } from "lucide-react";
import { verifyOwnership } from "@/lib/doc/client";
import { ownershipSteps, type OwnerProof } from "@/lib/doc/ownership";
import type { SiteSource } from "@/lib/site";

// "내 글이 맞나요?": the code goes into the original, then the server reads it again and finds it.
// Shown from the site panel and whenever an export is asked for before the check is done.
export function OwnershipSheet({ source, reason, onVerified, onClose }: { source: SiteSource & { owner: OwnerProof }; reason?: string; onVerified: (proof: OwnerProof) => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState(false);
  const code = source.owner.code;
  async function check() {
    setBusy(true); setNote("");
    try {
      if (await verifyOwnership(source)) onVerified({ ...source.owner, verifiedAt: Date.now(), via: "code" });
      else setNote("아직 코드를 찾지 못했어요. 원문에 저장(게시·커밋)했는지 확인하고, 잠시 뒤 다시 눌러 주세요.");
    } catch { setNote("원문을 다시 읽지 못했어요. 잠시 후 다시 시도해 주세요."); }
    finally { setBusy(false); }
  }
  return <div className="lb-start-sheet" role="dialog" aria-label="내 글인지 확인하기" onClick={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
    <div className="lb-start-card dk-owner">
      <div className="lb-start-head">
        <h2>내 글인지 확인하기</h2>
        <p>{reason ? `${reason} ` : ""}공개된 글은 누구나 읽을 수 있어서, 사이트로 내보내기 전에 원문의 주인인지 확인해요. 원문을 고칠 수 있는 사람만 아래 코드를 넣을 수 있어요.</p>
        <button type="button" aria-label="닫기" disabled={busy} onClick={onClose}><X size={15} /></button>
      </div>
      <p className="dk-owner-source"><b>원문</b><a href={source.url} target="_blank" rel="noopener noreferrer">{source.url}</a></p>
      <div className="dk-owner-code"><code>{code}</code><button type="button" onClick={() => { void navigator.clipboard?.writeText(code).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1600); }); }}><Copy size={13} />{copied ? "복사했어요" : "복사"}</button></div>
      <ol className="dk-import-steps">{ownershipSteps(source.kind, source.url ?? "").map(step => <li key={step}>{step}</li>)}</ol>
      {note && <p className="dk-import-error" role="alert">{note}</p>}
      <button type="button" className="lb-start-surprise dk-import-go" disabled={busy} onClick={check}>
        {busy ? <Loader2 size={20} className="dk-spin" aria-hidden /> : <ShieldCheck size={20} aria-hidden />}
        <span><b>{busy ? "원문을 다시 읽는 중이에요…" : "코드를 넣었어요 · 확인하기"}</b>{!busy && <small>확인되면 코드는 원문에서 지워도 돼요.</small>}</span>
      </button>
    </div>
  </div>;
}
