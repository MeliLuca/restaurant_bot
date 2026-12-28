"use client";

import { useState } from "react";
import { toast } from "sonner";
import { KeyRound, UserPlus, UserRound } from "lucide-react";
import { errorText } from "@/lib/settings/error-text";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ListSearch } from "@/components/settings/shared/list-search";
import {
  createUser,
  setUserPin,
  updateUser,
  type StaffMember,
} from "@/lib/staff-api";
import type { Role } from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";
import { filterByText } from "@/lib/settings/list";
import { keepsStaffManager } from "@/lib/settings/staff";
import { useAuthStore } from "@/stores/auth-store";

const PIN_RE = /^\d{4}$/;
/** A list this short is read at a glance: no search box */
const SEARCH_ABOVE = 10;

interface UsersManagerProps {
  roles: Role[];
  staff: StaffMember[];
  onChanged: () => Promise<void>;
}

export function UsersManager({ roles, staff, onChanged }: UsersManagerProps) {
  const t = useT();
  const currentUserId = useAuthStore((s) => s.user?.id);
  const [busy, setBusy] = useState(false);
  const [pinTarget, setPinTarget] = useState<StaffMember | null>(null);
  const [pinValue, setPinValue] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newRoleId, setNewRoleId] = useState("");
  const [newPin, setNewPin] = useState("");
  const [query, setQuery] = useState("");

  const searchable = staff.length > SEARCH_ABOVE;
  const shown = searchable
    ? filterByText(staff, query, (u) => `${u.name} ${u.roles?.name ?? ""}`)
    : staff;

  async function run(action: () => Promise<void>, success: string) {
    setBusy(true);
    try {
      await action();
      await onChanged();
      toast.success(success);
      return true;
    } catch (e) {
      toast.error(errorText(e, t));
      return false;
    } finally {
      setBusy(false);
    }
  }

  function changeRole(user: StaffMember, roleId: string) {
    void run(
      () => updateUser(user.id, { role_id: roleId }),
      t("users.roleUpdatedUser", { name: user.name }),
    );
  }

  function toggleActive(user: StaffMember) {
    const isActive = !user.is_active;
    void run(
      () => updateUser(user.id, { is_active: isActive }),
      isActive
        ? t("users.userActivated", { name: user.name })
        : t("users.userDeactivated", { name: user.name }),
    );
  }

  async function submitPin(e: React.FormEvent) {
    e.preventDefault();
    if (!pinTarget) return;
    if (!PIN_RE.test(pinValue)) {
      toast.error(t("users.pinMust4"));
      return;
    }
    const ok = await run(
      () => setUserPin(pinTarget.id, pinValue),
      t("users.pinUpdatedFor", { name: pinTarget.name }),
    );
    if (ok) {
      setPinTarget(null);
      setPinValue("");
    }
  }

  async function submitNewUser(e: React.FormEvent) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return toast.error(t("users.nameRequired"));
    if (!newRoleId) return toast.error(t("users.pickRole"));
    if (!PIN_RE.test(newPin)) return toast.error(t("users.pinMust4"));
    const ok = await run(
      () => createUser(name, newRoleId, newPin),
      t("users.userAdded", { name }),
    );
    if (ok) {
      setAddOpen(false);
      setNewName("");
      setNewRoleId("");
      setNewPin("");
    }
  }

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-3 space-y-0">
        <div className="flex min-w-48 flex-1 flex-col gap-1.5">
          <CardTitle className="text-lg">{t("users.staff")}</CardTitle>
          <CardDescription>
            {t("settingsAdmin.staffIntro")}{" "}
            {t("settingsAdmin.staffActive", {
              active: staff.filter((u) => u.is_active).length,
              total: staff.length,
            })}
          </CardDescription>
        </div>
        <Button className="h-11" onClick={() => setAddOpen(true)}>
          <UserPlus className="mr-2 h-4 w-4" /> {t("users.addUser")}
        </Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {searchable && (
          <ListSearch
            value={query}
            onChange={setQuery}
            placeholder={t("settingsAdmin.searchStaff")}
            shown={shown.length}
            total={staff.length}
          />
        )}
        {shown.length === 0 && (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {t(staff.length === 0 ? "settingsAdmin.noStaff" : "settingsAdmin.noStaffMatch")}
          </p>
        )}
        {shown.map((u) => {
          const allowed = keepsStaffManager(staff, roles, u.id);
          const locked =
            u.is_active && (!allowed.deactivate || allowed.roleIds.length < roles.length);
          return (
            <div
              key={u.id}
              className="flex flex-wrap items-center gap-3 rounded-lg border p-3"
            >
              <UserRound className="h-5 w-5 shrink-0 text-muted-foreground" />
              <div className="min-w-24 flex-1">
                <div className="break-words font-medium">
                  {u.name}
                  {u.id === currentUserId && (
                    <span className="ml-2 text-xs text-muted-foreground">
                      ({t("users.you")})
                    </span>
                  )}
                </div>
                {!u.is_active && <Badge variant="outline">{t("users.inactive")}</Badge>}
              </div>
              <Select
                value={u.role_id}
                onValueChange={(roleId) => changeRole(u, roleId)}
                disabled={busy}
              >
                <SelectTrigger
                  className="h-11 w-36"
                  aria-label={t("settingsAdmin.roleOf", { name: u.name })}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {roles.map((r) => (
                    <SelectItem
                      key={r.id}
                      value={r.id}
                      className="min-h-11"
                      disabled={u.is_active && !allowed.roleIds.includes(r.id)}
                    >
                      {r.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                className="h-11"
                disabled={busy}
                onClick={() => setPinTarget(u)}
              >
                <KeyRound className="mr-1.5 h-4 w-4" /> {t("users.pin")}
              </Button>
              <Button
                variant={u.is_active ? "ghost" : "secondary"}
                className="h-11"
                disabled={busy || (u.is_active && !allowed.deactivate)}
                onClick={() => toggleActive(u)}
              >
                {u.is_active ? t("users.deactivate") : t("users.activate")}
              </Button>
              {locked && (
                <p className="w-full text-xs text-muted-foreground">
                  {t("settingsAdmin.lastManager")}
                </p>
              )}
            </div>
          );
        })}

        {/* reset PIN dialog */}
        <Dialog
          open={!!pinTarget}
          onOpenChange={(o) => {
            if (!o) {
              setPinTarget(null);
              setPinValue("");
            }
          }}
        >
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>
                {t("users.newPinFor", { name: pinTarget?.name ?? "" })}
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={submitPin} className="flex flex-col gap-4">
              <div className="grid gap-2">
                <Label htmlFor="pin-input">{t("users.fourDigitPin")}</Label>
                <Input
                  id="pin-input"
                  className="h-12 text-center text-xl tracking-[0.5em]"
                  inputMode="numeric"
                  maxLength={4}
                  value={pinValue}
                  onChange={(e) =>
                    setPinValue(e.target.value.replace(/\D/g, ""))
                  }
                  autoFocus
                />
              </div>
              <DialogFooter>
                <Button type="submit" className="h-12" disabled={busy}>
                  {t("users.savePin")}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* add user dialog */}
        <Dialog open={addOpen} onOpenChange={(o) => !o && setAddOpen(false)}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>{t("users.addStaffMember")}</DialogTitle>
            </DialogHeader>
            <form onSubmit={submitNewUser} className="flex flex-col gap-4">
              <div className="grid gap-2">
                <Label htmlFor="new-user-name">{t("users.name")}</Label>
                <Input
                  id="new-user-name"
                  className="h-12"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  autoFocus
                />
              </div>
              <div className="grid gap-2">
                <Label>{t("users.role")}</Label>
                <Select value={newRoleId} onValueChange={setNewRoleId}>
                  <SelectTrigger className="h-12">
                    <SelectValue placeholder={t("users.pickRole")} />
                  </SelectTrigger>
                  <SelectContent>
                    {roles.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="new-user-pin">{t("users.fourDigitPin")}</Label>
                <Input
                  id="new-user-pin"
                  className="h-12 text-center text-xl tracking-[0.5em]"
                  inputMode="numeric"
                  maxLength={4}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))}
                />
              </div>
              <DialogFooter>
                <Button type="submit" className="h-12" disabled={busy}>
                  {t("users.createUser")}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
