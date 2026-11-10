"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { it, type Dict } from "./it";
import { en } from "./en";

export type Lang = "it" | "en";
const dicts: Record<Lang, Dict> = { it, en };
const STORAGE_KEY = "tavola-lang";

/** Dotted paths of every string in the dictionary, e.g. "cart.send". */
type Paths<T> = {
  [K in keyof T & string]: T[K] extends string ? K : `${K}.${Paths<T[K]>}`;
}[keyof T & string];
export type TKey = Paths<Dict>;
export type TFn = (key: TKey, vars?: Record<string, string | number>) => string;

function lookup(dict: unknown, key: string): string | undefined {
  const v = key
    .split(".")
    .reduce<unknown>(
      (o, part) => (o && typeof o === "object" ? (o as Record<string, unknown>)[part] : undefined),
      dict,
    );
  return typeof v === "string" ? v : undefined;
}

interface LangCtx {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: TFn;
  /** BCP 47 locale for numbers and money */
  locale: string;
}

const Ctx = createContext<LangCtx | null>(null);

/** Italian by default; the guest's choice is kept on this phone. */
export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("it");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "it" || saved === "en") setLangState(saved);
    } catch {
      /* storage blocked: stay on Italian */
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      window.localStorage.setItem(STORAGE_KEY, l);
    } catch {
      /* ignore */
    }
  }, []);

  const t = useCallback<TFn>(
    (key, vars) => {
      const raw = lookup(dicts[lang], key) ?? lookup(it, key) ?? key;
      if (!vars) return raw;
      return raw.replace(/\{(\w+)\}/g, (_, n: string) => (n in vars ? String(vars[n]) : `{${n}}`));
    },
    [lang],
  );

  const value = useMemo(
    () => ({ lang, setLang, t, locale: lang === "it" ? "it-IT" : "en-GB" }),
    [lang, setLang, t],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLang(): LangCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useLang outside LangProvider");
  return v;
}

export function useT(): TFn {
  return useLang().t;
}
