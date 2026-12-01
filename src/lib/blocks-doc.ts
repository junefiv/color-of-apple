import { chk, img, list, rng, seg, sel, t, type BlockSpec } from "./block-schema";
import { aligns, head, headDefaults, P, style, type Insets4 } from "./block-helpers";

// Blocks for sites built from documents (src/lib/doc): long text keeps its Markdown, so headings,
// lists, tables, callouts and links survive as written. The preview draws the Markdown itself.
export const docBlockPadding: Record<string, [Insets4, Insets4]> = {
  prose: [[80, 64, 80, 64], [48, 20, 48, 20]], callout: [[32, 64, 32, 64], [20, 20, 20, 20]], code: [[48, 64, 48, 64], [28, 16, 28, 16]],
  quote: [[96, 64, 96, 64], [56, 20, 56, 20]], docpage: [[48, 48, 96, 48], [24, 20, 64, 20]], brief: [[96, 64, 96, 64], [56, 20, 56, 20]],
};

const widths = [["narrow", "좁게"], ["medium", "보통"], ["wide", "넓게"]] as const;
const sampleMd = "## 소제목\n\n문서에 쓴 글이 그대로 들어와요. **굵게**, *기울임*, [링크](https://example.com)도 살아 있어요.\n\n- 목록도\n- 그대로\n\n> [!TIP]\n> 콜아웃은 강조 박스로 바뀌어요.";

const prose: BlockSpec = { kind: "prose", name: "글 본문", group: "문서 · 글", note: "마크다운 그대로 · 제목 · 목록 · 표", place: "flow",
  sections: [head("섹션 제목", "비워 두면 본문만 보여요."),
    { part: "md", title: "본문", note: "마크다운으로 적어요. 문서를 다시 동기화하면 문서 내용으로 바뀌어요.", fields: [t("md", "본문 (마크다운)", 30000, { multiline: true })] },
    { part: "layout", title: "모양", fields: [seg("width", "글 폭", widths), seg("align", "제목 정렬", aligns), chk("lead", "첫 문단 크게"), chk("columns", "PC에서 두 단으로")] },
    style()],
  defaults: () => ({ ...headDefaults("", "", ""), md: sampleMd, width: "medium", align: "start", lead: false, columns: false }),
  presets: [P("article", "읽기 좋은 글", "가운데 좁은 폭 · 큰 첫 문단", { width: "narrow", lead: true, columns: false, surface: "surface" }),
    P("wide", "넓은 본문", "넓은 폭 · 옅은 배경", { width: "wide", lead: false, surface: "subtle" }), P("two", "두 단", "PC에서 신문처럼 두 단", { width: "wide", columns: true, lead: false })],
};

const callout: BlockSpec = { kind: "callout", name: "강조 박스", group: "문서 · 글", note: "공지 · 팁 · 주의 한 줄", place: "flow",
  sections: [{ part: "copy", title: "내용", fields: [t("icon", "아이콘 (이모지)", 8, { placeholder: "💡" }), t("title", "제목", 80, { placeholder: "비우면 숨김" }), t("body", "내용", 800, { multiline: true }), t("cta", "링크 문구", 30, { placeholder: "비우면 숨김" })] },
    { part: "layout", title: "모양", fields: [sel("tone", "종류", [["note", "메모"], ["tip", "팁"], ["info", "안내"], ["warning", "주의"], ["danger", "경고"]]), seg("variant", "모양", [["soft", "옅은 배경"], ["line", "왼쪽 선"], ["solid", "진한 배경"]]), seg("width", "폭", widths)] },
    style(rng("radius", "모서리", 0, 32))],
  defaults: () => ({ icon: "💡", title: "", body: "꼭 알려야 할 한 가지를 여기에 적어요.", cta: "", tone: "tip", variant: "soft", width: "medium", surface: "surface", accent: "primary", radius: 14 }),
  presets: [P("soft", "옅은 박스", "아이콘 + 옅은 배경", { variant: "soft" }), P("line", "왼쪽 선", "문서처럼 왼쪽 굵은 선", { variant: "line", radius: 4 }), P("solid", "브랜드 띠", "진한 배경 강조", { variant: "solid", tone: "note", width: "wide" })],
};

const code: BlockSpec = { kind: "code", name: "코드", group: "문서 · 글", note: "코드 · 명령어 · 복사 버튼", place: "flow",
  sections: [{ part: "copy", title: "코드", fields: [t("title", "파일 이름", 80, { placeholder: "비우면 숨김" }), t("lang", "언어", 24), t("code", "코드", 12000, { multiline: true })] },
    { part: "layout", title: "모양", fields: [seg("theme", "테마", [["dark", "어둡게"], ["light", "밝게"]]), chk("lines", "줄 번호"), chk("copy", "복사 버튼"), seg("width", "폭", widths)] },
    style(rng("radius", "모서리", 0, 24))],
  defaults: () => ({ title: "", lang: "bash", code: "npm install\nnpm run dev", theme: "dark", lines: false, copy: true, width: "medium", surface: "surface", accent: "primary", radius: 12 }),
  presets: [P("dark", "다크 코드", "어두운 편집기", { theme: "dark" }), P("light", "밝은 코드", "옅은 배경 · 줄 번호", { theme: "light", lines: true })],
};

