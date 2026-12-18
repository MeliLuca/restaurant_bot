import { describe, expect, it } from "vitest";
import type { RestaurantSettings } from "@/lib/database.types";
import { layoutTicket } from "./layout";
import { sampleTicket, type SampleService } from "./sample";
import { normalizeBlock, standardTemplate, type TemplateBlock } from "./template";

const company = {
  business_name: "X",
  address: "",
  vat_number: "",
  phone: "",
  receipt_greeting: "",
  legal_footer: "",
} as RestaurantSettings;

const row = (conditionalStyle?: unknown) =>
  normalizeBlock(
    { id: "t", type: "row", left: "{tavolo}", style: { align: "center" }, conditionalStyle },
    "COMANDA",
  ) as TemplateBlock;

const print = (block: TemplateBlock, service: SampleService) =>
  layoutTicket(
    { ...standardTemplate("COMANDA"), blocks: [block] },
    sampleTicket({ kind: "CUCINA", company, service }),
    company,
    "80mm",
  ).lines[0];

describe("conditional block style", () => {
  const block = row({ service: "takeaway", style: { invert: true, width: 2 } });

  it("applies on the matching service, keeping alignment", () => {
    const line = print(block, "takeaway");
    expect(line.style).toMatchObject({ invert: true, width: 2, align: "center" });
    expect(line.cols).toBe(24);
  });

  it("leaves the other service on the block style", () => {
    const line = print(block, "table");
    expect(line.style).toMatchObject({ invert: false, width: 1 });
    expect(line.cols).toBe(48);
  });

  it("is ignored on a block limited to one service", () => {
    const only = { ...block, visibility: { service: "takeaway" as const } };
    expect(print(only, "takeaway").style).toMatchObject({ invert: false, width: 1 });
  });

  it("drops invalid or absent conditions", () => {
    expect(row().conditionalStyle).toBeUndefined();
    expect(row({ service: "bar", style: { invert: true } }).conditionalStyle).toBeUndefined();
  });

  it("survives a normalise round-trip", () => {
    const again = normalizeBlock(JSON.parse(JSON.stringify(block)), "COMANDA");
    expect(again?.conditionalStyle).toEqual(block.conditionalStyle);
  });
});
