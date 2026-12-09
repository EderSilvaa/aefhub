import { useEffect, useState } from "react";
import { RelatorioSetor } from "@/modules/RelatorioSetor";
import { supabase } from "@/lib/supabase";
import { Icon } from "@/components/Icon";
import { criarDemanda, listDemandas, marketingErrorMessage, tempoRelativo } from "@/data/marketing";
import { enviarDocumento, juridicoErrorMessage, listDocumentos } from "@/data/juridico";
import { listAcoes, listEquipe } from "@/data/acoes";
import { useVoluntarios } from "@/data/VoluntariosContext";
import { canAccessModule } from "@/lib/access";
import { podeAvaliarPlano } from "@/data/planos";
import { ParecerPlano } from "@/modules/PlanoAcao";
import { C, FONT_BODY, FONT_DISPLAY } from "@/lib/theme";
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
  votacao: { icon: "shield", tone: "amber", label: "Votação" },
  fotos: { icon: "camera", tone: "blue", label: "Marketing" },
  doc: { icon: "file", tone: "red", label: "Documentos" },
  voluntario: { icon: "users", tone: "purple", label: "RH" },
  acao_concluida: { icon: "check", tone: "neutral", label: "Ação" },
  doacao: { icon: "dollar", tone: "green", label: "Financeiro" },
  demanda_marketing: { icon: "camera", tone: "teal", label: "Marketing" },
};

export const MURAL_EVENTOS = [
  { id: 1, tipo: "acao_iniciada", autor: "Flávia Souza", iniciais: "FS", texto: "deu início à ação", alvo: "Café de Rua", tempo: "há 12 min" },
  { id: 2, tipo: "fotos", autor: "Eder Silva", iniciais: "ES", texto: "adicionou", alvo: "342 fotos ao Acervo", tempo: "há 1h" },
  { id: 3, tipo: "votacao", autor: "Diretoria", iniciais: "DR", texto: "abriu votação:", alvo: "Aprovação do orçamento Maio/2026", tempo: "há 3h" },
  { id: 4, tipo: "doc", autor: "Dr. Rafael Nunes", iniciais: "RN", texto: "subiu documento:", alvo: "Certidão Negativa Receita Federal", tempo: "há 5h" },
  { id: 5, tipo: "voluntario", autor: "Ingrid Lima", iniciais: "IL", texto: "se cadastrou como voluntária em", alvo: "Alimentação", tempo: "ontem" },
  { id: 6, tipo: "doacao", autor: "Doador anônimo", iniciais: "DA", texto: "fez uma doação de", alvo: "R$ 250,00", tempo: "ontem" },
  { id: 7, tipo: "acao_concluida", autor: "Dr. Marcos Farias", iniciais: "MF", texto: "concluiu a ação", alvo: "Saúde — Guamá", tempo: "há 2 dias" },
];

export const VOTACAO_DETALHES = {
  3: {
    titulo: "Aprovação do orçamento Maio/2026",
    descricao: "Orçamento mensal proposto pela Diretoria Financeira: R$ 14.820 distribuídos entre Operações (52%), Alimentação (28%), Marketing (12%) e Reserva (8%).",
    aberta_em: "há 3h",
    encerra_em: "em 21h",
    diretores: [
      { nome: "Flávia Souza", iniciais: "FS", voto: "sim" },
      { nome: "Alan Costa", iniciais: "AC", voto: "sim" },
      { nome: "Dra. Ana Paula", iniciais: "AP", voto: null },
      { nome: "Eder Silva", iniciais: "ES", voto: null, ehVoce: true },
    ],
  },
};

