import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { contagemLabel, diasAte, OPS_STATUS_TONE, OPS_TIPO_TONE, OPS_TEMA, temContagem } from "@/data/operacoes";
import { useRefreshResumo, useVoluntarios } from "@/data/VoluntariosContext";
import { acaoErrorMessage, addParticipacao, cancelarAcao, createAcao, getAcao, listAcoes, listEquipe, listParticipacoes, mudarPop, reabrirAcao, setCoordena, updateAcao, volId } from "@/data/acoes";
import { estaAberta, fechaEmDe, fechouSozinha, passouDoFechamento, quandoFecha } from "@/data/inscricoes";
import { configDe, enviarCapa, linkDeInscricao, mensagemConvite, listInscricoes, perguntasDe, possiveisRepetidos, removerInscricao, salvarConfig, salvarSorteio, sorteioDe } from "@/data/inscricoes";
import { EditorPerguntas } from "@/modules/EditorPerguntas";
import { AcaoPlano } from "@/modules/PlanoAcao";
import { gerarTermoCancelamento, PLANO_STATUS, RELATORIO_FINAL_DESDE } from "@/data/planos";
import { listDocumentos } from "@/data/juridico";
import { AcaoEquipe, AcaoRelatorio, FinalizarAcao, useNomeParticipante } from "@/modules/AcaoEquipe";
import { marcarNoPop, pessoaNaFuncao, popDeOutra, POPEditor, popModelo, popNormalizado, popVazio, POPView, quemFazTarefa, servirNoCardapio, tarefasDoPop } from "@/modules/POPEditor";
import { Inventario } from "@/modules/Inventario";
import { copiarTexto } from "@/lib/copiar";
import { TagChips } from "@/components/TagsVoluntario";
import { todasAsTags } from "@/lib/tagsVoluntario";
import { EscolherDoAcervo } from "@/components/EscolherDoAcervo";
import { acervoDemo, listarAlbuns, urlDaImagem } from "@/data/acervo";
import "../operacoes.css";

const semAcento = t => (t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
// "Ana, Bruno +2" for the list rows
const nomesCurtos = nomes => (!nomes?.length ? "" : nomes.length <= 2 ? nomes.map(n => n.split(" ")[0]).join(", ") : `${nomes.slice(0, 2).map(n => n.split(" ")[0]).join(", ")} +${nomes.length - 2}`);

const podeOperar = user => !!user && (["super_admin", "rh"].includes(user.profileId) || (user.allowedModules || []).includes("operacoes"));


const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

// Where the action happens: shown in the header and in the documents (plan, final report).
function LocalDaAcao({ local, podeEditar, onSalvar }) {
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState(local || "");
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");
  const linkStyle = { background: "none", border: 0, padding: 0, color: "inherit", font: "inherit", cursor: "pointer", textDecoration: "underline dotted", textUnderlineOffset: 3 };

  if (!editando) {
    if (!podeEditar) return <span>{local}</span>;
    return (
      <button type="button" style={linkStyle} title="Editar local" aria-label={local ? `Local: ${local}. Editar` : "Adicionar local"} onClick={() => { setValor(local || ""); setErro(""); setEditando(true); }}>
        {local || "+ Adicionar local"}
      </button>
    );
  }
  const salvar = async () => {
    setBusy(true); setErro("");
    try { await onSalvar(valor.trim()); setEditando(false); } catch (error) { setErro(acaoErrorMessage(error)); }
    setBusy(false);
  };
  return (
    <span style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "stretch", background: "#fff", color: "#222", padding: 10, borderRadius: 12, boxShadow: "0 6px 20px rgba(0,0,0,.18)", position: "relative", zIndex: 2 }}>
      <input className="aef-ops__input" style={{ minWidth: 220 }} aria-label="Local da ação" autoFocus placeholder="Ex.: Praça da República" value={valor} maxLength={120}
        onChange={e => setValor(e.target.value)}
        onKeyDown={e => { if (e.key === "Enter") salvar(); if (e.key === "Escape") setEditando(false); }} />
      <span style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
        <button type="button" className="aef-ops__btn aef-ops__btn--outline" disabled={busy} onClick={() => setEditando(false)}>Cancelar</button>
        <button type="button" className="aef-ops__btn aef-ops__btn--primary" disabled={busy} onClick={salvar}>{busy ? "Salvando…" : "Salvar local"}</button>
      </span>
      {erro && <span className="aef-ops__error" role="alert">{erro}</span>}
    </span>
  );
}

// The action did not (or will not) happen: close it with what happened, instead of the final report.
function CancelarAcao({ acao, user, futura, equipe, onClose, onDone }) {
  const [motivo, setMotivo] = useState("");
  const [gastos, setGastos] = useState("");
  const [erro, setErro] = useState("");
  const [busy, setBusy] = useState(false);
  const enviar = async () => {
    if (motivo.trim().length < 10) { setErro("Explique em uma frase o que houve."); return; }
    setBusy(true); setErro("");
    let updated;
    try { updated = await cancelarAcao(acao.id, motivo, user?.id); }
    catch (error) { setErro(acaoErrorMessage(error)); setBusy(false); return; }
    // the record goes to Documentos; if that fails the action stays cancelled and we say so
    let aviso = "";
    try { await gerarTermoCancelamento(acao, { motivo, gastos, equipe, user }); }
    catch { aviso = "A ação foi encerrada, mas o documento não foi salvo em Documentos. Tente de novo mais tarde."; }
    onDone(updated, aviso);
  };
  return (
    <div className="aef-ops__scrim" onClick={busy ? undefined : onClose}>
      <div className="aef-ops__dialog" role="dialog" aria-modal="true" aria-labelledby="ops-cancel-title" onClick={e => e.stopPropagation()}>
        <div className="aef-ops__dialog-head">
          <h2 id="ops-cancel-title" className="aef-ops__dialog-title">{futura ? "A ação não vai acontecer" : "A ação não aconteceu"}</h2>
          <button type="button" className="aef-ops__btn aef-ops__btn--outline" onClick={onClose} disabled={busy}>Fechar</button>
        </div>
        <div className="aef-ops__dialog-body aef-ops__form">
          <p className="aef-ops__hint" style={{ marginTop: 0 }}>{acao.nome} fica encerrada como <strong>cancelada</strong> e um documento com o seu relato vai para <strong>Documentos › Ações</strong>. Não entra em frequência nem nos relatórios.</p>
          <label className="aef-ops__label" htmlFor="ops-cancel-motivo">O que houve? *</label>
          <textarea id="ops-cancel-motivo" className="aef-ops__input" rows={4} value={motivo} onChange={e => setMotivo(e.target.value)}
            placeholder="Ex.: o parceiro desistiu do local e não conseguimos outro a tempo." autoFocus />
          <label className="aef-ops__label" htmlFor="ops-cancel-gastos">Já houve algum gasto ou compromisso? (opcional)</label>
          <textarea id="ops-cancel-gastos" className="aef-ops__input" rows={2} value={gastos} onChange={e => setGastos(e.target.value)}
            placeholder="Ex.: sinal de R$ 200 do aluguel das mesas, não reembolsável." />
          {erro && <p className="aef-ops__error" role="alert">{erro}</p>}
        </div>
        <div className="aef-ops__dialog-foot" style={{ display: "flex", gap: 8 }}>
            <button type="button" className="aef-ops__btn aef-ops__btn--outline" onClick={onClose} disabled={busy}>Voltar</button>
            <button type="button" className="aef-ops__btn aef-ops__btn--primary aef-ops__btn--grow" onClick={enviar} disabled={busy}>{busy ? "Encerrando…" : "Encerrar ação"}</button>
        </div>
      </div>
    </div>
  );
}

