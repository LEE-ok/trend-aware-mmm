"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { navigation, getPage } from "@/lib/navigation";
const paths: Record<string, string> = {
  home: "m3 10 9-7 9 7v10h-6v-6H9v6H3Z",
  sliders: "M4 7h16M4 17h16M8 4v6M16 14v6", spark: "m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z",
  layers: "m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5", chart: "M4 3v17h17M8 16v-5M13 16V7M18 16v-8",
  data: "M4 5h16v15H4V5Zm0 5h16M9 5v15M15 5v15", report: "M6 3h9l4 4v14H6V3Zm9 0v5h4M9 12h7M9 16h5", help: "M9 9a3 3 0 1 1 5 2c-1 1-2 1-2 3M12 17h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z",
};
export function NavIcon({ name }: { name: string }) { return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name] ?? paths.sliders} /></svg>; }
function Brand() { return <Link href="/" className="brand" aria-label="마케팅 예산 작업실 홈"><span className="brand-mark" aria-hidden="true"><NavIcon name="sliders" /></span><span>마케팅 예산 작업실</span></Link>; }
const groups = [
  { label: "예산 계획", links: ["/", "/simulator", "/scenarios", "/optimization"] },
  { label: "데이터와 성과", links: ["/data", "/campaigns", "/insights", "/reports"] },
  { label: "지원", links: ["/methodology"] },
];

function Links({ close }: { close?: () => void }) {
  const current = getPage(usePathname());
  return groups.map(group => <div className="nav-group" key={group.label}>
    <p className="nav-section">{group.label}</p>
    {group.links.map(href => {
      const item = navigation.find(page => page.href === href)!;
      return <Link key={href} href={href} onClick={close} aria-current={current?.href === href ? "page" : undefined} className="nav-link">
        <NavIcon name={item.icon} /><span>{item.label}</span>{item.english === "예시 분석" ? <small>예시</small> : null}
      </Link>;
    })}
  </div>);
}
export function DashboardNavigation({ login, onSignOut }: { login: string; onSignOut: () => void }) {
  const current = getPage(usePathname());
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  return <>
    <aside className="workspace-sidebar"><Brand /><nav aria-label="주 메뉴" className="desktop-nav"><Links /></nav><div className="sidebar-footer"><span className="workspace-avatar" aria-hidden="true">{login.slice(0, 1).toUpperCase()}</span><div className="min-w-0"><strong className="truncate" title={login}>{login}</strong><small>로컬 작업 공간</small></div></div></aside>
    <header className="workspace-header"><div className="header-location"><button ref={toggle} type="button" className="mobile-toggle" aria-label={open ? "메뉴 닫기" : "메뉴 열기"} aria-expanded={open} aria-controls="mobile-navigation" onClick={() => setOpen(!open)}><NavIcon name="sliders" /></button><span className="header-workspace">작업 공간 <span>/</span></span><strong>{current?.label ?? "마케팅 예산 작업실"}</strong></div><div className="header-meta"><span className="max-w-24 truncate" title={login}>{login}</span><button className="btn whitespace-nowrap" type="button" onClick={onSignOut}>로그아웃</button></div></header>
    <nav id="mobile-navigation" className="mobile-navigation" aria-label="모바일 주 메뉴" hidden={!open} onKeyDown={event => { if (event.key === "Escape") { setOpen(false); toggle.current?.focus(); } }}><Links close={() => setOpen(false)} /></nav>
  </>;
}
