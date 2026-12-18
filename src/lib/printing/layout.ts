// Template + ticket → PrintDoc: the printed lines, already wrapped and padded,
// each with its character style. Pure and isomorphic — the server encodes the
// doc to ESC/POS (render.ts) and the settings editor draws the very same doc
// as a preview, so the two can't drift apart.

import type { PaperSize, RestaurantSettings } from "@/lib/database.types";
import { formatEuro, padRow, wrap } from "./escpos";
import type { Ticket, TicketLine, TicketMeta } from "./types";
import { PAPER_WIDTH_CHARS, PAPER_WIDTH_CHARS_FONT_B } from "./types";
import type {
  Align,
  BlockStyle,
  ContoVariant,
  ItemsBlock,
  PrintFont,
  PrintTemplate,
  RowBlock,
  TemplateBlock,
  TotalsBlock,
} from "./template";
import { VARIANT_BANNER } from "./template";

export interface LineStyle {
  align: Align;
  font: PrintFont;
  width: number;
  height: number;
  bold: boolean;
  underline: boolean;
  invert: boolean;
}

export interface DocLine {
  text: string;
  style: LineStyle;
  /** Block that produced the line (preview: click a line → select its block) */
  blockId: string | null;
  /** Columns available at this line's font/size */
  cols: number;
  /** Text didn't fit and was cut or overflows (preview warning) */
  overflow: boolean;
}

export interface PrintDoc {
  lines: DocLine[];
  feedLines: number;
  cut: boolean;
}

const NORMAL: LineStyle = {
  align: "left",
  font: "A",
  width: 1,
  height: 1,
  bold: false,
  underline: false,
  invert: false,
};

export function columnsFor(paper: PaperSize, font: PrintFont, width: number): number {
  const base = font === "B" ? PAPER_WIDTH_CHARS_FONT_B[paper] : PAPER_WIDTH_CHARS[paper];
  return Math.max(1, Math.floor(base / Math.max(1, width)));
}

function lineStyle(s: BlockStyle): LineStyle {
  const { align, font, width, height, bold, underline, invert } = s;
  return { align, font, width, height, bold, underline, invert };
}

// ---------------------------------------------------------------------------
// Placeholders
// ---------------------------------------------------------------------------

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  });
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
}

export function targetLabel(meta: TicketMeta): string {
  if (meta.tableName !== null) {
    return `Tavolo ${meta.tableName}${meta.subtable ? `/${meta.subtable}` : ""}`;
  }
  return `Asporto ${meta.customerName ?? ""}`.trim();
}

export function placeholderValues(
  ticket: Ticket,
  company: RestaurantSettings,
): Record<string, string> {
  const { meta } = ticket;
  const values: Record<string, string> = {
    azienda: company.business_name,
    indirizzo: company.address,
    piva: company.vat_number,
    telefono: company.phone,
    numero: String(meta.ticketNumber),
    data: formatDate(meta.openedAt),
    ora: formatTime(meta.openedAt),
    tavolo: targetLabel(meta),
    cliente: meta.customerName ?? "",
    ritiro: meta.pickupAt ? formatTime(meta.pickupAt) : "",
    coperti: meta.covers ? String(meta.covers) : "",
    operatore: meta.serverName ?? "",
    saluto: company.receipt_greeting,
    piede_legale: company.legal_footer,
  };
  if (ticket.kind === "CASSA") {
    values.variante = VARIANT_BANNER[ticket.variant].join("\n");
    values.subtotale = formatEuro(ticket.subtotal);
    values.iva = formatEuro(ticket.tax);
    values.aliquota = `${(ticket.taxRate * 100).toFixed(0)}%`;
    values.totale = formatEuro(ticket.total);
  } else {
    values.destinazione = (ticket.destination?.trim() || ticket.kind).toUpperCase();
    // Sum of the slip's own quantities (not the "others" summary)
    values.pezzi = String(ticket.lines.reduce((n, l) => n + l.quantity, 0));
  }
  return values;
}

const PLACEHOLDER_RE = /\{([a-z_]+)\}/g;