export function AcaoDetail({ acao, onBack, onChange, onRepetir, equipe, mobile, user, relatoriosPendentes = [] }) {
  const refreshResumo = useRefreshResumo();
  const concluida = acao.status === "concluída";
  const cancelada = acao.status === "cancelada";
  const encerrada = concluida || cancelada;
  const diasFalta = diasAte(acao.dataISO);
  const [showCancelar, setShowCancelar] = useState(false);
  const editable = podeOperar(user);
  const [pop, setPop] = useState(acao.pop ? JSON.parse(JSON.stringify(acao.pop)) : null);
  const [tab, setTab] = useState(concluida ? "relatorio" : "plano");
  const [popRascunho, setPopRascunho] = useState(null); // the POP being written or edited
  const nomeDe = useNomeParticipante(equipe);
  const [parts, setParts] = useState([]);
  const [showFinalizar, setShowFinalizar] = useState(false);
  const [acaoErro, setAcaoErro] = useState("");
  const [acaoBusy, setAcaoBusy] = useState(false);
  // with coordination set, only they (or the Super Admin) finish the action
  const coordenadores = parts.filter(p => p.coordena).map(p => p.membroId);
  const podeFinalizar = user?.profileId === "super_admin" || (coordenadores.length ? coordenadores.includes(user?.id) : editable);

  useEffect(() => {
    let alive = true;
    listParticipacoes(acao.id).then(rows => { if (alive) setParts(rows); }).catch(error => { if (alive) setAcaoErro(acaoErrorMessage(error)); });
    return () => { alive = false; };
  }, [acao.id, acao.status]);

  const reabrir = async () => {
    if (!confirm("Reabrir esta ação? O relatório continua salvo, mas a equipe e a presença voltam a poder ser alteradas.")) return;
    setAcaoBusy(true); setAcaoErro("");
    try { onChange(await reabrirAcao(acao.id)); setTab("plano"); refreshResumo(); } catch (error) { setAcaoErro(acaoErrorMessage(error)); }
    setAcaoBusy(false);
  };
  const [showSorteio, setShowSorteio] = useState(false);
  const [copiadoLink, setCopiadoLink] = useState(false);
  const [copiadaMsg, setCopiadaMsg] = useState(false);
  // closing time being chosen: phones fill the field with "now" as soon as it is touched, so nothing is saved until Salvar
  const [fechaRascunho, setFechaRascunho] = useState(null);
  const [fechaErro, setFechaErro] = useState("");
  const sorteioStored = sorteioDe(acao);
  const [config, setConfig] = useState(() => configDe(acao));
  const [descDraft, setDescDraft] = useState(config.descricao);
  const [inscritos, setInscritos] = useState([]);
  const [inscProntos, setInscProntos] = useState(false);
  const [inscErro, setInscErro] = useState("");
  const [inscBusy, setInscBusy] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const [buscaInsc, setBuscaInsc] = useState("");
  const [showAcervo, setShowAcervo] = useState(false);
  const [previaCapa, setPreviaCapa] = useState(""); // the chosen photo, shown at once while it is being saved
  useEffect(() => { setPreviaCapa(""); }, [acao.id]);
  // the albums start loading with the editor, so the Acervo opens ready
  useEffect(() => { if (showEditor) listarAlbuns().catch(() => {}); }, [showEditor]);
  const [abertoInsc, setAbertoInsc] = useState(null);
  const volsRede = useVoluntarios();
  const [equipeMsg, setEquipeMsg] = useState("");

  const carregarInscritos = () => listInscricoes(acao.id)
    .then(lista => { setInscritos(lista); setInscProntos(true); })
    .catch(error => { setInscErro(acaoErrorMessage(error)); setInscProntos(true); });
  useEffect(() => { carregarInscritos(); }, [acao.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const mudarConfig = async mudancas => {
    setInscBusy(true); setInscErro("");
    try {
      const { config: novo, acao: atualizada } = await salvarConfig(acao, mudancas, updateAcao);
      setConfig(novo);
      if (atualizada !== acao) onChange(atualizada);
      setInscBusy(false);
      return true;
    } catch (error) {
      setInscErro(acaoErrorMessage(error));
    }
    setInscBusy(false);
    return false;
  };

  const linkInscricao = linkDeInscricao(acao.id);
  const copiarLink = () => {
    copiarTexto(linkInscricao).then(ok => {
      if (!ok) { setInscErro("Não deu para copiar automaticamente. Selecione o link e copie à mão."); return; }
      setCopiadoLink(true);
      setTimeout(() => setCopiadoLink(false), 1800);
    });
  };
  // the ready group message (date, place, description and link), inside "Mensagem para o grupo"
  const copiarMensagem = () => {
    copiarTexto(mensagemConvite(acao, config, linkInscricao)).then(ok => {
      if (!ok) { setInscErro("Não deu para copiar automaticamente. Selecione o texto e copie à mão."); return; }
      setCopiadaMsg(true);
      setTimeout(() => setCopiadaMsg(false), 2200);
    });
  };

  // opening again after the closing time has passed drops that time
  const abrirInscricoes = () => mudarConfig(passouDoFechamento(config)
    ? { abertas: true, formulario: { ...(config.formulario || {}), fechaEm: "" } }
    : { abertas: true });
  const salvarFechamento = local => {
    if (local && new Date(local).getTime() <= Date.now() + 60000) { setFechaErro("Escolha um dia e horário que ainda não passaram."); return; }
    setFechaErro("");
    setFechaRascunho(null);
    mudarConfig({ formulario: { ...(config.formulario || {}), fechaEm: local ? new Date(local).toISOString() : "" } });
  };
  // ISO -> value for <input type="datetime-local">, in local time
  const paraCampoLocal = iso => {
    if (!iso) return "";
    const d = new Date(iso);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  };
  const fecharInscricoes = () => {
    if (!confirm("Fechar inscrições? Novos voluntários não conseguirão mais se inscrever.")) return;
    mudarConfig({ abertas: false });
  };
  const removerInscrito = async (id) => {
    if (!confirm("Remover este inscrito?")) return;
    try {
      await removerInscricao(id);
      setInscritos(prev => prev.filter(i => i.id !== id));
    } catch (error) {
      setInscErro(acaoErrorMessage(error));
    }
  };
  const handleImagemUpload = async (file) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { setInscErro("Imagem muito grande. Use até 10 MB."); return; }
    setInscBusy(true); setInscErro("");
    try {
      const capaPath = await enviarCapa(acao.id, file);
      setInscBusy(false);
      return await mudarConfig({ capaPath });
    } catch (error) {
      setInscErro(acaoErrorMessage(error));
      setInscBusy(false);
      return false;
    }
  };
  const removerImagem = () => { setPreviaCapa(""); mudarConfig({ capaPath: "" }); };
  // a photo from Marketing's Acervo: copied into the action's covers, since the Drive is private and the sign-up page is public
  // The window closes right away: the small photo is already on the device, and the good one is saved behind it.
  const usarDoAcervo = async arquivo => {
    setInscBusy(true); setInscErro("");
    setShowAcervo(false);
    urlDaImagem(arquivo.id, 400).then(setPreviaCapa).catch(() => {});
    let salvou = false;
    try {
      if (acervoDemo) {
        setInscBusy(false);
        salvou = await mudarConfig({ capaPath: arquivo.demoUrl });
      } else {
        const url = await urlDaImagem(arquivo.id, 1200); // the size the cover is saved in
        const blob = await (await fetch(url)).blob();
        const file = new File([blob], arquivo.nome || "capa.jpg", { type: blob.type || "image/jpeg" });
        setInscBusy(false);
        salvou = await handleImagemUpload(file);
      }
    } catch (error) {
      setInscErro(error?.message || acaoErrorMessage(error));
      setInscBusy(false);
    }
    if (!salvou) setPreviaCapa(""); // back to the cover that is really saved
  };
  const podeAcervo = true; // the Acervo belongs to everyone in the Hub
  const salvarDescricao = () => mudarConfig({ descricao: descDraft });
  const horario = config.formulario?.horario || "";
  const horaDoPop = popNormalizado(acao.pop)?.roteiro?.find(r => r.hora)?.hora || "";
  const salvarHorario = h => mudarConfig({ formulario: { ...(config.formulario || {}), horario: h } });
  const perguntas = perguntasDe(config.formulario);
  const textoPergunta = id => perguntas.find(q => q.id === id)?.texto;
  const respostaTexto = v => (Array.isArray(v) ? v.join(", ") : v === "sim" ? "Sim" : v === "nao" ? "Não" : String(v));

  const guardarSorteio = async sorteio => {
    const atualizada = await salvarSorteio(acao, sorteio, updateAcao);
    if (atualizada !== acao) onChange(atualizada); else onChange({ ...acao });
  };

  // drawn volunteers with a sign-up record go straight into the team
  const sorteadosParaEquipe = async () => {
    // drawn people minus who said they won't go, plus reserves who confirmed
    const sorteados = resumoSorteio(sorteioStored?.resultado, sorteioStored?.avisados, sorteioStored?.respostas).vao;
    const comCadastro = sorteados.filter(v => v.voluntarioId);
    const jaNaEquipe = new Set(parts.map(p => p.voluntarioId).filter(Boolean));
    const novos = comCadastro.filter(v => !jaNaEquipe.has(v.voluntarioId));
    setEquipeMsg("");
    try {
      const adicionados = [];
      for (const v of novos) adicionados.push(await addParticipacao(acao.id, { voluntarioId: v.voluntarioId }));
      setParts(prev => [...prev, ...adicionados]);
      const semCadastro = sorteados.length - comCadastro.length;
      const resumo = adicionados.length
        ? `${adicionados.length} ${adicionados.length === 1 ? "voluntário adicionado" : "voluntários adicionados"} à equipe.`
        : comCadastro.length ? "Todos os sorteados já estão na equipe." : "Nenhum sorteado com cadastro para adicionar.";
      setEquipeMsg(resumo
        + (semCadastro ? ` ${semCadastro} sem cadastro ${semCadastro === 1 ? "ficou" : "ficaram"} de fora: adicione pela aba Equipe.` : ""));
    } catch (error) {
      setEquipeMsg(acaoErrorMessage(error));
    }
  };

  // shows the change at once, then saves it on top of the POP as it is saved now
  const mudarNoPop = mudar => {
    if (encerrada || !editable) return;
    setPop(p => mudar(p));
    mudarPop(acao.id, mudar)
      .then(updated => { setPop(updated.pop); onChange(updated); })
      .catch(error => setAcaoErro(acaoErrorMessage(error)));
  };
  const toggleTask = (grupo, fi, idx, alvo) => mudarNoPop(p => marcarNoPop(p, grupo, fi, idx, alvo));
  const pessoaPop = (fi, funcao, pessoa, entra) => mudarNoPop(p => pessoaNaFuncao(p, fi, funcao, pessoa, entra));
  const servirPop = (idx, item, texto) => mudarNoPop(p => servirNoCardapio(p, idx, item, texto));
  const quemPop = (fi, funcao, idx, item, pessoa, entra) => mudarNoPop(p => quemFazTarefa(p, fi, funcao, idx, item, pessoa, entra));

  const totalTasks = tarefasDoPop(pop).length;
  const doneTasks = tarefasDoPop(pop).filter(t => t.status === "concluído").length;
  const progress = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

  const podeEditarPop = editable && !encerrada;
  // names for the "Responsável" suggestions: the action's team first, then the organization
  const pessoasPop = [...new Set([...parts.map(p => nomeDe(p).nome), ...equipe.map(m => m.nome)].filter(n => n && !/removid/.test(n)))];
  const salvarPop = async next => {
    const updated = await updateAcao(acao.id, { pop: next });
    setPop(next);
    onChange(updated);
    setPopRascunho(null);
  };

  const detailTabs = [...(concluida ? [["relatorio", "Relatório final"]] : []), ["plano", "Plano de Ação"], ["pop", "POP"], ["equipe", `Equipe (${parts.length})`], ["inscricoes", `Inscrições${inscritos.length > 0 ? ` (${inscritos.length})` : ""}`], ["sorteio", "Sorteio"]];
  const renderDrawList = (titulo, lista, tom, vazio, reserva) => {
    const resp = sorteioStored?.respostas || {};
    const avis = sorteioStored?.avisados || {};
    const situacao = v => (resp[v.key] === "confirmou" ? ["sim", "Confirmou"]
      : resp[v.key] === "nao_vai" ? ["nao", "Não vai"]
      : avis[v.key] ? ["espera", "Aguardando"]
      : reserva ? null : ["falta", "Falta avisar"]);
    return (
      <div className="aef-ops__draw-list" data-tone={tom}>
        <div className="aef-ops__draw-head"><span>{titulo} ({lista.length})</span></div>
        <ul className="aef-ops__people aef-ops__draw-body">
          {lista.length === 0 ? (
            <li className="aef-ops__draw-empty">{vazio}</li>
          ) : lista.map((v, i) => {
            const st = situacao(v);
            return (
              <li key={v.key || v.name} className="aef-ops__person" data-tone={tom} data-resposta={resp[v.key] || undefined}>
                <span className="aef-ops__num">{i + 1}.</span>
                <div className="aef-ops__person-main">
                  <div className="aef-ops__person-name">{v.name}{v.novato && <span className="aef-ops__tag" data-tone="green">Novato</span>}</div>
                  {v.telefone && <div className="aef-ops__hint" style={{ marginTop: 0 }}>{v.telefone}</div>}
                </div>
                {st && <span className="aef-srt__st" data-st={st[0]}>{st[1]}</span>}
              </li>
            );
          })}
        </ul>
      </div>
    );
  };

  return (
    <div className="aef-ops">
      <button type="button" className="aef-ops__back" onClick={onBack}>
        <span className="aef-ops__flip" aria-hidden="true"><Icon name="chevronRight" size={16} /></span>
        Operações
      </button>

      <header>
        <div className="aef-ops__detail-head" data-tema={OPS_TEMA[acao.tipo]}>
          {OPS_TEMA[acao.tipo] === "natal" && <NatalEnfeites />}
          <div style={{ minWidth: 0 }}>
            <h1 className="aef-ops__title">{acao.nome}</h1>
            <div className="aef-ops__labels">
              <span className="aef-ops__tone" data-tone={OPS_TIPO_TONE[acao.tipo] || "neutral"}>{acao.tipo}</span>
              <span className="aef-ops__tone aef-ops__cap" data-tone={OPS_STATUS_TONE[acao.status] || "neutral"}>{acao.status}</span>
            </div>
          </div>
          <div className="aef-ops__detail-facts">
            <span>{acao.data}</span>
            {(acao.local || (editable && !encerrada)) && (
              <LocalDaAcao local={acao.local} podeEditar={editable && !encerrada}
                onSalvar={local => updateAcao(acao.id, { local: local || null }).then(onChange)} />
            )}
            <span>{plural(parts.filter(p => p.papel === "voluntario").length, "voluntário", "voluntários")}</span>
            {acao.responsaveis?.length > 0 && <span>{acao.responsaveis.join(", ")}</span>}
          </div>
        </div>

        {temContagem(acao) && (
          <div className="aef-ops__contagem" role="status">
            <strong>{diasFalta}</strong>
            <span>{diasFalta === 1 ? "dia para a ação" : "dias para a ação"}<small>{acao.data}</small></span>
          </div>
        )}

        {cancelada && (
          <div className="aef-ops__note aef-ops__cancelada">
            <strong>Esta ação não aconteceu.</strong>
            <p>{acao.cancelamento?.motivo}</p>
            {acao.cancelamento?.por && <small>Encerrada por {acao.cancelamento.por}{acao.cancelamento.em ? ` em ${new Date(acao.cancelamento.em).toLocaleDateString("pt-BR")}` : ""} · documento em Documentos › Ações</small>}
          </div>
        )}

        {editable && (
          <div className="aef-ops__detail-actions">
            {!encerrada && podeFinalizar && diasFalta != null && diasFalta <= 0 && (
              <button type="button" className="aef-ops__btn aef-ops__btn--primary" disabled={acaoBusy} onClick={() => setShowFinalizar(true)}>
                <span aria-hidden="true"><Icon name="check" size={16} strokeWidth={2.25} /></span>
                Finalizar ação
              </button>
            )}
            {!encerrada && podeFinalizar && diasFalta != null && diasFalta <= 0 && (
              <button type="button" className="aef-ops__link-btn" disabled={acaoBusy} onClick={() => setShowCancelar(true)}>A ação não aconteceu</button>
            )}
            {!encerrada && !podeFinalizar && diasFalta != null && diasFalta <= 0 && <p className="aef-ops__hint" style={{ alignSelf: "center", marginTop: 0 }}>Quem finaliza é a coordenação desta ação.</p>}
            {encerrada && onRepetir && (
              <button type="button" className="aef-ops__btn aef-ops__btn--primary" onClick={() => onRepetir(acao)}>
                <Icon name="plus" size={15} strokeWidth={2.25} />Repetir esta ação
              </button>
            )}
            {encerrada && user?.profileId === "super_admin" && (
              <button type="button" className="aef-ops__btn aef-ops__btn--outline" disabled={acaoBusy} onClick={reabrir}>Reabrir ação</button>
            )}
          </div>
        )}
        {acaoErro && <p className="aef-ops__error" role="alert" style={{ marginTop: "var(--space-sm)" }}>{acaoErro}</p>}

        {pop && (
          <div className="aef-ops__progress" data-tone={progress === 100 ? "green" : undefined}>
            <div className="aef-ops__progress-head"><span>Progresso do POP</span><strong>{progress}%</strong></div>
            <div className="aef-ops__track" role="progressbar" aria-label="Progresso do POP" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{ width: `${progress}%` }} /></div>
            <div className="aef-ops__hint" style={{ marginTop: 0 }}>{doneTasks} de {totalTasks} tarefas concluídas</div>
          </div>
        )}
      </header>

      <nav className="aef-ops__tabs" aria-label="Seções da ação">
        {detailTabs.map(([id, label]) => (
          <button key={id} type="button" className="aef-ops__tab" aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}>
            {label}
            {id === "sorteio" && sorteioStored && <span className="aef-ops__tab-check" aria-label="realizado"><Icon name="check" size={13} strokeWidth={2.5} /></span>}
          </button>
        ))}
      </nav>

      {tab === "pop" && popRascunho && (
        <POPEditor inicial={popRascunho} pessoas={pessoasPop} onCancelar={() => setPopRascunho(null)}
          onSalvar={next => salvarPop(next).catch(error => { throw new Error(acaoErrorMessage(error)); })} />
      )}

      {tab === "pop" && !popRascunho && pop && (
        <POPView acao={acao} pop={pop} podeMarcar={podeEditarPop} podeEditar={podeEditarPop} pessoas={pessoasPop}
          onToggle={toggleTask} onPessoa={pessoaPop} onQuem={quemPop} onServir={servirPop} onEditar={() => setPopRascunho(pop)} />
      )}

      {tab === "plano" && <AcaoPlano acao={acao} onChange={onChange} user={user} editable={editable} relatoriosPendentes={relatoriosPendentes} />}
      {tab === "plano" && editable && !encerrada && podeFinalizar && !(diasFalta != null && diasFalta <= 0) && (
        <div className="aef-ops__cancelar-fim">
          <span>Os planos mudaram?</span>
          <button type="button" className="aef-ops__link-btn" disabled={acaoBusy} onClick={() => setShowCancelar(true)}>A ação não vai acontecer</button>
        </div>
      )}

      {tab === "equipe" && <AcaoEquipe acao={acao} parts={parts} setParts={setParts} equipe={equipe} editable={editable} chamada={diasFalta === 0} />}

      {tab === "relatorio" && <AcaoRelatorio acao={acao} parts={parts} equipe={equipe} user={user} />}

      {showCancelar && (
        <CancelarAcao acao={acao} user={user} futura={diasFalta > 0} equipe={parts.map(p => nomeDe(p).nome).filter(Boolean)} onClose={() => setShowCancelar(false)}
          onDone={(updated, aviso) => { setShowCancelar(false); onChange(updated); setAcaoErro(aviso || ""); setTab("plano"); }} />
      )}

      {showFinalizar && (
        <FinalizarAcao acao={{ ...acao, pop }} parts={parts} equipe={equipe} user={user} onClose={() => setShowFinalizar(false)}
          onDone={(updated, aviso) => {
            setShowFinalizar(false);
            onChange(updated);
            setAcaoErro(aviso || "");
            refreshResumo();
            setTab("relatorio");
          }}
        />
      )}

      {tab === "pop" && !pop && !popRascunho && (
        <div className="aef-ops__panel aef-ops__empty aef-ops__stack" style={{ alignItems: "center" }}>
          <p className="aef-ops__hint">POP ainda não cadastrado para esta ação.</p>
          {podeEditarPop && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
              <button type="button" className="aef-ops__btn aef-ops__btn--primary" onClick={() => setPopRascunho(popModelo(acao.tipo))}>Usar o modelo de {acao.tipo}</button>
              <button type="button" className="aef-ops__btn aef-ops__btn--outline" onClick={() => setPopRascunho(popVazio())}>Começar em branco</button>
            </div>
          )}
        </div>
      )}

      {tab === "sorteio" && (
        <div className="aef-ops__panel aef-ops__panel--pad">
          {sorteioStored ? (() => {
            const rs = resumoSorteio(sorteioStored.resultado, sorteioStored.avisados, sorteioStored.respostas);
            const podeMexer = editable && !encerrada;
            return (
              <div className="aef-srt">
                <header className="aef-srt__cab">
                  <p className="aef-ops__ok"><span aria-hidden="true"><Icon name="check" size={16} strokeWidth={2.5} /></span>Sorteio feito</p>
                  <small>{sorteioStored.resultado.geradaEm}{sorteioStored.resultado.geradoPor ? ` · ${sorteioStored.resultado.geradoPor}` : ""}</small>
                </header>
                {rs.vagas > 0 && (
                  <ul className="aef-zap__placar">
                    <li data-tom="sim"><strong>{rs.confirmados}/{rs.vagas}</strong>confirmados</li>
                    <li><strong>{rs.avisados}/{rs.vagas}</strong>avisados</li>
                    {rs.naoVao.length > 0 && <li data-tom="nao"><strong>{rs.naoVao.length}</strong>não {rs.naoVao.length === 1 ? "vai" : "vão"}</li>}
                  </ul>
                )}
                {rs.abertas > 0 && (
                  <p className="aef-zap__vaga" role="status">
                    <span><strong>{rs.abertas === 1 ? "1 vaga aberta" : `${rs.abertas} vagas abertas`}</strong>: {rs.naoVao.map(v => v.name.split(" ")[0]).join(", ")} não {rs.naoVao.length === 1 ? "vai" : "vão"}.
                      {rs.proximo ? <> Próximo da reserva: <strong>{rs.proximo.name}</strong>.</> : " A reserva acabou."}</span>
                  </p>
                )}
                <div className="aef-srt__acoes">
                  <button type="button" className="aef-ops__btn aef-ops__btn--primary" onClick={() => setShowSorteio(true)}>
                    {podeMexer ? <><Icon name="chat" size={15} />Avisar e confirmar</> : "Ver o sorteio"}
                  </button>
                  {podeMexer && rs.vao.length > 0 && (
                    <button type="button" className="aef-ops__btn aef-ops__btn--outline" onClick={sorteadosParaEquipe}>
                      <Icon name="users" size={15} />Colocar {rs.vao.length === 1 ? "1 pessoa" : `${rs.vao.length} pessoas`} na equipe
                    </button>
                  )}
                </div>
                {equipeMsg && <p className="aef-ops__hint" role="status" style={{ marginTop: 0 }}>{equipeMsg}</p>}
                <div className="aef-ops__draw">
                  {renderDrawList("Sorteados", sorteioStored.resultado.sorteados, "green", "Sem sorteados")}
                  {renderDrawList("Reserva", sorteioStored.resultado.reserva, undefined, "Sem reserva", true)}
                </div>
              </div>
            );
          })() : (
            <div className="aef-ops__empty">
              <span className="aef-ops__empty-icon" aria-hidden="true"><Icon name="users" size={24} strokeWidth={1.8} /></span>
              <h3 className="aef-ops__h2">Nenhum sorteio realizado</h3>
              {!inscProntos ? (
                <p className="aef-ops__hint">Carregando os inscritos…</p>
              ) : inscritos.length === 0 ? (
                <>
                  <p className="aef-ops__hint">O sorteio é feito entre quem se inscreveu nesta ação, e ainda não há inscritos. Abra as inscrições e divulgue o link.</p>
                  <button type="button" className="aef-ops__btn aef-ops__btn--primary" onClick={() => setTab("inscricoes")} style={{ marginTop: "var(--space-xs)" }}>
                    Ir para Inscrições
                  </button>
                </>
              ) : (
                <>
                  <p className="aef-ops__hint">Sorteie a equipe entre os {inscritos.length} inscritos desta ação. Depois, coloque os sorteados na equipe com um clique.</p>
                  <button type="button" className="aef-ops__btn aef-ops__btn--primary" onClick={() => setShowSorteio(true)} style={{ marginTop: "var(--space-xs)" }}>
                    <span aria-hidden="true"><Icon name="users" size={15} strokeWidth={2} /></span>
                    Realizar sorteio
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {tab === "inscricoes" && (() => {
        const novatos = inscritos.filter(i => i.novato).length;
        const extras = perguntas.length;
        const q = semAcento(buscaInsc.trim());
        const lista = q ? inscritos.filter(i => semAcento(i.nome).includes(q) || (i.telefone || "").replace(/\D/g, "").includes(q.replace(/\D/g, "") || "#")) : inscritos;
        const podeMexerInsc = editable && !encerrada;
        const aberta = estaAberta(config);
        const fechaEm = fechaEmDe(config);
        const repetidos = possiveisRepetidos(inscritos);
        return (
          <div className="aef-insc">
            <section className="aef-ops__panel aef-insc__status" data-aberta={aberta || undefined}>
              <div className="aef-insc__topo">
                <span className="aef-insc__ponto" aria-hidden="true" />
                <div className="aef-insc__estado">
                  <strong>{aberta ? "Inscrições abertas" : "Inscrições fechadas"}</strong>
                  <small>{plural(inscritos.length, "inscrito", "inscritos")}{novatos ? ` · ${plural(novatos, "novato", "novatos")}` : ""}</small>
                </div>
                {podeMexerInsc && (aberta ? (
                  <button type="button" className="aef-ops__btn aef-ops__btn--outline" disabled={inscBusy} onClick={fecharInscricoes}>Fechar</button>
                ) : (
                  <button type="button" className="aef-ops__btn aef-ops__btn--primary" disabled={inscBusy} onClick={abrirInscricoes}>Abrir</button>
                ))}
              </div>
              {inscErro && <p className="aef-ops__error" role="alert">{inscErro}</p>}
              <div className="aef-insc__link">
                <span className="aef-insc__url" title={linkInscricao}>{linkInscricao.replace(/^https?:\/\//, "")}</span>
                <button type="button" className="aef-ops__btn aef-ops__btn--outline" data-done={copiadoLink ? "true" : undefined} onClick={copiarLink} aria-live="polite">{copiadoLink ? "Copiado" : "Copiar"}</button>
                <a className="aef-ops__icon-btn" href={linkInscricao} target="_blank" rel="noopener noreferrer" aria-label="Ver a página de inscrição" title="Ver a página"><Icon name="eye" size={16} /></a>
              </div>
              {podeMexerInsc && (aberta || !config.abertas) && (
                <div className="aef-insc__fecha">
                  <label htmlFor={`ops-fecha-${acao.id}`}><Icon name="clock" size={14} />{fechaEm ? "Fecha sozinha" : "Fechar sozinha em"}</label>
                  <input id={`ops-fecha-${acao.id}`} className="aef-ops__input" type="datetime-local" disabled={inscBusy}
                    min={paraCampoLocal(new Date().toISOString())} value={fechaRascunho ?? paraCampoLocal(fechaEm)} onChange={e => { setFechaErro(""); setFechaRascunho(e.target.value); }} />
                  {fechaRascunho !== null && fechaRascunho !== paraCampoLocal(fechaEm) ? (
                    <>
                      <button type="button" className="aef-ops__btn aef-ops__btn--primary aef-insc__fecha-ok" disabled={inscBusy || !fechaRascunho} onClick={() => salvarFechamento(fechaRascunho)}>Salvar</button>
                      <button type="button" className="aef-ops__link-btn" onClick={() => { setFechaRascunho(null); setFechaErro(""); }}>Cancelar</button>
                    </>
                  ) : fechaEm && <button type="button" className="aef-ops__link-btn" disabled={inscBusy} onClick={() => salvarFechamento("")}>Tirar</button>}
                  {fechaErro && <p className="aef-ops__error" role="alert" style={{ flexBasis: "100%", margin: 0 }}>{fechaErro}</p>}
                </div>
              )}
              {fechouSozinha(config) && <p className="aef-insc__dica"><strong>Fecharam sozinhas {quandoFecha(fechaEm)}.</strong> Para abrir de novo, toque em Abrir.</p>}
              {aberta && (
                <details className="aef-insc__previa">
                  <summary>Mensagem pronta para o grupo do WhatsApp</summary>
                  <p>{mensagemConvite(acao, config, linkInscricao)}</p>
                  <button type="button" className="aef-ops__btn aef-ops__btn--outline aef-insc__copiar-msg" data-done={copiadaMsg ? "true" : undefined} onClick={copiarMensagem} aria-live="polite">
                    <Icon name={copiadaMsg ? "check" : "chat"} size={16} />{copiadaMsg ? "Mensagem copiada" : "Copiar mensagem"}
                  </button>
                </details>
              )}
              <p className="aef-insc__dica">{aberta ? "Copiar leva só o link. A mensagem com data, local e descrição está logo acima. Quem se inscreve aparece aqui embaixo." : "Fechadas: quem abrir o link vê o aviso \"Inscrições fechadas\"."}</p>
              {aberta && (
                <details className="aef-insc__qr">
                  <summary>QR Code para story</summary>
                  <img alt="QR Code do link de inscrição" src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(linkInscricao)}`} />
                </details>
              )}
            </section>

            {podeMexerInsc && (
              <button type="button" className="aef-ops__panel aef-insc__pagina" onClick={() => setShowEditor(true)}>
                <span className="aef-insc__pagina-txt">
                  <strong>Página de inscrição</strong>
                  <span className="aef-insc__resumo">
                    <span data-ok={config.capa ? "true" : undefined}>{config.capa ? "Com capa" : "Sem capa"}</span>
                    <span data-ok={config.descricao ? "true" : undefined}>{config.descricao ? "Com descrição" : "Sem descrição"}</span>
                    <span data-ok={extras ? "true" : undefined}>{extras ? plural(extras, "pergunta extra", "perguntas extras") : "Só o formulário padrão"}</span>
                  </span>
                </span>
                <span className="aef-insc__editar">Personalizar <Icon name="chevronRight" size={14} /></span>
              </button>
            )}

            <section className="aef-ops__panel aef-insc__lista">
              <header className="aef-insc__cab">
                <h2>Inscritos <span>{inscritos.length}</span></h2>
                <button type="button" className="aef-insc__ver" style={{ marginLeft: 0, padding: "6px 8px" }} title="Ver novas inscrições" onClick={carregarInscritos}>Atualizar</button>
                {inscritos.length > 0 && podeMexerInsc && (
                  <button type="button" className="aef-ops__btn aef-ops__btn--primary" onClick={() => setShowSorteio(true)}>
                    <span aria-hidden="true"><Icon name="users" size={14} strokeWidth={2} /></span>Sortear
                  </button>
                )}
              </header>
              {repetidos.size > 0 && (
                <p className="aef-insc__repetidos" role="status">
                  <Icon name="alert" size={14} />
                  <span><strong>{repetidos.size} inscrições parecem da mesma pessoa</strong> (mesmo nome, número parecido ou mesmo nascimento). Confira antes do sorteio e apague a que sobrar.</span>
                </p>
              )}
              {inscritos.length > 6 && (
                <div className="aef-insc__busca">
                  <input className="aef-ops__input" type="search" placeholder="Buscar nome ou telefone" aria-label="Buscar inscrito" value={buscaInsc} onChange={e => setBuscaInsc(e.target.value)} />
                </div>
              )}
              {inscritos.length === 0 ? (
                <p className="aef-insc__vazio">{aberta ? "Ninguém ainda. Mande o link no grupo." : "Abra as inscrições para receber voluntários."}</p>
              ) : lista.length === 0 ? (
                <p className="aef-insc__vazio">Ninguém com esse nome.</p>
              ) : (
                <ul className="aef-insc__pessoas">
                  {lista.map(i => {
                    const respostas = Object.entries(i.respostas || {}).filter(([id, v]) => textoPergunta(id) && respostaTexto(v));
                    const vol = i.voluntarioId ? volsRede.find(v => volId(v) === i.voluntarioId) : null;
                    const aberto = abertoInsc === i.id;
                    return (
                      <li key={i.id} className="aef-insc__pessoa">
                        <div className="aef-insc__linha">
                          <div className="aef-insc__quem">
                            <strong>{i.nome}</strong>
                            <small>{[i.idade && `${i.idade} anos`, i.telefone, vol && (vol.actions === 1 ? "1 ação" : `${vol.actions || 0} ações`), vol?.faltas12m > 0 && (vol.faltas12m === 1 ? "1 falta no ano" : `${vol.faltas12m} faltas no ano`)].filter(Boolean).join(" · ")}</small>
                          </div>
                          {podeMexerInsc && (
                            <button type="button" className="aef-eq__tirar" title="Remover" aria-label={"Remover " + i.nome} onClick={() => removerInscrito(i.id)}><Icon name="trash" size={15} /></button>
                          )}
                        </div>
                        <div className="aef-insc__tags">
                          {repetidos.has(i.id) && <span className="aef-ops__tag" data-tone="red">Possível repetido</span>}
                          {i.novato && <span className="aef-ops__tag" data-tone="green">Primeira vez</span>}
                          {i.penalizado && <span className="aef-ops__tag" data-tone="red">Penalizado</span>}
                          {!i.autorizaImagem && <span className="aef-ops__tag" data-tone="amber">Sem uso de imagem</span>}
                          {vol && <TagChips person={vol} max={4} />}
                          {respostas.length > 0 && (
                            <button type="button" className="aef-insc__ver" aria-expanded={aberto} onClick={() => setAbertoInsc(aberto ? null : i.id)}>
                              {aberto ? "Esconder respostas" : `Respostas (${respostas.length})`}
                            </button>
                          )}
                        </div>
                        {aberto && (
                          <dl className="aef-insc__respostas">
                            {respostas.map(([id, v]) => <div key={id}><dt>{textoPergunta(id)}</dt><dd>{respostaTexto(v)}</dd></div>)}
                            {i.emergencia && <div><dt>Contato de emergência</dt><dd>{i.emergencia}</dd></div>}
                            {!i.novato && i.ultimaAcao && <div><dt>Experiência</dt><dd>{i.ultimaAcao}</dd></div>}
                          </dl>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {showAcervo && <EscolherDoAcervo busy={inscBusy} onEscolher={usarDoAcervo} onFechar={() => setShowAcervo(false)} />}

            {showEditor && (
              <div className="aef-ops__scrim" onClick={inscBusy ? undefined : () => setShowEditor(false)}>
                <div className="aef-ops__dialog aef-ops__dialog--wide" role="dialog" aria-modal="true" aria-labelledby="insc-pag-title" onClick={e => e.stopPropagation()}>
                  <div className="aef-ops__dialog-head">
                    <div>
                      <h2 id="insc-pag-title" className="aef-ops__dialog-title">Página de inscrição</h2>
                      <p className="aef-ops__hint" style={{ marginTop: 0 }}>O que o voluntário vê ao abrir o link.</p>
                    </div>
                    <button type="button" className="aef-ops__btn aef-ops__btn--outline" onClick={() => setShowEditor(false)} disabled={inscBusy}>Fechar</button>
                  </div>
                  <div className="aef-ops__dialog-body aef-insc__editor">
                    <section>
                      <h3 className="aef-insc__h3">Foto de capa</h3>
                      {inscErro && <p className="aef-ops__error" role="alert">{inscErro}</p>}
                      {config.capa || previaCapa ? (
                        <div className="aef-insc__capa">
                          <img src={previaCapa || config.capa} alt="Capa" />
                          <div>
                            <label className="aef-ops__btn aef-ops__btn--outline aef-ops__file-label">
                              {inscBusy ? "Salvando…" : "Trocar"}
                              <input className="aef-ops__file" type="file" accept="image/*" disabled={inscBusy} onChange={(e) => { setPreviaCapa(""); handleImagemUpload(e.target.files?.[0]); e.target.value = ""; }} />
                            </label>
                            {podeAcervo && <button type="button" className="aef-ops__btn aef-ops__btn--outline" disabled={inscBusy} onClick={() => setShowAcervo(true)}>Do Acervo</button>}
                            <button type="button" className="aef-ops__link-btn" disabled={inscBusy} onClick={removerImagem}>Remover</button>
                          </div>
                        </div>
                      ) : (
                        <div className="aef-insc__capa-opcoes" data-dois={podeAcervo || undefined}>
                          {podeAcervo && (
                            <button type="button" className="aef-insc__drop" disabled={inscBusy} onClick={() => setShowAcervo(true)}>
                              <Icon name="star" size={18} />
                              <span>Escolher do Acervo</span>
                              <small>Fotos do Marketing</small>
                            </button>
                          )}
                          <label className="aef-insc__drop">
                            <Icon name="camera" size={18} />
                            <span>{inscBusy ? "Enviando…" : "Enviar do aparelho"}</span>
                            <small>JPG ou PNG, até 10 MB</small>
                            <input className="aef-ops__file" type="file" accept="image/*" disabled={inscBusy} onChange={(e) => { handleImagemUpload(e.target.files?.[0]); e.target.value = ""; }} />
                          </label>
                        </div>
                      )}
                    </section>

                    <section>
                      <h3 className="aef-insc__h3"><label htmlFor={`ops-hora-${acao.id}`}>Horário de chegada</label></h3>
                      <div className="aef-insc__hora">
                        <input id={`ops-hora-${acao.id}`} className="aef-ops__input" type="time" value={horario} disabled={inscBusy} onChange={e => salvarHorario(e.target.value)} />
                        {!horario && horaDoPop && <button type="button" className="aef-ops__link-btn" disabled={inscBusy} onClick={() => salvarHorario(horaDoPop)}>Usar o do POP ({horaDoPop})</button>}
                        {horario && <button type="button" className="aef-ops__link-btn" disabled={inscBusy} onClick={() => salvarHorario("")}>Tirar</button>}
                      </div>
                      <p className="aef-ops__hint" style={{ marginTop: 4 }}>Aparece no topo da página, junto com a data{acao.local ? " e o local" : ""}.</p>
                    </section>

                    <section>
                      <h3 className="aef-insc__h3"><label htmlFor={`ops-desc-${acao.id}`}>Descrição da ação</label></h3>
                      <textarea id={`ops-desc-${acao.id}`} className="aef-ops__textarea" value={descDraft} onChange={(e) => setDescDraft(e.target.value)} rows={5}
                        placeholder="Quem vai ser atendido, onde, horário, se tem treinamento, o que levar…" />
                      <p className="aef-ops__hint" style={{ marginTop: 4 }}>Aparece antes do formulário. Pode usar emojis e quebras de linha.</p>
                      {descDraft !== config.descricao && (
                        <div className="aef-ops__row-btns">
                          <button type="button" className="aef-ops__btn aef-ops__btn--primary" disabled={inscBusy} onClick={salvarDescricao}>Salvar descrição</button>
                          <button type="button" className="aef-ops__btn aef-ops__btn--outline" disabled={inscBusy} onClick={() => setDescDraft(config.descricao)}>Desfazer</button>
                        </div>
                      )}
                    </section>

                    <section>
                      <EditorPerguntas key={JSON.stringify(perguntas)} perguntas={perguntas} busy={inscBusy}
                        onSave={l => mudarConfig({ formulario: { ...(config.formulario || {}), perguntas: l } })} />
                    </section>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {showSorteio && <ModalSorteio acao={acao} horario={config.formulario?.horario || ""} user={user} sorteio={sorteioStored} onSave={guardarSorteio} onClose={() => setShowSorteio(false)} mobile={mobile} inscritos={inscritos} />}
    </div>
  );
}

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Where the draw stands: who was messaged, who confirmed, open spots and the next reserve.
function resumoSorteio(resultado, avisados = {}, respostas = {}) {
  const sorteados = resultado?.sorteados || [];
  const reserva = resultado?.reserva || [];
  const naoVao = sorteados.filter(v => respostas[v.key] === "nao_vai");
  const reservaSim = reserva.filter(v => respostas[v.key] === "confirmou");
  return {
    vagas: sorteados.length,
    avisados: sorteados.filter(v => avisados[v.key]).length,
    confirmados: sorteados.filter(v => respostas[v.key] === "confirmou").length + reservaSim.length,
    naoVao,
    abertas: Math.max(0, naoVao.length - reservaSim.length),
    proximo: reserva.find(v => !respostas[v.key]) || null,
    vao: [...sorteados.filter(v => respostas[v.key] !== "nao_vai"), ...reservaSim],
  };
}

const MSG_SORTEADO = "Oi, {nome}! 💛 Aqui é do Amor em Foco.\nSeu nome saiu no sorteio do *{acao}*, {quando}.\n\n{grupo}Consegue confirmar sua presença respondendo aqui?";
const MSG_RESERVA = "Oi, {nome}! 💛 Aqui é do Amor em Foco.\nAbriu uma vaga no *{acao}*, {quando}, e você está na lista reserva.\n\nAinda consegue ir? Responde aqui pra gente.\n{grupo}";

// wa.me link to the person's WhatsApp with the message already written
function linkWhatsApp(telefone, texto) {
  let d = (telefone || "").replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  if (d.length < 12) return "";
  return `https://wa.me/${d}?text=${encodeURIComponent(texto)}`;
}

export function ModalSorteio({ acao, horario = "", user, onClose, mobile, sorteio: stored, onSave, inscritos: inscritosFonte }) {
  const volunteers = useVoluntarios();
  const [saveErro, setSaveErro] = useState("");

  // Only the people who signed up for this action take part in the draw
  // each person carries what the Rede knows (tags, absences, actions done)
  const pool = (inscritosFonte || []).map(i => {
    const vol = i.voluntarioId ? volunteers.find(v => volId(v) === i.voluntarioId) : null;
    return {
        key: `i${i.id}`,
        vol,
        // "Faltou no ano" catches a single absence too (the Rede's "Faltas" tag needs 2)
        tags: vol ? [...(vol.faltas12m > 0 ? ["Faltou no ano"] : []), ...todasAsTags(vol)] : [],
        faltas: vol?.faltas12m || 0,
        voluntarioId: i.voluntarioId,
        name: i.nome,
        telefone: i.telefone,
        novato: i.novato,
        penalizado: i.penalizado,
        area: i.ultimaAcao ? "Voluntário(a)" : "Novo cadastro",
        initials: i.nome.split(" ").map(p => p[0]).slice(0, 2).join("").toUpperCase(),
        actions: vol?.actions ?? (i.novato ? 0 : 1),
      };
  });
  // tags present among the sign-ups, most common first: each one can take its people out of the draw
  const tagsDoPool = [...pool.reduce((m, v) => { v.tags.forEach(t => m.set(t, (m.get(t) || 0) + 1)); return m; }, new Map())]
    .sort((a, b) => b[1] - a[1]);

  const [etapa, setEtapa] = useState(stored ? "resultado" : "config");
  const [vagas, setVagas] = useState(stored?.vagas ?? (acao.voluntarios > 0 ? acao.voluntarios : 12));
  const [minNovatos, setMinNovatos] = useState(stored?.minNovatos ?? 3);
  // "Tirar do sorteio": tag labels whose people stay out
  const [semTags, setSemTags] = useState(stored?.semTags || []);
  const foraPorTag = v => v.tags.find(t => semTags.includes(t));
  // keeps the choices of the last draw; people who signed up after it come in checked
  const [inscritos, setInscritos] = useState(() => {
    const init = {};
    pool.forEach(v => { init[v.key] = stored?.inscritos && v.key in stored.inscritos ? stored.inscritos[v.key] : !v.penalizado; });
    return init;
  });
  const [resultado, setResultado] = useState(stored?.resultado || null);
  const [copiado, setCopiado] = useState("");
  // WhatsApp: the group invite link, the message, and who was already messaged
  const [grupoLink, setGrupoLink] = useState(stored?.grupoLink || "");
  const [mensagem, setMensagem] = useState(stored?.mensagem || MSG_SORTEADO);
  const [avisados, setAvisados] = useState(stored?.avisados || {});
  // answers after the message: { key: "confirmou" | "nao_vai" }
  const [respostas, setRespostas] = useState(stored?.respostas || {});
  const salvarExtras = patch => {
    onSave({ vagas, minNovatos, semTags, inscritos, resultado, grupoLink, mensagem, avisados, respostas, ...patch })
      .catch(error => setSaveErro(`Não foi salvo: ${acaoErrorMessage(error)}`));
  };
  const quando = `${acao.data}${horario ? ` às ${horario.replace(":", "h")}` : ""}${acao.local ? `, em ${acao.local}` : ""}`;
  const textoPara = (v, reserva) => {
    const grupo = grupoLink.trim();
    return (reserva ? MSG_RESERVA : mensagem)
      .replaceAll("{nome}", (v.name || "").split(" ")[0])
      .replaceAll("{acao}", acao.nome)
      .replaceAll("{quando}", quando)
      .replaceAll("{grupo}", grupo ? (reserva ? `\nGrupo da ação: ${grupo}` : `Entre no grupo da ação para receber as orientações:\n${grupo}\n\n`) : "")
      .trim();
  };
  const marcarResposta = (key, valor) => {
    const novo = { ...respostas };
    if (novo[key] === valor) delete novo[key]; else novo[key] = valor;
    setRespostas(novo);
    salvarExtras({ respostas: novo });
  };
  const botaoZap = (v, reserva) => {
    const href = linkWhatsApp(v.telefone, textoPara(v, reserva));
    if (!href) return <span className="aef-zap aef-zap--sem">Sem número</span>;
    const feito = avisados[v.key];
    return (
      <a className="aef-zap" data-feito={feito || undefined} href={href} target="_blank" rel="noopener noreferrer"
        onClick={() => marcarAvisado(v.key)} aria-label={`${feito ? "Mandar de novo" : "Mandar"} mensagem no WhatsApp para ${v.name}`}>
        {feito ? <><Icon name="check" size={13} strokeWidth={2.5} />Avisado</> : <><Icon name="chat" size={13} />WhatsApp</>}
      </a>
    );
  };
  const marcarAvisado = key => {
    const novo = { ...avisados, [key]: true };
    setAvisados(novo);
    salvarExtras({ avisados: novo });
  };

  // the fields may be empty while the user types: count an empty field as its minimum
  const vagasNum = Math.max(1, Number(vagas) || 1);
  const minNovatosNum = Math.max(0, Number(minNovatos) || 0);
  const elegiveis = pool.filter(v => inscritos[v.key] && !v.penalizado && !foraPorTag(v));
  const totalNovatos = elegiveis.filter(v => v.novato).length;
  const totalVeteranos = elegiveis.filter(v => !v.novato).length;
  const podeSortear = elegiveis.length > 0 && vagasNum > 0;
  // fewer people than spots: no draw needed, everyone is in
  const todosEntram = podeSortear && elegiveis.length <= vagasNum;

  const realizar = () => {
    const vagas = vagasNum;
    const minNovatos = minNovatosNum;
    const novatos = elegiveis.filter(v => v.novato);
    const veteranos = elegiveis.filter(v => !v.novato);
    const minNov = Math.min(minNovatos, novatos.length, vagas);
    const novatosSorteados = shuffle(novatos).slice(0, minNov);
    const novatosRestantes = novatos.filter(n => !novatosSorteados.includes(n));
    const restoPool = shuffle([...novatosRestantes, ...veteranos]);
    const completar = restoPool.slice(0, vagas - novatosSorteados.length);
    const sorteados = [...novatosSorteados, ...completar];
    // unchecked by hand: not drawn, but go to the end of the reserve; out by tag or penalty: out of both
    const desmarcados = shuffle(pool.filter(v => !inscritos[v.key] && !v.penalizado && !foraPorTag(v)));
    const reserva = [...restoPool.slice(vagas - novatosSorteados.length), ...desmarcados];
    const enxuto = v => ({ key: v.key, voluntarioId: v.voluntarioId || null, name: v.name, telefone: v.telefone || "", novato: !!v.novato });
    const novoResultado = { sorteados: sorteados.map(enxuto), reserva: reserva.map(enxuto), geradaEm: new Date().toLocaleString("pt-BR"), geradoPor: user?.name || "—" };
    setResultado(novoResultado);
    setEtapa("resultado");
    setSaveErro("");
    setAvisados({});
    setRespostas({});
    onSave({ vagas, minNovatos, semTags, inscritos, resultado: novoResultado, grupoLink, mensagem, avisados: {}, respostas: {} })
      .catch(error => setSaveErro(`O sorteio não foi salvo: ${acaoErrorMessage(error)}`));
  };

  const refazer = () => {
    if (!confirm("Refazer o sorteio? O resultado atual será substituído.")) return;
    setResultado(null);
    setEtapa("config");
  };

  // the copied list carries only names: phones stay out of the group chat
  const linhaTexto = (v, i) => `${i + 1}. ${v.name}`;

  const copiar = (tipo) => {
    if (!resultado) return;
    const header = `*${acao.nome}* — ${acao.data}`;
    let texto = "";
    if (tipo === "sorteados") {
      texto = `${header}\n*SORTEADOS (${resultado.sorteados.length}):*\n` + resultado.sorteados.map(linhaTexto).join("\n");
    } else if (tipo === "reserva") {
      texto = `${header}\n*LISTA RESERVA (${resultado.reserva.length}):*\n` + resultado.reserva.map(linhaTexto).join("\n");
    } else {
      const sortLines = resultado.sorteados.map(linhaTexto).join("\n");
      const resLines = resultado.reserva.map(linhaTexto).join("\n");
      texto = `${header}\nSorteio gerado em ${resultado.geradaEm}${resultado.geradoPor ? ` por ${resultado.geradoPor}` : ""}\n\n*SORTEADOS (${resultado.sorteados.length}):*\n${sortLines}\n\n*RESERVA (${resultado.reserva.length}):*\n${resLines}`;
    }
    copiarTexto(texto).then(ok => {
      if (!ok) { setSaveErro("Não deu para copiar automaticamente neste aparelho. Tente de novo ou copie a lista à mão."); return; }
      setSaveErro("");
      setCopiado(tipo);
      setTimeout(() => setCopiado(""), 1800);
    });
  };

  const renderResultList = (titulo, lista, tipo, tom, vazio, botaoCopiar) => (
    <div className="aef-ops__draw-list" data-tone={tom}>
      <div className="aef-ops__draw-head">
        <span>{titulo} ({lista.length})</span>
        {botaoCopiar}
      </div>
      <ul className="aef-ops__people aef-ops__draw-body">
        {lista.length === 0 ? (
          <li className="aef-ops__draw-empty">{vazio}</li>
        ) : lista.map((v, i) => (
          <li key={v.key || v.name} className="aef-ops__person" data-tone={tom} data-resposta={respostas[v.key] || undefined}>
            <span className="aef-ops__num">{i + 1}.</span>
            <div className="aef-ops__person-main">
              <div className="aef-ops__person-name">{v.name}{v.novato && <span className="aef-ops__tag" data-tone="green">Novato</span>}</div>
              {v.telefone && <div className="aef-ops__hint" style={{ marginTop: 0 }}>{v.telefone}</div>}
              {(tipo !== "reserva" || avisados[v.key] || respostas[v.key]) && (
                <div className="aef-zap__resp" role="group" aria-label={`Resposta de ${v.name}`}>
                  <button type="button" aria-pressed={respostas[v.key] === "confirmou"} data-tipo="sim" onClick={() => marcarResposta(v.key, "confirmou")}>
                    <Icon name="check" size={12} strokeWidth={2.5} />Confirmou
                  </button>
                  <button type="button" aria-pressed={respostas[v.key] === "nao_vai"} data-tipo="nao" onClick={() => marcarResposta(v.key, "nao_vai")}>
                    <Icon name="x" size={12} strokeWidth={2.5} />Não vai
                  </button>
                </div>
              )}
            </div>
            {botaoZap(v, tipo === "reserva")}
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <div className="aef-ops aef-ops__scrim" onClick={onClose}>
      <div className="aef-ops__dialog aef-ops__dialog--wide" role="dialog" aria-modal="true" aria-labelledby="ops-sorteio-title" onClick={(e) => e.stopPropagation()}>
        <div className="aef-ops__dialog-head">
          <div style={{ minWidth: 0 }}>
            <h2 id="ops-sorteio-title" className="aef-ops__dialog-title">Sorteio: {acao.nome}</h2>
            <div className="aef-ops__meta" style={{ marginTop: "var(--space-2xs)" }}>
              <span>{acao.data}</span>
              {etapa === "config" && <span>Configure critérios e quem está inscrito</span>}
              {etapa === "resultado" && <span>Salvo em {resultado?.geradaEm}{resultado?.geradoPor ? ` por ${resultado.geradoPor}` : ""}</span>}
            </div>
          </div>
          <button type="button" className="aef-ops__btn aef-ops__btn--outline" onClick={onClose}>Fechar</button>
        </div>

        <div className="aef-ops__dialog-body aef-ops__stack">
          {etapa === "config" && (
            <>
              <div className="aef-ops__row2">
                <div className="aef-ops__field">
                  <label className="aef-ops__label" htmlFor="ops-vagas">Vagas</label>
                  <input id="ops-vagas" className="aef-ops__input" type="number" min={1} value={vagas} onChange={e => setVagas(e.target.value === "" ? "" : Math.max(1, +e.target.value || 1))} onBlur={() => { if (vagas === "") setVagas(1); }} />
                </div>
                <div className="aef-ops__field">
                  <label className="aef-ops__label" htmlFor="ops-min-novatos">Mínimo de novatos</label>
                  <input id="ops-min-novatos" className="aef-ops__input" type="number" min={0} value={minNovatos} onChange={e => setMinNovatos(e.target.value === "" ? "" : Math.max(0, +e.target.value || 0))} onBlur={() => { if (minNovatos === "") setMinNovatos(0); }} />
                </div>
              </div>

              <ul className="aef-ops__figures">
                <li className="aef-ops__figure"><span className="aef-ops__figure-label">Inscritos</span><span className="aef-ops__figure-value">{elegiveis.length}</span></li>
                <li className="aef-ops__figure" data-tone="green"><span className="aef-ops__figure-label">Novatos</span><span className="aef-ops__figure-value">{totalNovatos}</span></li>
                <li className="aef-ops__figure" data-tone="purple"><span className="aef-ops__figure-label">Veteranos</span><span className="aef-ops__figure-value">{totalVeteranos}</span></li>
              </ul>

              {pool.length > 0 && (
                <div className="aef-ops__field">
                  <span className="aef-ops__label">Tirar do sorteio</span>
                  <span className="aef-ops__hint" style={{ marginTop: 0 }}>
                    {tagsDoPool.length > 0
                      ? "Toque numa tag para deixar fora quem tem ela. As tags vêm da Rede, no RH."
                      : "Nenhum inscrito tem tag ou falta na Rede ainda. Quando tiver (Faltou no ano, Costuma atrasar, Tem carro…), ela aparece aqui para tirar do sorteio. Para tirar alguém agora, desmarque na lista abaixo."}
                  </span>
                  {tagsDoPool.length > 0 && <div className="aef-sort__filtros">
                    {tagsDoPool.map(([t, n]) => {
                      const on = semTags.includes(t);
                      return (
                        <button key={t} type="button" className="aef-sort__filtro" aria-pressed={on}
                          onClick={() => setSemTags(prev => on ? prev.filter(x => x !== t) : [...prev, t])}>
                          {on && <Icon name="x" size={12} />}{t} <span>{n}</span>
                        </button>
                      );
                    })}
                  </div>}
                </div>
              )}

              <div className="aef-ops__pool-head">
                <span className="aef-ops__label">Inscritos nesta ação ({pool.length})</span>
                <div style={{ display: "flex", gap: "var(--space-2xs)" }}>
                  <button type="button" className="aef-ops__btn aef-ops__btn--link" onClick={() => setInscritos(Object.fromEntries(pool.map(v => [v.key, !v.penalizado])))}>Marcar todos</button>
                  <button type="button" className="aef-ops__btn aef-ops__btn--quiet" onClick={() => setInscritos({})}>Limpar</button>
                </div>
              </div>

              {pool.length > 0 && (
                <p className="aef-ops__hint">Quem você desmarcar não é sorteado, mas entra no fim da lista reserva. Quem sai por tag ou penalidade fica fora do sorteio e da reserva.</p>
              )}
              {pool.length === 0 && (
                <p className="aef-ops__hint">Esta ação não tem inscritos. O sorteio é feito só entre quem se inscreveu pela página de inscrição.</p>
              )}
              <div className="aef-ops__pool">
                {pool.map((v) => {
                  const fora = foraPorTag(v);
                  return (
                  <label key={v.key} className="aef-ops__pool-row" data-blocked={v.penalizado || fora ? "true" : undefined}>
                    <input type="checkbox" disabled={v.penalizado || !!fora} checked={!!inscritos[v.key] && !fora && !v.penalizado}
                      onChange={e => setInscritos(prev => ({ ...prev, [v.key]: e.target.checked }))}
                    />
                    <div className="aef-ops__person-main">
                      <div className="aef-ops__person-name">
                        {v.name}
                        {v.novato && <span className="aef-ops__tag" data-tone="green">Novato</span>}
                        {v.penalizado && <span className="aef-ops__tag" data-tone="red">Penalizado</span>}
                        {fora && <span className="aef-ops__tag" data-tone="red">Fora: {fora}</span>}
                      </div>
                      <div className="aef-ops__meta">
                        <span>{v.actions === 1 ? "1 ação" : `${v.actions} ações`}</span>
                        {v.faltas > 0 && <span>{v.faltas === 1 ? "1 falta" : `${v.faltas} faltas`} no ano</span>}
                        {v.penalizado && v.motivoPenalidade && <span>{v.motivoPenalidade}</span>}
                      </div>
                      {v.vol && <TagChips person={v.vol} max={3} />}
                    </div>
                  </label>
                  );
                })}
              </div>
            </>
          )}

          {saveErro && <p className="aef-ops__error" role="alert">{saveErro}</p>}
          {etapa === "resultado" && resultado && (
            <div className="aef-zap__painel">
              <div className="aef-ops__field">
                <label className="aef-ops__label" htmlFor="ops-grupo-link">Link do grupo da ação</label>
                <input id="ops-grupo-link" className="aef-ops__input" type="url" inputMode="url" placeholder="https://chat.whatsapp.com/…" value={grupoLink}
                  onChange={e => setGrupoLink(e.target.value)} onBlur={() => salvarExtras({})} />
                <span className="aef-ops__hint" style={{ marginTop: 2 }}>Vai junto na mensagem. No grupo: Adicionar membros › Convidar via link.</span>
              </div>
              <details className="aef-zap__msg">
                <summary>Ver ou mudar a mensagem</summary>
                <textarea className="aef-ops__textarea" rows={6} value={mensagem} onChange={e => setMensagem(e.target.value)} onBlur={() => salvarExtras({})} />
                <span className="aef-ops__hint">{"{nome}"} vira o primeiro nome, {"{acao}"} o nome da ação, {"{quando}"} a data, hora e local, {"{grupo}"} o link do grupo.</span>
                {mensagem !== MSG_SORTEADO && <button type="button" className="aef-ops__link-btn" onClick={() => { setMensagem(MSG_SORTEADO); salvarExtras({ mensagem: MSG_SORTEADO }); }}>Voltar à mensagem padrão</button>}
              </details>
              {(() => {
                const { vagas: vagasTotal, naoVao, confirmados, abertas, proximo } = resumoSorteio(resultado, avisados, respostas);
                return (
                  <>
                    <ul className="aef-zap__placar">
                      <li><strong>{resumoSorteio(resultado, avisados, respostas).avisados}/{vagasTotal}</strong>avisados</li>
                      <li data-tom="sim"><strong>{confirmados}/{vagasTotal}</strong>confirmados</li>
                      {naoVao.length > 0 && <li data-tom="nao"><strong>{naoVao.length}</strong>não {naoVao.length === 1 ? "vai" : "vão"}</li>}
                    </ul>
                    {abertas > 0 && (
                      <div className="aef-zap__vaga" role="status">
                        <p><strong>{abertas === 1 ? "1 vaga aberta" : `${abertas} vagas abertas`}</strong>: {naoVao.map(v => v.name.split(" ")[0]).join(", ")} não {naoVao.length === 1 ? "vai" : "vão"}.</p>
                        {proximo ? (
                          <div className="aef-zap__proximo">
                            <span>Próximo da reserva: <strong>{proximo.name}</strong>{avisados[proximo.key] ? " (esperando resposta)" : ""}</span>
                            {botaoZap(proximo, true)}
                          </div>
                        ) : <p>A lista reserva acabou. Chame alguém pelo grupo ou pela aba Equipe.</p>}
                      </div>
                    )}
                    <p className="aef-zap__progresso">Toque em WhatsApp: a conversa abre com a mensagem pronta, é só enviar. Quando a pessoa responder, marque <strong>Confirmou</strong> ou <strong>Não vai</strong>.</p>
                  </>
                );
              })()}
            </div>
          )}
          {etapa === "resultado" && resultado && (
            <div className="aef-ops__draw">
              {renderResultList("Sorteados", resultado.sorteados, "sorteados", "green", "Sem sorteados",
                <button type="button" className="aef-ops__btn aef-ops__btn--quiet" data-done={copiado === "sorteados" ? "true" : undefined} onClick={() => copiar("sorteados")}>{copiado === "sorteados" ? "Copiado" : "Copiar"}</button>
              )}
              {renderResultList("Reserva", resultado.reserva, "reserva", undefined, "Sem reserva, todos foram sorteados",
                <button type="button" className="aef-ops__btn aef-ops__btn--quiet" data-done={copiado === "reserva" ? "true" : undefined} onClick={() => copiar("reserva")}>{copiado === "reserva" ? "Copiado" : "Copiar"}</button>
              )}
            </div>
          )}
        </div>

        <div className="aef-ops__dialog-foot">
          {etapa === "config" && (
            <>
              <button type="button" className="aef-ops__btn aef-ops__btn--outline aef-ops__btn--grow" onClick={onClose}>Cancelar</button>
              <button type="button" className="aef-ops__btn aef-ops__btn--primary aef-ops__btn--grow2" disabled={!podeSortear} onClick={realizar}>
                {!podeSortear ? "Marque quem participa do sorteio" : todosEntram ? `Chamar ${elegiveis.length === 1 ? "o inscrito" : `todos os ${elegiveis.length}`}${elegiveis.length < vagasNum ? ` (sobram ${vagasNum - elegiveis.length} vagas)` : ""}` : "Realizar sorteio"}
              </button>
            </>
          )}
          {etapa === "resultado" && (
            <>
              <button type="button" className="aef-ops__btn aef-ops__btn--outline aef-ops__btn--grow" onClick={refazer}>Refazer</button>
              <button type="button" className="aef-ops__btn aef-ops__btn--primary aef-ops__btn--grow2" onClick={() => copiar("tudo")} aria-live="polite">
                {copiado === "tudo" ? "Copiado para área de transferência" : "Copiar lista completa"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// Ceia de Natal banner: a Santa hat on the corner and slow snow (static for reduced motion).
const NEVE = [
  [6, 0, 9, 3], [14, 3.5, 11, 2], [22, 1.2, 8, 4], [31, 5, 12, 2], [39, 2.4, 10, 3], [47, 6.5, 9, 2],
  [55, 0.8, 11, 4], [63, 4.2, 8, 2], [71, 2, 12, 3], [79, 5.6, 10, 2], [87, 1.6, 9, 4], [94, 3.8, 11, 2],
];
const LUZES = 14;
const LUZ_CORES = ["red", "gold", "green", "blue"];
const FIO = Array.from({ length: LUZES }, (_, i) => `Q ${i * 100 + 50} 24 ${i * 100 + 100} 4`).join(" ");
function NatalEnfeites() {
  return (
    <>
      <span className="aef-ops__luzes" aria-hidden="true">
        <svg viewBox={`0 0 ${LUZES * 100} 30`} preserveAspectRatio="none" focusable="false"><path d={`M 0 4 ${FIO}`} /></svg>
        {Array.from({ length: LUZES }, (_, i) => (
          <i key={i} data-cor={LUZ_CORES[i % LUZ_CORES.length]} style={{ "--x": `${((i * 100 + 50) / (LUZES * 100)) * 100}%`, "--delay": `${(i * 0.7) % 3}s` }} />
        ))}
      </span>
      <span className="aef-ops__neve" aria-hidden="true">
        {NEVE.map(([x, delay, dur, size]) => (
          <i key={x} style={{ "--x": `${x}%`, "--delay": `-${delay}s`, "--dur": `${dur}s`, "--size": `${size}px` }} />
        ))}
      </span>
      <svg className="aef-ops__gorro" viewBox="0 0 64 56" aria-hidden="true" focusable="false">
        <path className="aef-ops__gorro-pano" d="M8 40 C 10 22, 24 6, 42 5 C 53 4, 58 11, 57 19 C 51 15, 45 18, 44 24 C 45 30, 49 35, 52 40 Z" />
        <path className="aef-ops__gorro-sombra" d="M44 24 C 45 30, 49 35, 52 40 L 40 40 C 40 33, 41 28, 44 24 Z" />
        <rect className="aef-ops__gorro-pelo" x="3" y="37" width="54" height="13" rx="6.5" />
        <circle className="aef-ops__gorro-pelo" cx="57" cy="20" r="6" />
      </svg>
    </>
  );
}

export function Operacoes({ mobile, user }) {
  const [view, setView] = useState("list");
  const [selected, setSelected] = useState(null);
  const [showNovaAcao, setShowNovaAcao] = useState(false);
  // baseId: the action to copy from ("" = the latest of the same type, "nenhuma" = start clean)
  const NOVA = { nome: "", tipo: "Ceia de Natal", data: "", local: "", responsaveis: [], baseId: "" };
  const [buscaResp, setBuscaResp] = useState("");
  const [novaAcao, setNovaAcao] = useState(NOVA);
  const [acoes, setAcoes] = useState([]);
  const [equipe, setEquipe] = useState([]);
  const sugestoesResp = buscaResp.trim()
    ? equipe.filter(m => !novaAcao.responsaveis.includes(m.id) && semAcento(m.nome).includes(semAcento(buscaResp.trim()))).slice(0, 6)
    : [];
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [criando, setCriando] = useState(false);
  const [comRelatorio, setComRelatorio] = useState(null); // ids of actions whose final report is in Documentos

  // the actions and which ones have the final report; loaded again when coming back from an action,
  // so the volunteer counts and the "Relatório final pendente" tag follow what was done inside it
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);
  const carregarLista = useCallback(() => {
    listDocumentos()
      .then(docs => { if (vivo.current) setComRelatorio(new Set(docs.filter(d => d.origem === "relatorio_final").map(d => d.acaoId))); })
      .catch(() => { if (vivo.current) setComRelatorio(null); });
    return listAcoes()
      .then(lista => { if (vivo.current) setAcoes(lista); })
      .catch(error => { if (vivo.current) setErro(acaoErrorMessage(error)); });
  }, []);

  useEffect(() => {
    // separate loads: the team list must not depend on the actions loading
    listEquipe().then(membros => { if (vivo.current) setEquipe(membros); }).catch(error => { if (vivo.current) setErro(acaoErrorMessage(error)); });
    carregarLista().finally(() => { if (vivo.current) setCarregando(false); });
  }, [carregarLista]);

  // the Dashboard asked to open one action
  useEffect(() => {
    if (!acoes.length) return;
    let id = null;
    try { id = sessionStorage.getItem("aef_abrir_acao"); sessionStorage.removeItem("aef_abrir_acao"); } catch { /* none */ }
    const alvo = id && acoes.find(a => String(a.id) === id);
    if (alvo) { setSelected(alvo); setView("detail"); }
  }, [acoes]);

  const trocarAcao = updated => {
    setAcoes(prev => prev.map(a => (a.id === updated.id ? updated : a)));
    setSelected(updated);
  };
  // earlier actions of the chosen type that a new one can copy from (latest first)
  const basesPossiveis = acoes.filter(a => a.tipo === novaAcao.tipo && a.status !== "cancelada").sort((x, y) => y.dataISO.localeCompare(x.dataISO)).slice(0, 6);
  const base = novaAcao.baseId === "nenhuma" ? null : (basesPossiveis.find(a => a.id === novaAcao.baseId) || basesPossiveis[0] || null);
  const cfgBase = base ? configDe(base) : null;
  const vemDaBase = base ? [
    base.pop && "POP",
    base.local && "local",
    cfgBase.formulario?.horario && "horário",
    perguntasDe(cfgBase.formulario).length && `${perguntasDe(cfgBase.formulario).length} ${perguntasDe(cfgBase.formulario).length === 1 ? "pergunta extra" : "perguntas extras"}`,
    cfgBase.descricao && "descrição",
    cfgBase.capaPath && "capa",
  ].filter(Boolean) : [];
  const repetirAcao = acao => {
    setNovaAcao({ ...NOVA, nome: acao.nome.replace(/\s*[-–—,]?\s*\d{1,2}\/\d{1,2}(\/\d{2,4})?\s*$/, ""), tipo: acao.tipo, baseId: acao.id });
    setErro(""); setBuscaResp("");
    setView("list"); setSelected(null);
    setShowNovaAcao(true);
  };

  const criarAcao = async () => {
    if (!novaAcao.nome.trim() || !novaAcao.data) { setErro("Preencha o nome e a data da ação."); return; }
    setCriando(true); setErro("");
    try {
      const anterior = base?.pop ? base : null;
      const pop = anterior ? popDeOutra(anterior.pop, `${anterior.nome} (${anterior.data})`) : popModelo(novaAcao.tipo);
      const ids = novaAcao.responsaveis;
      const local = novaAcao.local.trim() || base?.local || "";
      let nova = await createAcao({ ...novaAcao, local, pop, responsavelId: ids[0] ?? null });
      // the sign-up page comes along too: arrival time, extra questions, description and cover (closing time doesn't)
      if (cfgBase && (cfgBase.descricao || cfgBase.capaPath || perguntasDe(cfgBase.formulario).length || cfgBase.formulario?.horario)) {
        const { acao: comPagina } = await salvarConfig(nova, {
          descricao: cfgBase.descricao || "",
          capaPath: cfgBase.capaPath || "",
          formulario: { perguntas: perguntasDe(cfgBase.formulario), horario: cfgBase.formulario?.horario || "" },
        }, updateAcao);
        nova = comPagina;
      }
      // the chosen ones join the team as the action's coordination
      for (const membroId of ids) {
        const part = await addParticipacao(nova.id, { membroId });
        await setCoordena(part.id, true);
      }
      if (ids.length) nova = await getAcao(nova.id);
      setAcoes(prev => [nova, ...prev].sort((a, b) => b.dataISO.localeCompare(a.dataISO)));
      setShowNovaAcao(false);
      setNovaAcao(NOVA);
    } catch (error) { setErro(acaoErrorMessage(error)); }
    setCriando(false);
  };
  const [aba, setAba] = useState("acoes");

  const TIPOS = ["Ceia de Natal", "Café de Rua", "Sopão da Noite", "Saúde", "Jurídico", "Orfanato", "Lar de Idosos", "Autismo", "Arrecadação", "Educacional", "Outro"];

  // art. 64: finished actions (through the Hub) still without the final report document
  // only actions finished after the Relatório Final existed in the Hub; older ones never had it
  const semRelatorio = a => !!comRelatorio && a.status === "concluída" && !!a.relatorio
    && (a.relatorio.finalizadaEm || "") >= RELATORIO_FINAL_DESDE && !comRelatorio.has(a.id);

  if (view === "detail" && selected) {
    const pendentes = acoes.filter(a => a.id !== selected.id && semRelatorio(a) && a.responsavelId && a.responsavelId === selected.responsavelId);
    return <AcaoDetail key={selected.id} acao={selected} onChange={trocarAcao} onRepetir={repetirAcao} equipe={equipe} onBack={() => { setView("list"); setSelected(null); carregarLista(); }} mobile={mobile} user={user} relatoriosPendentes={pendentes} />;
  }

  return (
    <div className="aef-ops">
      <div className="aef-ops__head aef-ops__head--lista">
        <div>
          <h1 className="aef-ops__title">Operações</h1>
          <p className="aef-ops__desc">{aba === "acoes" ? (carregando ? "Carregando ações…" : `${acoes.length} ações registradas`) : "Tudo que a ONG usa nas ações, e com quem cada coisa está"}</p>
        </div>
        {aba === "acoes" && podeOperar(user) && (
          <button type="button" className="aef-ops__btn aef-ops__btn--primary" onClick={() => { setErro(""); setBuscaResp(""); setShowNovaAcao(true); }}>
            <span aria-hidden="true"><Icon name="plus" size={16} /></span>
            {mobile ? "Nova" : "Nova ação"}
          </button>
        )}
      </div>

      <nav className="aef-ops__tabs aef-ops__tabs--top" aria-label="Seções de Operações">
        {[["acoes", "Ações"], ["inventario", "Inventário"]].map(([id, label]) => (
          <button key={id} type="button" className="aef-ops__tab" aria-current={aba === id ? "page" : undefined} onClick={() => setAba(id)}>{label}</button>
        ))}
      </nav>

      {aba === "inventario" && <Inventario user={user} acoes={acoes} />}

      {/* Nova Ação modal */}
      {showNovaAcao && (
        <div className="aef-ops__scrim" onClick={() => setShowNovaAcao(false)}>
          <div className="aef-ops__dialog" role="dialog" aria-modal="true" aria-labelledby="ops-nova-title" onClick={e => e.stopPropagation()}>
            <div className="aef-ops__dialog-head">
              <h2 id="ops-nova-title" className="aef-ops__dialog-title">Nova Ação</h2>
              <button type="button" className="aef-ops__btn aef-ops__btn--outline" onClick={() => setShowNovaAcao(false)}>Fechar</button>
            </div>
            <div className="aef-ops__dialog-body aef-ops__form">
              {[
                { label: "Nome da ação", key: "nome", type: "text", placeholder: "Ex: Café de Rua, Abril" },
                { label: "Data", key: "data", type: "date", placeholder: "" },
                { label: "Local", key: "local", type: "text", placeholder: base?.local ? `${base.local} (o mesmo da anterior)` : "Ex.: Praça da República (pode definir depois)" },
              ].map(f => (
                <div key={f.key} className="aef-ops__field">
                  <label className="aef-ops__label" htmlFor={`ops-nova-${f.key}`}>{f.label}</label>
                  <input id={`ops-nova-${f.key}`} className="aef-ops__input" type={f.type} placeholder={f.placeholder} value={novaAcao[f.key]}
                    onChange={e => setNovaAcao(p => ({ ...p, [f.key]: e.target.value }))}
                  />
                </div>
              ))}
              <div className="aef-ops__field">
                <label className="aef-ops__label" htmlFor="ops-nova-tipo">Tipo de ação</label>
                <select id="ops-nova-tipo" className="aef-ops__select" value={novaAcao.tipo} onChange={e => setNovaAcao(p => ({ ...p, tipo: e.target.value, baseId: "" }))}>
                  {TIPOS.map(t => <option key={t}>{t}</option>)}
                </select>
              </div>
              {basesPossiveis.length > 0 && (
                <div className="aef-ops__field aef-ops__base">
                  <label className="aef-ops__label" htmlFor="ops-nova-base">Copiar de uma ação anterior</label>
                  <select id="ops-nova-base" className="aef-ops__select" value={base ? base.id : "nenhuma"} onChange={e => setNovaAcao(p => ({ ...p, baseId: e.target.value }))}>
                    {basesPossiveis.map(a => <option key={a.id} value={a.id}>{a.nome} · {a.data}</option>)}
                    <option value="nenhuma">Não copiar, começar do zero</option>
                  </select>
                  <p className="aef-ops__hint" style={{ marginTop: 4 }}>
                    {base
                      ? (vemDaBase.length ? <>Vem junto: <strong>{vemDaBase.join(", ")}</strong>. Inscritos, sorteio e equipe não vêm.</> : "Essa ação não tem nada para copiar.")
                      : `Começa com o modelo de ${novaAcao.tipo}.`}
                  </p>
                </div>
              )}
              <div className="aef-ops__field">
                <span className="aef-ops__label" id="ops-nova-resp">Responsáveis <span className="aef-ops__hint" style={{ fontWeight: 400 }}>· {novaAcao.responsaveis.length ? `${novaAcao.responsaveis.length} escolhido${novaAcao.responsaveis.length > 1 ? "s" : ""}` : "pode definir depois"}</span></span>
                <div className="aef-ops__resp-campo">
                  <input id="ops-nova-resp-busca" className="aef-ops__input" type="search" autoComplete="off" placeholder="Digite o nome da pessoa" aria-label="Buscar responsável"
                    value={buscaResp} onChange={e => setBuscaResp(e.target.value)}
                    onKeyDown={e => {
                      if (e.key !== "Enter") return;
                      e.preventDefault();
                      const primeiro = sugestoesResp[0];
                      if (primeiro) { setNovaAcao(p => ({ ...p, responsaveis: [...p.responsaveis, primeiro.id] })); setBuscaResp(""); }
                    }} />
                  {buscaResp.trim() && (
                    <ul className="aef-ops__resp-sug" role="listbox" aria-label="Pessoas encontradas">
                      {sugestoesResp.length === 0 ? <li className="aef-ops__resp-vazio">Ninguém com esse nome.</li> : sugestoesResp.map(m => (
                        <li key={m.id}>
                          <button type="button" role="option" aria-selected="false" onClick={() => { setNovaAcao(p => ({ ...p, responsaveis: [...p.responsaveis, m.id] })); setBuscaResp(""); document.getElementById("ops-nova-resp-busca")?.focus(); }}>
                            <Icon name="plus" size={14} />{m.nome}{m.cargo && <small>{m.cargo}</small>}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {novaAcao.responsaveis.length > 0 && (
                  <div className="aef-ops__resp" role="group" aria-labelledby="ops-nova-resp">
                    {novaAcao.responsaveis.map(id => equipe.find(m => m.id === id)).filter(Boolean).map(m => (
                      <span key={m.id} className="aef-ops__resp-chip">
                        <Icon name="check" size={13} strokeWidth={2.5} />{m.nome}
                        <button type="button" aria-label={`Tirar ${m.nome}`} onClick={() => setNovaAcao(p => ({ ...p, responsaveis: p.responsaveis.filter(x => x !== m.id) }))}><Icon name="x" size={12} /></button>
                      </span>
                    ))}
                  </div>
                )}
                <p className="aef-ops__hint" style={{ marginTop: 4 }}>Entram na equipe como coordenação: assumem a ação e podem finalizar.</p>
              </div>
              {erro && <p className="aef-ops__error" role="alert">{erro}</p>}
              <button type="button" className="aef-ops__btn aef-ops__btn--primary aef-ops__btn--block" disabled={criando} onClick={criarAcao}>
                {criando ? "Criando…" : "Criar ação"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* List */}
      {aba === "acoes" && erro && !showNovaAcao && <p className="aef-ops__error" role="alert" style={{ marginBottom: "var(--space-md)" }}>{erro}</p>}
      {aba === "acoes" && !carregando && acoes.length === 0 && !erro && (
        <div className="aef-ops__panel aef-ops__empty">
          <p className="aef-ops__h3">Nenhuma ação ainda</p>
          <p className="aef-ops__hint">Crie a primeira em “Nova Ação”. Cada ação finalizada vira um relatório e entra no histórico de quem participou.</p>
        </div>
      )}
      {aba === "acoes" && acoes.length > 0 && [
        ["Próximas e em andamento", acoes.filter(a => !["concluída", "cancelada"].includes(a.status)).sort((x, y) => x.dataISO.localeCompare(y.dataISO))],
        ["Encerradas", acoes.filter(a => ["concluída", "cancelada"].includes(a.status))],
      ].filter(([, lista]) => lista.length).map(([titulo, lista]) => (
        <section key={titulo} className="aef-ops__grupo">
          <h2 className="aef-ops__grupo-t">{titulo} <span>{lista.length}</span></h2>
          <ul className="aef-ops__panel aef-ops__list">
            {lista.map(a => {
              const d = a.dataISO ? new Date(`${a.dataISO}T12:00`) : null;
              return (
                <li key={a.id}>
                  <button type="button" className="aef-ops__acao" data-tema={OPS_TEMA[a.tipo]} onClick={() => { setSelected(a); setView("detail"); }}>
                    <span className="aef-ops__dia" aria-hidden="true">
                      <strong>{d ? d.getDate() : "?"}</strong>
                      <span>{d ? d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "") : ""}</span>
                    </span>
                    <span className="aef-ops__acao-main">
                      <span className="aef-ops__acao-nome">
                        {OPS_TEMA[a.tipo] === "natal" && <Icon name="star" size={14} strokeWidth={1.75} />}
                        {a.nome}
                      </span>
                      <span className="aef-ops__acao-meta">
                        {[a.tipo !== a.nome && a.tipo, nomesCurtos(a.responsaveis), plural(a.voluntarios, "voluntário", "voluntários"), a.relatorio?.publico != null && `${a.relatorio.publico} atendidos`].filter(Boolean).join(" · ")}
                      </span>
                      <span className="aef-ops__acao-tags">
                        <span className="aef-ops__tag aef-ops__cap" data-tone={OPS_STATUS_TONE[a.status] || "neutral"}>{a.status}</span>
                        {temContagem(a) && <span className="aef-ops__tag aef-ops__tag--contagem">{contagemLabel(diasAte(a.dataISO))}</span>}
                        {!["concluída", "cancelada"].includes(a.status) && a.planoStatus !== "rascunho" && PLANO_STATUS[a.planoStatus] && (
                          <span className="aef-ops__tag" data-tone={PLANO_STATUS[a.planoStatus].tone}>Plano: {PLANO_STATUS[a.planoStatus].label}</span>
                        )}
                        {semRelatorio(a) && <span className="aef-ops__tag" data-tone="amber">Relatório final pendente</span>}
                      </span>
                    </span>
                    <span className="aef-ops__acao-seta" aria-hidden="true"><Icon name="chevronRight" size={16} /></span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
