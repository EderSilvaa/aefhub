import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { AULAS, AULAS_DA_ABA, aulasPara } from "@/onboarding/aulas";
import "./comousar.css";

// "Como usar": a list of short lessons on each tab, recorded in the demo (example data only).
const CHAVE_VISTAS = "aef_aulas_vistas_v1"; // on this device only
const lerVistas = () => { try { return JSON.parse(localStorage.getItem(CHAVE_VISTAS)) || []; } catch { return []; } };
const arquivo = (n, ext) => `/videos/como-usar/aula-${String(n).padStart(2, "0")}.${ext}`;

export function BotaoComoUsar({ aba, perfil }) {
  const [aberto, setAberto] = useState(false);
  const aulas = aulasPara(aba, perfil);
  if (!aulas.length) return null;
  return (
    <>
      <div className="aef-cu__linha">
        <button type="button" className="aef-cu__botao" onClick={() => setAberto(true)}>
          <Icon name="play" size={16} strokeWidth={2} /> Como usar
        </button>
      </div>
      {aberto && <JanelaComoUsar titulo={AULAS_DA_ABA[aba].titulo} aulas={aulas} onFechar={() => setAberto(false)} />}
    </>
  );
}

function JanelaComoUsar({ titulo, aulas, onFechar }) {
  const caixa = useRef(null);
  const corpo = useRef(null);
  const fechar = useRef(onFechar);
  fechar.current = onFechar;
  const [atual, setAtual] = useState(null); // null: the list
  const [vistas, setVistas] = useState(lerVistas);

  useEffect(() => {
    const antes = document.activeElement;
    caixa.current?.focus();
    const tecla = e => { if (e.key === "Escape") fechar.current(); };
    window.addEventListener("keydown", tecla);
    const rolagem = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", tecla); document.body.style.overflow = rolagem; antes?.focus?.(); };
  }, []);

  const abrir = n => { setAtual(n); corpo.current?.scrollTo({ top: 0 }); caixa.current?.focus(); };
  const marcarVista = n => {
    if (vistas.includes(n)) return;
    const novas = [...vistas, n];
    setVistas(novas);
    try { localStorage.setItem(CHAVE_VISTAS, JSON.stringify(novas)); } catch { /* private mode */ }
  };
  const proxima = atual === null ? null : aulas[aulas.indexOf(atual) + 1] ?? null;

  return (
    <div className="aef-cu" onClick={e => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="aef-cu__caixa" role="dialog" aria-modal="true" aria-labelledby="aef-cu-titulo" tabIndex={-1} ref={caixa}>
        <header className="aef-cu__topo">
          {atual !== null && (
            <button type="button" className="aef-cu__fechar aef-cu__voltar" onClick={() => abrir(null)} aria-label="Voltar para a lista de aulas"><Icon name="chevronRight" size={20} strokeWidth={2} /></button>
          )}
          <h2 id="aef-cu-titulo" className="aef-cu__titulo">{atual === null ? titulo : AULAS[atual].titulo}</h2>
          <button type="button" className="aef-cu__fechar" onClick={onFechar} aria-label="Fechar"><Icon name="x" size={20} strokeWidth={2} /></button>
        </header>
        <div className="aef-cu__corpo" ref={corpo}>
          {atual === null ? (
            <>
              <p className="aef-cu__dica">Vídeos curtos, sem som. Toque no que você quer fazer.</p>
              <ul className="aef-cu__aulas">
                {aulas.map(n => (
                  <li key={n}>
                    <button type="button" className="aef-cu__aula" onClick={() => abrir(n)}>
                      <span className="aef-cu__aula-ico"><Icon name="play" size={24} /></span>
                      <span className="aef-cu__aula-txt">
                        <strong>{AULAS[n].titulo}</strong>
                        <small>{AULAS[n].seg} segundos{vistas.includes(n) && <span className="aef-cu__vista"><Icon name="check" size={13} strokeWidth={2.4} /> Já vista</span>}</small>
                      </span>
                      <Icon name="chevronRight" size={16} strokeWidth={2} />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <Aula key={atual} n={atual} proxima={proxima} onVista={() => marcarVista(atual)} onProxima={() => abrir(proxima)} onLista={() => abrir(null)} />
          )}
        </div>
      </div>
    </div>
  );
}

function Aula({ n, proxima, onVista, onProxima, onLista }) {
  const aula = AULAS[n];
  const [erro, setErro] = useState(false);
  return (
    <div className="aef-cu__player" data-larga={aula.larga || undefined}>
      {erro
        ? <p className="aef-cu__erro">Não deu para carregar o vídeo agora. Confira a internet e tente de novo. O passo a passo está aqui embaixo.</p>
        : <video className="aef-cu__video" src={arquivo(n, "mp4")} poster={arquivo(n, "jpg")} aria-label={`Vídeo: ${aula.titulo}`}
            controls autoPlay muted playsInline preload="metadata" onEnded={onVista} onError={() => setErro(true)} />}
      <div className="aef-cu__lado">
        <h3 className="aef-cu__sub">Passo a passo</h3>
        <ol className="aef-cu__lista">{aula.passos.map(t => <li key={t}><span>{t}</span></li>)}</ol>
        <button type="button" className="aef-cu__proxima" onClick={proxima === null ? onLista : onProxima}>
          {proxima === null ? "Voltar para a lista" : <span><small>Próxima aula</small>{AULAS[proxima].titulo}</span>}
          <Icon name="chevronRight" size={18} strokeWidth={2} />
        </button>
      </div>
    </div>
  );
}