/**
 * Substitute placeholders. `[ … ]` groups whose placeholders are all empty are
 * dropped; a text whose placeholders are all empty resolves to "" (so
 * "P.IVA {piva}" vanishes when no P.IVA is set). Unknown placeholders — e.g.
 * a money one on a comanda — resolve to empty.
 */
export function fillPlaceholders(template: string, values: Record<string, string>): string {
  const fill = (s: string) => {
    let total = 0;
    let filled = 0;
    const text = s.replace(PLACEHOLDER_RE, (_, key: string) => {
      total += 1;
      const v = values[key] ?? "";
      if (v) filled += 1;
      return v;
    });
    return { text, total, filled };
  };
  const withGroups = template.replace(/\[([^\[\]]*)\]/g, (_, inner: string) => {
    const r = fill(inner);
    return r.total > 0 && r.filled === 0 ? "" : inner;
  });
  const r = fill(withGroups);
  return r.total > 0 && r.filled === 0 ? "" : r.text;
}

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

const QTY_W = 3;
const UNIT_W = 7;
const TOTAL_W = 8;

class DocBuilder {
  lines: DocLine[] = [];
  constructor(private paper: PaperSize) {}

  cols(style: LineStyle): number {
    return columnsFor(this.paper, style.font, style.width);
  }

  push(raw: string, style: LineStyle, blockId: string | null) {
    // the long dash isn't in the printers' code page and comes out as "?":
    // every ticket prints a plain "-" instead (user decision 2026-12-11)
    const text = raw.replace(/[—–]/g, "-");
    const cols = this.cols(style);
    this.lines.push({ text, style, blockId, cols, overflow: text.length > cols });
  }

  blank(count: number, blockId: string | null) {
    for (let i = 0; i < count; i++) this.push("", NORMAL, blockId);
  }

  /** Free text: kept verbatim when it fits, word-wrapped when it doesn't */
  paragraph(text: string, style: LineStyle, blockId: string | null) {
    const cols = this.cols(style);
    for (const raw of text.split("\n")) {
      const line = raw.trimEnd();
      if (line.length <= cols) this.push(line, style, blockId);
      else for (const w of wrap(line, cols)) this.push(w, style, blockId);
    }
  }
}

const serviceOf = (ticket: Ticket) => (ticket.meta.tableName !== null ? "table" : "takeaway");

/** The block as it prints on this ticket: its conditional style, if it applies */
function styled(block: TemplateBlock, ticket: Ticket): TemplateBlock {
  const c = block.conditionalStyle;
  // a block that prints for one service only has no condition (the editor hides it)
  if (!c || block.visibility.service || c.service !== serviceOf(ticket)) return block;
  return { ...block, style: { ...block.style, ...c.style } };
}

function isVisible(block: TemplateBlock, ticket: Ticket, variant: ContoVariant | null): boolean {
  if (block.hidden) return false;
  const { variants, service } = block.visibility;
  if (variants && variant && !variants.includes(variant)) return false;
  if (service && service !== serviceOf(ticket)) return false;
  return true;
}

function layoutRow(b: DocBuilder, block: RowBlock, values: Record<string, string>): boolean {
  const left = fillPlaceholders(block.left, values);
  const right = fillPlaceholders(block.right, values);
  if (!left.trim() && !right.trim()) return false;
  const style = lineStyle(block.style);
  if (!right) {
    b.paragraph(left, style, block.id);
    return true;
  }
  // right part sits on the last line of the left part, pushed to the edge
  const cols = b.cols(style);
  const leftLines = left.split("\n");
  const last = leftLines.pop() ?? "";
  for (const l of leftLines) b.paragraph(l, style, block.id);
  b.push(padRow(last, right, cols), { ...style, align: "left" }, block.id);
  return true;
}

