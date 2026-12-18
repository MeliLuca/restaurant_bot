"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Link2, Search, X } from "lucide-react";
import { fetchOpenDineInOrders } from "@/lib/api";
import { formatMoney } from "@/lib/constants";
import type { Order, RestaurantTable, TableLink } from "@/lib/database.types";
import {
  findMember,
  linkPartners,
  linkTables,
  targetLabel,
  unlinkTable,
  type LinkTarget,
} from "@/lib/floor/links";
import { useT } from "@/lib/i18n/use-translation";
import { cn } from "@/lib/utils";
import { useKeyboardInset } from "@/mobile/hooks/use-keyboard-inset";

/**
 * Tavoli collegati on the phone: the cassa's link dialog rebuilt as a
 * full-height sheet (phone UI may not import desktop components). Same rules,
 * same RPCs from @/lib/floor/links: tap a table or split to link it (one
 * already in another group merges that group in), tap a linked one again or
 * its ✕ to unlink.
 */
export function LinkTablesSheet({
  target,
  label,
  tables,
  links,
  onClose,
  onChanged,
}: {
  target: LinkTarget;
  label: string;
  tables: RestaurantTable[];
  links: TableLink[];
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const t = useT();
  const [openOrders, setOpenOrders] = useState<Order[]>([]);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  /** Tapped table waiting for the "link them?" answer */
  const [pending, setPending] = useState<{
    other: LinkTarget;
    label: string;
    merges: boolean;
  } | null>(null);
  const keyboardInset = useKeyboardInset();

  useEffect(() => {
    fetchOpenDineInOrders()
      .then(setOpenOrders)
      .catch(() => {
        // splits are a convenience; whole tables can still be linked
      });
  }, []);

  const names = useMemo(
    () => new Map(tables.map((tb) => [tb.id, tb.name])),
    [tables],
  );
  const own = findMember(links, target);
  const partners = linkPartners(links, target);
  // a split of a table linked as a whole belongs to that whole-table member
  const source: LinkTarget = own
    ? { tableId: own.table_id, subtable: own.subtable }
    : target;
  const sourceLabel = own
    ? targetLabel(names.get(own.table_id) ?? label, own.subtable)
    : label;

  const billOf = (m: TableLink) => {
    const bills = openOrders.filter(
      (o) =>
        o.table_id === m.table_id &&
        (m.subtable === null || o.subtable === m.subtable),
    );
    return bills.length > 0
      ? formatMoney(bills.reduce((sum, o) => sum + o.total, 0))
      : t("links.noOpenBill");
  };

  const q = query.trim().toLowerCase();
  const candidates = tables
    .filter((tb) => q === "" || tb.name.toLowerCase().includes(q))
    .flatMap((tb) => [
      { target: { tableId: tb.id, subtable: null }, text: tb.name },
      ...Array.from(
        new Set(
          openOrders
            .filter((o) => o.table_id === tb.id && o.subtable !== null)
            .map((o) => o.subtable as string),
        ),
      ).map((s) => ({
        target: { tableId: tb.id, subtable: s },
        text: targetLabel(tb.name, s),
      })),
    ]);

  const memberOf = (x: LinkTarget) =>
    links.find(
      (l) => l.table_id === x.tableId && (l.subtable ?? null) === x.subtable,
    );

  async function run(action: () => Promise<void>, message: string) {
    setBusy(true);
    try {
      await action();
      await onChanged();
      toast.success(message);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("links.failed"));
    } finally {
      setBusy(false);
    }
  }

  function toggle(other: LinkTarget, otherLabel: string) {
    const member = memberOf(other);
    if (own && member && member.group_id === own.group_id) {
      void run(() => unlinkTable(other), t("links.unlinked", { name: otherLabel }));
    } else {
      // close the keyboard so the question is in view
      (document.activeElement as HTMLElement | null)?.blur();
      setPending({ other, label: otherLabel, merges: !!member });
    }
  }

  function confirmLink() {
    if (!pending) return;
    const { other, label: otherLabel } = pending;
    setPending(null);
    void run(
      () => linkTables(source, other),
      t("links.linked", { a: sourceLabel, b: otherLabel }),
    );
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex flex-col bg-background pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pt-[env(safe-area-inset-top)]"
      style={keyboardInset ? { paddingBottom: keyboardInset } : undefined}
    >
      <header className="flex min-h-14 shrink-0 items-center gap-2 border-b bg-card px-2">
        <button
          type="button"
          aria-label={t("common.close")}
          onClick={onClose}
          className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground"
        >
          <X className="h-6 w-6" />
        </button>
        <h2 className="flex min-w-0 flex-1 items-center gap-2 truncate text-lg font-semibold">
          <Link2 className="h-5 w-5 shrink-0" />
          {t("links.dialogTitle", { name: sourceLabel })}
        </h2>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <p className="mb-3 text-sm text-muted-foreground">{t("links.dialogDesc")}</p>

        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t("links.current")}
        </h3>
        {partners.length === 0 ? (
          <p className="mb-4 text-sm text-muted-foreground">{t("links.none")}</p>
        ) : (
          <ul className="mb-2 flex flex-col gap-2">
            {partners.map((m) => {
              const name = targetLabel(names.get(m.table_id) ?? "?", m.subtable);
              return (
                <li
                  key={m.id}
                  className="flex min-h-12 items-center gap-2 rounded-xl border pl-4"
                >
                  <span className="font-medium">{name}</span>
                  <span className="ml-auto text-sm tabular-nums text-muted-foreground">
                    {billOf(m)}
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={t("links.unlinkAria", { name })}
                    onClick={() =>
                      void run(
                        () => unlinkTable({ tableId: m.table_id, subtable: m.subtable }),
                        t("links.unlinked", { name }),
                      )
                    }
                    className="flex h-12 w-12 items-center justify-center text-muted-foreground disabled:opacity-50"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {own && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void run(() => unlinkTable(source), t("links.unlinked", { name: sourceLabel }))
            }
            className="mb-4 min-h-11 rounded-xl border px-4 text-sm font-medium disabled:opacity-50"
          >
            {t("links.unlinkSelf")}
          </button>
        )}

        <h3 className="mb-2 mt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t("links.addTitle")}
        </h3>
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("links.search")}
            aria-label={t("links.search")}
            autoComplete="off"
            className="h-12 w-full rounded-xl border bg-card pl-9 pr-3 text-base outline-none focus:border-primary"
          />
        </div>
        {candidates.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            {t("links.noResults")}
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {candidates.map(({ target: other, text }) => {
              const isSelf =
                other.tableId === source.tableId && other.subtable === source.subtable;
              const member = memberOf(other);
              const inGroup = !!own && !!member && member.group_id === own.group_id;
              const elsewhere = !!member && !inGroup;
              return (
                <button
                  key={`${other.tableId}:${other.subtable ?? ""}`}
                  type="button"
                  disabled={busy || isSelf}
                  aria-pressed={inGroup}
                  onClick={() => toggle(other, text)}
                  className={cn(
                    "flex min-h-12 min-w-12 items-center justify-center gap-1 rounded-xl border px-4 text-base font-medium transition-colors disabled:opacity-40",
                    inGroup
                      ? "border-primary bg-primary text-primary-foreground"
                      : "text-foreground active:bg-accent",
                  )}
                >
                  {(inGroup || elsewhere) && <Link2 className="h-4 w-4" />}
                  {text}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {pending && (
        <div
          className="absolute inset-0 flex flex-col justify-end bg-black/50"
          onClick={() => setPending(null)}
        >
          <div
            role="alertdialog"
            aria-labelledby="link-confirm-title"
            className="rounded-t-2xl bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <p id="link-confirm-title" className="text-lg font-semibold">
              {t("links.confirmTitle", { a: sourceLabel, b: pending.label })}
            </p>
            {pending.merges && (
              <p className="mt-1 text-sm text-muted-foreground">
                {t("links.confirmMerge", { b: pending.label })}
              </p>
            )}
            <div className="mt-4 flex gap-3">
              <button
                type="button"
                onClick={() => setPending(null)}
                className="min-h-12 flex-1 rounded-xl border text-base font-medium"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                onClick={confirmLink}
                className="min-h-12 flex-1 rounded-xl bg-primary text-base font-semibold text-primary-foreground"
              >
                {t("links.link")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
