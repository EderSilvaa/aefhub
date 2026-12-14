import { createContext, createElement, useContext, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

// Who has the Hub open right now (Supabase Realtime presence, nothing stored), and the
// "last seen" time saved by marcar_visto (SQL 036). Only the member id goes on the channel.
const OnlineContext = createContext(new Set());
const MARCAR_A_CADA = 60 * 1000; // at most one "last seen" write a minute

export function OnlineProvider({ userId, children }) {
  const [online, setOnline] = useState(() => new Set());

  useEffect(() => {
    if (userId == null) { setOnline(new Set()); return undefined; }
    // demo: you plus two colleagues
    if (!supabase) { setOnline(new Set([String(userId), "3", "5"])); return undefined; }

    const canal = supabase.channel("aef-online", { config: { presence: { key: String(userId) } } });
    let inscrito = false;
    let ultimaMarca = 0;
    const visivel = () => document.visibilityState === "visible";
    const marcar = (forcar = false) => {
      if (!forcar && Date.now() - ultimaMarca < MARCAR_A_CADA) return;
      ultimaMarca = Date.now();
      supabase.rpc("marcar_visto").then(() => {}, () => {}); // before SQL 036 runs it just fails quietly
    };
    const entrar = () => { if (inscrito) canal.track({ desde: new Date().toISOString() }).catch(() => {}); };

    canal
      .on("presence", { event: "sync" }, () => setOnline(new Set(Object.keys(canal.presenceState()))))
      .subscribe(status => {
        inscrito = status === "SUBSCRIBED";
        if (inscrito && visivel()) entrar();
      });
    marcar(true);

    // minimized app or locked phone: leave the list and save the time
    const aoMudar = () => {
      if (visivel()) { entrar(); marcar(); }
      else { canal.untrack().catch(() => {}); marcar(true); }
    };
    document.addEventListener("visibilitychange", aoMudar);
    const relogio = setInterval(() => { if (visivel()) marcar(); }, 5 * MARCAR_A_CADA);

    return () => {
      document.removeEventListener("visibilitychange", aoMudar);
      clearInterval(relogio);
      supabase.removeChannel(canal);
    };
  }, [userId]);

  return createElement(OnlineContext.Provider, { value: online }, children);
}

export const useOnline = () => useContext(OnlineContext);
export const estaOnline = (online, id) => id != null && online.has(String(id));

// "visto há 5 min", "visto hoje às 14h05", "visto ontem às 9h30", "visto em 12/12"
export function vistoLabel(iso, agora = new Date()) {
  if (!iso) return "";
  const d = new Date(iso);
  const min = Math.round((agora - d) / 60000);
  if (min < 2) return "visto agora há pouco";
  if (min < 60) return `visto há ${min} min`;
  const hora = `${d.getHours()}h${String(d.getMinutes()).padStart(2, "0")}`;
  const dia = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dias = Math.round((dia(agora) - dia(d)) / 86400000);
  if (dias === 0) return `visto hoje às ${hora}`;
  if (dias === 1) return `visto ontem às ${hora}`;
  return `visto em ${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}`;
}