export function gerarAtaVotacao(detalhes, diretores, votos) {
  const total = diretores.length;
  const aprovado = votos.sim > total / 2;
  const dataAtual = new Date().toLocaleString("pt-BR", { dateStyle: "long", timeStyle: "short" });
  const linhas = diretores.map(d => `<tr><td>${d.nome}</td><td>${d.voto === "sim" ? "Aprovou" : d.voto === "nao" ? "Reprovou" : d.voto === "abster" ? "Absteve-se" : "Não votou"}</td></tr>`).join("");
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Ata — ${detalhes.titulo}</title><style>
body{font-family:Georgia,serif;max-width:720px;margin:40px auto;padding:0 24px;color:#1D1D1F;line-height:1.6}
h1{font-size:22px;border-bottom:2px solid #D70D16;padding-bottom:10px}
h2{font-size:16px;margin-top:28px;color:#851811}
.meta{background:#F5F5F7;padding:14px 18px;border-radius:8px;font-size:14px;margin:16px 0}
table{width:100%;border-collapse:collapse;margin-top:8px}
th,td{padding:10px 12px;border-bottom:1px solid #E8E8ED;text-align:left;font-size:14px}
th{background:#F5F5F7;font-weight:700;font-size:12px;text-transform:uppercase;letter-spacing:0.5px}
.resultado{padding:18px 22px;border-radius:10px;margin-top:18px;font-weight:600}
.aprovado{background:rgba(34,197,94,0.10);color:#15803D;border:1px solid rgba(34,197,94,0.3)}
.reprovado{background:rgba(215,13,22,0.08);color:#D70D16;border:1px solid rgba(215,13,22,0.3)}
.assinatura{margin-top:40px;padding-top:20px;border-top:1px solid #E8E8ED;font-size:12px;color:#6E6E73}
</style></head><body>
<h1>Ata de Votação — Diretoria AEF</h1>
<div class="meta"><b>Encerrada em:</b> ${dataAtual}<br/><b>Quórum:</b> ${total} diretores</div>
<h2>Pauta</h2>
<p><b>${detalhes.titulo}</b></p>
<p>${detalhes.descricao}</p>
<h2>Apuração</h2>
<table><thead><tr><th>Diretor(a)</th><th>Voto</th></tr></thead><tbody>${linhas}</tbody></table>
<h2>Resultado</h2>
<div class="resultado ${aprovado ? "aprovado" : "reprovado"}">
${aprovado ? "✓ APROVADO" : "✗ REPROVADO"} — ${votos.sim} aprovaram · ${votos.nao} reprovaram · ${votos.abster} abstiveram-se
</div>
<div class="assinatura">Documento gerado automaticamente pelo AEF Hub em ${dataAtual}. Esta ata constitui registro oficial da deliberação da Diretoria conforme Estatuto Social da Amor em Foco.</div>
</body></html>`;
  return "data:text/html;charset=utf-8;base64," + btoa(unescape(encodeURIComponent(html)));
}

export function ModalVotacao({ eventoId, onClose }) {
  const detalhes = VOTACAO_DETALHES[eventoId];
  const [diretores, setDiretores] = useState(() => {
    try {
      const stored = localStorage.getItem(`aef_votacao_${eventoId}`);
      return stored ? JSON.parse(stored) : detalhes.diretores;
    } catch { return detalhes.diretores; }
  });
  const [arquivada, setArquivada] = useState(() => {
    try { return localStorage.getItem(`aef_votacao_${eventoId}_arquivada`) === "true"; } catch { return false; }
  });

  useEffect(() => {
    try { localStorage.setItem(`aef_votacao_${eventoId}`, JSON.stringify(diretores)); } catch {}
  }, [diretores, eventoId]);

  const votar = (escolha) => {
    setDiretores(prev => prev.map(d => d.ehVoce ? { ...d, voto: escolha } : d));
  };

  const [arquivando, setArquivando] = useState(false);
  const arquivar = async () => {
    // the minutes go to Documentos as an HTML document (gerarAtaVotacao returns a data URL)
    const dataUrl = gerarAtaVotacao(detalhes, diretores, votos);
    const html = decodeURIComponent(escape(atob(dataUrl.split(",")[1])));
    const nome = `Ata Votação — ${detalhes.titulo}.html`;
    setArquivando(true);
    try {
      await enviarDocumento(new File([html], nome, { type: "text/html" }), { categoria: "estatuto", responsavel: "Diretoria (gerado pelo Hub)", nome });
      try { localStorage.setItem(`aef_votacao_${eventoId}_arquivada`, "true"); } catch { /* the flag only hides the button */ }
      setArquivada(true);
    } catch (e) {
      alert("Erro ao arquivar: " + juridicoErrorMessage(e));
    }
    setArquivando(false);
  };

  const meuVoto = diretores.find(d => d.ehVoce)?.voto;
  const votos = {
    sim: diretores.filter(d => d.voto === "sim").length,
    nao: diretores.filter(d => d.voto === "nao").length,
    abster: diretores.filter(d => d.voto === "abster").length,
  };
  const totalVotaram = votos.sim + votos.nao + votos.abster;
  const total = diretores.length;
  const pctSim = total > 0 ? (votos.sim / total) * 100 : 0;
  const pctNao = total > 0 ? (votos.nao / total) * 100 : 0;
  const pctAbster = total > 0 ? (votos.abster / total) * 100 : 0;

  const opcoes = [
    { id: "sim", label: "Aprovar", cor: "#15803D", bg: "rgba(34,197,94,0.10)", borda: "rgba(34,197,94,0.4)" },
    { id: "nao", label: "Reprovar", cor: C.red, bg: "rgba(215,13,22,0.08)", borda: "rgba(215,13,22,0.4)" },
    { id: "abster", label: "Abster", cor: C.textSecondary, bg: C.bg, borda: C.border },
  ];

  return (
    <div onClick={onClose} style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)",
      display: "flex", alignItems: "center", justifyContent: "center",
      zIndex: 500, padding: 16,
    }}>
      <div onClick={(e) => e.stopPropagation()} style={{
        background: C.white, borderRadius: 18, padding: 26,
        width: "100%", maxWidth: 520, fontFamily: FONT_BODY,
        maxHeight: "92vh", overflowY: "auto",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
          <span style={{ fontSize: 10, fontWeight: 700, color: "#B45309", background: "rgba(245,158,11,0.14)", padding: "3px 8px", borderRadius: 10, letterSpacing: 0.5, textTransform: "uppercase" }}>
            Votação aberta
          </span>
          <span style={{ fontSize: 11, color: C.textTertiary }}>encerra {detalhes.encerra_em}</span>
        </div>

        <h2 style={{ fontSize: 20, fontWeight: 700, color: C.text, letterSpacing: -0.4, margin: "0 0 8px", fontFamily: FONT_DISPLAY }}>{detalhes.titulo}</h2>
        <p style={{ color: C.textSecondary, fontSize: 13.5, lineHeight: 1.5, margin: "0 0 22px" }}>{detalhes.descricao}</p>

        {/* Barra de progresso */}
        <div style={{ marginBottom: 22 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: C.textSecondary, textTransform: "uppercase", letterSpacing: 0.5 }}>Resultado parcial</span>
            <span style={{ fontSize: 12, color: C.textTertiary }}>{totalVotaram} de {total} diretores</span>
          </div>
          <div style={{ display: "flex", height: 8, borderRadius: 4, overflow: "hidden", background: C.borderLight }}>
            {pctSim > 0 && <div style={{ width: `${pctSim}%`, background: "#22C55E" }} />}
            {pctNao > 0 && <div style={{ width: `${pctNao}%`, background: C.red }} />}
            {pctAbster > 0 && <div style={{ width: `${pctAbster}%`, background: C.textTertiary }} />}
          </div>
          <div style={{ display: "flex", gap: 14, marginTop: 8, fontSize: 12, color: C.textSecondary }}>
            <span><b style={{ color: "#15803D" }}>{votos.sim}</b> aprovar</span>
            <span><b style={{ color: C.red }}>{votos.nao}</b> reprovar</span>
            <span><b style={{ color: C.textSecondary }}>{votos.abster}</b> abster</span>
          </div>
        </div>

        {/* Lista de diretores */}
        <div style={{ marginBottom: 22 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: C.textSecondary, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 10 }}>Diretoria</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {diretores.map(d => (
              <div key={d.nome} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ width: 30, height: 30, borderRadius: "50%", background: d.ehVoce ? C.red : C.borderLight, color: d.ehVoce ? C.white : C.textSecondary, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{d.iniciais}</div>
                <span style={{ fontSize: 13, color: C.text, flex: 1, fontWeight: d.ehVoce ? 600 : 500 }}>{d.nome}{d.ehVoce && <span style={{ color: C.textTertiary, fontWeight: 400 }}> (você)</span>}</span>
                {d.voto ? (
                  <span style={{ fontSize: 11, fontWeight: 600, padding: "3px 9px", borderRadius: 10, color: d.voto === "sim" ? "#15803D" : d.voto === "nao" ? C.red : C.textSecondary, background: d.voto === "sim" ? "rgba(34,197,94,0.10)" : d.voto === "nao" ? "rgba(215,13,22,0.08)" : C.bg }}>
                    {d.voto === "sim" ? "Aprovou" : d.voto === "nao" ? "Reprovou" : "Absteve"}
                  </span>
                ) : (
                  <span style={{ fontSize: 11, color: C.textTertiary }}>aguardando</span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Estado arquivado */}
        {arquivada ? (
          <div style={{ background: "rgba(34,197,94,0.08)", border: "1px solid rgba(34,197,94,0.25)", borderRadius: 10, padding: "14px 16px", marginBottom: 14 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <Icon name="check" size={16} color="#15803D" strokeWidth={2.5} />
              <span style={{ fontSize: 13, fontWeight: 700, color: "#15803D" }}>Votação encerrada e arquivada</span>
            </div>
            <div style={{ fontSize: 12, color: C.textSecondary, marginLeft: 24 }}>
              A ata foi salva em Documentos, na categoria <b>Estatuto & Atas</b>.
            </div>
          </div>
        ) : (
          <>
            {/* Botões de voto */}
            <div style={{ fontSize: 12, fontWeight: 600, color: C.textSecondary, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 10 }}>Seu voto</div>
            <div style={{ display: "flex", gap: 8, marginBottom: 18 }}>
              {opcoes.map(op => {
                const ativo = meuVoto === op.id;
                return (
                  <button key={op.id} onClick={() => votar(op.id)} style={{
                    flex: 1, padding: "12px 8px", borderRadius: 10,
                    border: `1.5px solid ${ativo ? op.borda : C.border}`,
                    background: ativo ? op.bg : C.white,
                    color: ativo ? op.cor : C.textSecondary,
                    fontSize: 13, fontWeight: 700, cursor: "pointer",
                    fontFamily: FONT_BODY, transition: "all 0.15s",
                  }}>
                    {op.label}
                  </button>
                );
              })}
            </div>

            {/* Encerrar e arquivar */}
            <button
              onClick={() => {
                if (totalVotaram === 0) {
                  alert("Nenhum voto registrado ainda.");
                  return;
                }
                const msg = totalVotaram < total
                  ? `Apenas ${totalVotaram} de ${total} diretores votaram. Encerrar mesmo assim e arquivar?`
                  : "Encerrar votação e arquivar a ata em Documentos?";
                if (confirm(msg)) arquivar();
              }}
              disabled={arquivando}
              style={{
                width: "100%", padding: "12px", marginBottom: 10,
                background: C.red, color: C.white, border: "none", borderRadius: 10,
                fontSize: 14, fontWeight: 700, cursor: "pointer",
                display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                boxShadow: "0 6px 16px rgba(215,13,22,0.22)",
              }}>
              <Icon name="shield" size={15} color={C.white} strokeWidth={2} />
              {arquivando ? "Arquivando…" : "Encerrar e arquivar em Documentos"}
            </button>
          </>
        )}

        <button onClick={onClose} style={{
          width: "100%", padding: "11px", background: C.white, color: C.textSecondary,
          border: `1px solid ${C.border}`, borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: "pointer",
        }}>Fechar</button>
      </div>
    </div>
  );
}

// "há 2h", "ontem"; older than a month shows the date
const quandoFoi = iso => (Date.now() - new Date(iso).getTime() > 30 * 86400000
  ? new Date(iso).toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" })
  : tempoRelativo(iso));

// What really happened, from the data each person can see: actions, documents, sign-ups from the site.
function eventosReais({ acoes, documentos, voluntarios, nomeMembro }) {
  const hoje = new Date().toLocaleDateString("sv-SE");
  const eventos = [];
  for (const a of acoes) {
    if (a.relatorio?.finalizadaEm) {
      eventos.push({ id: `acao-fim-${a.id}`, tipo: "acao_concluida", autor: a.relatorio.finalizadaPor || "Coordenação", texto: "finalizou a ação", alvo: a.nome, quando: a.relatorio.finalizadaEm });
    } else if (a.status !== "concluída" && a.dataISO === hoje) {
      eventos.push({ id: `acao-dia-${a.id}`, tipo: "acao_iniciada", autor: a.responsavel || "Operações", texto: "está com ação hoje:", alvo: a.nome, quando: `${a.dataISO}T08:00:00` });
    }
  }
  for (const d of documentos) {
    if (!d.enviadoEm || !d.vigente) continue;
    eventos.push({ id: `doc-${d.id}`, tipo: "doc", autor: (d.enviadoPor && nomeMembro(d.enviadoPor)) || d.responsavel || "Alguém", texto: d.versaoDe ? "enviou nova versão de" : "enviou o documento", alvo: d.nome, quando: d.enviadoEm });
  }
  for (const v of voluntarios) {
    if (v.origem !== "site" || !v.cadastradoEm) continue;
    eventos.push({ id: `vol-${v.id}`, tipo: "voluntario", autor: v.name, texto: "se inscreveu pelo site", alvo: v.interesseSite ? `para ${v.interesseSite}` : "como voluntário", quando: v.cadastradoEm });
  }
  return eventos;
}

export function Mural({ novaDemanda }) {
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
  const nomeMembro = id => equipe.find(m => m.id === id)?.nome || "";
  const [expandido, setExpandido] = useState(false);
  const [votacaoAberta, setVotacaoAberta] = useState(null);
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
  // newest first; the demo keeps its sample vote so the feature can be tried
  const reais = [...atividadesMarketing, ...eventosReais({ acoes, documentos, voluntarios: supabase ? voluntarios : [], nomeMembro })]
    .map(ev => ({ ...ev, tempo: ev.quando ? quandoFoi(ev.quando) : ev.tempo }))
    .sort((a, b) => String(b.quando || "").localeCompare(String(a.quando || "")))
    .slice(0, 40);
  const eventosMural = supabase ? reais : [...MURAL_EVENTOS.filter(ev => ev.tipo === "votacao"), ...reais];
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
      {eventosMural.length === 0 && <p className="aef-dash__hint">Nada por aqui ainda. Ações, documentos, pedidos ao Marketing e inscrições do site aparecem no Mural.</p>}
      <ul className="aef-dash__feed">
        {visiveis.map((ev) => {
          const cfg = MURAL_TIPOS[ev.tipo] || MURAL_TIPOS.doc;
          const clicavel = ev.tipo === "votacao" && VOTACAO_DETALHES[ev.id];
          return (
            <li key={ev.id} className="aef-dash__event" data-tone={cfg.tone} data-clickable={clicavel ? "true" : undefined} onClick={clicavel ? () => setVotacaoAberta(ev.id) : undefined}>
              <span className="aef-dash__icon" aria-hidden="true"><Icon name={cfg.icon} size={18} strokeWidth={2} /></span>
              <div>
                <p className="aef-dash__event-text">
                  <span className="aef-dash__event-who">{ev.autor}</span>
                  <span className="aef-dash__event-verb"> {ev.texto} </span>
                  <span className="aef-dash__event-what">{ev.alvo}</span>
                </p>
                <p className="aef-dash__event-sector">{cfg.label}</p>
              </div>
              <div className="aef-dash__event-side">
                <span className="aef-dash__event-time">{ev.tempo}</span>
                {clicavel && (
                  <button type="button" className="aef-dash__btn aef-dash__btn--vote" onClick={(e) => { e.stopPropagation(); setVotacaoAberta(ev.id); }}>Votar</button>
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
      {votacaoAberta && <ModalVotacao eventoId={votacaoAberta} onClose={() => setVotacaoAberta(null)} />}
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
// aguardando parecer do Financeiro; Regimento, art. 59: até 5 dias). Fica num sino no topo
// do painel e abre num modal, para o painel não encher de avisos.
function usePendencias(user) {
  const [planos, setPlanos] = useState([]);
  const avalia = podeAvaliarPlano(user);
  useEffect(() => {
    if (!avalia) return undefined;
    let alive = true;
    listAcoes().then(lista => { if (alive) setPlanos(lista.filter(a => a.planoStatus === "enviado")); }).catch(() => {});
    return () => { alive = false; };
  }, [avalia]);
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

function Notificacoes({ user, planos, setPlanos, documentos = [], onAbrirJuridico, onClose }) {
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
        {planos.length === 0 && documentos.length === 0 && <p className="aef-dash__notif-empty">Nada esperando por você agora.</p>}
        {planos.length > 0 && (
          <section aria-labelledby="notif-planos">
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
          <ParecerPlano acao={avaliando} user={user} onClose={() => setAvaliando(null)}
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
  const abertas = acoes.filter(a => a.status !== "concluída")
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
            const tarefas = a.pop ? Object.values(a.pop).flat() : [];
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
  const [notifAberta, setNotifAberta] = useState(false);
  const [pedidoAberto, setPedidoAberto] = useState(false);
  const [novaDemanda, setNovaDemanda] = useState(null);
  const [pedidoAviso, setPedidoAviso] = useState("");
  useEffect(() => {
    if (!pedidoAviso) return undefined;
    const t = setTimeout(() => setPedidoAviso(""), 5000);
    return () => clearTimeout(t);
  }, [pedidoAviso]);
  const totalNotif = planosPendentes.length + docsVencendo.length;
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
        </div>
        <div className="aef-dash__header-actions">
          <button type="button" className="aef-dash__report-btn aef-dash__bell" onClick={() => setNotifAberta(true)}
            aria-label={totalNotif ? `Notificações: ${totalNotif} ${totalNotif === 1 ? "pendente" : "pendentes"}` : "Notificações"}>
            <Icon name="bell" size={17} strokeWidth={2} />
            {totalNotif > 0 && <span className="aef-dash__bell-count" aria-hidden="true">{totalNotif > 9 ? "9+" : totalNotif}</span>}
          </button>
          <button type="button" className="aef-dash__report-btn" onClick={() => { setPedidoAviso(""); setPedidoAberto(true); }}>
            <Icon name="camera" size={15} /> <span><span className="aef-dash__long">Pedir ao </span>Marketing</span>
          </button>
          <button type="button" className="aef-dash__report-btn" onClick={() => setRelatorio(true)}>
            <Icon name="file" size={15} /> <span>Relatório<span className="aef-dash__long"> do setor</span></span>
          </button>
        </div>
      </header>
      {pedidoAberto && <PedidoMarketing user={user} onClose={() => setPedidoAberto(false)} onEnviado={nova => { setPedidoAberto(false); setNovaDemanda(nova); setPedidoAviso(`Pedido enviado ao Marketing: ${nova.titulo}`); }} />}
      {pedidoAviso && <p className="aef-dash__toast" role="status">{pedidoAviso}</p>}
      {notifAberta && <Notificacoes user={user} planos={planosPendentes} setPlanos={setPlanosPendentes} documentos={docsVencendo} onAbrirJuridico={() => { setNotifAberta(false); setActive("juridico"); }} onClose={() => setNotifAberta(false)} />}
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
          <Mural novaDemanda={novaDemanda} />
        </section>
      </div>
    </div>
  );
}
