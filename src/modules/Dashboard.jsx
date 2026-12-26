import { useEffect, useState } from "react";
import { tarefasDoPop } from "@/modules/POPEditor";
import { RelatorioSetor } from "@/modules/RelatorioSetor";
import { supabase } from "@/lib/supabase";
import { Icon } from "@/components/Icon";
import { criarDemanda, listDemandas, listPosts, marketingDateKey, marketingErrorMessage, tempoRelativo } from "@/data/marketing";
import { listDocumentos } from "@/data/juridico";
import { listAcoes, listEquipe } from "@/data/acoes";
import { contarInscritos, fechamentoDe } from "@/data/inscricoes";
import { useVoluntarios } from "@/data/VoluntariosContext";
import { canAccessModule, getInitials } from "@/lib/access";
import { ehPresidencia, listPareceres, podeAvaliarPlano } from "@/data/planos";
import { ParecerPlano } from "@/modules/PlanoAcao";
import { apurar, listVotacoes, meuVoto, possoVotar } from "@/data/votacoes";
import { ModalVotacao, NovaVotacao, prazoVotacao } from "@/modules/Votacoes";
import { avisosVistosEm, listAvisos, marcarAvisosVistos } from "@/data/avisos";
import { ApagarAviso, NovoAviso } from "@/modules/Avisos";
import { listReacoes, reagir } from "@/data/reacoes";
import { ehAniversario } from "@/lib/aniversario";
import { ChapeuAniversario } from "@/components/ChapeuAniversario";
import { estaOnline, useOnline, vistoLabel } from "@/lib/online";
import "../dashboard.css";

// ─── DASHBOARD ────────────────────────────────────────────────────────────────
export function BalanceCard({ onClick, mobile }) {
  const [visible, setVisible] = useState(false);
  // the real app has no bank entries yet: say so instead of showing a R$ 0,00 that looks like a balance
  if (supabase) {
    return (
      <div className="aef-dash__balance">
        <div className="aef-dash__balance-head">
          <div>
            <h2 className="aef-dash__balance-title">Resumo financeiro</h2>
            <p className="aef-dash__balance-note">Os lançamentos ainda não estão no Hub</p>
          </div>
        </div>
        <div className="aef-dash__amount"><span>—</span></div>
        <div className="aef-dash__flows">
          <p className="aef-dash__balance-note">Saldo, entradas e saídas aparecem aqui quando o Financeiro começar a registrar no Hub.</p>
          <button type="button" className="aef-dash__btn aef-dash__btn--on-accent" onClick={onClick}>Abrir Financeiro</button>
        </div>
      </div>
    );
  }
  return (
    <div className="aef-dash__balance">
      <div className="aef-dash__balance-head">
        <div>
          <h2 className="aef-dash__balance-title">Resumo financeiro</h2>
          <p className="aef-dash__balance-note">Valores de exemplo (modo demonstração)</p>
        </div>
        <button type="button" className="aef-dash__btn aef-dash__btn--on-accent" aria-label={visible ? "Ocultar valores financeiros" : "Mostrar valores financeiros"} aria-pressed={visible} onClick={() => setVisible(value => !value)}>
          <span aria-hidden="true"><Icon name="eye" size={15} /></span>{visible ? "Ocultar" : "Mostrar"}
        </button>
      </div>
      <div className="aef-dash__amount" aria-live="polite">
        <span>{visible ? "R$ 3.847,20" : "R$ ••••••"}</span>
      </div>
      <div className="aef-dash__flows">
        <dl className="aef-dash__flow-list">
          <div className="aef-dash__flow aef-dash__flow--in"><dt>Entradas</dt><dd>{visible ? "+ R$ 1.200,00" : "••••••"}</dd></div>
          <div className="aef-dash__flow aef-dash__flow--out"><dt>Saídas</dt><dd>{visible ? "− R$ 430,50" : "••••••"}</dd></div>
        </dl>
        <button type="button" className="aef-dash__btn aef-dash__btn--on-accent" onClick={onClick}>Abrir Financeiro</button>
      </div>
    </div>
  );
}

export const MURAL_TIPOS = {
  acao_iniciada: { icon: "settings", tone: "green", label: "Ação" },
  acao_nova: { icon: "settings", tone: "green", label: "Ação nova" },
  inscricoes_fechadas: { icon: "users", tone: "teal", label: "Inscrições" },
  votacao: { icon: "shield", tone: "amber", label: "Votação" },
  aviso: { icon: "bell", tone: "blue", label: "Aviso" },
  tempo_casa: { icon: "star", tone: "amber", label: "Tempo de casa" },
  aniversario: { icon: "heart", tone: "red", label: "Aniversário" },
  fotos: { icon: "camera", tone: "blue", label: "Marketing" },
  doc: { icon: "file", tone: "red", label: "Documentos" },
  voluntario: { icon: "users", tone: "purple", label: "RH" },
  acao_concluida: { icon: "check", tone: "neutral", label: "Ação" },
  doacao: { icon: "dollar", tone: "green", label: "Financeiro" },
  demanda_marketing: { icon: "camera", tone: "teal", label: "Marketing" },
};

// "há 2h", "ontem"; older than a month shows the date
const quandoFoi = iso => (Date.now() - new Date(iso).getTime() > 30 * 86400000
  ? new Date(iso).toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" })
  : tempoRelativo(iso));

// What really happened, from the data each person can see: actions, documents, sign-ups from the site.
// Actions whose sign-ups closed in the last two weeks (the Mural shows how many signed up).
const fechadasRecentes = acoes => acoes.filter(a => {
  const fechou = a.status !== "cancelada" && fechamentoDe(a);
  return fechou && Date.now() - new Date(fechou).getTime() < 14 * 86400000;
});

