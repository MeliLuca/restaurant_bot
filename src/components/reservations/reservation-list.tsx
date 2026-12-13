"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Armchair,
  Hand,
  Lock,
  LockOpen,
  Pencil,
  Phone,
  Sparkles,
  TriangleAlert,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { FloorMap, Reservation, TableTag } from "@/lib/database.types";
import type { TranslationKey } from "@/lib/i18n/dictionaries";
import { useT } from "@/lib/i18n/use-translation";
import { minutesLate } from "@/lib/reservations/late";
import {
  DEFAULT_SORT,
  nextSort,
  parseSort,
  SORT_KEYS,
  sortReservations,
  type ReservationSort,
  type SortKey,
} from "@/lib/reservations/sort";
import type { FloorContext } from "@/lib/smart-floor/types";
import { cn } from "@/lib/utils";
import { tableNamesOf, useTimeFormat } from "./format";

type Filter = "active" | "unassigned" | "closed";

/** One choice per device, shared by Prenotazioni, Sala and the phone */
const SORT_STORAGE_KEY = "rms.reservations.sort";
const SORT_LABEL: Record<SortKey, TranslationKey> = {
  time: "reservations.sortTime",
  name: "reservations.sortName",
  people: "reservations.sortPeople",
};

const FILTERS: { value: Filter; labelKey: TranslationKey }[] = [
  { value: "active", labelKey: "reservations.filterActive" },
  { value: "unassigned", labelKey: "reservations.filterUnassigned" },
  { value: "closed", labelKey: "reservations.filterClosed" },
];

const STATUS_KEY: Record<Reservation["status"], TranslationKey> = {
  booked: "reservations.statusBooked",
  seated: "reservations.statusSeated",
  cancelled: "reservations.statusCancelled",
  no_show: "reservations.statusNoShow",
};

interface ReservationListProps {
  reservations: Reservation[];
  ctx: FloorContext;
  tags: TableTag[];
  /** Rooms, for naming one closed to bookings that still has some */
  maps: FloorMap[];
  /** May assign tables with the engine, one or many, and lock them (plan_floor, on a computer) */
  canPlan: boolean;
  /** May choose tables by hand (Gestione Sala Smart off: manage_reservations). Default canPlan */
  canPickTables?: boolean;
  /** May create/edit/seat/cancel (manage_reservations) */
  canEdit: boolean;
  /** Seating only makes sense on the day itself */
  isToday: boolean;
  /** For "in ritardo" on today's list */
  now: number;
  busyId: string | null;
  focusId: string | null;
  onFocus: (id: string | null) => void;
  selected: Set<string>;
  onSelectedChange: (ids: Set<string>) => void;
  /** None: no edit button (the phone lists today's bookings, the form is desktop's) */
  onEdit?: (r: Reservation) => void;
  onAssign: (ids: string[]) => void;
  /** See where else a booking could go ("Cambia tavolo"), or pick its first tables by hand */
  onChangeTables?: (r: Reservation) => void;
  onSeat: (r: Reservation) => void;
  onCancel: (r: Reservation) => void;
  onToggleLock: (r: Reservation) => void;
}

