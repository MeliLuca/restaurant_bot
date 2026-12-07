/**
 * Bridge to the native Android shell (Kotlin WebView app, feat/android-shell).
 * The shell injects `window.TrattoriaAndroid` via addJavascriptInterface. In
 * a normal browser it is absent and every call here is a no-op.
 */

declare global {
  interface Window {
    TrattoriaAndroid?: {
      /**
       * Ask the shell for an OS notification. The native side decides
       * whether to show it (only when the app is not in the foreground).
       * `path` is app-relative with a leading "/", e.g. "/m/chat/team".
       * Tapping the notification opens it.
       */
      notify(title: string, body: string, path: string): void;
    };
  }
}

export function nativeNotify(title: string, body: string, path: string): void {
  if (typeof window === "undefined") return;
  try {
    // JavascriptInterface methods only accept primitives: force strings.
    window.TrattoriaAndroid?.notify(String(title), String(body), String(path));
  } catch {
    // The shell missing, an old shell without notify, or a native exception:
    // the in-page toast still shows, so never let this break chat.
  }
}