function eventosReais({ acoes, documentos, voluntarios, votacoes = [], avisos = [], equipe = [], nomeMembro, inscritosPorAcao = {} }) {
  const hoje = new Date().toLocaleDateString("sv-SE");
  const eventos = [];
  for (const a of acoes) {
    // a new action: who created it, for the first two weeks
    if (a.criadoEm && Date.now() - new Date(a.criadoEm).getTime() < 14 * 86400000 && a.status !== "cancelada") {
      const quando = a.dataISO ? a.dataISO.split("-").reverse().slice(0, 2).join("/") : "";
      eventos.push({ id: `acao-nova-${a.id}`, tipo: "acao_nova", autorId: a.criadoPor || null, autor: (a.criadoPor && nomeMembro(a.criadoPor)) || a.responsavel || "Operações",
        texto: "criou a ação", alvo: a.nome, quando: a.criadoEm, destaque: [quando, a.local].filter(Boolean).join(" · "), acao: a });
    }
    if (a.relatorio?.finalizadaEm) {
      // the impact, from the final report: people served and volunteers present
      const publico = Number(a.relatorio.publico) || 0;
      const presentes = a.frequencia?.presentes || 0;
      const impacto = [publico && `${publico.toLocaleString("pt-BR")} ${publico === 1 ? "pessoa atendida" : "pessoas atendidas"}`, presentes && `${presentes} ${presentes === 1 ? "voluntário" : "voluntários"}`].filter(Boolean).join(" · ");
      eventos.push({ id: `acao-fim-${a.id}`, tipo: "acao_concluida", autor: a.relatorio.finalizadaPor || "Coordenação", texto: "finalizou a ação", alvo: a.nome, quando: a.relatorio.finalizadaEm, destaque: impacto });
    } else if (!["concluída", "cancelada"].includes(a.status) && a.dataISO === hoje) {
      eventos.push({ id: `acao-dia-${a.id}`, tipo: "acao_iniciada", autor: a.responsavel || "Operações", texto: "está com ação hoje:", alvo: a.nome, quando: `${a.dataISO}T08:00:00` });
    }
  }
  // sign-ups closed: how many people signed up
  for (const a of fechadasRecentes(acoes)) {
    const n = inscritosPorAcao[a.id];
    if (n == null) continue;
    eventos.push({ id: `insc-fim-${a.id}`, tipo: "inscricoes_fechadas", semPessoa: true, autor: "Inscrições encerradas:", texto: "", alvo: a.nome,
      quando: fechamentoDe(a), destaque: `${n} ${n === 1 ? "pessoa se inscreveu" : "pessoas se inscreveram"}`, acao: a });
  }
  for (const d of documentos) {
    if (!d.enviadoEm || !d.vigente) continue;
    eventos.push({ id: `doc-${d.id}`, tipo: "doc", autorId: d.enviadoPor || null, autor: (d.enviadoPor && nomeMembro(d.enviadoPor)) || d.responsavel || "Alguém", texto: d.versaoDe ? "enviou nova versão de" : "enviou o documento", alvo: d.nome, quando: d.enviadoEm });
  }
  for (const v of voluntarios) {
    if (v.origem !== "site" || !v.cadastradoEm) continue;
    eventos.push({ id: `vol-${v.id}`, tipo: "voluntario", semPessoa: true, autor: v.name, texto: "se inscreveu pelo site", alvo: v.interesseSite ? `para ${v.interesseSite}` : "como voluntário", quando: v.cadastradoEm });
  }
  // house anniversaries: shown from the day itself for 3 days
  const inicioDoDia = new Date(); inicioDoDia.setHours(0, 0, 0, 0);
  // birthdays: on the day itself, at the top of the Mural
  for (const m of equipe) {
    if (!ehAniversario(m.aniversario)) continue;
    eventos.push({ id: `niver-${m.id}-${inicioDoDia.getFullYear()}`, tipo: "aniversario", autorId: m.id, autor: "Hoje é aniversário de", texto: "", alvo: `${m.nome}! Feliz aniversário 🎂🎉`, quando: `${inicioDoDia.toLocaleDateString("sv-SE")}T23:59:59`, tempoFixo: "hoje" });
  }
  for (const m of equipe) {
    if (!m.noAmorDesde) continue;
    const [ano, mes, dia] = m.noAmorDesde.split("-").map(Number);
    for (const y of [inicioDoDia.getFullYear(), inicioDoDia.getFullYear() - 1]) {
      const data = new Date(y, mes - 1, dia);
      const dias = Math.round((inicioDoDia - data) / 86400000);
      const anos = y - ano;
      if (anos >= 1 && dias >= 0 && dias < 3) {
        eventos.push({ id: `casa-${m.id}-${y}`, tipo: "tempo_casa", autorId: m.id, autor: m.nome, texto: dias === 0 ? "completa hoje" : "completou", alvo: `${anos} ${anos === 1 ? "ano" : "anos"} no Amor em Foco 🎉`, quando: `${data.toLocaleDateString("sv-SE")}T23:59:00`, tempoFixo: dias === 0 ? "hoje" : dias === 1 ? "ontem" : "há 2 dias" });
      }
    }
  }
  for (const a of avisos) {
    if (a.fixado) continue; // pinned ones sit at the top of the Mural
    eventos.push({ id: `avi-${a.id}`, tipo: "aviso", autorId: a.criadoPor, autor: nomeMembro(a.criadoPor) || "Alguém", texto: "avisou:", alvo: a.texto, quando: a.criadoEm, aviso: a });
  }
  for (const v of votacoes) {
    eventos.push({ id: `vot-${v.id}`, tipo: "votacao", autorId: v.criadaPor, autor: nomeMembro(v.criadaPor) || "Alguém", texto: "abriu votação:", alvo: v.titulo, quando: v.criadaEm, votacao: v });
    const r = apurar(v);
    if (r.encerrada) eventos.push({ id: `vot-fim-${v.id}`, tipo: "votacao", autor: "Votação encerrada", texto: r.aprovada ? "· aprovada:" : "· reprovada:", alvo: v.titulo, quando: v.encerradaEm || v.encerraEm, votacao: v });
  }
  return eventos;
}

