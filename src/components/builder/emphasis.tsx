import { Fragment } from "react";

// 포인트 on the words that matter: in any title or short copy field, text wrapped in **double
// asterisks** is drawn in the 포인트 color (--sc-em, set per surface by placementVars and the hero).
// Documents carry their own emphasis here (**bold**, Notion highlights); otherwise the words stay plain.
export function Emph({ text }: { text: string }) {
  if (!text.includes("**")) return <>{text}</>;
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return <>{parts.map((part, i) => i % 2 ? <em key={i} className="pt-em">{part}</em> : <Fragment key={i}>{part}</Fragment>)}</>;
}
// Plain text for places that cannot draw emphasis (alt text, the page title, exports' <title>).
export const stripEmph = (text: string) => text.replace(/\*\*(.+?)\*\*/g, "$1");
