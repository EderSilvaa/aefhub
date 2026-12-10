import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { ehIphone, instalado } from "./pwa";

// Public half of the notification key pair (the private half is only in the Supabase secrets).
const VAPID_PUBLICA = "BJnM36bJX_XWD6ZafFKrgdakZM9eCaXzhL4qaW4ocZSsPqCsnCkGAd5hsmNyIej810RmP0WRJHOLIFWx97OA2Kg";

const paraBytes = b64 => {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const bin = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, c => c.charCodeAt(0));
};
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const temSuporte = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

// "sem-suporte" | "instalar-antes" (iPhone only gets notifications in the installed app) | "bloqueado" | "desligado" | "ligado"
export async function estadoNotificacoes() {
  if (!supabase || !import.meta.env.PROD) return "sem-suporte";
  if (ehIphone() && !instalado()) return "instalar-antes";
  if (!temSuporte()) return "sem-suporte";
  if (Notification.permission === "denied") return "bloqueado";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "ligado" : "desligado";
}

const nomeDoAparelho = () => {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Android/.test(ua)) return "Android";
  if (/Windows/.test(ua)) return "Windows";
  if (/Mac/.test(ua)) return "Mac";
  return "Navegador";
};

export async function ligarNotificacoes() {
  const permissao = await Notification.requestPermission();
  if (permissao !== "granted") return permissao === "denied" ? "bloqueado" : "desligado";
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription())
    || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: paraBytes(VAPID_PUBLICA) }));
  const { error } = await supabase.from("push_inscricoes").upsert({
    endpoint: sub.endpoint, p256dh: b64(sub.getKey("p256dh")), auth: b64(sub.getKey("auth")), aparelho: nomeDoAparelho(),
  }, { onConflict: "endpoint" });
  if (error) {
    await sub.unsubscribe().catch(() => {});
    throw error;
  }
  supabase.functions.invoke("notificar", { body: { tipo: "teste" } }).catch(() => {}); // a first one, to see it arrive
  return "ligado";
}

export async function desligarNotificacoes() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await supabase.from("push_inscricoes").delete().eq("endpoint", sub.endpoint);
    await sub.unsubscribe().catch(() => {});
  }
  return "desligado";
}

export function notificacoesErro(e) {
  if (e?.code === "42P01" || e?.code === "PGRST205") return "Falta rodar o arquivo 033_notificacoes_celular.sql no Supabase.";
  return "Não deu para ligar as notificações. Tente de novo.";
}

export function useNotificacoes() {
  const [estado, setEstado] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  useEffect(() => {
    let vivo = true;
    estadoNotificacoes().then(s => { if (vivo) setEstado(s); }).catch(() => { if (vivo) setEstado("sem-suporte"); });
    return () => { vivo = false; };
  }, []);
  const rodar = fn => async () => {
    setOcupado(true); setErro("");
    try { setEstado(await fn()); } catch (e) { console.error("[notificações]", e); setErro(notificacoesErro(e)); }
    setOcupado(false);
  };
  return { estado, ocupado, erro, ligar: rodar(ligarNotificacoes), desligar: rodar(desligarNotificacoes) };
}
