"use client";

// "Ordina veloce" (A/B/C test, variants B and C): the tab bar's middle slot
// becomes a keypad that takes the waiter straight to a table's order screen.
import { useEffect, useState, type ComponentType } from "react";
import { useRouter } from "next/navigation";
import { Delete, X, Zap } from "lucide-react";
import { fetchTables } from "@/lib/api";
import { useT } from "@/lib/i18n/use-translation";
import { usePermission } from "@/stores/auth-store";
import { mRoutes } from "@/mobile/lib/routes";
import { quickTableSuggestions, resolveQuickTable } from "./resolve";

type QuickTable = { id: string; name: string };

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "/", "0", "back"];

function QuickOrderButton() {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-14 flex-1 items-center justify-center px-1 py-1.5"
      >
        <span className="flex h-full w-full max-w-24 flex-col items-center justify-center gap-0.5 rounded-xl bg-amber-400 text-center text-xs font-semibold leading-tight text-amber-950 transition-colors active:bg-amber-600 active:text-white">
          <Zap className="h-5 w-5" />
          <span>{t("uiab.quick.tab")}</span>
        </span>
      </button>
      {open && <QuickOrderSheet onClose={() => setOpen(false)} />}
    </>
  );
}

function QuickOrderSheet({ onClose }: { onClose: () => void }) {
  const t = useT();
  const router = useRouter();
  const canOrder = usePermission("take_orders");
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [tables, setTables] = useState<QuickTable[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  // fresh list on every open: cheap, and a table added mid-service is found
  useEffect(() => {
    let alive = true;
    fetchTables()
      .then((rows) => {
        if (alive) setTables(rows.map((r) => ({ id: r.id, name: r.name })));
      })
      .catch(() => {
        if (alive) setLoadFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const goTo = (tableId: string, subtable: string | null) => {
    onClose();
    router.push(
      canOrder ? mRoutes.order(tableId, subtable) : mRoutes.table(tableId),
    );
  };

  const press = (key: string) => {
    setError(null);
    setTyped((prev) =>
      key === "back" ? prev.slice(0, -1) : prev.length >= 12 ? prev : prev + key,
    );
  };

  const submit = () => {
    if (!tables || !typed.trim()) return;
    const hit = resolveQuickTable(typed, tables);
    if (!hit) {
      setError(t("uiab.quick.notFound", { name: typed.trim() }));
      return;
    }
    goTo(hit.tableId, hit.subtable);
  };

  const suggestions = tables ? quickTableSuggestions(typed, tables) : [];

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end bg-black/50"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("uiab.quick.title")}
        onClick={(e) => e.stopPropagation()}
        className="rounded-t-2xl bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t("uiab.quick.title")}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("uiab.quick.close")}
            className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <div
          aria-live="polite"
          className="mt-2 flex min-h-14 items-center justify-center rounded-xl border bg-background px-3 text-3xl font-semibold tabular-nums"
        >
          {typed || (
            <span className="text-xl font-normal text-muted-foreground">
              {t("uiab.quick.placeholder")}
            </span>
          )}
        </div>

        <div className="mt-2 flex min-h-11 flex-wrap items-center gap-2">
          {error ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          ) : loadFailed ? (
            <p className="text-sm text-destructive">{t("uiab.quick.loadError")}</p>
          ) : !tables ? (
            <p className="text-sm text-muted-foreground">{t("uiab.quick.loading")}</p>
          ) : (
            suggestions.map((tb) => (
              <button
                key={tb.id}
                type="button"
                onClick={() => goTo(tb.id, null)}
                className="min-h-11 rounded-full bg-secondary px-4 text-base font-semibold tabular-nums text-secondary-foreground"
              >
                {tb.name}
              </button>
            ))
          )}
        </div>

        <div className="mt-2 grid grid-cols-3 gap-2">
          {KEYS.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => press(key)}
              aria-label={key === "back" ? t("uiab.quick.backspace") : undefined}
              className="flex min-h-14 items-center justify-center rounded-xl bg-muted text-2xl font-semibold tabular-nums active:bg-accent"
            >
              {key === "back" ? <Delete className="h-6 w-6" /> : key}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={submit}
          disabled={!tables || !typed.trim()}
          className="mt-3 flex min-h-14 w-full items-center justify-center rounded-xl bg-primary text-lg font-semibold text-primary-foreground disabled:opacity-50"
        >
          {t("uiab.quick.go")}
        </button>
      </div>
    </div>
  );
}

export const QuickOrderTab: ComponentType | null = QuickOrderButton;