// "3 online agora" under the greeting: the faces of who has the Hub open; tapping lists the
// whole team, online first, then the others with when they last used the Hub.
function EquipeOnline({ equipe, user }) {
  const online = useOnline();
  const [aberto, setAberto] = useState(false);
  if (!equipe.length) return null;
  const on = equipe.filter(m => estaOnline(online, m.id));
  const off = equipe.filter(m => !estaOnline(online, m.id)).sort((a, b) => (b.vistoEm || "").localeCompare(a.vistoEm || ""));
  const foto = m => (m.fotoUrl ? <img src={m.fotoUrl} alt="" loading="lazy" /> : getInitials(m.nome));
  const pessoa = (m, ligado) => (
    <li key={m.id}>
      <span className="aef-online__avatar" aria-hidden="true">{foto(m)}{ligado && <span className="aef-online-dot" />}</span>
      <span className="aef-online__quem">
        <strong>{m.nome}{String(m.id) === String(user?.id) ? " (você)" : ""}</strong>
        <small>{ligado ? "Online agora" : (vistoLabel(m.vistoEm) || "Ainda não entrou no Hub")}</small>
      </span>
    </li>
  );
  return (
    <div className="aef-online">
      <button type="button" className="aef-online__btn" aria-expanded={aberto} aria-haspopup="dialog" onClick={() => setAberto(o => !o)}>
        {on.length > 0 && <span className="aef-online__fotos" aria-hidden="true">{on.slice(0, 4).map(m => <span key={m.id} className="aef-online__mini">{foto(m)}</span>)}</span>}
        <span className="aef-online__ponto" aria-hidden="true" />
        {on.length} online agora
        <span className="aef-online__seta" aria-hidden="true">{aberto ? "▴" : "▾"}</span>
      </button>
      {aberto && (
        <>
          <div className="aef-dash__criar-fundo" onClick={() => setAberto(false)} />
          <div className="aef-online__lista" role="dialog" aria-label="Quem está no Hub">
            <p className="aef-online__titulo">Online agora · {on.length}</p>
            <ul>{on.map(m => pessoa(m, true))}</ul>
            {off.length > 0 && <><p className="aef-online__titulo">Fora do Hub</p><ul>{off.map(m => pessoa(m, false))}</ul></>}
          </div>
        </>
      )}
    </div>
  );
}

