"use client";

import { useT } from "~/client/i18n";
import { IconAlert, IconWifiOff } from "./icons";

/** Connection problems, shown under the header. */
export function ConnectionBanners({ online, restaurantOnline }: { online: boolean; restaurantOnline: boolean }) {
  const t = useT();
  if (!online) {
    return (
      <p role="status" className="mx-3.5 mb-2 flex items-start gap-2.5 rounded-2xl bg-ink px-3.5 py-2.5 text-[14px] font-semibold text-paper">
        <IconWifiOff size={20} className="mt-px shrink-0" />
        {t("status.offline")}
      </p>
    );
  }
  if (!restaurantOnline) {
    return (
      <p role="status" className="mx-3.5 mb-2 flex items-start gap-2.5 rounded-2xl bg-saffron-soft px-3.5 py-2.5 text-[14px] font-semibold text-saffron-ink">
        <IconAlert size={20} className="mt-px shrink-0" />
        {t("status.restaurantOffline")}
      </p>
    );
  }
  return null;
}