function layoutItems(
  b: DocBuilder,
  block: ItemsBlock,
  lines: Array<Pick<TicketLine, "quantity" | "name" | "modifiers"> & Partial<TicketLine>>,
  money: boolean,
  /** printed before the quantity ("> " on the rest-of-the-round lines) */
  prefix = "",
) {
  const style = { ...lineStyle(block.style), align: "left" as const };
  const cols = b.cols(style);
  const prices = money && block.showPrices;
  const nameW = Math.max(4, prices ? cols - QTY_W - 1 - UNIT_W - 1 - TOTAL_W : cols - QTY_W);

  if (prices && block.columnHeader) {
    b.push(
      padRow(
        `QT ${"DESCRIZIONE".padEnd(nameW)}`,
        `${"PREZZO".padStart(UNIT_W)} ${"TOTALE".padStart(TOTAL_W)}`,
        cols,
      ),
      { ...style, bold: true },
      block.id,
    );
  }

  const modStyle = { ...style, bold: block.modifierBold };
  const up = (t: string) => (block.uppercase ? t.toUpperCase() : t);
  const modText = (raw: string) => {
    const mod = block.modifierUppercase ? raw.toUpperCase() : raw;
    return block.modifierAsterisks ? `* ${mod} *` : mod;
  };
  // Compact rows (user request 2026-12-18): "3x BASE salsiccia, friarielli"
  // under a section title printed once. No column: the ingredients follow
  // the head and wrap with a short indent (user correction: an aligned
  // column squeezed them to the right and was harder to read).
  // "3  BASE": no "x" after the quantity, its place left blank (user request
  // 2026-12-18). wrap() collapses spaces, so the gap travels as GAP and is
  // turned back into spaces once the row is cut.
  const GAP = "\u0001";
  const head = (l: (typeof lines)[number]) => `${l.quantity}${GAP}${GAP}${up(l.name)}`;
  const unGap = (t: string) => t.split(GAP).join(" ");
  // Comande (user request 2026-12-18): one blank line between products, never
  // after the last one; the conto and the "others" summary keep gapLines.
  const spaced = !money && !prefix;
  let section: string | undefined;
  let firstProduct = true;
  for (const line of lines) {
    if (spaced && !firstProduct) b.blank(Math.max(1, block.gapLines), block.id);
    firstProduct = false;
    if (line.section !== section && line.section) b.push(line.section, { ...style, bold: true }, block.id);
    section = line.section;
    if (line.section) {
      const indent = " ".repeat(Math.min(block.modifierIndent, cols - 1));
      const ingredients = up((line.ingredients ?? []).join(", "));
      const text = ingredients ? `${head(line)} ${ingredients}` : head(line);
      // first row at full width, the rest under the short indent
      const [first, ...restWords] = wrap(text, cols);
      b.push(unGap(first), style, block.id);
      const rest = restWords.join(" ");
      if (rest) for (const l of wrap(rest, cols - indent.length)) b.push(`${indent}${unGap(l)}`, style, block.id);
      for (const raw of line.modifiers) {
        for (const modLine of wrap(modText(raw), cols - indent.length)) b.push(`${indent}${modLine}`, modStyle, block.id);
      }
      continue;
    }
    const qty = String(line.quantity).padStart(2).slice(0, 2);
    const name = block.uppercase ? line.name.toUpperCase() : line.name;
    const nameLines = wrap(name, nameW);
    if (prices) {
      b.push(
        `${qty} ${nameLines[0].padEnd(nameW)} ` +
          `${formatEuro(line.unitPrice ?? 0).padStart(UNIT_W)} ${formatEuro(line.lineTotal ?? 0).padStart(TOTAL_W)}`,
        style,
        block.id,
      );
    } else {
      b.push(`${prefix}${prefix ? qty.trimStart() : qty} ${nameLines[0]}`, style, block.id);
    }
    for (const cont of nameLines.slice(1)) b.push(`   ${cont}`, style, block.id);

    const indent = " ".repeat(Math.min(block.modifierIndent, cols - 1));
    for (const raw of line.ingredients ?? []) {
      const ing = block.uppercase ? raw.toUpperCase() : raw;
      for (const ingLine of wrap(ing, cols - indent.length)) {
        b.push(`${indent}${ingLine}`, style, block.id);
      }
    }
    for (const raw of line.modifiers) {
      let mod = block.modifierUppercase ? raw.toUpperCase() : raw;
      if (block.modifierAsterisks) mod = `* ${mod} *`;
      for (const modLine of wrap(mod, cols - indent.length)) {
        b.push(`${indent}${modLine}`, modStyle, block.id);
      }
    }
    if (!spaced) b.blank(block.gapLines, block.id);
  }
}

/** Food slips: the rest of the round's food under a divider, at normal size
 * (half the 2x dish lines), dish names only. */
