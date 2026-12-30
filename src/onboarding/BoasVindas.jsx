import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { NAV_ITEMS } from "@/lib/access";
import { useInstalar } from "@/pwa/pwa";
import { PassosIphone } from "@/pwa/AppInstalavel";
import { useNotificacoes } from "@/pwa/notificacoes";
import "./boasvindas.css";

// Welcome tour on a member's first visit: who we are, what each tab holds, where news shows up,
// and the phone app. Shown once per member on this device; the profile can open it again.
const chave = user => `aef_boas_vindas_v1:${(user?.email || user?.id || "").toString().toLowerCase()}`;
export const jaViuBoasVindas = user => {
  try { return !!localStorage.getItem(chave(user)); } catch { return true; }
};
const marcarVisto = user => {
  try { localStorage.setItem(chave(user), new Date().toISOString()); } catch { /* private mode: shows again next time */ }
};

const SOBRE_A_ABA = {
  dashboard: "Avisos, votações, aniversários e as próximas ações.",
  rh: "Voluntários, participação nas ações e feedbacks.",
  operacoes: "As ações, do planejamento ao relatório final.",
  financeiro: "Entradas, saídas e o resumo do caixa.",
  marketing: "Pedidos de arte e o calendário de postagens.",
  juridico: "Regimento, atas e o que precisa ser lido.",
};

const NO_SEU_PAPEL = {
  super_admin: "Como Super Admin, você cuida da plataforma: acessos, ajustes e tudo o que precisar.",
  diretoria: "Como diretoria, você vota nas votações, vê os documentos restritos e acompanha os relatórios de cada setor.",
  rh: "Como RH, você libera o acesso de quem chega, cuida das fichas dos voluntários e das ocorrências.",
  financeiro: "Como financeiro, você acompanha o caixa e avalia o plano de cada ação.",
  marketing: "Como marketing, você recebe os pedidos de arte e organiza o calendário de postagens.",
  operacoes: "Como operações, você coordena as ações, os POPs e a equipe de cada uma.",
  juridico: "Como jurídico, você cuida dos documentos da associação e do que cada um precisa ler.",
};

const primeiroNome = nome => (nome || "").trim().split(/\s+/)[0] || "";

function TelaCelular() {
  const { modo, instalar } = useInstalar();
  const { estado, ocupado, erro, ligar } = useNotificacoes();
  const [passos, setPassos] = useState(false);
  const podeNotificar = estado === "desligado";
  const nada = !modo && !podeNotificar && estado !== "ligado";
  return (
    <>
      <h2 id="aef-bv-titulo" className="aef-bv__titulo">Leve o Hub no bolso</h2>
      <p className="aef-bv__texto">A equipe usa mais pelo celular. Dois toques e você não perde nada.</p>
      <ul className="aef-bv__itens">
        {modo && (
          <li className="aef-bv__item aef-bv__item--acao">
            <img className="aef-bv__item-app" src="/icons/icon-192.png" alt="" />
            <span><strong>Instalar o app</strong><small>Abre direto da tela inicial, como um app.</small></span>
            <button type="button" className="aef-pwa__btn aef-pwa__btn--cheio" onClick={() => (modo === "android" ? instalar() : setPassos(true))}>Instalar</button>
          </li>
        )}
        {(podeNotificar || estado === "ligado") && (
          <li className="aef-bv__item aef-bv__item--acao">
            <span className="aef-bv__item-ico"><Icon name="bell" size={18} /></span>
            <span><strong>Notificações</strong><small>{estado === "ligado" ? "Ligadas neste aparelho." : "Aviso novo, votação aberta e suas postagens."}</small></span>
            {estado === "ligado"
              ? <span className="aef-bv__ok"><Icon name="check" size={16} /> Ligadas</span>
              : <button type="button" className="aef-pwa__btn aef-pwa__btn--cheio" disabled={ocupado} onClick={ligar}>{ocupado ? "Ligando…" : "Ligar"}</button>}
          </li>
        )}
        {estado === "instalar-antes" && (
          <li className="aef-bv__item">
            <span className="aef-bv__item-ico"><Icon name="bell" size={18} /></span>
            <span><strong>Notificações</strong><small>No iPhone, elas funcionam com o app instalado. Depois de instalar, ligue pelo seu perfil.</small></span>
          </li>
        )}
        {nada && (
          <li className="aef-bv__item">
            <span className="aef-bv__item-ico"><Icon name="bell" size={18} /></span>
            <span><strong>No celular</strong><small>Abra hub.amoremfoco.org no celular para instalar o app e receber as notificações.</small></span>
          </li>
        )}
      </ul>
      {erro && <p className="aef-bv__erro" role="alert">{erro}</p>}
      <p className="aef-bv__nota">Dá para fazer isso depois, pelo seu perfil.</p>
      {passos && <PassosIphone onFechar={() => setPassos(false)} />}
    </>
  );
}

