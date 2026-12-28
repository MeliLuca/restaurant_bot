import type { Permission } from "@/lib/auth/permissions";
import type { TranslationKey } from "@/lib/i18n/dictionaries";

/**
 * Which permission opens which page of Impostazioni. The one list behind both
 * the chips and the "not available for your role" block, so the two can never
 * disagree.
 */

export type SectionId =
  | "general"
  | "staff"
  | "print"
  | "menu"
  | "availability"
  | "takeaway"
  | "qr"
  | "tables"
  | "maps"
  | "modules";

/** `anyOf`: one of these is enough; empty = everyone */
export type PageAccess = { href: string; anyOf: Permission[] };

export type SettingsSection = {
  id: SectionId;
  labelKey: TranslationKey;
  /** In order: the chip leads to the first one the user can open */
  pages: PageAccess[];
};

export const SETTINGS_GROUPS: {
  id: "venue" | "menu" | "floor";
  sections: SettingsSection[];
}[] = [
  {
    id: "venue",
    sections: [
      {
        id: "general",
        labelKey: "settings.navGeneral",
        pages: [{ href: "/settings", anyOf: [] }],
      },
      {
        id: "staff",
        labelKey: "settings.navStaff",
        pages: [{ href: "/settings/staff", anyOf: ["manage_staff"] }],
      },
      {
        id: "print",
        labelKey: "settings.navPrint",
        pages: [
          { href: "/settings/printers", anyOf: ["manage_printers"] },
          { href: "/settings/print-templates", anyOf: ["manage_printers"] },
          {
            href: "/settings/print-texts",
            anyOf: ["edit_print_texts", "manage_printers"],
          },
        ],
      },
    ],
  },
  {
    id: "menu",
    sections: [
      {
        id: "menu",
        labelKey: "settings.navMenu",
        pages: [{ href: "/settings/menu", anyOf: ["manage_menu"] }],
      },
      {
        id: "availability",
        labelKey: "settings.navAvailability",
        pages: [{ href: "/settings/availability", anyOf: ["manage_availability"] }],
      },
      {
        id: "takeaway",
        labelKey: "settings.navTakeaway",
        pages: [{ href: "/settings/takeaway", anyOf: ["manage_takeaway"] }],
      },
      {
        id: "qr",
        labelKey: "qr.settings.nav",
        pages: [{ href: "/settings/qr-ordering", anyOf: ["manage_qr_ordering"] }],
      },
    ],
  },
  {
    id: "floor",
    sections: [
      {
        id: "tables",
        labelKey: "settings.navTablesTags",
        pages: [{ href: "/settings/tables", anyOf: ["manage_floor"] }],
      },
      {
        id: "maps",
        labelKey: "settings.navFloorMaps",
        pages: [{ href: "/settings/floor-maps", anyOf: ["manage_floor"] }],
      },
      {
        id: "modules",
        labelKey: "settings.navModules",
        pages: [{ href: "/settings/modules", anyOf: ["manage_modules"] }],
      },
    ],
  },
];

export function canOpen(page: PageAccess, permissions: string[]): boolean {
  return page.anyOf.length === 0 || page.anyOf.some((p) => permissions.includes(p));
}

/** The chips to show: no section the user cannot open, no empty group */
export function visibleGroups(permissions: string[]): {
  id: string;
  sections: { id: SectionId; labelKey: TranslationKey; href: string }[];
}[] {
  return SETTINGS_GROUPS.map((group) => ({
    id: group.id,
    sections: group.sections.flatMap((s) => {
      const first = s.pages.find((p) => canOpen(p, permissions));
      return first ? [{ id: s.id, labelKey: s.labelKey, href: first.href }] : [];
    }),
  })).filter((group) => group.sections.length > 0);
}

/** `/settings` is a prefix of every other page, so it only counts when identical */
function matches(href: string, pathname: string): boolean {
  return pathname === href || (href !== "/settings" && pathname.startsWith(`${href}/`));
}

function find(pathname: string): { section: SettingsSection; page: PageAccess } | null {
  let best: { section: SettingsSection; page: PageAccess } | null = null;
  for (const group of SETTINGS_GROUPS)
    for (const section of group.sections)
      for (const page of section.pages)
        if (
          matches(page.href, pathname) &&
          (!best || page.href.length > best.page.href.length)
        )
          best = { section, page };
  return best;
}

export function activeSection(pathname: string): SectionId | null {
  return find(pathname)?.section.id ?? null;
}

export function pageAccess(pathname: string): PageAccess | null {
  return find(pathname)?.page ?? null;
}
