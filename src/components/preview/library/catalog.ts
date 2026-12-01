export const LIBRARY_ITEMS = [
  ["fold-button", "스티커 필링 버튼", "Sticker Peeling Button"],
  ["slime-toggle", "슬라임 토글", "Slime Toggle"],
  ["glass-drop", "글래스 드롭 호버", "Glass Drop Hover"],
  ["image-reveal", "이미지 리빌", "Image Reveal"],
  ["star-burst", "스타 버스트 버튼", "Star Burst Button"],
  ["blueprint-frame", "블루프린트 프레임 버튼", "Blueprint Frame Button"],
  ["aurora-ring", "오로라 링 버튼", "Aurora Ring Button"],
  ["chime-bell", "차임 벨 버튼", "Chime Bell Button"],
  ["fader-mixer", "페이더 믹서 버튼", "Fader Mixer Button"],
  ["morph-play", "모프 재생 버튼", "Morph Play Button"],
  ["nebula-search", "네뷸라 검색창", "Nebula Search Input"],
  ["jelly-check", "젤리 체크박스", "Jelly Checkbox"],
  ["ripple-check", "링 리플 체크박스", "Ring Ripple Checkbox"],
  ["marker-todo", "형광펜 할 일 체크", "Marker To-do Checkbox"],
  ["vault-lock", "볼트 잠금 스위치", "Vault Lock Switch"],
  ["install-button", "설치 진행 버튼", "Install Progress Button"],
  ["trace-switch", "트레이스 스위치", "Trace Switch"],
  ["ai-switch", "AI 스파크 스위치", "AI Spark Switch"],
  ["glass-segmented", "글래스 세그먼트", "Glass Segmented Control"],
  ["pop-rating", "팝 레이팅", "Pop Rating"],
  ["beam-radio", "빔 라디오 리스트", "Beam Radio List"],
  ["iso-loader", "아이소 큐브 로더", "Iso Cube Loader"],
  ["sand-timer", "모래시계 로더", "Sand Timer Loader"],
  ["ripple-grid", "리플 도트 로더", "Ripple Dot Loader"],
  ["snake-grid", "스네이크 그리드 로더", "Snake Grid Loader"],
  ["hop-block", "홉 블록 로더", "Hop Block Loader"],
  ["folder-card", "폴더 펼침 카드", "Folder Fan Card"],
  ["peek-tooltip", "피크 툴팁 버튼", "Peek Tooltip Button"],
] as const;
export type LibraryItemId = typeof LIBRARY_ITEMS[number][0];

// Keep the browsing taxonomy independent from registered implementations.
export const COMPONENT_TYPES = [
  ["button", "Button"], ["icon-button", "Icon Button"],
  ["input", "Input"], ["textarea", "Textarea"], ["otp", "OTP"], ["label", "Label"],
  ["checkbox", "Checkbox"], ["radio", "Radio"], ["radio-group", "Radio Group"],
  ["switch", "Switch"], ["select", "Select"], ["segmented", "Segmented"], ["slider", "Slider"], ["range", "Range"],
  ["alert", "Alert"], ["badge", "Badge"], ["progress", "Progress"], ["skeleton", "Skeleton"], ["spinner", "Spinner"], ["toaster", "Toaster"],
  ["card", "Card"], ["chip", "Chip"], ["accordion", "Accordion"], ["collapsible", "Collapsible"], ["kbd", "Kbd"],
  ["breadcrumbs", "Breadcrumbs"], ["pagination", "Pagination"], ["tabs", "Tabs"], ["menu", "Menu"],
  ["dialog", "Dialog"], ["drawer", "Drawer"], ["popover", "Popover"], ["tooltip", "Tooltip"],
  ["divider", "Divider"], ["resizable", "Resizable"],
  ["text", "Text"],
] as const;
export type ComponentTypeId = typeof COMPONENT_TYPES[number][0];
export const LIBRARY_ITEM_TYPES: Record<LibraryItemId, ComponentTypeId> = {
  "fold-button": "button", "slime-toggle": "switch", "glass-drop": "text", "image-reveal": "card",
  "star-burst": "button", "blueprint-frame": "button", "aurora-ring": "button",
  "chime-bell": "icon-button", "fader-mixer": "icon-button", "morph-play": "icon-button",
  "nebula-search": "input",
  "jelly-check": "checkbox", "ripple-check": "checkbox", "marker-todo": "checkbox",
  "vault-lock": "switch",
  "install-button": "button",
  "trace-switch": "switch", "ai-switch": "switch",
  "glass-segmented": "segmented",
  "pop-rating": "radio-group", "beam-radio": "radio-group",
  "iso-loader": "spinner", "sand-timer": "spinner", "ripple-grid": "spinner", "snake-grid": "spinner", "hop-block": "spinner",
  "folder-card": "card",
  "peek-tooltip": "tooltip",
};
export const COMPONENT_GROUPS = [
  { id: "all", label: "All", items: COMPONENT_TYPES.map(([id]) => id) },
  { id: "buttons", label: "Buttons", items: ["button", "icon-button"] },
  { id: "inputs", label: "Inputs", items: ["input", "textarea", "otp", "label"] },
  { id: "selection", label: "Selection", items: ["checkbox", "radio", "radio-group", "switch", "select", "segmented", "slider", "range"] },
  { id: "feedback", label: "Feedback", items: ["alert", "badge", "progress", "skeleton", "spinner", "toaster"] },
  { id: "content", label: "Content", items: ["card", "chip", "accordion", "collapsible", "kbd", "text"] },
  { id: "navigation", label: "Navigation", items: ["breadcrumbs", "pagination", "tabs", "menu"] },
  { id: "overlays", label: "Overlays", items: ["dialog", "drawer", "popover", "tooltip"] },
  { id: "layout", label: "Layout", items: ["divider", "resizable"] },
] as const satisfies readonly { id: string; label: string; items: readonly ComponentTypeId[] }[];
export type ComponentGroupId = typeof COMPONENT_GROUPS[number]["id"];
export function componentCount(types: readonly ComponentTypeId[]) {
  return LIBRARY_ITEMS.filter(([id]) => types.includes(LIBRARY_ITEM_TYPES[id])).length;
}
