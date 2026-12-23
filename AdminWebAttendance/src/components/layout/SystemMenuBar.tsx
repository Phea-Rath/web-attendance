"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils/time";
import { useI18n } from "@/providers/I18nProvider";

export interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export function isNavActive(pathname: string, href: string) {
  return pathname === href || (href !== "/dashboard" && pathname.startsWith(`${href}/`));
}

const tabClass =
  "flex h-full items-center gap-1 whitespace-nowrap border-b-[3px] border-t-[3px] border-t-transparent px-3 text-[13px] font-medium text-white transition-colors hover:bg-[var(--menu-bar-active)] cursor-pointer";

function CountBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="rounded-full bg-[#d9252a] px-1.5 text-[10px] font-bold leading-4 text-white tabular-nums">
      {count > 99 ? "99+" : count}
    </span>
  );
}

/**
 * Dropdown panel shown in the browser's top layer, like a native select's
 * options: no z-index on the page (snow, toasts, modals) can cover it.
 */
function MenuPanel({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const panel = ref.current;
    const anchor = panel?.parentElement;
    if (!panel || !anchor) return;
    // The top layer is positioned against the window, not the tab.
    const place = () => {
      const r = anchor.getBoundingClientRect();
      panel.style.left = `${r.left}px`;
      panel.style.top = `${r.bottom}px`;
    };
    place();
    panel.showPopover?.(); // older browsers show it as a plain fixed panel
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, { capture: true, passive: true });
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, { capture: true });
    };
  }, []);

  return (
    <div
      ref={ref}
      popover="manual"
      className="fixed inset-auto m-0 min-w-56 rounded-b-md border border-t-0 apple-hairline bg-[var(--bg-elevated)] py-2 shadow-lg"
    >
      {children}
    </div>
  );
}

/** Horizontal navigation of the "System" theme: one tab per section. */
export function SystemMenuBar({
  home,
  groups,
  pathname,
}: {
  home: NavItem;
  groups: NavGroup[];
  pathname: string;
}) {
  const { t } = useI18n();
  const navRef = useRef<HTMLElement>(null);
  // Remembering the path it was opened on closes the menu after navigation.
  const [open, setOpen] = useState<{ title: string; path: string } | null>(null);
  const openTitle = open?.path === pathname ? open.title : null;

  useEffect(() => {
    if (!openTitle) return;
    const onPointer = (e: PointerEvent) => {
      if (!navRef.current?.contains(e.target as Node)) setOpen(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      navRef.current?.querySelector<HTMLElement>('[aria-expanded="true"]')?.focus();
      setOpen(null);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [openTitle]);

  const homeActive = isNavActive(pathname, home.href);

  return (
    <nav ref={navRef} aria-label={t("mainMenu")} className="hidden h-full items-stretch lg:flex">
      <Link
        href={home.href}
        aria-current={homeActive ? "page" : undefined}
        className={cn(tabClass, homeActive ? "border-b-white" : "border-b-transparent")}
      >
        {home.label}
      </Link>
      {groups.map((group) => {
        const isOpen = openTitle === group.title;
        const active = group.items.some((i) => isNavActive(pathname, i.href));
        const pending = group.items.reduce((sum, i) => sum + (i.badge ?? 0), 0);
        return (
          <div key={group.title} className="relative h-full">
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpen(isOpen ? null : { title: group.title, path: pathname })}
              className={cn(
                tabClass,
                active ? "border-b-white" : "border-b-transparent",
                isOpen && "bg-[var(--menu-bar-active)]",
              )}
            >
              {group.title}
              <CountBadge count={pending} />
              <ChevronDown className="h-3.5 w-3.5 opacity-70" />
            </button>
            {isOpen && (
              <MenuPanel>
                {group.items.map((item) => {
                  const current = isNavActive(pathname, item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setOpen(null)}
                      aria-current={current ? "page" : undefined}
                      className={cn(
                        "flex items-center justify-between gap-4 px-4 py-2 text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]",
                        current && "bg-[var(--bg-subtle)] font-bold",
                      )}
                    >
                      {item.label}
                      <CountBadge count={item.badge ?? 0} />
                    </Link>
                  );
                })}
              </MenuPanel>
            )}
          </div>
        );
      })}
    </nav>
  );
}
