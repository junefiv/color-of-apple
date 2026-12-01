// Anyone can read a public page, so reading one does not make it yours. A site made from a page read
// by address can be edited and previewed freely in this browser, but it is exported (and later
// deployed) only after its owner shows they can edit the original: they put a short code into it,
// the server reads the original again and finds the code. Only someone who can edit the page can do
// that. A Notion page read with an integration token counts as checked: connecting an integration
// takes access to the workspace. Pasted text and uploaded files have no address to check.
export type OwnerProof = { code: string; verifiedAt?: number; via?: "code" | "token" };

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
export function newOwnerCode(random: (n: number) => Uint8Array = n => crypto.getRandomValues(new Uint8Array(n))): string {
  return `coa-${[...random(8)].map(b => ALPHABET[b % ALPHABET.length]).join("")}`;
}
export const OWNER_CODE = /^coa-[a-z0-9]{8}$/;

export type OwnedKind = "notion" | "github" | "url";
// A source read from an outside address needs the check; one the person typed or uploaded does not.
export function needsOwnership(source: { kind: string; url?: string } | undefined): boolean {
  return !!source?.url && (source.kind === "notion" || source.kind === "github" || source.kind === "url");
}
export const ownershipDone = (source: { kind: string; url?: string; owner?: OwnerProof } | undefined) => !needsOwnership(source) || !!source?.owner?.verifiedAt;

// Where the code goes, in the words of each place.
export function ownershipSteps(kind: string, url: string): string[] {
  let host = "";
  try { host = new URL(url).hostname.replace(/^www\./, ""); } catch { host = ""; }
  if (kind === "github" || host === "github.com" || host === "gitlab.com") return ["README.md 아무 곳에 아래 코드를 넣고 커밋해요. 화면에 안 보이게 하려면 <!-- 코드 --> 처럼 주석으로 넣어도 돼요.", "또는 저장소 맨 위에 coa-verify.txt 파일을 만들어 코드만 적어도 돼요."];
  if (kind === "notion" || /notion\.(so|site)$/.test(host)) return ["사이트로 만든 노션 첫 페이지에 아래 코드를 한 줄로 적어요 (확인 뒤 지워도 돼요).", "웹에 게시된 상태여야 우리가 다시 읽을 수 있어요."];
  if (host === "velog.io") return ["벨로그 설정 → 한 줄 소개에 아래 코드를 넣어요 (확인 뒤 지워도 돼요)."];
  if (host === "dev.to") return ["dev.to 설정 → Profile → Bio에 아래 코드를 넣어요 (확인 뒤 지워도 돼요)."];
  return ["사이트 첫 페이지의 <head>에 <meta name=\"coa-verify\" content=\"코드\"> 를 넣거나 본문 아무 곳에 코드를 적어요.", "또는 사이트 맨 위 주소에 /coa-verify.txt 파일을 올려 코드만 적어도 돼요."];
}

export const containsCode = (text: string, code: string) => OWNER_CODE.test(code) && text.includes(code);