export function BoasVindas({ user, onFechar }) {
  const [tela, setTela] = useState(0);
  const caixa = useRef(null);
  const toque = useRef(null);
  const abas = NAV_ITEMS.filter(item => (user?.allowedModules || []).includes(item.id));
  const papel = NO_SEU_PAPEL[user?.profileId];
  const nome = primeiroNome(user?.name);
  const TOTAL = 4;

  const fechar = () => { marcarVisto(user); onFechar(); };
  const proxima = () => (tela < TOTAL - 1 ? setTela(tela + 1) : fechar());
  const anterior = () => setTela(Math.max(0, tela - 1));

  useEffect(() => {
    const tecla = e => {
      if (e.key === "Escape") fechar();
      if (e.key === "ArrowRight") proxima();
      if (e.key === "ArrowLeft") anterior();
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  });
  useEffect(() => { caixa.current?.focus(); }, [tela]);
  useEffect(() => {
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = antes; };
  }, []);

  // swipe left/right between screens
  const inicioToque = e => { toque.current = e.touches[0].clientX; };
  const fimToque = e => {
    if (toque.current == null) return;
    const dx = e.changedTouches[0].clientX - toque.current;
    toque.current = null;
    if (dx < -50) proxima();
    if (dx > 50) anterior();
  };

  return (
    <div className="aef-bv">
      <div className="aef-bv__caixa" role="dialog" aria-modal="true" aria-labelledby="aef-bv-titulo" aria-describedby="aef-bv-passo"
        ref={caixa} tabIndex={-1} onTouchStart={inicioToque} onTouchEnd={fimToque}>
        <header className="aef-bv__topo">
          <img className="aef-bv__logo" src="/logo-branco-recorte.png" alt="Amor em Foco" />
          <button type="button" className="aef-bv__pular" onClick={fechar}>Pular</button>
        </header>

        <div className="aef-bv__corpo" key={tela}>
          <span id="aef-bv-passo" className="aef-bv__passo">{tela + 1} de {TOTAL}</span>

          {tela === 0 && (
            <>
              <h2 id="aef-bv-titulo" className="aef-bv__titulo aef-bv__titulo--grande">Que bom ter você aqui{nome ? `, ${nome}` : ""}!</h2>
              <p className="aef-bv__texto">O AEF Hub é onde a equipe do Amor em Foco organiza as ações, as pessoas e o dia a dia da associação.</p>
              <p className="aef-bv__texto">Em um minuto, a gente te mostra o caminho.</p>
            </>
          )}

          {tela === 1 && (
            <>
              <h2 id="aef-bv-titulo" className="aef-bv__titulo">Tudo num lugar só</h2>
              <p className="aef-bv__texto">Cada aba é um setor. No celular, elas ficam na barra de baixo.</p>
              <ul className="aef-bv__itens">
                {abas.map(aba => (
                  <li key={aba.id} className="aef-bv__item">
                    <span className="aef-bv__item-ico"><Icon name={aba.icon} size={18} /></span>
                    <span><strong>{aba.label}</strong><small>{SOBRE_A_ABA[aba.id]}</small></span>
                  </li>
                ))}
              </ul>
            </>
          )}

          {tela === 2 && (
            <>
              <h2 id="aef-bv-titulo" className="aef-bv__titulo">Fique por dentro</h2>
              <ul className="aef-bv__itens">
                <li className="aef-bv__item">
                  <span className="aef-bv__item-ico"><Icon name="bell" size={18} /></span>
                  <span><strong>O sino</strong><small>No início, mostra o que é novo para você: avisos, votações e pedidos.</small></span>
                </li>
                <li className="aef-bv__item">
                  <span className="aef-bv__item-ico"><Icon name="plus" size={18} /></span>
                  <span><strong>+ Criar</strong><small>Escrever um aviso, abrir uma votação ou pedir uma arte ao Marketing.</small></span>
                </li>
                <li className="aef-bv__item">
                  <span className="aef-bv__item-ico aef-bv__item-ico--letras">{user?.initials || "EU"}</span>
                  <span><strong>Seu perfil</strong><small>Toque nas suas iniciais para completar seus dados e ver suas ações.</small></span>
                </li>
                <li className="aef-bv__item">
                  <span className="aef-bv__item-ico"><Icon name="play" size={18} /></span>
                  <span><strong>Como usar</strong><small>No topo das abas tem vídeos curtos, um para cada tarefa.</small></span>
                </li>
              </ul>
              {papel && <p className="aef-bv__papel"><Icon name="star" size={16} /> {papel}</p>}
            </>
          )}

          {tela === 3 && <TelaCelular />}
        </div>

        <footer className="aef-bv__rodape">
          <div className="aef-bv__pontos" aria-hidden="true">
            {Array.from({ length: TOTAL }, (_, i) => <span key={i} className="aef-bv__ponto" data-ativo={i === tela || undefined} />)}
          </div>
          <div className="aef-bv__botoes">
            {tela > 0 && <button type="button" className="aef-pwa__btn aef-pwa__btn--leve" onClick={anterior}>Voltar</button>}
            <button type="button" className="aef-pwa__btn aef-pwa__btn--cheio aef-bv__seguir" onClick={proxima}>
              {tela === TOTAL - 1 ? "Começar" : "Próximo"} {tela < TOTAL - 1 && <Icon name="arrowRight" size={16} />}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