function layoutOthers(
  b: DocBuilder,
  block: ItemsBlock,
  others: NonNullable<Extract<Ticket, { kind: "CUCINA" | "BAR" }>["others"]>,
) {
  const small: LineStyle = { ...NORMAL, align: "left" };
  const smallBlock: ItemsBlock = {
    ...block,
    style: { ...block.style, width: 1, height: 1, bold: false, invert: false },
    modifierBold: false,
    gapLines: 0,
  };
  b.push("-".repeat(b.cols(small)), small, block.id);
  // dish names only, no station headings (user request 2026-12-11)
  layoutItems(b, smallBlock, others.flatMap((o) => o.lines), false, "> ");
}

function layoutTotals(
  b: DocBuilder,
  block: TotalsBlock,
  ticket: Extract<Ticket, { kind: "CASSA" }>,
): boolean {
  const style = { ...lineStyle(block.style), align: "left" as const };
  const cols = b.cols(style);
  let printed = false;
  if (block.showSubtotal) {
    b.push(padRow("IMPONIBILE", formatEuro(ticket.subtotal), cols), { ...style, bold: true }, block.id);
    printed = true;
  }
  if (block.showTax) {
    b.push(
      padRow(
        `IVA ALIQUOTA ${(ticket.taxRate * 100).toFixed(0)}% - IMPOSTA`,
        formatEuro(ticket.tax),
        cols,
      ),
      style,
      block.id,
    );
    printed = true;
  }
  if (block.showTotal) {
    const totalStyle = {
      ...style,
      width: block.totalWidth,
      height: block.totalHeight,
      bold: block.totalBold,
    };
    b.push(padRow("TOTALE", formatEuro(ticket.total), b.cols(totalStyle)), totalStyle, block.id);
    printed = true;
  }
  return printed;
}

/**
 * Lay the ticket out on `paper` following the template. Blocks whose
 * visibility excludes this ticket, or that resolve to nothing, print nothing
 * (including their spacing).
 */
export function layoutTicket(
  template: PrintTemplate,
  ticket: Ticket,
  company: RestaurantSettings,
  paper: PaperSize,
): PrintDoc {
  const b = new DocBuilder(paper);
  const values = placeholderValues(ticket, company);
  const variant = ticket.kind === "CASSA" ? ticket.variant : null;
  const money = ticket.kind === "CASSA" && template.kind === "CONTO";

  if (ticket.kind !== "CASSA" && ticket.banner?.length) {
    const [title, ...rest] = ticket.banner;
    const big: LineStyle = { ...NORMAL, align: "center", width: 2, height: 2, bold: true, invert: true };
    const sub: LineStyle = { ...NORMAL, align: "center", height: 2, bold: true };
    b.paragraph(title, big, null);
    for (const line of rest) b.paragraph(line, sub, null);
    b.blank(1, null);
  }

  for (const source of template.blocks) {
    if (!isVisible(source, ticket, variant)) continue;
    const block = styled(source, ticket);
    const start = b.lines.length;
    b.blank(block.style.spaceBefore, block.id);
    const bodyStart = b.lines.length;
    let printed = true;

    switch (block.type) {
      case "text":
        if (block.text.trim()) b.paragraph(block.text, lineStyle(block.style), block.id);
        else printed = false;
        break;
      case "row":
        printed = layoutRow(b, block, values);
        break;
      case "separator": {
        const style = lineStyle(block.style);
        b.push((block.char || " ").repeat(b.cols(style)), style, block.id);
        break;
      }
      case "space":
        b.blank(block.lines, block.id);
        break;
      case "items":
        layoutItems(b, block, ticket.lines, money);
        if (ticket.kind !== "CASSA" && ticket.others?.length) layoutOthers(b, block, ticket.others);
        break;
      case "totals":
        printed = ticket.kind === "CASSA" && layoutTotals(b, block, ticket);
        break;
    }

    if (!printed || (b.lines.length === bodyStart && block.type !== "space")) {
      b.lines.length = start; // nothing printed: drop the spacing too
      continue;
    }
    b.blank(block.style.spaceAfter, block.id);
  }

  return { lines: b.lines, feedLines: template.feedLines, cut: template.cut };
}
