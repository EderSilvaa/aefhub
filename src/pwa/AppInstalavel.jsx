import { useEffect, useState } from "react";
import { ehSafariIphone, useInstalar, useNovaVersao } from "./pwa";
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
