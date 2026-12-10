import { useEffect, useState } from "react";
import { ehSafariIphone, useInstalar, useNovaVersao } from "./pwa";
import { useNotificacoes } from "./notificacoes";
import "./pwa.css";

const DISPENSOU = "aef_instalar_dispensado_em";
const dispensouRecente = () => {
  try { return Date.now() - Number(localStorage.getItem(DISPENSOU) || 0) < 30 * 24 * 3600 * 1000; } catch { return false; }
};

// Share icon as Safari draws it (square with an arrow up)
const IconeCompartilhar = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3v12" /><path d="M8 7l4-4 4 4" /><path d="M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8" />
  </svg>
);
const IconeMais = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="4" /><path d="M12 8v8M8 12h8" />
  </svg>
);

export function PassosIphone({ onFechar }) {
  const safari = ehSafariIphone();
  useEffect(() => {
    const esc = e => { if (e.key === "Escape") onFechar(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onFechar]);
  return (
    <div className="aef-pwa__scrim" onClick={onFechar}>
      <div className="aef-pwa__sheet" role="dialog" aria-modal="true" aria-labelledby="pwa-iphone-t" onClick={e => e.stopPropagation()}>
        <img className="aef-pwa__sheet-icone" src="/icons/apple-touch-icon.png" alt="" />
        <h2 id="pwa-iphone-t" className="aef-pwa__sheet-titulo">Instalar o AEF Hub no iPhone</h2>
        {!safari && <p className="aef-pwa__aviso">No iPhone a instalação é pelo <strong>Safari</strong>. Abra hub.amoremfoco.org no Safari e siga os passos.</p>}
        <ol className="aef-pwa__passos">
          <li><span className="aef-pwa__num">1</span><span>Toque em <strong>Compartilhar</strong> <span className="aef-pwa__chip"><IconeCompartilhar /></span> na barra do Safari{" "}<span className="aef-pwa__dica">(embaixo ou no topo, ou em <strong>•••</strong>)</span>.</span></li>
          <li><span className="aef-pwa__num">2</span><span>Desça a lista e toque em <strong>Adicionar à Tela de Início</strong> <span className="aef-pwa__chip"><IconeMais /></span>.</span></li>
          <li><span className="aef-pwa__num">3</span><span>Toque em <strong>Adicionar</strong>. O ícone do Hub aparece junto dos seus apps.</span></li>
        </ol>
        <button type="button" className="aef-pwa__btn aef-pwa__btn--cheio" onClick={onFechar}>Entendi</button>
      </div>
    </div>
  );
}

// Dashboard card: shows on phones where the Hub can be installed and is not installed yet.
export function CartaoInstalar() {
  const { modo, instalar } = useInstalar();
  const [fechado, setFechado] = useState(dispensouRecente);
  const [passos, setPassos] = useState(false);
  if (!modo || fechado) return null;
  const dispensar = () => { try { localStorage.setItem(DISPENSOU, String(Date.now())); } catch { /* private mode */ } setFechado(true); };
  return (
    <>
      <section className="aef-pwa__cartao" aria-labelledby="pwa-cartao-t">
        <img className="aef-pwa__cartao-icone" src="/icons/icon-192.png" alt="" />
        <div className="aef-pwa__cartao-texto">
          <h2 id="pwa-cartao-t">Instale o AEF Hub no celular</h2>
          <p>Abre direto da tela inicial, como um app, sem procurar o link.</p>
        </div>
        <div className="aef-pwa__cartao-acoes">
          <button type="button" className="aef-pwa__btn aef-pwa__btn--cheio" onClick={() => (modo === "android" ? instalar() : setPassos(true))}>Instalar o app</button>
          <button type="button" className="aef-pwa__btn aef-pwa__btn--leve" onClick={dispensar}>Agora não</button>
        </div>
      </section>
      {passos && <PassosIphone onFechar={() => setPassos(false)} />}
    </>
  );
}

// Profile entry: always there while the Hub is not installed (even after "Agora não").
export function BotaoInstalar({ className }) {
  const { modo, instalar } = useInstalar();
  const [passos, setPassos] = useState(false);
  if (!modo) return null;
  return (
    <>
      <button type="button" className={className} onClick={() => (modo === "android" ? instalar() : setPassos(true))}>
        <img src="/icons/icon-192.png" alt="" width="18" height="18" style={{ borderRadius: 4 }} /> Instalar o app no celular
      </button>
      {passos && <PassosIphone onFechar={() => setPassos(false)} />}
    </>
  );
}

// New version published: a bar above the bottom menu. Tapping reloads with the new Hub.
export function AvisoNovaVersao() {
  const nova = useNovaVersao();
  const [atualizando, setAtualizando] = useState(false);
  if (!nova) return null;
  return (
    <div className="aef-pwa__versao" role="status">
      <span>Tem uma versão nova do Hub.</span>
      <button type="button" className="aef-pwa__btn aef-pwa__btn--branco" disabled={atualizando} onClick={() => { setAtualizando(true); nova.atualizar(); }}>
        {atualizando ? "Atualizando…" : "Atualizar"}
      </button>
    </div>
  );
}

// ─── Notificações no celular ─────────────────────────────────────────────────
const DISPENSOU_NOTIF = "aef_notif_dispensado_em";
const IconeSino = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
  </svg>
);

// Dashboard card: once the Hub can receive notifications and they are still off.
export function CartaoNotificacoes() {
  const { estado, ocupado, erro, ligar } = useNotificacoes();
  const [fechado, setFechado] = useState(() => {
    try { return Date.now() - Number(localStorage.getItem(DISPENSOU_NOTIF) || 0) < 30 * 24 * 3600 * 1000; } catch { return false; }
  });
  const [ligou, setLigou] = useState(false);
  if (fechado || (estado !== "desligado" && !ligou)) return null;
  const dispensar = () => { try { localStorage.setItem(DISPENSOU_NOTIF, String(Date.now())); } catch { /* private mode */ } setFechado(true); };
  if (ligou && estado === "ligado") {
    return (
      <section className="aef-pwa__cartao aef-pwa__cartao--ok" role="status">
        <span className="aef-pwa__cartao-sino"><IconeSino /></span>
        <div className="aef-pwa__cartao-texto">
          <h2>Notificações ligadas</h2>
          <p>Mandamos uma de teste agora. Avisos, votações e suas postagens chegam neste aparelho.</p>
        </div>
        <div className="aef-pwa__cartao-acoes"><button type="button" className="aef-pwa__btn aef-pwa__btn--leve" onClick={() => setFechado(true)}>Fechar</button></div>
      </section>
    );
  }
  return (
    <section className="aef-pwa__cartao" aria-labelledby="pwa-notif-t">
      <span className="aef-pwa__cartao-sino"><IconeSino /></span>
      <div className="aef-pwa__cartao-texto">
        <h2 id="pwa-notif-t">Receba os avisos no celular</h2>
        <p>Aviso novo, votação aberta e lembrete das suas postagens, mesmo com o Hub fechado.</p>
        {erro && <p className="aef-pwa__erro" role="alert">{erro}</p>}
      </div>
      <div className="aef-pwa__cartao-acoes">
        <button type="button" className="aef-pwa__btn aef-pwa__btn--cheio" disabled={ocupado} onClick={async () => { await ligar(); setLigou(true); }}>{ocupado ? "Ligando…" : "Ligar notificações"}</button>
        <button type="button" className="aef-pwa__btn aef-pwa__btn--leve" onClick={dispensar}>Agora não</button>
      </div>
    </section>
  );
}

// Profile: turn on or off at any time, and explain when it cannot.
export function ControleNotificacoes() {
  const { estado, ocupado, erro, ligar, desligar } = useNotificacoes();
  if (!estado || estado === "sem-suporte") return null;
  const texto = {
    "instalar-antes": "No iPhone as notificações só funcionam com o Hub instalado na tela de início. Instale o app e ligue por ele.",
    bloqueado: "As notificações do Hub estão bloqueadas neste aparelho. Libere nas configurações do celular (Notificações > AEF Hub) e volte aqui.",
    desligado: "Aviso novo, votação aberta e lembrete das suas postagens, mesmo com o Hub fechado.",
    ligado: "Ligadas neste aparelho. Avisos, votações e suas postagens chegam aqui.",
  }[estado];
  return (
    <section className="aef-pwa__controle" aria-labelledby="pwa-controle-t">
      <div className="aef-pwa__controle-topo">
        <span className="aef-pwa__cartao-sino"><IconeSino /></span>
        <div>
          <h3 id="pwa-controle-t">Notificações no celular</h3>
          <p>{texto}</p>
        </div>
      </div>
      {erro && <p className="aef-pwa__erro" role="alert">{erro}</p>}
      {estado === "desligado" && <button type="button" className="aef-pwa__btn aef-pwa__btn--cheio" disabled={ocupado} onClick={ligar}>{ocupado ? "Ligando…" : "Ligar notificações"}</button>}
      {estado === "ligado" && <button type="button" className="aef-pwa__btn aef-pwa__btn--contorno" disabled={ocupado} onClick={desligar}>{ocupado ? "Desligando…" : "Desligar neste aparelho"}</button>}
    </section>
  );
}
