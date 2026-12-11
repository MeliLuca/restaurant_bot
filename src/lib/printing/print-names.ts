// How a dish's name reads on paper (user request 2026-12-10, live pilot).
// The menu keeps its own names (POS, conto online, analytics); only slips and
// receipts use these shorter ones. Pure — sizes are worked out by the caller.

export type DrinkSize = "piccola" | "media";

const norm = (s: string) => s.trim().toLowerCase();

/** "FORST" stays shouting: an all-caps name gets an all-caps suffix */
function suffix(base: string, word: string): string {
  const w = /[a-zà-ÿ]/.test(base) ? word[0].toUpperCase() + word.slice(1) : word.toUpperCase();
  return `${base} ${w}`;
}

const dropDash = (s: string) => s.replace(/\s*[—–]\s*/g, " ").replace(/\s+/g, " ").trim();
const noSalsaRosa = (s: string) => s.replace(/\s*\+\s*salsa rosa\b/gi, "");

// "Krombacher — cl 0,20", "FORST 0,40" → the beer's own name
const BEER_SIZE = /\s*(?:[—–-]\s*)?(?:cl\s*)?\d+(?:[,.]\d+)?\s*$/i;
export function beerBaseName(name: string): string | null {
  if (!BEER_SIZE.test(name)) return null;
  return name.replace(BEER_SIZE, "").trim() || null;
}

/** Draft beers that come in exactly two sizes: the higher codice is the
 * "media", the other the "piccola". Keyed by menu item name. */
export function beerSizes(items: { name: string; codice: string | null }[]): Map<string, DrinkSize> {
  const groups = new Map<string, { name: string; code: number }[]>();
  for (const it of items) {
    const base = beerBaseName(it.name);
    const code = Number.parseInt(it.codice ?? "", 10);
    if (!base || Number.isNaN(code)) continue;
    const key = norm(base);
    groups.set(key, [...(groups.get(key) ?? []), { name: it.name, code }]);
  }
  const sizes = new Map<string, DrinkSize>();
  for (const g of Array.from(groups.values())) {
    if (g.length !== 2 || g[0].code === g[1].code) continue;
    const [small, big] = g[0].code < g[1].code ? g : [g[1], g[0]];
    sizes.set(small.name, "piccola");
    sizes.set(big.name, "media");
  }
  return sizes;
}

export const DRAFT_BEER_CATEGORY = "birre alla spina";

/** The printed name of a menu dish, or the name unchanged */
export function printName(name: string, category: string | null | undefined, size?: DrinkSize | null): string {
  switch (norm(category ?? "")) {
    // "Saporita + salsa rosa — normale" → "Saporita"; "— maxi" → "Saporita Maxi"
    case "piadine":
      return dropDash(
        noSalsaRosa(name)
          .replace(/\s*[—–-]\s*normale\s*$/i, "")
          .replace(/\s*[—–-]\s*maxi\s*$/i, " Maxi"),
      );
    // "Club Sandwich — normale" → "Club Sandwich"; "— maxi" → "Club Sandwich Maxi"
    // (user request 2026-12-11: no "normale", no dash on the Cucina slip)
    case "club sandwich":
      return dropDash(
        name.replace(/\s*[—–-]\s*normale\s*$/i, "").replace(/\s*[—–-]\s*maxi\s*$/i, " Maxi"),
      );
    // "Farcito + salsa rosa" → "Toast Farcito"
    case "toast": {
      const n = noSalsaRosa(name).trim();
      return /^toast\b/i.test(n) ? n : `Toast ${n}`;
    }
    // "Obama + patate fritte e salsa rosa" → "Obama" (the fries are part of the dish)
    case "piatti unici":
      return name.replace(/\s*\+\s*patate\b.*$/i, "").trim();
    // "03 COCA COLA" → "COCA COLA PICCOLA", "05 …" → "… MEDIA"
    case "bibite": {
      const m = name.match(/^\s*(03|05)\s+(.+)$/);
      return m ? suffix(m[2].trim(), m[1] === "03" ? "piccola" : "media") : name;
    }
    // "Leffe Rouge — cl 0,25" → "Leffe Rossa Piccola"
    case DRAFT_BEER_CATEGORY: {
      const rossa = name.replace(/\brouge\b/gi, "Rossa");
      const base = size ? beerBaseName(rossa) : null;
      return base ? suffix(base, size!) : rossa;
    }
    default:
      return name;
  }
}