export function ReservationList({
  reservations,
  ctx,
  tags,
  maps,
  canPlan,
  canPickTables = canPlan,
  canEdit,
  isToday,
  now,
  busyId,
  focusId,
  onFocus,
  selected,
  onSelectedChange,
  onEdit,
  onAssign,
  onChangeTables,
  onSeat,
  onCancel,
  onToggleLock,
}: ReservationListProps) {
  const t = useT();
  const time = useTimeFormat();
  const [filter, setFilter] = useState<Filter>("active");
  const [sort, setSort] = useState<ReservationSort>(DEFAULT_SORT);
  useEffect(() => {
    setSort(parseSort(window.localStorage.getItem(SORT_STORAGE_KEY)));
  }, []);
  function pickSort(key: SortKey) {
    const next = nextSort(sort, key);
    setSort(next);
    window.localStorage.setItem(SORT_STORAGE_KEY, `${next.key}:${next.dir}`);
  }
  const tagById = useMemo(() => new Map(tags.map((tg) => [tg.id, tg])), [tags]);

  const active = reservations.filter(
    (r) => r.status === "booked" || r.status === "seated",
  );
  const unassigned = active.filter(
    (r) => r.status === "booked" && r.table_ids.length === 0,
  );
  const filtered =
    filter === "active"
      ? active
      : filter === "unassigned"
        ? unassigned
        : reservations.filter(
            (r) => r.status === "cancelled" || r.status === "no_show",
          );
  const shown = sortReservations(filtered, sort);
  const covers = active.reduce((sum, r) => sum + r.party_size, 0);
  // booked on tables of a room that takes no bookings any more: to move
  const closedRoomOf = (r: Reservation): string | null => {
    if (r.status !== "booked") return null;
    const closed = r.table_ids.map((id) => ctx.tables.get(id)).find((tb) => tb?.closed);
    return closed?.mapId ?? null;
  };
  const toMove = active.filter((r) => closedRoomOf(r) !== null);
  const roomName = (id: string) => maps.find((m) => m.id === id)?.name ?? "?";
  const selectable = (r: Reservation) => canPlan && r.status === "booked";

  function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onSelectedChange(next);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        {t("reservations.summary", {
          count: active.length,
          covers,
          unassigned: unassigned.length,
        })}
      </p>
      {toMove.length > 0 && (
        <p className="flex gap-2 text-sm">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          {t(
            canPlan
              ? "reservations.closedRoomSummary"
              : canPickTables
                ? "reservations.closedRoomSummaryHand"
                : "reservations.closedRoomSummaryHost",
            { count: toMove.length },
          )}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}
            className={cn(
              "flex h-9 items-center rounded-full border px-3 text-sm transition-colors",
              filter === f.value
                ? "border-primary bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent",
            )}
          >
            {t(f.labelKey)}
            {f.value === "unassigned" && unassigned.length > 0 && ` (${unassigned.length})`}
          </button>
        ))}
      </div>

      <div
        className="flex flex-wrap items-center gap-2"
        role="group"
        aria-label={t("reservations.sortLabel")}
      >
        <span className="text-xs text-muted-foreground">{t("reservations.sortLabel")}</span>
        {SORT_KEYS.map((key) => {
          const on = sort.key === key;
          const Arrow = sort.dir === "asc" ? ArrowUp : ArrowDown;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={on}
              aria-label={
                on
                  ? t(sort.dir === "asc" ? "reservations.sortAsc" : "reservations.sortDesc", {
                      key: t(SORT_LABEL[key]),
                    })
                  : t(SORT_LABEL[key])
              }
              onClick={() => pickSort(key)}
              className={cn(
                "flex h-9 items-center gap-1 rounded-md border px-2.5 text-sm transition-colors",
                on
                  ? "border-foreground/40 bg-accent font-medium"
                  : "text-muted-foreground hover:bg-accent",
              )}
            >
              {t(SORT_LABEL[key])}
              {on && <Arrow className="h-3.5 w-3.5" />}
            </button>
          );
        })}
      </div>

      {canPlan && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted p-2">
          <Button
            variant="outline"
            size="sm"
            className="h-9"
            disabled={unassigned.length === 0}
            onClick={() => onSelectedChange(new Set(unassigned.map((r) => r.id)))}
          >
            {t("reservations.selectUnassigned")}
          </Button>
          {toMove.some((r) => !r.locked) && (
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              onClick={() =>
                onSelectedChange(new Set(toMove.filter((r) => !r.locked).map((r) => r.id)))
              }
            >
              {t("reservations.selectToMove")}
            </Button>
          )}
          {selected.size > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-9"
              onClick={() => onSelectedChange(new Set())}
            >
              {t("reservations.clearSelection")}
            </Button>
          )}
          <Button
            size="sm"
            className="ml-auto h-9"
            disabled={selected.size === 0}
            onClick={() => onAssign(Array.from(selected))}
          >
            <Sparkles className="mr-1.5 h-4 w-4" />
            {t("reservations.assignSelected", { count: selected.size })}
          </Button>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        {shown.length === 0 && (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {t("reservations.empty")}
          </p>
        )}
        <ul className="flex flex-col gap-2">
          {shown.map((r) => {
            const booked = r.status === "booked";
            const hasTables = r.table_ids.length > 0;
            const closedRoom = closedRoomOf(r);
            const lateMinutes = isToday ? minutesLate(r, now) : null;
            return (
              <li
                key={r.id}
                onMouseEnter={() => onFocus(r.id)}
                className={cn(
                  "flex gap-3 rounded-lg border p-3 transition-colors",
                  focusId === r.id && "border-primary bg-accent",
                )}
              >
                {canPlan && (
                  <input
                    type="checkbox"
                    className="mt-1 h-5 w-5 shrink-0 accent-primary"
                    aria-label={t("reservations.selectAria", { name: r.customer_name })}
                    disabled={!selectable(r)}
                    checked={selected.has(r.id)}
                    onChange={() => toggle(r.id)}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-semibold tabular-nums">
                      {time(r.reserved_at)}
                    </span>
                    <span className="truncate font-medium">{r.customer_name}</span>
                    <span className="flex items-center gap-1 text-sm text-muted-foreground">
                      <Users className="h-3.5 w-3.5" /> {r.party_size}
                    </span>
                    {r.locked && (
                      <Lock
                        className="h-3.5 w-3.5 text-muted-foreground"
                        aria-label={t("reservations.locked")}
                      />
                    )}
                    {!booked && (
                      <Badge variant="secondary">{t(STATUS_KEY[r.status])}</Badge>
                    )}
                    {lateMinutes !== null && (
                      <Badge className="bg-fuchsia-600 text-white hover:bg-fuchsia-600">
                        {t("smartFloor.lateBy", { minutes: lateMinutes })}
                      </Badge>
                    )}
                  </div>
                  {r.tag_ids.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {r.tag_ids.map((id) => (
                        <Badge
                          key={id}
                          variant="outline"
                          className={cn(
                            "font-normal",
                            ctx.mandatoryTagIds.has(id) && "border-foreground",
                          )}
                        >
                          {tagById.get(id)?.name ?? "?"}
                        </Badge>
                      ))}
                    </div>
                  )}
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                    {r.phone && (
                      <a
                        href={`tel:${r.phone.replace(/\s+/g, "")}`}
                        className="flex items-center gap-1 text-foreground underline-offset-2 hover:underline"
                      >
                        <Phone className="h-3.5 w-3.5" /> {r.phone}
                      </a>
                    )}
                    {r.notes && <span className="truncate">{r.notes}</span>}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {hasTables ? (
                      <span className="text-sm">
                        {t("reservations.tablesLabel", {
                          tables: tableNamesOf(ctx, r.table_ids),
                        })}
                      </span>
                    ) : booked ? (
                      <Badge className="bg-amber-500 text-white hover:bg-amber-500">
                        {t("reservations.unassigned")}
                      </Badge>
                    ) : null}
                    {closedRoom && (
                      <Badge
                        variant="outline"
                        className="border-amber-500 font-normal text-amber-700 dark:text-amber-400"
                        title={t("reservations.closedRoomHint")}
                      >
                        <TriangleAlert className="mr-1 h-3.5 w-3.5" />
                        {t("reservations.closedRoomBadge", { room: roomName(closedRoom) })}
                      </Badge>
                    )}
                    <div className="ml-auto flex gap-1">
                      {!canPlan && canPickTables && booked && onChangeTables && (
                        <Button
                          size="sm"
                          variant={hasTables ? "outline" : "default"}
                          className="h-9"
                          disabled={busyId === r.id}
                          onClick={() => onChangeTables(r)}
                        >
                          {hasTables ? (
                            <ArrowLeftRight className="mr-1 h-4 w-4" />
                          ) : (
                            <Hand className="mr-1 h-4 w-4" />
                          )}
                          {t(hasTables ? "reservations.changeTables" : "reservations.pickTables")}
                        </Button>
                      )}
                      {canPlan && booked && hasTables && onChangeTables && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-9"
                          disabled={busyId === r.id}
                          onClick={() => onChangeTables(r)}
                        >
                          <ArrowLeftRight className="mr-1 h-4 w-4" />
                          {t("reservations.changeTables")}
                        </Button>
                      )}
                      {canPlan && booked && (!hasTables || !onChangeTables) && (
                        <Button
                          size="sm"
                          variant={hasTables ? "outline" : "default"}
                          className="h-9"
                          disabled={busyId === r.id}
                          onClick={() => onAssign([r.id])}
                        >
                          <Sparkles className="mr-1 h-4 w-4" />
                          {t(hasTables ? "reservations.reassign" : "reservations.assign")}
                        </Button>
                      )}
                      {canPlan && booked && hasTables && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-9 w-9 p-0"
                          aria-label={t(r.locked ? "reservations.unlock" : "reservations.lock")}
                          title={t(r.locked ? "reservations.unlock" : "reservations.lock")}
                          disabled={busyId === r.id}
                          onClick={() => onToggleLock(r)}
                        >
                          {r.locked ? (
                            <Lock className="h-4 w-4" />
                          ) : (
                            <LockOpen className="h-4 w-4" />
                          )}
                        </Button>
                      )}
                      {canEdit && booked && isToday && hasTables && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-9 w-9 p-0"
                          aria-label={t("reservations.seatAria", { name: r.customer_name })}
                          title={t("floor.seat")}
                          disabled={busyId === r.id}
                          onClick={() => onSeat(r)}
                        >
                          <Armchair className="h-4 w-4" />
                        </Button>
                      )}
                      {canEdit && booked && onEdit && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-9 w-9 p-0"
                          aria-label={t("reservations.editAria", { name: r.customer_name })}
                          title={t("reservations.edit")}
                          disabled={busyId === r.id}
                          onClick={() => onEdit(r)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      )}
                      {canEdit && booked && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-9 w-9 p-0"
                          aria-label={t("floor.cancelReservationAria", { name: r.customer_name })}
                          title={t("reservations.cancel")}
                          disabled={busyId === r.id}
                          onClick={() => onCancel(r)}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
