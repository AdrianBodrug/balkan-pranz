"use client";
import { useEffect, useState } from "react";
import { BellRing, X } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { subscribePush, unsubscribePush } from "@/app/actions/push";
import { btn } from "./ui";

type State = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on";
const DISMISS_KEY = "pranz.reminders.dismissed";

function keyBytes(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registration() {
  return (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
}

function useReminders(vapidKey: string | null) {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const ua = navigator.userAgent;
      const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
      if (!vapidKey) return alive && setState("unsupported");
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        return alive && setState(ios && !standalone ? "ios-install" : "unsupported");
      }
      if (Notification.permission === "denied") return alive && setState("denied");
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = await reg?.pushManager.getSubscription();
        if (sub) subscribePush(sub.toJSON() as Parameters<typeof subscribePush>[0]).catch(() => {}); // keep it linked to whoever is signed in
        if (alive) setState(sub ? "on" : "off");
      } catch {
        if (alive) setState("off");
      }
    })();
    return () => {
      alive = false;
    };
  }, [vapidKey]);

  async function enable() {
    if (!vapidKey) return;
    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setState(perm === "denied" ? "denied" : "off");
      const reg = await registration();
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidKey) }));
      const res = await subscribePush(sub.toJSON() as Parameters<typeof subscribePush>[0]);
      setState(res.ok ? "on" : "off");
    } catch {
      setState("off");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await unsubscribePush(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  }

  return { state, busy, enable, disable };
}

/** Row for the Account page: switch reminders on or off for this device. */
export function ReminderRow({ vapidKey }: { vapidKey: string | null }) {
  const { t } = useT();
  const { state, busy, enable, disable } = useReminders(vapidKey);
  if (state === "loading" || state === "unsupported") return null;
  return (
    <div className="flex items-center justify-between gap-4 p-4">
      <span className="min-w-0">
        <span className="block text-sm font-medium text-slate-700">{t("rem.title")}</span>
        <span className="block text-xs text-slate-500">
          {state === "ios-install" ? t("rem.iosInstall") : state === "denied" ? t("rem.denied") : t("rem.hint")}
        </span>
      </span>
      {(state === "on" || state === "off") && (
        <button
          type="button"
          role="switch"
          aria-checked={state === "on"}
          aria-label={t("rem.title")}
          disabled={busy}
          onClick={() => (state === "on" ? disable() : enable())}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${state === "on" ? "bg-brand" : "bg-slate-300"} disabled:opacity-60`}
        >
          <span className={`absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform ${state === "on" ? "translate-x-5" : ""}`} />
        </button>
      )}
    </div>
  );
}

/** A small, dismissible suggestion on the order page for people who haven't turned reminders on. */
export function ReminderPrompt({ vapidKey }: { vapidKey: string | null }) {
  const { t } = useT();
  const { state, busy, enable } = useReminders(vapidKey);
  // Nothing is shown before the browser check finishes, so reading storage here can't cause a hydration mismatch.
  const [hidden, setHidden] = useState(() => {
    try {
      return typeof window !== "undefined" && localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });
  if (hidden || state !== "off") return null;
  const dismiss = () => {
    setHidden(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {}
  };
  return (
    <div className="mb-4 flex items-center gap-3 rounded-2xl bg-brand-50 p-3.5 ring-1 ring-brand-100">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-card text-brand">
        <BellRing className="size-5" />
      </span>
      <p className="min-w-0 flex-1 text-sm text-slate-700">{t("rem.prompt")}</p>
      <button type="button" className={btn("primary", "sm")} disabled={busy} onClick={enable}>
        {t("rem.enable")}
      </button>
      <button type="button" className="flex size-8 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-card" aria-label={t("close")} onClick={dismiss}>
        <X className="size-4" />
      </button>
    </div>
  );
}
