"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { GROUPS } from "@/lib/tools-content";

/** Sidebar navigation on wide screens, slide-over menu on narrow ones. */
export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const link = (href: string, label: string) => (
    <Link href={href} aria-current={pathname === href ? "page" : undefined}>
      {label}
    </Link>
  );

  return (
    <div className={`shell${open ? " open" : ""}`}>
      <header className="topbar">
        <button className="menu-btn" aria-expanded={open} aria-controls="sidebar" onClick={() => setOpen(!open)}>
          Menu
        </button>
        <Link href="/" className="brand">Tool Utils</Link>
      </header>

      <aside id="sidebar" className="sidebar">
        <Link href="/" className="brand">Tool Utils</Link>
        <nav aria-label="Tools">
          <ul className="nav-list">
            <li>{link("/", "Overview")}</li>
          </ul>
          {GROUPS.map((g) => (
            <div key={g.id}>
              <p className="nav-group">{g.title}</p>
              <ul className="nav-list" data-tour={`nav-${g.id}`}>
                {g.tools.map((t) => <li key={t.id}>{link(t.path, t.name)}</li>)}
              </ul>
            </div>
          ))}
        </nav>
        <p className="credit">
          Made by <a href="https://github.com/140053" target="_blank" rel="noopener noreferrer">k.b.r</a>
        </p>
      </aside>

      <div className="scrim" onClick={() => setOpen(false)} aria-hidden="true" />

      <main className="main">
        <div className="page">{children}</div>
      </main>
    </div>
  );
}
