"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { MenuItem, MenuSnapshot } from "@rms/qr-contracts";
import { useT } from "~/client/i18n";
import { ProductCard } from "./product-card";
import { toneAt } from "./palette";

/**
 * Products grouped by category, with the category column on the RIGHT:
 * tapping a category scrolls to it, scrolling the list highlights the
 * category being read (scroll-spy).
 */
export function MenuList({
  menu,
  query,
  inCart,
  allowVariations,
  currency,
  busyItem,
  onAdd,
  onCustomize,
  bottomPad,
}: {
  menu: MenuSnapshot;
  query: string;
  inCart: Map<string, number>;
  allowVariations: boolean;
  currency: string;
  busyItem: string | null;
  onAdd: (item: MenuItem) => void;
  onCustomize: (item: MenuItem) => void;
  bottomPad: number;
}) {
  const t = useT();
  const scroller = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const sections = useRef(new Map<string, HTMLElement>());
  // while a tapped-category jump is scrolling, the spy keeps quiet; the lock
  // lifts once scrolling has stopped (no fixed timeout: long jumps take longer)
  const jumping = useRef(false);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const cats = [...menu.categories].sort((a, b) => a.sortOrder - b.sortOrder);
    return cats
      .map((c, i) => ({
        category: c,
        tone: toneAt(i),
        items: menu.items
          .filter((it) => it.categoryId === c.id)
          .filter(
            (it) =>
              !q ||
              it.name.toLowerCase().includes(q) ||
              (it.description ?? "").toLowerCase().includes(q),
          )
          .sort((a, b) => a.sortOrder - b.sortOrder),
      }))
      .filter((g) => g.items.length > 0);
  }, [menu, query]);

  const [active, setActive] = useState<string | null>(null);
  const activeId = active && groups.some((g) => g.category.id === active) ? active : groups[0]?.category.id;

  // scroll-spy: the active category is the last section whose top has
  // passed the top of the list
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onScroll = () => {
      if (jumping.current) {
        if (settleTimer.current) clearTimeout(settleTimer.current);
        settleTimer.current = setTimeout(() => {
          jumping.current = false;
        }, 150);
        return;
      }
      const top = el.getBoundingClientRect().top + 8;
      let current = groups[0]?.category.id ?? null;
      for (const g of groups) {
        const s = sections.current.get(g.category.id);
        if (s && s.getBoundingClientRect().top <= top) current = g.category.id;
      }
      // at the very bottom, the last category wins even if its header can't reach the top
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 4) {
        current = groups[groups.length - 1]?.category.id ?? current;
      }
      setActive(current);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      if (settleTimer.current) clearTimeout(settleTimer.current);
    };
  }, [groups]);

  // keep the highlighted category visible in the rail
  useEffect(() => {
    if (!activeId) return;
    const btn = rail.current?.querySelector<HTMLElement>(`[data-cat="${activeId}"]`);
    btn?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [activeId]);

  const jump = (id: string) => {
    const el = scroller.current;
    const s = sections.current.get(id);
    if (!el || !s) return;
    setActive(id);
    jumping.current = true;
    if (settleTimer.current) clearTimeout(settleTimer.current);
    // already there (no scroll event will come): unlock anyway
    settleTimer.current = setTimeout(() => {
      jumping.current = false;
    }, 1000);
    el.scrollTo({ top: s.offsetTop - 4, behavior: "smooth" });
  };

  if (groups.length === 0) {
    return (
      <div className="flex flex-1 items-start justify-center px-6 pt-16 text-center text-[16px] text-ink-soft">
        {query ? t("menu.noResults", { q: query }) : t("menu.empty")}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1">
      <div
        ref={scroller}
        className="relative min-w-0 flex-1 overflow-y-auto overscroll-contain px-3.5"
        style={{ paddingBottom: bottomPad }}
      >
        {groups.map((g) => (
          <section
            key={g.category.id}
            ref={(node) => {
              if (node) sections.current.set(g.category.id, node);
              else sections.current.delete(g.category.id);
            }}
            aria-labelledby={`cat-${g.category.id}`}
            className="pb-5"
          >
            <h2
              id={`cat-${g.category.id}`}
              className="sticky top-0 z-10 -mx-3.5 flex items-center gap-2 bg-paper px-3.5 pb-2 pt-3 font-display text-[21px] font-bold tracking-[-0.01em]"
            >
              <span className={`h-3 w-3 rounded-[4px] ${g.tone.dot}`} aria-hidden />
              {g.category.name}
              <span className="tnum ml-auto font-sans text-[13px] font-semibold text-ink-soft">{g.items.length}</span>
            </h2>
            <div className="flex flex-col gap-2.5">
              {g.items.map((item) => (
                <ProductCard
                  key={item.id}
                  item={item}
                  inCart={inCart.get(item.id) ?? 0}
                  canCustomize={allowVariations && item.allowsVariations}
                  currency={currency}
                  busy={busyItem === item.id}
                  onAdd={() => onAdd(item)}
                  onCustomize={() => onCustomize(item)}
                />
              ))}
            </div>
          </section>
        ))}
      </div>

      <nav
        ref={rail}
        aria-label={t("menu.categories")}
        className="scrollbar-none w-[92px] shrink-0 overflow-y-auto overscroll-contain bg-paper-2 pt-1"
        style={{ paddingBottom: bottomPad }}
      >
        <ul className="flex flex-col">
          {groups.map((g) => {
            const on = g.category.id === activeId;
            return (
              <li key={g.category.id}>
                <button
                  type="button"
                  data-cat={g.category.id}
                  aria-current={on ? "true" : undefined}
                  onClick={() => jump(g.category.id)}
                  className={
                    "relative flex min-h-[64px] w-full flex-col items-center justify-center gap-1.5 px-2 py-2.5 text-center text-[13px] leading-tight transition-colors duration-200 " +
                    (on ? "rounded-l-[18px] bg-paper font-bold text-ink" : "font-medium text-ink-soft")
                  }
                >
                  <span
                    aria-hidden
                    className={
                      "rounded-full transition-all duration-300 ease-out " +
                      g.tone.dot +
                      (on ? " h-2 w-6" : " h-2 w-2 opacity-70")
                    }
                  />
                  <span className="break-words [hyphens:auto]">{g.category.name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
