"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { conversationOf } from "@/lib/chat-api";
import { MOBILE_ROOT, chatRouteFor, isMobileRoute } from "@/lib/mobile-route";
import { nativeNotify } from "@/lib/native-bridge";
import { leaveSafely } from "@/lib/settings/leave";
import { useAuthStore } from "@/stores/auth-store";
import { useChatStore } from "@/stores/chat-store";

/**
 * Headless app-wide chat wiring: starts/stops the realtime subscription with
 * the signed-in user and toasts incoming messages while you're not on /chat.
 * It also forwards every incoming message to the Android shell's OS
 * notifications (src/lib/native-bridge.ts).
 * Mounted once in the root layout.
 */
export function ChatListener() {
  const router = useRouter();
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  pathRef.current = pathname;

  const userId = useAuthStore((s) => s.user?.id ?? null);
  const init = useChatStore((s) => s.init);
  const teardown = useChatStore((s) => s.teardown);
  const setOnIncoming = useChatStore((s) => s.setOnIncoming);

  useEffect(() => {
    if (!userId) {
      teardown();
      return;
    }
    init(userId);
  }, [userId, init, teardown]);

  useEffect(() => {
    setOnIncoming((m) => {
      // The store only calls this for messages from someone else.
      const { staff, userId: me } = useChatStore.getState();
      const sender = staff.find((u) => u.id === m.sender_id);
      const title = `${sender?.name ?? "Staff"}${m.recipient_id === null ? " · team" : ""}`;
      const preview = m.body.length > 80 ? `${m.body.slice(0, 80)}…` : m.body;

      // OS notification through the Android shell, if present (a no-op in a
      // browser). It goes out BEFORE the "already on chat" check: the shell
      // shows it only when the app is backgrounded, and a backgrounded
      // WebView still reports whatever chat route it was left on. Tapping it
      // opens the thread in the phone UI. The desktop UI has no per-thread
      // URL, and /m/... would bounce there when "desktop" is chosen.
      const notifyPath =
        me && isMobileRoute(pathRef.current)
          ? `${MOBILE_ROOT}/chat/${encodeURIComponent(conversationOf(m, me))}`
          : chatRouteFor(pathRef.current);
      nativeNotify(title, preview, notifyPath);

      // Whichever UI the user is in, don't toast a message they are already
      // looking at — including inside a thread (/chat/… or /m/chat/…).
      const chatRoute = chatRouteFor(pathRef.current);
      if (
        pathRef.current === chatRoute ||
        pathRef.current.startsWith(`${chatRoute}/`)
      ) {
        return;
      }
      toast(title, {
        description: preview,
        action: {
          label: "Open",
          onClick: () => leaveSafely(() => router.push(chatRouteFor(pathRef.current))),
        },
      });
    });
    return () => setOnIncoming(null);
  }, [router, setOnIncoming]);

  return null;
}
