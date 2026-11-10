"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { MenuItem } from "@rms/qr-contracts";
import { useT } from "~/client/i18n";
import { useSession } from "~/client/session";
import { errorKey } from "~/client/errors";
import { useNow } from "~/client/use-now";
import { LangSwitch } from "./lang-switch";
import { MenuList } from "./menu-list";
import { CartBar } from "./cart-bar";
import { CartSheet, cartTotals } from "./cart-sheet";
import { VariationSheet } from "./variation-sheet";
import { ConnectionBanners } from "./banners";
import { isSlow } from "./rounds-list";
import { useToast } from "./toast";
import { IconClock, IconClose, IconReceipt, IconSearch } from "./icons";

const CART_BAR_SPACE = 120;

export function MenuScreen() {
  const t = useT();
  const toast = useToast();
  const { qrToken, state, menu, online, addLine, tableLabel } = useSession();
  const [cartOpen, setCartOpen] = useState(false);
  const [editing, setEditing] = useState<MenuItem | null>(null);
  const [busyItem, setBusyItem] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);

  const cart = useMemo(() => state?.cart ?? [], [state]);
  const rounds = useMemo(() => state?.rounds ?? [], [state]);
  const currency = state?.settings.currency ?? "EUR";
  const allowVariations = !!state?.settings.allowVariations;
  const { count, total } = cartTotals(cart);
  const inCart = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of cart) m.set(l.menuItemId, (m.get(l.menuItemId) ?? 0) + l.quantity);
    return m;
  }, [cart]);

  // tell the guest when a round they are waiting on gets an answer
  const seen = useRef<Map<string, string> | null>(null);
  useEffect(() => {
    if (!state) return;
    const prev = seen.current;
    const next = new Map(state.rounds.map((r) => [r.roundId, r.status]));
    if (prev) {
      state.rounds.forEach((r, i) => {
        if (prev.get(r.roundId) !== "pending" || r.status === "pending") return;
        const n = i + 1;
        if (r.status === "accepted") toast(`${t("rounds.round", { n })}: ${t("rounds.accepted")}`, "success");
        else toast(`${t("rounds.round", { n })}: ${t("rounds.rejected")}`, "error");
        const out = r.lines.filter((l) => l.status === "rejected");
        if (r.status === "accepted" && out.length > 0) {
          toast(`${out.map((l) => l.name).join(", ")}: ${t("rounds.lineRejected").toLowerCase()}`, "error");
        }
      });
    }
    seen.current = next;
  }, [state, t, toast]);

  const pending = rounds.filter((r) => r.status === "pending");
  const now = useNow(1000, pending.length > 0);
  const slow = pending.some((r) => isSlow(r, now));

  const quickAdd = async (item: MenuItem) => {
    setBusyItem(item.id);
    const r = await addLine({
      menuItemId: item.id,
      quantity: 1,
      removedIngredientIds: [],
      addedIngredientIds: [],
      noteIds: [],
    });
    setBusyItem(null);
    if (!r.ok) toast(t(errorKey(r.code)), "error");
  };

  return (
    <div className="mx-auto flex h-[100dvh] max-w-[480px] flex-col">
      <header className="flex shrink-0 items-center gap-2 px-3.5 pb-2 pt-3">
        {searchOpen ? (
          <label className="relative flex-1">
            <span className="sr-only">{t("header.search")}</span>
            <IconSearch size={20} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-soft" />
            <input
              ref={searchInput}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("header.searchPlaceholder")}
              enterKeyHint="search"
              className="h-12 w-full rounded-2xl border-2 border-line bg-card pl-11 pr-3 text-[16px] outline-none placeholder:text-ink-soft/70 focus:border-tomato"
            />
          </label>
        ) : (
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-[26px] font-extrabold leading-none tracking-[-0.02em]">
              {t("header.table", { label: state?.session.tableLabel ?? tableLabel ?? "" })}
            </h1>
            {state && <p className="mt-1 truncate text-[13px] font-medium text-ink-soft">{state.me.label}</p>}
          </div>
        )}
        <button
          type="button"
          onClick={() => {
            if (searchOpen) {
              setQuery("");
              setSearchOpen(false);
            } else {
              setSearchOpen(true);
              setTimeout(() => searchInput.current?.focus(), 0);
            }
          }}
          aria-label={searchOpen ? t("header.clearSearch") : t("header.search")}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-card shadow-card active:scale-95"
        >
          {searchOpen ? <IconClose size={20} /> : <IconSearch size={20} />}
        </button>
        {!searchOpen && <LangSwitch />}
        <Link
          href={`/t/${qrToken}/conto`}
          aria-label={t("header.bill")}
          className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-ink text-paper shadow-card active:scale-95"
        >
          <IconReceipt size={21} />
        </Link>
      </header>

      <ConnectionBanners online={online} restaurantOnline={state?.restaurantOnline ?? true} />

      {menu ? (
        <MenuList
          menu={menu}
          query={query}
          inCart={inCart}
          allowVariations={allowVariations}
          currency={currency}
          busyItem={busyItem}
          onAdd={quickAdd}
          onCustomize={setEditing}
          bottomPad={CART_BAR_SPACE + (pending.length > 0 ? 56 : 0)}
        />
      ) : (
        <MenuSkeleton />
      )}

      <CartBar count={count} total={total} currency={currency} onOpen={() => setCartOpen(true)}>
        {pending.length > 0 && (
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            role="status"
            className={
              "flex min-h-[48px] items-center gap-2.5 rounded-2xl px-3.5 py-2 text-left text-[14px] font-semibold shadow-card " +
              (slow ? "bg-saffron text-ink" : "bg-saffron-soft text-saffron-ink")
            }
          >
            <IconClock size={19} className="shrink-0 animate-pulse" />
            {slow ? t("rounds.pendingSlow") : t("rounds.pending")}
          </button>
        )}
      </CartBar>

      <CartSheet open={cartOpen} onClose={() => setCartOpen(false)} cart={cart} rounds={rounds} currency={currency} />
      {menu && (
        <VariationSheet item={editing} menu={menu} currency={currency} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}

function MenuSkeleton() {
  return (
    <div className="flex min-h-0 flex-1" aria-busy="true">
      <div className="flex-1 space-y-2.5 px-3.5 pt-4">
        <div className="h-6 w-32 animate-pulse rounded-lg bg-line" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[104px] animate-pulse rounded-[22px] bg-card shadow-card" />
        ))}
      </div>
      <div className="w-[92px] bg-paper-2" />
    </div>
  );
}
