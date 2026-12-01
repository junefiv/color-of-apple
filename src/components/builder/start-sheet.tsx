"use client";

import { useEffect, useState } from "react";
import { BookOpenText, Dices, SquarePlus, X } from "lucide-react";
import { recipesFor, type RecipePlatform } from "@/lib/page-recipes";

// Shown over the stage when a page is new (and from the toolbar afterwards): three ways to start,
// so nobody has to face an empty page and the whole component list first.
export function StartSheet({ platform, replacing, brand, onSurprise, onRecipe, onDocs, onClose }: {
  platform: RecipePlatform; replacing: boolean; brand: string; onSurprise: (brand: string) => void; onRecipe: (key: string, brand: string) => void; onDocs?: () => void; onClose: () => void;
}) {
  // Optional: the name goes onto the header and footer of whatever gets filled in.
  const [name, setName] = useState(brand);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return <div className="lb-start-sheet" role="dialog" aria-label="시작 방법 고르기" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="lb-start-card">
      <div className="lb-start-head">
        <h2>{platform === "app" ? "앱 화면, 어떻게 시작할까요?" : "페이지, 어떻게 시작할까요?"}</h2>
        <p>{replacing ? "지금 구역들을 새 구성으로 바꿔요. 마음에 안 들면 실행 취소로 되돌릴 수 있어요." : platform === "web" ? "한 페이지짜리 소개 페이지를 만들어요. 고른 색이 그대로 입혀지고, 채운 뒤에 얼마든지 고칠 수 있어요." : "고른 색이 그대로 입혀져요. 채운 뒤에 얼마든지 고칠 수 있어요."}</p>
        <button type="button" aria-label="닫기" onClick={onClose}><X size={15} /></button>
      </div>
      <label className="lb-start-name"><span>가게 · 브랜드 · 서비스 이름 <small>(선택)</small></span>
        <input type="text" value={name} maxLength={40} placeholder="예: 모퉁이 꽃집" onChange={e => setName(e.target.value)} />
        <small>적어 두면 상단 메뉴와 하단 정보에 넣어 드려요.</small></label>
      <button type="button" className="lb-start-surprise" onClick={() => onSurprise(name)}>
        <Dices size={22} aria-hidden />
        <span><b>자동 완성</b><small>구역 구성과 스타일을 자연스럽게 채우고, 메뉴도 들어간 구역에 맞춰 만들어요. ‘다른 안 보기’를 누를 때마다 달라져요.</small></span>
      </button>
      {onDocs && <button type="button" className="lb-start-surprise lb-start-docs" onClick={onDocs}>
        <BookOpenText size={22} aria-hidden />
        <span><b>문서로 사이트 만들기</b><small>노션 링크, 마크다운 · 옵시디언 파일을 넣으면 첫 페이지와 하위 페이지, 메뉴까지 문서 구조대로 만들어요. 문서를 고치면 동기화로 바로 반영돼요.</small></span>
      </button>}
      <h3>용도에 맞는 구성 고르기<small>누를 때마다 구역 구성과 순서, 스타일, 문구가 달라져요.</small></h3>
      {/* A purpose is one press; its place-type choices are a second, optional way in that brings copy written for that kind of place. */}
      <div className="lb-start-recipes">{recipesFor(platform).map(recipe => <div key={recipe.key} className="lb-start-recipe">
        <button type="button" className="lb-start-recipe-main" onClick={() => onRecipe(recipe.key, name)}><b>{recipe.name}</b><small>{recipe.note}</small></button>
        {recipe.tones && <div className="lb-start-tones" role="group" aria-label={`${recipe.name} · 어떤 곳인가요?`}><small>어떤 곳인가요?</small>
          {recipe.tones.map(tone => <button key={tone.recipe} type="button" onClick={() => onRecipe(tone.recipe, name)}>{tone.label}</button>)}</div>}
      </div>)}</div>
      <button type="button" className="lb-start-blank" onClick={onClose}><SquarePlus size={15} aria-hidden />{replacing ? "그대로 두고 닫기" : "빈 페이지에서 구역을 하나씩 쌓기"}</button>
    </div>
  </div>;
}
