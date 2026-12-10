import { useEffect, useState } from "react";

// ─── Installing the app ──────────────────────────────────────────────────────
// Android/Chrome offers its own install window: keep the event to open it from our button.
let pedidoInstalar = null;
const ouvintes = new Set();
const avisar = () => ouvintes.forEach(f => f());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); pedidoInstalar = e; avisar(); });
  window.addEventListener("appinstalled", () => { pedidoInstalar = null; avisar(); });
}

export const instalado = () =>
  typeof window !== "undefined" && (window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true);

// iPhone/iPad: no install window, the person uses Share > Add to Home Screen (Safari).
export const ehIphone = () => {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
};
export const ehSafariIphone = () => ehIphone() && !/CriOS|FxiOS|EdgiOS|GSA\//.test(navigator.userAgent);

// "android": our button opens the install window. "iphone": show the steps. null: nothing to offer.
export function useInstalar() {
  const [, tic] = useState(0);
  useEffect(() => {
    const f = () => tic(n => n + 1);
    ouvintes.add(f);
    return () => ouvintes.delete(f);
  }, []);
  if (instalado()) return { modo: null };
  if (pedidoInstalar) {
    return {
      modo: "android",
      instalar: async () => {
        const p = pedidoInstalar;
        if (!p) return false;
        p.prompt();
        const { outcome } = await p.userChoice;
        pedidoInstalar = null;
        avisar();
        return outcome === "accepted";
      },
    };
  }
  if (ehIphone()) return { modo: "iphone" };
  return { modo: null };
}

// ─── New version ─────────────────────────────────────────────────────────────
let esperando = null; // the new service worker, waiting for the person to tap "Atualizar"
const ouvintesVersao = new Set();
const avisarVersao = () => ouvintesVersao.forEach(f => f());

export function registrarServiceWorker() {
  if (!import.meta.env.PROD || typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  window.addEventListener("load", async () => {
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      const olhar = worker => {
        if (!worker) return;
        const pronto = () => {
          // a waiting worker with a page already controlled = a new Hub version
          if (worker.state === "installed" && navigator.serviceWorker.controller) { esperando = worker; avisarVersao(); }
        };
        pronto();
        worker.addEventListener("statechange", pronto);
      };
      olhar(reg.waiting);
      reg.addEventListener("updatefound", () => olhar(reg.installing));
      // the team keeps the app open for days: look for a new version every 30 min and when it comes back to the screen
      setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); });
      let recarregou = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => { if (!recarregou) { recarregou = true; window.location.reload(); } });
    } catch { /* without a service worker the Hub works the same, just without the offline page */ }
  });
}

export function useNovaVersao() {
  const [, tic] = useState(0);
  useEffect(() => {
    const f = () => tic(n => n + 1);
    ouvintesVersao.add(f);
    return () => ouvintesVersao.delete(f);
  }, []);
  return esperando ? { atualizar: () => esperando?.postMessage("atualizar") } : null;
}