const quote: BlockSpec = { kind: "quote", name: "큰 인용", group: "문서 · 글", note: "한 문장 인용 · 말한 사람", place: "flow",
  sections: [{ part: "copy", title: "인용", fields: [t("text", "인용문", 500, { multiline: true }), t("cite", "말한 사람", 60, { placeholder: "비우면 숨김" }), t("role", "소속 · 직함", 80, { placeholder: "비우면 숨김" }), img("image", "사진", 600)] },
    { part: "layout", title: "모양", fields: [seg("variant", "모양", [["center", "가운데 큰 글씨"], ["left", "왼쪽 선"], ["card", "카드"]]), rng("size", "글자 크기", 18, 56, 2)] },
    style()],
  defaults: () => ({ text: "좋은 문서는 그 자체로 좋은 웹사이트가 됩니다.", cite: "", role: "", image: "", variant: "center", size: 32, surface: "subtle", accent: "primary" }),
  presets: [P("center", "가운데 큰 인용", "큰 글씨 · 가운데", { variant: "center", size: 36 }), P("left", "왼쪽 선", "글 사이 인용", { variant: "left", size: 24, surface: "surface" }), P("card", "카드 인용", "사진 + 카드", { variant: "card", size: 24 }),
    P("inverse", "다크 인용", "어두운 배경 큰 글씨", { variant: "center", size: 40, surface: "inverse" })],
};

const docpage: BlockSpec = { kind: "docpage", name: "문서 페이지", group: "문서 · 글", note: "왼쪽 목록 · 본문 · 오른쪽 목차", place: "flow",
  sections: [
    { part: "copy", title: "제목", fields: [t("eyebrow", "위 작은 글씨", 60, { placeholder: "비우면 숨김" }), t("title", "제목", 120), t("desc", "요약", 300, { multiline: true, placeholder: "비우면 숨김" }), t("meta", "날짜 · 태그", 120, { placeholder: "비우면 숨김" }), img("cover", "표지 이미지")] },
    { part: "md", title: "본문", note: "마크다운으로 적어요. 문서를 다시 동기화하면 문서 내용으로 바뀌어요.", fields: [t("md", "본문 (마크다운)", 40000, { multiline: true })] },
    { part: "nav", title: "왼쪽 페이지 목록", fields: [list("nav", "페이지", [t("label", "이름", 80), seg("depth", "단계", [["0", "1단"], ["1", "2단"], ["2", "3단"]])], i => ({ label: `페이지 ${i + 1}`, depth: "0" }), { max: 80, min: 0, add: "페이지 추가", title: "label" }), rng("current", "지금 페이지 (순번)", 0, 80, 1, "번")] },
    { part: "pager", title: "이전 · 다음", fields: [t("prev", "이전 페이지", 80, { placeholder: "비우면 숨김" }), t("next", "다음 페이지", 80, { placeholder: "비우면 숨김" })] },
    { part: "layout", title: "모양", fields: [chk("sidebar", "왼쪽 페이지 목록"), chk("toc", "오른쪽 목차"), seg("width", "본문 폭", widths), chk("coverWide", "표지를 넓게")] },
    style()],
  defaults: () => ({ eyebrow: "", title: "문서 제목", desc: "", meta: "", cover: "", md: sampleMd, nav: [{ label: "시작하기", depth: "0" }, { label: "설치", depth: "1" }, { label: "사용법", depth: "1" }, { label: "자주 묻는 질문", depth: "0" }], current: 1,
    prev: "", next: "", sidebar: true, toc: true, width: "medium", coverWide: false, surface: "surface", accent: "primary" }),
  presets: [P("guide", "가이드", "왼쪽 목록 · 오른쪽 목차", { sidebar: true, toc: true, width: "medium" }), P("article", "블로그 글", "가운데 한 줄 · 큰 표지", { sidebar: false, toc: false, width: "narrow", coverWide: true }),
    P("wiki", "위키", "왼쪽 목록만 · 넓은 본문", { sidebar: true, toc: false, width: "wide" })],
};

// An intro-site section for technical or long source text: a heading, a short summary, a few key
// points, and "자세히 보기" opening the full text in a modal (node.details). README code blocks,
// folder trees and long write-ups land here instead of on the page as raw text.
const brief: BlockSpec = { kind: "brief", name: "요약 소개", group: "문서 · 글", note: "핵심 요약 · 포인트 · 자세히 보기 모달", place: "flow",
  sections: [head("섹션 제목"),
    { part: "points", title: "핵심 포인트", fields: [list("points", "포인트", [t("label", "포인트", 90)], i => ({ label: `핵심 포인트 ${i + 1}` }), { max: 6, min: 0, add: "포인트 추가", title: "label" })] },
    { part: "cta", title: "자세히 보기", note: "누르면 원문이 모달로 열려요.", fields: [t("cta", "버튼 문구", 24, { placeholder: "비우면 숨김" })] },
    { part: "layout", title: "모양", fields: [seg("layout", "배치", [["split", "왼쪽 제목 · 오른쪽 요약"], ["center", "가운데"], ["card", "카드 박스"]])] },
    style()],
  defaults: () => ({ ...headDefaults("OVERVIEW", "한눈에 보기", "핵심을 두세 문장으로 요약해요."), points: [0, 1, 2].map(i => ({ label: ["무엇을 하는지", "누구에게 맞는지", "어떻게 시작하는지"][i] })), cta: "자세히 보기", layout: "split" }),
  presets: [P("split", "왼쪽 제목", "제목 왼쪽 · 요약과 포인트 오른쪽", { layout: "split" }), P("center", "가운데", "가운데 정렬 요약", { layout: "center" }), P("card", "카드 박스", "옅은 박스 안 요약", { layout: "card", surface: "subtle" })],
};

export const docBlockSpecs: BlockSpec[] = [prose, callout, code, quote, docpage, brief];
export const DOC_KINDS = ["prose", "callout", "code", "quote", "docpage", "brief"] as const;
