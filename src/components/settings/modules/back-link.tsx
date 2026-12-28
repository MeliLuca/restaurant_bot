"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { useT } from "@/lib/i18n/use-translation";
import { cn } from "@/lib/utils";

/** From one module's page back to the list */
export function ModulesBackLink() {
  const t = useT();
  return (
    <Link
      href="/settings/modules"
      className={cn(buttonVariants({ variant: "ghost" }), "-ml-3 h-11 self-start")}
    >
      <ChevronLeft className="mr-1 h-4 w-4" />
      {t("settingsAdmin.modulesBack")}
    </Link>
  );
}