export function Mural({ novaDemanda, votacoes, avisos = [], user, onAbrirVotacao, onAbrirAcao, onAvisosMudou }) {
  const online = useOnline();
  const voluntarios = useVoluntarios();
  const [acoes, setAcoes] = useState([]);
  const [documentos, setDocumentos] = useState([]);
  const [equipe, setEquipe] = useState([]);
  useEffect(() => {
    let alive = true;
    listAcoes().then(rows => { if (alive) setAcoes(rows); }).catch(() => {});
    listDocumentos().then(rows => { if (alive) setDocumentos(rows); }).catch(() => {});
    listEquipe().then(rows => { if (alive) setEquipe(rows); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const [inscritosPorAcao, setInscritosPorAcao] = useState({});
  useEffect(() => {
    let alive = true;
    contarInscritos(fechadasRecentes(acoes).map(a => a.id)).then(c => { if (alive) setInscritosPorAcao(c); }).catch(() => {});
    return () => { alive = false; };
  }, [acoes]);
  const nomeMembro = id => equipe.find(m => Number(m.id) === Number(id))?.nome || "";
  const [expandido, setExpandido] = useState(false);
  const [reacoes, setReacoes] = useState({});
  useEffect(() => {
    let alive = true;
    const carregar = () => listReacoes().then(r => { if (alive) setReacoes(r); }).catch(() => {});
    carregar();
    const t = setInterval(carregar, 60000);
    return () => { alive = false; clearInterval(t); };
  }, []);
  const eu = Number(user?.id);
  const curtir = async alvo => {
    const ligar = !(reacoes[alvo] || []).includes(eu);
    setReacoes(prev => ({ ...prev, [alvo]: ligar ? [...(prev[alvo] || []), eu] : (prev[alvo] || []).filter(id => id !== eu) }));
    try { await reagir(alvo, user, ligar); } catch { listReacoes().then(setReacoes).catch(() => {}); }
  };
  const coracao = alvo => {
    const quem = reacoes[alvo] || [];
    const meu = quem.includes(eu);
    const nomes = quem.map(id => (id === eu ? "Você" : nomeMembro(id))).filter(Boolean);
    return (
      <button type="button" className="aef-dash__like" aria-pressed={meu}
        aria-label={meu ? "Tirar curtida" : "Curtir"} title={nomes.length ? `Curtiram: ${nomes.join(", ")}` : "Curtir"}
        onClick={e => { e.stopPropagation(); curtir(alvo); }}>
        <Icon name="heart" size={15} strokeWidth={2} />{quem.length > 0 && <span>{quem.length}</span>}
      </button>
    );
  };
  const [demandasMarketing, setDemandas] = useState([]);
  useEffect(() => {
    let alive = true;
    listDemandas().then(rows => { if (alive) setDemandas(rows); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  // a request sent from the "Pedir ao Marketing" button shows up at the top right away
  useEffect(() => {
    if (novaDemanda) setDemandas(prev => [novaDemanda, ...prev.filter(d => d.id !== novaDemanda.id)]);
  }, [novaDemanda]);
  const atividadesMarketing = demandasMarketing.flatMap((demanda) => {
    const solicitacao = {
      id: `marketing-request-${demanda.id}`,
      tipo: "demanda_marketing",
      autor: demanda.solicitante || demanda.setor,
      texto: "solicitou ao Marketing:",
      alvo: demanda.titulo,
      tempo: demanda.tempoSolicitacao || "recentemente",
      quando: demanda.createdAt,
    };
    if (demanda.status === "brief_recebido") return [solicitacao];
    const statusTexto = {
      em_producao: "iniciou a produção de",
      em_aprovacao: "enviou para aprovação:",
      entregue: "concluiu a demanda",
    }[demanda.status] || "atualizou a demanda";
    return [{
      id: `marketing-status-${demanda.id}-${demanda.status}`,
      tipo: "demanda_marketing",
      autor: "Equipe de Marketing",
      texto: statusTexto,
      alvo: demanda.titulo,
      tempo: demanda.tempoAtualizacao || "recentemente",
      quando: demanda.updatedAt,
    }, solicitacao];
  });
  // newest first
  const reais = [...atividadesMarketing, ...eventosReais({ acoes, documentos, voluntarios: supabase ? voluntarios : [], votacoes, avisos, equipe, nomeMembro, inscritosPorAcao })]
    .map(ev => ({ ...ev, tempo: ev.tempoFixo || (ev.quando ? quandoFoi(ev.quando) : ev.tempo) }))
    .sort((a, b) => String(b.quando || "").localeCompare(String(a.quando || "")))
    .slice(0, 40);
  const eventosMural = reais;
  const fixados = avisos.filter(a => a.fixado);
  const podeApagar = a => a.criadoPor === Number(user?.id) || user?.profileId === "super_admin";
  // a team member did it: their photo (or initials); otherwise the sector icon
  const avatarDe = (ev, cfg) => {
    const membro = ev.semPessoa ? null
      : equipe.find(m => (ev.autorId != null && Number(m.id) === Number(ev.autorId)) || (ev.autor && m.nome === ev.autor));
    if (!membro) return <span className="aef-dash__icon" aria-hidden="true"><Icon name={cfg.icon} size={18} strokeWidth={2} /></span>;
    return (
      <span className="aef-dash__avatar-wrap">
        <span className="aef-dash__avatar" aria-hidden="true">
          {membro.fotoUrl ? <img src={membro.fotoUrl} alt="" loading="lazy" /> : getInitials(membro.nome)}
        </span>
        {ehAniversario(membro.aniversario) && <span className="aef-dash__avatar-hat"><ChapeuAniversario size={16} title={`Hoje é aniversário de ${membro.nome}!`} /></span>}
        {estaOnline(online, membro.id) && <span className="aef-online-dot" title={`${membro.nome} está online`} />}
      </span>
    );
  };
  const limite = expandido ? eventosMural.length : 8;
  const visiveis = eventosMural.slice(0, limite);
  const restantes = eventosMural.length - limite;

  return (
    <div className="aef-dash__panel aef-dash__mural">
      <div className="aef-dash__mural-head">
        <div>
          <h2 className="aef-dash__h2">Mural</h2>
          <p className="aef-dash__hint">Movimentações de todos os setores</p>
        </div>
      </div>
      {fixados.length > 0 && (
        <ul className="aef-avi__fixados" aria-label="Avisos fixados">
          {fixados.map(a => (
            <li key={a.id} className="aef-avi__fixado">
              {avatarDe({ autorId: a.criadoPor }, MURAL_TIPOS.aviso)}
              <div>
                <p className="aef-avi__meta"><strong>{nomeMembro(a.criadoPor) || "Alguém"}</strong> · {quandoFoi(a.criadoEm)} <span className="aef-avi__pin">Fixado</span></p>
                <p className="aef-avi__texto">{a.texto}</p>
                <div className="aef-dash__event-foot">
                  {coracao(`avi-${a.id}`)}
                  {podeApagar(a) && <ApagarAviso aviso={a} onApagado={onAvisosMudou} />}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {eventosMural.length === 0 && fixados.length === 0 && <p className="aef-dash__hint">Nada por aqui ainda. Ações, documentos, pedidos ao Marketing e inscrições do site aparecem no Mural.</p>}
      <ul className="aef-dash__feed">
        {visiveis.map((ev) => {
          const cfg = MURAL_TIPOS[ev.tipo] || MURAL_TIPOS.doc;
          const clicavel = !!ev.votacao || !!(ev.acao && onAbrirAcao);
          const abrir = ev.votacao ? () => onAbrirVotacao(ev.votacao.id) : ev.acao && onAbrirAcao ? () => onAbrirAcao(ev.acao) : undefined;
          const falta = !!ev.votacao && !apurar(ev.votacao).encerrada && possoVotar(ev.votacao, user) && !meuVoto(ev.votacao, user);
          return (
            <li key={ev.id} className="aef-dash__event" data-tone={cfg.tone} data-tipo={ev.tipo} data-clickable={clicavel ? "true" : undefined} onClick={abrir}>
              {avatarDe(ev, cfg)}
              <div>
                <p className={ev.aviso ? "aef-dash__event-text aef-dash__event-text--full" : "aef-dash__event-text"}>
                  <span className="aef-dash__event-who">{ev.autor}</span>
                  <span className="aef-dash__event-verb"> {ev.texto} </span>
                  <span className="aef-dash__event-what">{ev.alvo}</span>
                </p>
                {ev.destaque && <p className="aef-dash__event-destaque">{ev.destaque}</p>}
                <div className="aef-dash__event-foot">
                  <p className="aef-dash__event-sector">{cfg.label}</p>
                  {coracao(ev.id)}
                </div>
              </div>
              <div className="aef-dash__event-side">
                <span className="aef-dash__event-time">{ev.tempo}</span>
                {ev.aviso && podeApagar(ev.aviso) && <ApagarAviso aviso={ev.aviso} onApagado={onAvisosMudou} />}
                {falta && (
                  <button type="button" className="aef-dash__btn aef-dash__btn--vote" onClick={(e) => { e.stopPropagation(); onAbrirVotacao(ev.votacao.id); }}>Votar</button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {(restantes > 0 || (expandido && eventosMural.length > 8)) && (
        <div className="aef-dash__mural-more">
          {restantes > 0
            ? <button type="button" className="aef-dash__btn aef-dash__btn--quiet" onClick={() => setExpandido(true)}>Ver mais {restantes} {restantes === 1 ? "atividade" : "atividades"}</button>
            : <button type="button" className="aef-dash__btn aef-dash__btn--quiet aef-dash__btn--muted" onClick={() => setExpandido(false)}>Mostrar menos</button>}
        </div>
      )}
    </div>
  );
}

// "Pedir ao Marketing": any sector asks Marketing for a piece, from the top of the dashboard.
function PedidoMarketing({ user, onClose, onEnviado }) {
  const [pedido, setPedido] = useState({ titulo: "", formato: "Post estático", prioridade: "media", prazo: "", descricao: "" });
  const [pedidoMsg, setPedidoMsg] = useState("");
  const [enviando, setEnviando] = useState(false);
  useEffect(() => {
    const fechar = e => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", fechar);
    return () => window.removeEventListener("keydown", fechar);
  }, [onClose]);
  const enviarPedido = async event => {
    event.preventDefault();
    if (!pedido.titulo.trim() || !pedido.prazo) { setPedidoMsg("Diga o que precisa e o prazo."); return; }
    setEnviando(true);
    try {
      const nova = await criarDemanda({ ...pedido, setor: user?.department || user?.profileLabel || "" }, user);
      onEnviado(nova);
    } catch (e) {
      setPedidoMsg(marketingErrorMessage(e));
      setEnviando(false);
    }
  };
  return (
    <div className="aef-ops aef-ops__scrim" onClick={onClose}>
      <div className="aef-ops__dialog" role="dialog" aria-modal="true" aria-labelledby="pedido-title" onClick={e => e.stopPropagation()}>
        <div className="aef-ops__dialog-head" style={{ alignItems: "center" }}>
          <h2 id="pedido-title" className="aef-ops__dialog-title">Pedir ao Marketing</h2>
          <button type="button" className="aef-ops__btn aef-ops__btn--outline" onClick={onClose}>Fechar</button>
        </div>
        <div className="aef-ops__dialog-body">
        <form className="aef-dash__pedido aef-dash__pedido--modal" onSubmit={enviarPedido}>
          <label className="aef-dash__field">
            <span>O que você precisa?</span>
            <input value={pedido.titulo} maxLength={120} onChange={e => setPedido(p => ({ ...p, titulo: e.target.value }))} placeholder="Ex.: arte de convocação para o Sopão" autoFocus />
          </label>
          <div className="aef-dash__pedido-row">
            <label className="aef-dash__field">
              <span>Formato</span>
              <select value={pedido.formato} onChange={e => setPedido(p => ({ ...p, formato: e.target.value }))}>
                {["Post estático", "Story", "Carrossel", "Vídeo", "Campanha", "Cobertura de ação", "Outro"].map(f => <option key={f}>{f}</option>)}
              </select>
            </label>
            <label className="aef-dash__field">
              <span>Prazo</span>
              <input type="date" value={pedido.prazo} min={new Date().toLocaleDateString("sv-SE")} onChange={e => setPedido(p => ({ ...p, prazo: e.target.value }))} />
            </label>
          </div>
          <label className="aef-dash__field">
            <span>Detalhes (opcional)</span>
            <textarea rows={2} value={pedido.descricao} onChange={e => setPedido(p => ({ ...p, descricao: e.target.value }))} />
          </label>
          {pedidoMsg && <p className="aef-dash__hint" role="alert">{pedidoMsg}</p>}
          <div className="aef-dash__pedido-row aef-dash__pedido-acoes">
            <button type="button" className="aef-dash__btn aef-dash__btn--quiet" onClick={onClose}>Cancelar</button>
            <button type="submit" className="aef-dash__btn aef-dash__btn--primary" disabled={enviando}>{enviando ? "Enviando…" : "Enviar pedido"}</button>
          </div>
        </form>
        </div>
      </div>
    </div>
  );
}

// Notificações: o que espera uma resposta de quem está logado (hoje, os Planos de Ação
// aguardando o parecer dela, do Financeiro ou da Presidência; Regimento, art. 59: até 5 dias). Fica num sino no topo
// do painel e abre num modal, para o painel não encher de avisos.
function usePendencias(user) {
  const [planos, setPlanos] = useState([]);
  const avalia = podeAvaliarPlano(user) || ehPresidencia(user);
  useEffect(() => {
    if (!avalia) return undefined;
    let alive = true;
    listAcoes().then(async lista => {
      const quem = await listPareceres(lista, user);
      if (alive) setPlanos(lista.filter(a => a.planoStatus === "enviado" && a.status !== "cancelada" && quem[a.id]?.posso).map(a => ({ ...a, daPresidencia: quem[a.id].daPresidencia })));
    }).catch(() => {});
    return () => { alive = false; };
  }, [avalia, user]);
  return [planos, setPlanos];
}

// Documentos vigentes com validade vencida ou vencendo nos próximos 30 dias, para quem cuida do Jurídico.
function useDocsVencendo(user) {
  const [docs, setDocs] = useState([]);
  const cuida = canAccessModule(user, "juridico");
  useEffect(() => {
    if (!cuida) return undefined;
    let alive = true;
    const limite = new Date(Date.now() + 30 * 86400000).toLocaleDateString("sv-SE");
    listDocumentos().then(rows => {
      if (alive) setDocs(rows.filter(d => d.vigente && d.validade && d.validade <= limite).sort((a, b) => a.validade.localeCompare(b.validade)));
    }).catch(() => {});
    return () => { alive = false; };
  }, [cuida]);
  return docs;
}

function prazoDocumento(validade) {
  const hoje = new Date(new Date().toLocaleDateString("sv-SE") + "T00:00:00");
  const dias = Math.round((new Date(validade + "T00:00:00") - hoje) / 86400000);
  if (dias < 0) return { texto: dias === -1 ? "Venceu ontem" : `Venceu há ${-dias} dias`, vencido: true };
  if (dias === 0) return { texto: "Vence hoje", vencido: true };
  return { texto: dias === 1 ? "Vence amanhã" : `Vence em ${dias} dias`, vencido: false };
}

function Notificacoes({ user, planos, setPlanos, documentos = [], votacoes = [], avisos = [], postsNovos = [], postsChegando = [], hojeKey = "", onAbrirCalendario, nomeMembro = () => "", onAbrirVotacao, onAbrirJuridico, onClose }) {
  const [avaliando, setAvaliando] = useState(null);
  const [aviso, setAviso] = useState("");
  useEffect(() => {
    const fechar = e => { if (e.key === "Escape" && !avaliando) onClose(); };
    window.addEventListener("keydown", fechar);
    return () => window.removeEventListener("keydown", fechar);
  }, [avaliando, onClose]);
  const diasDesde = iso => Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  return (
    <div className="aef-ops aef-ops__scrim" onClick={onClose}>
      <div className="aef-ops__dialog aef-dash__notif" role="dialog" aria-modal="true" aria-labelledby="notif-title" onClick={e => e.stopPropagation()}>
        <div className="aef-ops__dialog-head">
          <h2 id="notif-title" className="aef-ops__dialog-title">Notificações</h2>
          <button type="button" className="aef-ops__btn aef-ops__btn--outline" onClick={onClose} autoFocus>Fechar</button>
        </div>
        <div className="aef-ops__dialog-body">
        {aviso && <p className="aef-dash__notif-aviso" role="status">{aviso}</p>}
        {avisos.length > 0 && (
          <section aria-labelledby="notif-avisos" className="aef-dash__notif-sec">
            <h3 id="notif-avisos" className="aef-dash__notif-group">Avisos novos <span className="aef-dash__pending">{avisos.length}</span></h3>
            <ul className="aef-avi__notif">
              {avisos.map(a => (
                <li key={a.id}>
                  <p className="aef-avi__meta"><strong>{nomeMembro(a.criadoPor) || "Alguém"}</strong> · {quandoFoi(a.criadoEm)}</p>
                  <p className="aef-avi__texto">{a.texto}</p>
                </li>
              ))}
            </ul>
          </section>
        )}
        {votacoes.length > 0 && (
          <section aria-labelledby="notif-votos" className="aef-dash__notif-sec">
            <h3 id="notif-votos" className="aef-dash__notif-group">Votações esperando seu voto <span className="aef-dash__pending">{votacoes.length}</span></h3>
            <ul className="aef-dash__planos-list">
              {votacoes.map(v => (
                <li key={v.id}>
                  <div>
                    <strong>{v.titulo}</strong>
                    <span className="aef-dash__hint">{prazoVotacao(v).replace(/^e/, "E")}</span>
                  </div>
                  <button type="button" className="aef-dash__btn aef-dash__btn--primary" onClick={() => onAbrirVotacao(v.id)}>Votar</button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {(postsNovos.length > 0 || postsChegando.length > 0) && (
          <section aria-labelledby="notif-posts" className="aef-dash__notif-sec">
            <h3 id="notif-posts" className="aef-dash__notif-group">Suas postagens <span className="aef-dash__pending">{postsNovos.length + postsChegando.length}</span></h3>
            <ul className="aef-dash__planos-list">
              {[...postsNovos.map(p => [p, "nova"]), ...postsChegando.map(p => [p, "chegando"])].map(([p, tipo]) => {
                const amanha = marketingDateKey(new Date(Date.now() + 86400000));
                const quandoTxt = p.scheduledDate === hojeKey ? "Hoje" : p.scheduledDate === amanha ? "Amanhã" : p.scheduledDate ? p.scheduledDate.split("-").reverse().slice(0, 2).join("/") : "";
                return (
                  <li key={`${tipo}-${p.id}`}>
                    <div>
                      <strong>{p.acao}</strong>
                      <span className="aef-dash__hint">
                        {tipo === "nova" ? `${nomeMembro(p.criadoPor) || "Alguém"} colocou você nesta postagem · ` : ""}{p.canal}{quandoTxt ? ` · ${quandoTxt}${p.scheduledTime ? ` às ${p.scheduledTime}` : ""}` : ""}
                      </span>
                      {tipo === "chegando" && <span className={p.scheduledDate === hojeKey ? "aef-dash__notif-late" : "aef-dash__notif-soon"}>{p.scheduledDate === hojeKey ? "É hoje" : "É amanhã"}</span>}
                    </div>
                    <button type="button" className="aef-dash__btn aef-dash__btn--quiet" onClick={() => onAbrirCalendario(p)}>Ver no calendário</button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {avisos.length === 0 && votacoes.length === 0 && planos.length === 0 && documentos.length === 0 && postsNovos.length === 0 && postsChegando.length === 0 && <p className="aef-dash__notif-empty">Nada esperando por você agora.</p>}
        {planos.length > 0 && (
          <section aria-labelledby="notif-planos" className="aef-dash__notif-sec">
            <h3 id="notif-planos" className="aef-dash__notif-group">Planos de Ação aguardando parecer <span className="aef-dash__pending">{planos.length}</span></h3>
            <ul className="aef-dash__planos-list">
              {planos.map(a => {
                const dias = a.planoEnviadoEm ? diasDesde(a.planoEnviadoEm) : 0;
                return (
                  <li key={a.id}>
                    <div>
                      <strong>{a.nome}</strong>
                      <span className="aef-dash__hint">
                        Ação em {a.data}{a.responsavel ? ` · ${a.responsavel}` : ""} · enviado {dias <= 0 ? "hoje" : dias === 1 ? "ontem" : `há ${dias} dias`}
                      </span>
                      {dias >= 5 && <span className="aef-dash__notif-late">Prazo de 5 dias vencido</span>}
                    </div>
                    <button type="button" className="aef-dash__btn aef-dash__btn--primary" onClick={() => { setAviso(""); setAvaliando(a); }}>Dar parecer</button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {documentos.length > 0 && (
          <section aria-labelledby="notif-docs" className="aef-dash__notif-sec">
            <h3 id="notif-docs" className="aef-dash__notif-group">Documentos vencidos ou vencendo <span className="aef-dash__pending">{documentos.length}</span></h3>
            <ul className="aef-dash__planos-list">
              {documentos.map(d => {
                const prazo = prazoDocumento(d.validade);
                return (
                  <li key={d.id}>
                    <div>
                      <strong>{d.nome.replace(/\.pdf$/i, "")}</strong>
                      <span className="aef-dash__hint">Validade {d.validade.split("-").reverse().join("/")}{d.responsavel ? ` · ${d.responsavel}` : ""}</span>
                      <span className={prazo.vencido ? "aef-dash__notif-late" : "aef-dash__notif-soon"}>{prazo.texto}</span>
                    </div>
                    <button type="button" className="aef-dash__btn aef-dash__btn--quiet" onClick={onAbrirJuridico}>Abrir no Jurídico</button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        </div>
      </div>
      {avaliando && (
        <div onClick={e => e.stopPropagation()}>
          <ParecerPlano acao={avaliando} user={user} daPresidencia={avaliando.daPresidencia} onClose={() => setAvaliando(null)}
            onDone={(atualizada, problema) => {
              setAvaliando(null);
              setPlanos(prev => prev.filter(a => a.id !== atualizada.id));
              setAviso(problema || `Parecer registrado: ${atualizada.nome}. O plano foi arquivado em Documentos.`);
            }} />
        </div>
      )}
    </div>
  );
}

// The actions that need attention now: happening, about to happen, or past and not finished.
function AcoesEmAndamento({ acoes, carregando, podeAbrir, onOpen }) {
  const hoje = new Date().toLocaleDateString("sv-SE");
  const abertas = acoes.filter(a => !["concluída", "cancelada"].includes(a.status))
    .sort((a, b) => (a.dataISO || "").localeCompare(b.dataISO || ""));
  // past ones first (they still need the final report), then today and the next ones
  const lista = [...abertas.filter(a => a.dataISO < hoje), ...abertas.filter(a => a.dataISO >= hoje)].slice(0, 3);
  const quando = iso => {
    if (!iso) return "Sem data";
    if (iso === hoje) return "Hoje";
    const dias = Math.round((new Date(`${iso}T12:00:00`) - new Date(`${hoje}T12:00:00`)) / 86400000);
    const data = new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR", { day: "numeric", month: "long" });
    if (dias === 1) return `Amanhã, ${data}`;
    if (dias > 1 && dias <= 30) return `Em ${dias} dias, ${data}`;
    return data;
  };
  return (
    <section className="aef-dash__panel aef-dash__action" aria-labelledby="dashboard-actions">
      <div className="aef-dash__action-head">
        <h2 id="dashboard-actions" className="aef-dash__h2">Próximas ações</h2>
        {abertas.length > 0 && <span className="aef-dash__aside">{abertas.length} {abertas.length === 1 ? "aberta" : "abertas"}</span>}
      </div>
      {carregando ? <p className="aef-dash__hint" role="status">Carregando ações…</p> : lista.length === 0 ? (
        <p className="aef-dash__hint">Nenhuma ação aberta. Quando Operações criar a próxima, ela aparece aqui.</p>
      ) : (
        <ul className="aef-dash__acoes">
          {lista.map(a => {
            const tarefas = tarefasDoPop(a.pop);
            const feitas = tarefas.filter(t => t.status === "concluído").length;
            const pct = tarefas.length ? Math.round((feitas / tarefas.length) * 100) : 0;
            const atrasada = a.dataISO < hoje;
            const conteudo = (
              <>
                <span className="aef-dash__acao-top">
                  <span className="aef-dash__action-title">{a.nome}</span>
                  <span className="aef-dash__state" data-tone={atrasada ? "red" : a.dataISO === hoje ? "green" : undefined}>{atrasada ? "Falta finalizar" : a.dataISO === hoje ? "Hoje" : "Planejamento"}</span>
                </span>
                <span className="aef-dash__when"><span aria-hidden="true"><Icon name="calendar" size={14} /></span>{quando(a.dataISO)}{a.local ? ` · ${a.local}` : ""}</span>
                {tarefas.length > 0 ? (
                  <>
                    <span className="aef-dash__progress" role="progressbar" aria-label={`POP de ${a.nome}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><span style={{ width: `${pct}%` }} /></span>
                    <span className="aef-dash__hint">{feitas} de {tarefas.length} tarefas do POP{tarefas.length - feitas > 0 ? ` · ${tarefas.length - feitas} pendentes` : " · tudo pronto"}</span>
                  </>
                ) : <span className="aef-dash__hint">POP ainda não criado</span>}
              </>
            );
            return (
              <li key={a.id}>
                {podeAbrir
                  ? <button type="button" className="aef-dash__acao" onClick={() => onOpen(a)} aria-label={`Abrir ${a.nome}`}>{conteudo}</button>
                  : <div className="aef-dash__acao">{conteudo}</div>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function Dashboard({ setActive, mobile, user }) {
  const now = new Date();
  const today = now.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const hora = now.getHours();
  const saudacao = hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite";
  const firstName = user?.name?.split(" ")[0] || "";
  const pode = modulo => canAccessModule(user, modulo);

  const [acoes, setAcoes] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [relatorio, setRelatorio] = useState(false);
  const [planosPendentes, setPlanosPendentes] = usePendencias(user);
  const docsVencendo = useDocsVencendo(user);
  // a tapped notification: /?abrir=sino opens the bell, /?abrir=votacao&id=… opens that vote
  const pedidoUrl = (() => {
    const b = new URLSearchParams(window.location.search);
    return { abrir: b.get("abrir"), id: b.get("id") };
  })();
  const [notifAberta, setNotifAberta] = useState(pedidoUrl.abrir === "sino");
  const [pedidoAberto, setPedidoAberto] = useState(false);
  const [novaDemanda, setNovaDemanda] = useState(null);
  const [pedidoAviso, setPedidoAviso] = useState("");
  const [criarAberto, setCriarAberto] = useState(false);
  const [novaVotacao, setNovaVotacao] = useState(false);
  const [votacoes, setVotacoes] = useState([]);
  const [votacaoAberta, setVotacaoAberta] = useState(pedidoUrl.abrir === "votacao" ? pedidoUrl.id : null);
  useEffect(() => { if (pedidoUrl.abrir) window.history.replaceState(null, "", window.location.pathname); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [equipe, setEquipe] = useState([]);
  const carregarVotacoes = () => listVotacoes().then(setVotacoes).catch(() => {});
  useEffect(() => {
    carregarVotacoes();
    listEquipe().then(setEquipe).catch(() => {});
    const t = setInterval(carregarVotacoes, 60000); // new votes and closings show up without reloading
    return () => clearInterval(t);
  }, []);
  const nomeMembro = id => equipe.find(m => Number(m.id) === Number(id))?.nome || "";
  const [avisos, setAvisos] = useState([]);
  const [novoAviso, setNovoAviso] = useState(false);
  const [vistoEm, setVistoEm] = useState(() => avisosVistosEm(user));
  const carregarAvisos = () => listAvisos().then(setAvisos).catch(() => {});
  useEffect(() => {
    carregarAvisos();
    const t = setInterval(carregarAvisos, 60000);
    return () => clearInterval(t);
  }, []);
  // new = written by someone else after I last opened the bell, in the last 7 days
  const avisosNovos = avisos.filter(a => a.criadoPor !== Number(user?.id) && a.criadoEm > vistoEm && Date.now() - new Date(a.criadoEm).getTime() < 7 * 86400000);
  // Marketing posts where I am the one responsible: new ones (someone else put me there) and the ones coming up
  const [posts, setPosts] = useState([]);
  useEffect(() => {
    if (!canAccessModule(user, "marketing")) return undefined;
    const carregar = () => listPosts().then(setPosts).catch(() => {});
    carregar();
    const t = setInterval(carregar, 120000);
    return () => clearInterval(t);
  }, [user]);
  const hojeKey = marketingDateKey(new Date());
  const amanhaKey = marketingDateKey(new Date(Date.now() + 86400000));
  const minhasPosts = posts.filter(p => p.responsavelId != null && Number(p.responsavelId) === Number(user?.id) && p.status !== "publicado");
  const postsNovos = minhasPosts.filter(p => p.criadoPor != null && Number(p.criadoPor) !== Number(user?.id) && p.criadoEm > vistoEm && (!p.scheduledDate || p.scheduledDate >= hojeKey));
  const postsChegando = minhasPosts.filter(p => p.scheduledDate === hojeKey || p.scheduledDate === amanhaKey)
    .filter(p => !postsNovos.includes(p))
    .sort((a, b) => `${a.scheduledDate} ${a.scheduledTime}`.localeCompare(`${b.scheduledDate} ${b.scheduledTime}`));
  const fecharNotif = () => { setNotifAberta(false); if (avisosNovos.length || postsNovos.length) { marcarAvisosVistos(user); setVistoEm(avisosVistosEm(user)); } };
  const votosPendentes = votacoes.filter(v => !apurar(v).encerrada && possoVotar(v, user) && !meuVoto(v, user));
  const abrirVotacaoModal = id => { fecharNotif(); setVotacaoAberta(id); };
  useEffect(() => {
    if (!pedidoAviso) return undefined;
    const t = setTimeout(() => setPedidoAviso(""), 5000);
    return () => clearTimeout(t);
  }, [pedidoAviso]);
  const totalNotif = planosPendentes.length + docsVencendo.length + votosPendentes.length + avisosNovos.length + postsNovos.length + postsChegando.length;
  useEffect(() => {
    let alive = true;
    listAcoes().then(rows => { if (alive) setAcoes(rows); }).catch(() => {}).finally(() => { if (alive) setCarregando(false); });
    return () => { alive = false; };
  }, [user]);

  // open one action straight away in Operações
  const abrirAcao = acao => {
    try { sessionStorage.setItem("aef_abrir_acao", acao.id); } catch { /* it just opens the list */ }
    setActive("operacoes");
  };

  return (
    <div className="aef-dash">
      <header className="aef-dash__header">
        <div>
          <h1 className="aef-dash__title">{saudacao}{firstName ? `, ${firstName}` : ""}</h1>
          <p className="aef-dash__date">{today}</p>
          <EquipeOnline equipe={equipe} user={user} />
        </div>
        <div className="aef-dash__header-actions">
          <button type="button" className="aef-dash__report-btn aef-dash__bell" onClick={() => setNotifAberta(true)}
            aria-label={totalNotif ? `Notificações: ${totalNotif} ${totalNotif === 1 ? "pendente" : "pendentes"}` : "Notificações"}>
            <Icon name="bell" size={17} strokeWidth={2} />
            {totalNotif > 0 && <span className="aef-dash__bell-count" aria-hidden="true">{totalNotif > 9 ? "9+" : totalNotif}</span>}
          </button>
          <div className="aef-dash__criar">
            <button type="button" className="aef-dash__report-btn" aria-haspopup="menu" aria-expanded={criarAberto} onClick={() => setCriarAberto(o => !o)}>
              <Icon name="plus" size={15} strokeWidth={2} /> Criar
            </button>
            {criarAberto && (
              <>
                <div className="aef-dash__criar-fundo" onClick={() => setCriarAberto(false)} />
                <div className="aef-dash__criar-menu" role="menu">
                  <button type="button" role="menuitem" onClick={() => { setCriarAberto(false); setNovoAviso(true); }}>
                    <Icon name="bell" size={16} strokeWidth={2} /><span><strong>Escrever aviso</strong><small>Aparece no Mural e no sino de todos</small></span>
                  </button>
                  <button type="button" role="menuitem" onClick={() => { setCriarAberto(false); setNovaVotacao(true); }}>
                    <Icon name="shield" size={16} strokeWidth={2} /><span><strong>Abrir votação</strong><small>Os membros votam pelo Hub</small></span>
                  </button>
                  <button type="button" role="menuitem" onClick={() => { setCriarAberto(false); setPedidoAviso(""); setPedidoAberto(true); }}>
                    <Icon name="camera" size={16} strokeWidth={2} /><span><strong>Pedir ao Marketing</strong><small>Arte, post, vídeo, cobertura</small></span>
                  </button>
                </div>
              </>
            )}
          </div>
          <button type="button" className="aef-dash__report-btn" onClick={() => setRelatorio(true)}>
            <Icon name="file" size={15} /> <span>Relatório<span className="aef-dash__long"> do setor</span></span>
          </button>
        </div>
      </header>
      {pedidoAberto && <PedidoMarketing user={user} onClose={() => setPedidoAberto(false)} onEnviado={nova => { setPedidoAberto(false); setNovaDemanda(nova); setPedidoAviso(`Pedido enviado ao Marketing: ${nova.titulo}`); }} />}
      {novoAviso && <NovoAviso user={user} onClose={() => setNovoAviso(false)} onCriado={() => { setNovoAviso(false); carregarAvisos(); setPedidoAviso("Aviso publicado no Mural."); }} />}
      {novaVotacao && <NovaVotacao user={user} onClose={() => setNovaVotacao(false)} onAberta={titulo => { setNovaVotacao(false); carregarVotacoes(); setPedidoAviso(`Votação aberta: ${titulo}. Quem vota já foi avisado no sino.`); }} />}
      {votacaoAberta && votacoes.find(v => v.id === votacaoAberta) && (
        <ModalVotacao votacao={votacoes.find(v => v.id === votacaoAberta)} user={user} nomeMembro={nomeMembro} onClose={() => setVotacaoAberta(null)} onMudou={carregarVotacoes} />
      )}
      {pedidoAviso && <p className="aef-dash__toast" role="status">{pedidoAviso}</p>}
      {notifAberta && <Notificacoes user={user} planos={planosPendentes} setPlanos={setPlanosPendentes} documentos={docsVencendo} votacoes={votosPendentes} avisos={avisosNovos} postsNovos={postsNovos} postsChegando={postsChegando} hojeKey={hojeKey} onAbrirCalendario={post => { fecharNotif(); try { sessionStorage.setItem("aef_mkt_aba", "calendario"); if (post?.scheduledDate) sessionStorage.setItem("aef_mkt_dia", post.scheduledDate); } catch { /* opens on Demandas */ } setActive("marketing"); }} nomeMembro={nomeMembro} onAbrirVotacao={abrirVotacaoModal} onAbrirJuridico={() => { fecharNotif(); setActive("juridico"); }} onClose={fecharNotif} />}
      {relatorio && <RelatorioSetor user={user} onClose={() => setRelatorio(false)} />}

      <div className="aef-dash__grid">
        <div className="aef-dash__side">
          {pode("financeiro") && (
            <section aria-label="Resumo financeiro">
              <BalanceCard onClick={() => setActive("financeiro")} mobile={mobile} />
            </section>
          )}
          <AcoesEmAndamento acoes={acoes} carregando={carregando} podeAbrir={pode("operacoes")} onOpen={abrirAcao} />
        </div>
        <section className="aef-dash__main" aria-label="Mural de atividades">
          <Mural novaDemanda={novaDemanda} votacoes={votacoes} avisos={avisos} user={user} onAbrirVotacao={setVotacaoAberta} onAbrirAcao={pode("operacoes") ? abrirAcao : undefined} onAvisosMudou={carregarAvisos} />
        </section>
      </div>
    </div>
  );
}
