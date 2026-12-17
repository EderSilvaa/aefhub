import { useEffect, useMemo, useRef, useState } from "react";
import { TagChips } from "@/components/TagsVoluntario";
import { todasAsTags } from "@/lib/tagsVoluntario";
import { popNormalizado } from "@/modules/POPEditor";
import { baixarDoEstoque, estoquePorNome, numeroDaQtd, useEstoque } from "@/modules/Inventario";
import { createPortal } from "react-dom";
import { Icon } from "@/components/Icon";
import { useVoluntarios, useVoluntariosActions, useVoluntariosFaltando } from "@/data/VoluntariosContext";
import {
  acaoErrorMessage, addOcorrencias, addParticipacao, CRITERIOS_AVALIACAO, feedbackAberto, FEEDBACK_DIAS, finalizarAcao, listAvaliacoes, listFeedbacks,
  mediaDasNotas, removeParticipacao, salvarAvaliacoes, saveFeedback, setCoordena, setPresenca, setPresencaCapacitacao, TIPOS_DA_ACAO, TIPOS_REGISTRO, voluntariosDaAcao, volId,
} from "@/data/acoes";
import { RelatorioFinalDoc } from "@/modules/PlanoAcao";
import { listInscricoes } from "@/data/inscricoes";
import "../operacoes.css";

const semAcento = text => (text || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export const PRESENCAS = [
  ["presente", "Foi", "green"],
  ["falta", "Faltou", "red"],
  ["justificada", "Justificou", "amber"],
];
const presencaInfo = id => PRESENCAS.find(([key]) => key === id);

// Who a participation points to: a volunteer from the base or a member of the organization.
export function useNomeParticipante(equipe) {
  const volunteers = useVoluntarios();
  const avisarFaltando = useVoluntariosFaltando();
  const faltando = useRef(new Set());
  // volunteer photos live in a private folder: their links are asked for when someone is shown
  const actions = useVoluntariosActions();
  const fotoUrls = actions?.fotoUrls;
  const fotosPedir = useRef(new Set());
  const nomeDe = useMemo(() => {
    const vols = new Map(volunteers.map(v => [volId(v), v]));
    const membros = new Map(equipe.map(m => [m.id, m]));
    return part => {
      if (part.membroId) {
        const m = membros.get(part.membroId);
        return { nome: m?.nome || "Membro removido", sub: m?.cargo || "Organização", foto: m?.fotoUrl || null };
      }
      const v = vols.get(part.voluntarioId);
      // someone who signed up after the list was loaded: ask for a fresh list
      if (!v && part.voluntarioId != null) faltando.current.add(part.voluntarioId);
      if (v?.fotoPath && !fotoUrls?.[v.fotoPath]) fotosPedir.current.add(v.fotoPath);
      return { nome: v?.name || "Voluntário removido", sub: v?.area && v.area !== "Sem área" ? v.area : "Voluntário", foto: (v?.fotoPath && fotoUrls?.[v.fotoPath]) || null };
    };
  }, [volunteers, equipe, fotoUrls]);
  useEffect(() => {
    if (!fotosPedir.current.size || !actions) return;
    const paths = [...fotosPedir.current];
    fotosPedir.current.clear();
    actions.requestFotos(paths);
  });
  useEffect(() => {
    if (!faltando.current.size) return;
    const ids = [...faltando.current];
    faltando.current.clear();
    avisarFaltando(ids);
  });
  return nomeDe;
}

function PessoaPicker({ id, label, options, onPick, disabled, placeholder = "Digite pelo menos 2 letras do nome" }) {
  const [query, setQuery] = useState("");
  const q = semAcento(query.trim());
  // by name, or by tag ("carro" finds who has "Tem carro")
  const matches = q.length < 2 ? [] : options.filter(o => semAcento(o.label).includes(q) || (o.tagsBusca || []).some(t => semAcento(t).includes(q))).slice(0, 8);
  return (
    <div className="aef-ops__picker">
      <label className="aef-ops__label" htmlFor={id}>{label}</label>
      <div className="aef-ops__picker-box">
        <span className="aef-ops__picker-icon" aria-hidden="true"><Icon name="search" size={15} /></span>
        <input id={id} className="aef-ops__input" type="search" autoComplete="off" placeholder={placeholder} value={query} disabled={disabled} onChange={e => setQuery(e.target.value)} />
      </div>
      {q.length >= 2 && (
        <ul className="aef-ops__picker-list">
          {matches.length === 0 && <li className="aef-ops__picker-empty">Ninguém encontrado, ou já está na ação.</li>}
          {matches.map(o => (
            <li key={o.key}>
              <button type="button" className="aef-ops__picker-option" onClick={() => { onPick(o); setQuery(""); }}>
                <span className="aef-ops__picker-name">{o.label}</span>
                {o.sub && <span className="aef-ops__picker-sub">{o.sub}</span>}
                {o.person && <TagChips person={o.person} max={2} />}
                <span className="aef-ops__picker-add" aria-hidden="true"><Icon name="plus" size={15} /></span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ─── Equipe tab: organizers and volunteers of one action ─────────────────────
export function AcaoEquipe({ acao, parts, setParts, equipe, editable, chamada = false }) {
  const volunteers = useVoluntarios();
  const nomeDe = useNomeParticipante(equipe);
  const [erro, setErro] = useState("");
  const [busy, setBusy] = useState(false);
  const concluida = acao.status === "concluída" || acao.status === "cancelada";

  const naAcao = new Set(parts.map(p => (p.membroId ? `m${p.membroId}` : `v${p.voluntarioId}`)));
  const opcoesMembros = equipe.filter(m => !naAcao.has(`m${m.id}`)).map(m => ({ key: `m${m.id}`, label: m.nome, sub: m.cargo, membroId: m.id }));
  const opcoesVols = volunteers.filter(v => !naAcao.has(`v${volId(v)}`) && v.status !== "penalizado" && !v.penalizado)
    .map(v => ({ key: `v${volId(v)}`, label: v.name, sub: v.area !== "Sem área" ? v.area : "", voluntarioId: volId(v), person: v, tagsBusca: todasAsTags(v).map(t => t.label || t) }));
  const volDe = part => (part.voluntarioId ? volunteers.find(v => volId(v) === part.voluntarioId) : null);
  // who signed up saying it's their first time: "1ª vez" next to the name
  const [primeiraVez, setPrimeiraVez] = useState(() => new Set());
  useEffect(() => {
    let alive = true;
    listInscricoes(acao.id)
      .then(lista => { if (alive) setPrimeiraVez(new Set(lista.filter(i => i.experiencia === "primeira_vez" && i.voluntarioId).map(i => i.voluntarioId))); })
      .catch(() => {});
    return () => { alive = false; };
  }, [acao.id]);
  // roll call: at the training (any day) or on the day of the action (only on the day)
  const [modoChamada, setModoChamada] = useState(chamada ? "dia" : null);

  const adicionar = async opt => {
    setBusy(true); setErro("");
    try {
      const nova = await addParticipacao(acao.id, { membroId: opt.membroId ?? null, voluntarioId: opt.voluntarioId ?? null });
      setParts(prev => [...prev, nova]);
    } catch (error) { setErro(acaoErrorMessage(error)); }
    setBusy(false);
  };
  const alternarCoordena = async part => {
    setBusy(true); setErro("");
    try {
      const updated = await setCoordena(part.id, !part.coordena);
      setParts(prev => prev.map(p => (p.id === part.id ? updated : p)));
    } catch (error) { setErro(acaoErrorMessage(error)); }
    setBusy(false);
  };
  // roll call: tap who arrived (tap again to undo)
  const campoChamada = modoChamada === "capacitacao" ? "presencaCapacitacao" : "presenca";
  const marcarChegada = async part => {
    setBusy(true); setErro("");
    try {
      const novo = part[campoChamada] === "presente" ? null : "presente";
      const updated = await (modoChamada === "capacitacao" ? setPresencaCapacitacao(part.id, novo) : setPresenca(part.id, novo));
      setParts(prev => prev.map(p => (p.id === part.id ? updated : p)));
    } catch (error) { setErro(acaoErrorMessage(error)); }
    setBusy(false);
  };
  const remover = async part => {
    if (!confirm(`Tirar ${nomeDe(part).nome} da ação?`)) return;
    setBusy(true); setErro("");
    try {
      await removeParticipacao(part.id);
      setParts(prev => prev.filter(p => p.id !== part.id));
    } catch (error) { setErro(acaoErrorMessage(error)); }
    setBusy(false);
  };

  const iniciais = nome => nome.split(/\s+/).filter(w => w.length > 2 || /^[A-Z]/.test(w)).slice(0, 2).map(w => w[0]).join("").toUpperCase() || "?";
  const podeMexer = editable && !concluida;
  const orgs = parts.filter(p => p.papel === "organizador").sort((x, y) => Number(!!y.coordena) - Number(!!x.coordena));
  const vols = parts.filter(p => p.papel === "voluntario");
  const coord = orgs.filter(p => p.coordena).length;
  const fazChamada = !!modoChamada && podeMexer && parts.length > 0;
  const chegaram = parts.filter(p => p[campoChamada] === "presente").length;
  // the training roll call happened once someone was marked there
  const houveCapacitacao = parts.some(p => p.presencaCapacitacao === "presente");
  const faltouCapacitacao = part => houveCapacitacao && modoChamada !== "capacitacao" && part.papel === "voluntario" && part.presencaCapacitacao !== "presente";

  const pessoa = (part, organizador) => {
    const { nome, sub, foto } = nomeDe(part);
    const pres = presencaInfo(part.presenca);
    return (
      <li key={part.id} className="aef-eq__pessoa" data-chegou={fazChamada && part[campoChamada] === "presente" ? "true" : undefined}>
        <span className="aef-eq__avatar" data-coord={part.coordena || undefined} aria-hidden="true">{foto ? <img src={foto} alt="" loading="lazy" /> : iniciais(nome)}</span>
        <span className="aef-eq__txt">
          <strong>{nome}</strong>
          {(sub || (organizador && fazChamada)) && <small>{organizador && fazChamada ? (part.coordena ? "Coordenação" : "Apoio") : sub}</small>}
          {!organizador && (() => {
            const extras = [
              faltouCapacitacao(part) && { id: "x-cap", label: "Faltou na capacitação", tone: "red" },
              primeiraVez.has(part.voluntarioId) && { id: "x-1a", label: "1ª vez", tone: "green" },
            ].filter(Boolean);
            return (volDe(part) || extras.length > 0) && <TagChips person={volDe(part)} max={extras.length + 3} extras={extras} />;
          })()}
        </span>
        <span className="aef-eq__lado">
          {fazChamada ? (
            <button type="button" className="aef-eq__chegou" aria-pressed={part[campoChamada] === "presente"} disabled={busy}
              aria-label={part[campoChamada] === "presente" ? `${nome} chegou. Tocar para desfazer.` : `Marcar que ${nome} chegou`} onClick={() => marcarChegada(part)}>
              <Icon name="check" size={14} strokeWidth={2.5} />{part[campoChamada] === "presente" ? "Chegou" : "Chegou?"}
            </button>
          ) : pres && <span className="aef-ops__tag" data-tone={pres[2]}>{pres[1]}</span>}
          {organizador && !fazChamada && (podeMexer ? (
            <button type="button" className="aef-eq__papel" data-coord={part.coordena || undefined} aria-pressed={!!part.coordena} disabled={busy}
              aria-label={`${nome}: ${part.coordena ? "coordenação" : "apoio"}. Tocar para trocar.`} onClick={() => alternarCoordena(part)}>
              {part.coordena ? "Coordenação" : "Apoio"}
            </button>
          ) : (
            <span className="aef-ops__tag" data-tone={part.coordena ? "red" : "neutral"}>{part.coordena ? "Coordenação" : "Apoio"}</span>
          ))}
          {podeMexer && (
            <button type="button" className="aef-eq__tirar" aria-label={`Tirar ${nome} da ação`} title="Tirar da ação" disabled={busy} onClick={() => remover(part)}>
              <Icon name="trash" size={15} />
            </button>
          )}
        </span>
      </li>
    );
  };

  const grupo = (titulo, lista, organizador, picker, vazio, dica) => (
    <section className="aef-ops__panel aef-eq__grupo">
      <header className="aef-eq__cab">
        <h2>{titulo} <span>{lista.length}</span></h2>
        {dica && <p>{dica}</p>}
      </header>
      {podeMexer && <div className="aef-eq__add">{picker}</div>}
      {lista.length === 0 ? <p className="aef-eq__vazio">{vazio}</p> : <ul className="aef-eq__lista">{lista.map(p => pessoa(p, organizador))}</ul>}
    </section>
  );

  return (
    <div className="aef-eq">
      {erro && <p className="aef-ops__error" role="alert">{erro}</p>}
      {podeMexer && parts.length > 0 && (
        <div className="aef-eq__modo" role="group" aria-label="Chamada">
          <span>Chamada:</span>
          <button type="button" aria-pressed={modoChamada === "capacitacao"} onClick={() => setModoChamada(m => (m === "capacitacao" ? (chamada ? "dia" : null) : "capacitacao"))}>Capacitação</button>
          {chamada && <button type="button" aria-pressed={modoChamada === "dia"} onClick={() => setModoChamada("dia")}>Dia da ação</button>}
        </div>
      )}
      {fazChamada && (
        <section className="aef-ops__panel aef-eq__chamada" aria-live="polite">
          <div className="aef-eq__chamada-num"><strong>{chegaram}</strong><span>de {parts.length}</span></div>
          <div>
            <strong>{modoChamada === "capacitacao" ? "Chamada da capacitação" : "Chamada de hoje"}</strong>
            <p>{modoChamada === "capacitacao"
              ? <>Toque em <b>Chegou?</b> em quem veio à capacitação. Quem não for marcado aparece com <b>Faltou na capacitação</b>. Toque em Capacitação de novo para sair.</>
              : <>Toque em <b>Chegou?</b> quando a pessoa chegar. Ao finalizar a ação, isso já vem marcado: só falta dizer quem faltou ou justificou.</>}</p>
          </div>
        </section>
      )}
      {grupo("Organização", orgs, true,
        <PessoaPicker id="ops-add-membro" label="Adicionar da organização" options={opcoesMembros} onPick={adicionar} disabled={busy} />,
        "Ninguém da organização escalado ainda.",
        orgs.length ? `${coord} na coordenação (decide e finaliza) · ${orgs.length - coord} de apoio.${fazChamada ? "" : " Toque no papel para trocar."}` : "Coordenação (2 a 4 pessoas) decide e finaliza; o apoio ajuda e dá feedback depois.")}
      {grupo("Voluntários", vols, false,
        <PessoaPicker id="ops-add-vol" label="Adicionar voluntário" placeholder="Nome ou tag (ex.: carro)" options={opcoesVols} onPick={adicionar} disabled={busy} />,
        "Nenhum voluntário escalado ainda. Depois do sorteio, adicione aqui quem vai.")}
    </div>
  );
}

// ─── Occurrences and highlights: everything goes to RH's confidential Ocorrências ──
const SOBRE_ACAO = "acao";
export function RegistrosEditor({ voluntarios, value, onChange, idPrefix }) {
  const set = (i, campo, valor) => onChange(value.map((r, j) => {
    if (j !== i) return r;
    const novo = { ...r, [campo]: valor };
    // the action as a whole has its own types (no lateness, no highlight)
    if (campo === "sobre" && valor === SOBRE_ACAO && !TIPOS_DA_ACAO.includes(novo.tipo)) novo.tipo = "problema";
    return novo;
  }));
  return (
    <fieldset className="aef-ops__field aef-ops__fieldset">
      <legend className="aef-ops__label">Ocorrências e destaques</legend>
      <p className="aef-ops__hint" style={{ marginTop: 0 }}>Atraso, comportamento, acidente, algo que deu errado, ou um destaque de quem mandou bem. Vai só para o RH e, quando é sobre alguém, para a ficha da pessoa. O voluntário e o resto da equipe não veem.</p>
      {value.map((r, i) => {
        const tipos = r.sobre === SOBRE_ACAO ? TIPOS_REGISTRO.filter(([id]) => TIPOS_DA_ACAO.includes(id)) : TIPOS_REGISTRO;
        return (
          <div key={i} className="aef-ops__registro">
            <div className="aef-ops__registro-top">
              <select className="aef-ops__select" aria-label={`Ocorrência ${i + 1}: sobre quem`} value={r.sobre} onChange={e => set(i, "sobre", e.target.value)}>
                <option value="">Sobre quem?</option>
                <option value={SOBRE_ACAO}>A ação em geral</option>
                {voluntarios.length > 0 && (
                  <optgroup label="Voluntários">
                    {voluntarios.map(v => <option key={v.id} value={v.id}>{v.nome}</option>)}
                  </optgroup>
                )}
              </select>
              <select className="aef-ops__select aef-ops__select--short" aria-label={`Ocorrência ${i + 1}: tipo`} value={r.tipo} onChange={e => set(i, "tipo", e.target.value)}>
                {tipos.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
              <button type="button" className="aef-ops__icon-btn" aria-label={`Tirar ocorrência ${i + 1}`} onClick={() => onChange(value.filter((_, j) => j !== i))}>
                <Icon name="trash" size={15} />
              </button>
            </div>
            <input id={`${idPrefix}-desc-${i}`} className="aef-ops__input" aria-label={`Ocorrência ${i + 1}: o que aconteceu`} placeholder="O que aconteceu, em uma frase" value={r.descricao} onChange={e => set(i, "descricao", e.target.value)} />
          </div>
        );
      })}
      <button type="button" className="aef-ops__btn aef-ops__btn--quiet aef-ops__btn--start" onClick={() => onChange([...value, { sobre: "", tipo: "atraso", descricao: "" }])}>
        <span aria-hidden="true"><Icon name="plus" size={15} /></span>{value.length ? "Adicionar outra" : "Adicionar ocorrência ou destaque"}
      </button>
    </fieldset>
  );
}

// rows the person started but left without saying who or what: better to ask than to drop them
const problemaNosRegistros = lista => {
  const i = lista.findIndex(r => (r.descricao?.trim() || r.sobre) && !(r.sobre && (r.descricao?.trim() || !["outro", "problema"].includes(r.tipo))));
  if (i === -1) return "";
  return lista[i].sobre ? `Conte o que aconteceu na ocorrência ${i + 1}.` : `Diga sobre quem é a ocorrência ${i + 1}, ou tire a linha.`;
};
const registrosValidos = (lista, acaoId) => lista.filter(r => r.sobre)
  .map(r => ({ voluntarioId: r.sobre === SOBRE_ACAO ? null : r.sobre, tipo: r.tipo, descricao: r.descricao, acaoId }));

// Support organizers (and coordination too) tell how it went, up to 7 days after the action.
// Rate each volunteer of the action on the criteria (1 to 5; tap again to clear) plus a note.
const NOTA_LEGENDA = ["", "Precisa melhorar muito", "Abaixo do esperado", "Dentro do esperado", "Acima do esperado", "Excelente"];
function AvaliacaoVoluntarios({ voluntarios, value, onChange, idPrefix }) {
  const [aberto, setAberto] = useState(null);
  if (!voluntarios.length) return null;
  const mudar = (volId, campo, v) => onChange(prev => ({ ...prev, [volId]: { notas: {}, observacao: "", ...prev[volId], ...(campo === "observacao" ? { observacao: v } : { notas: { ...(prev[volId]?.notas || {}), [campo]: v } }) } }));
  return (
    <section className="aef-ops__aval" aria-labelledby={`${idPrefix}-aval`}>
      <div>
        <h3 id={`${idPrefix}-aval`} className="aef-ops__h3">Avaliação dos voluntários</h3>
        <p className="aef-ops__hint">De 1 a 5 em cada critério. Deixe em branco o que você não observou. Só o RH e você veem.</p>
      </div>
      <ul className="aef-ops__aval-list">
        {voluntarios.map(v => {
          const atual = value[v.id];
          const media = mediaDasNotas(atual?.notas);
          const open = aberto === v.id;
          return (
            <li key={v.id} className="aef-ops__aval-item" data-open={open ? "true" : undefined}>
              <button type="button" className="aef-ops__aval-head" aria-expanded={open} onClick={() => setAberto(open ? null : v.id)}>
                <span className="aef-ops__aval-name">{v.nome}</span>
                <span className="aef-ops__aval-sum" data-done={media !== null ? "true" : undefined}>
                  {media !== null ? `Média ${media.toFixed(1).replace(".", ",")}` : "Avaliar"}
                </span>
              </button>
              {open && (
                <div className="aef-ops__aval-body">
                  {CRITERIOS_AVALIACAO.map(([key, label]) => (
                    <div key={key} className="aef-ops__aval-row" role="group" aria-label={`${label} de ${v.nome}`}>
                      <span className="aef-ops__aval-crit">{label}</span>
                      <span className="aef-ops__notas">
                        {[1, 2, 3, 4, 5].map(n => (
                          <button key={n} type="button" className="aef-ops__nota" aria-pressed={atual?.notas?.[key] === n} title={NOTA_LEGENDA[n]}
                            aria-label={`${n}: ${NOTA_LEGENDA[n]}`}
                            onClick={() => mudar(v.id, key, atual?.notas?.[key] === n ? null : n)}>{n}</button>
                        ))}
                      </span>
                    </div>
                  ))}
                  <label className="aef-ops__field">
                    <span className="aef-ops__label">Observação</span>
                    <textarea className="aef-ops__textarea" rows={2} placeholder="Algo que vale o RH saber sobre essa pessoa nesta ação"
                      value={atual?.observacao || ""} onChange={e => mudar(v.id, "observacao", e.target.value)} />
                  </label>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="aef-ops__hint">1 precisa melhorar muito · 3 dentro do esperado · 5 excelente</p>
    </section>
  );
}

export function FeedbackDialog({ acao, user, atual, onClose, onSaved }) {
  const [texto, setTexto] = useState(atual?.texto || "");
  const [registros, setRegistros] = useState([]);
  const [voluntarios, setVoluntarios] = useState([]);
  const [avaliacoes, setAvaliacoes] = useState({});
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let alive = true;
    voluntariosDaAcao(acao.id).then(rows => { if (alive) setVoluntarios(rows); }).catch(() => {});
    listAvaliacoes({ acaoId: acao.id, autorId: user?.id })
      .then(rows => { if (alive) setAvaliacoes(Object.fromEntries(rows.map(a => [a.voluntarioId, { notas: a.notas, observacao: a.observacao }]))); })
      .catch(() => {});
    return () => { alive = false; };
  }, [acao.id, user?.id]);

  const salvar = async () => {
    if (!texto.trim()) { setErro("Conte em poucas palavras como foi para você."); return; }
    const problema = problemaNosRegistros(registros);
    if (problema) { setErro(problema); return; }
    const avaliadas = Object.entries(avaliacoes).map(([voluntarioId, a]) => ({ voluntarioId, ...a }));
    const soObservacao = avaliadas.find(a => mediaDasNotas(a.notas) === null && a.observacao?.trim());
    if (soObservacao) { setErro(`Dê nota em pelo menos um critério para ${voluntarios.find(v => String(v.id) === soObservacao.voluntarioId)?.nome || "o voluntário"}, ou apague a observação.`); return; }
    setBusy(true); setErro("");
    try {
      const fb = await saveFeedback(acao.id, texto, user?.id);
      await addOcorrencias(registrosValidos(registros, acao.id), user?.id);
      await salvarAvaliacoes(acao.id, avaliadas.filter(a => mediaDasNotas(a.notas) !== null), user?.id);
      onSaved(fb);
    } catch (error) {
      setErro(acaoErrorMessage(error));
      setBusy(false);
    }
  };

  return createPortal(
    <div className="aef-ops">
      <div className="aef-ops__scrim aef-ops__scrim--top" onClick={busy ? undefined : onClose}>
        <div className="aef-ops__dialog aef-ops__dialog--wide" role="dialog" aria-modal="true" aria-labelledby="ops-fb-title" onClick={e => e.stopPropagation()}>
          <div className="aef-ops__dialog-head">
            <div>
              <h2 id="ops-fb-title" className="aef-ops__dialog-title">Feedback e avaliação: {acao.nome}</h2>
              <p className="aef-ops__hint">Aberto até {FEEDBACK_DIAS} dias depois da ação. A coordenação e o RH leem.</p>
            </div>
            <button type="button" className="aef-ops__btn aef-ops__btn--outline" onClick={onClose} disabled={busy}>Fechar</button>
          </div>
          <div className="aef-ops__dialog-body aef-ops__form">
            <div className="aef-ops__field">
              <label className="aef-ops__label" htmlFor="ops-fb-texto">Como foi para você</label>
              <textarea id="ops-fb-texto" className="aef-ops__textarea" placeholder="O que funcionou, o que travou, o que dá para melhorar na próxima" value={texto} onChange={e => setTexto(e.target.value)} />
            </div>
            <AvaliacaoVoluntarios voluntarios={voluntarios} value={avaliacoes} onChange={setAvaliacoes} idPrefix="ops-fb" />
            <RegistrosEditor voluntarios={voluntarios} value={registros} onChange={setRegistros} idPrefix="ops-fb" />
            {erro && <p className="aef-ops__error" role="alert">{erro}</p>}
          </div>
          <div className="aef-ops__dialog-foot">
            <button type="button" className="aef-ops__btn aef-ops__btn--primary aef-ops__btn--grow" disabled={busy} onClick={salvar}>
              {busy ? "Enviando…" : atual ? "Atualizar feedback" : "Enviar feedback"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

// ─── Finish: attendance, then the report ─────────────────────────────────────
export function FinalizarAcao({ acao, parts, equipe, user, onClose, onDone }) {
  const nomeDe = useNomeParticipante(equipe);
  // a roll call was taken during the action: it is the attendance, whoever wasn't marked didn't come, go straight to the report
  const houveChamada = parts.some(p => p.presenca);
  const [passo, setPasso] = useState(houveChamada ? 2 : 1);
  const [presencas, setPresencas] = useState(() => Object.fromEntries(parts.map(p => [p.id, p.presenca || (houveChamada ? "falta" : "")])));
  const [rel, setRel] = useState(() => ({
    publico: "",
    servido: (popNormalizado(acao.pop)?.cardapio || []).map(c => ({ item: c.item, qtd: c.qtd && c.qtd !== "—" ? c.qtd : "" })),
    resumo: "",
    ocorrencias: "",
  }));
  const [registros, setRegistros] = useState([]);
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");
  // what leaves the Inventário: prefilled from the menu items linked to it in the POP
  const invItens = useEstoque();
  const estoque = invItens ? estoquePorNome(invItens) : [];
  const [baixas, setBaixas] = useState(() => (popNormalizado(acao.pop)?.cardapio || []).filter(c => c.estoque).map(c => ({ nome: c.estoque, qtd: numeroDaQtd(c.qtd) })));
  const setBaixa = (i, campo, valor) => setBaixas(l => l.map((b, j) => (j === i ? { ...b, [campo]: valor } : b)));
  const totalDe = nome => estoque.find(g => g.nome === nome);

  const voluntariosAcao = parts.filter(p => p.voluntarioId).map(p => ({ id: p.voluntarioId, nome: nomeDe(p).nome }));
  const faltam = parts.filter(p => !presencas[p.id]).length;
  const resto = houveChamada ? "falta" : "presente";
  const ordenadas = [...parts].sort((a, b) => (a.papel === b.papel ? 0 : a.papel === "organizador" ? -1 : 1));
  const setServido = (i, campo, valor) => setRel(r => ({ ...r, servido: r.servido.map((s, j) => (j === i ? { ...s, [campo]: valor } : s)) }));

  const finalizar = async () => {
    const problema = problemaNosRegistros(registros);
    if (problema) { setErro(problema); return; }
    setBusy(true); setErro("");
    try {
      const updated = await finalizarAcao(
        acao.id,
        parts.map(p => ({ id: p.id, presenca: presencas[p.id] })),
        { ...rel, servido: rel.servido.filter(s => s.item.trim()) },
        user?.id,
      );
      let aviso = "";
      try { await addOcorrencias(registrosValidos(registros, acao.id), user?.id); }
      catch { aviso = "A ação foi finalizada, mas as ocorrências não foram salvas. Peça para o RH registrar."; }
      const saidas = baixas.filter(b => b.nome && Number(b.qtd) > 0);
      if (saidas.length) {
        try {
          const faltou = await baixarDoEstoque(saidas, { detalhe: `${acao.nome} ${acao.data || ""}`.trim(), por: user?.name || "Operações", data: new Date().toISOString().slice(0, 10) });
          if (faltou.length) aviso = [aviso, `Baixa feita no Inventário, mas não tinha tudo: faltou ${faltou.map(f => `${f.qtd} de ${f.nome}`).join(", ")}.`].filter(Boolean).join(" ");
        } catch {
          aviso = [aviso, "A ação foi finalizada, mas a baixa no Inventário não foi feita. Dê a saída pelo Inventário."].filter(Boolean).join(" ");
        }
      }
      onDone(updated, aviso);
    } catch (error) {
      setErro(acaoErrorMessage(error));
      setBusy(false);
    }
  };

  return (
    <div className="aef-ops__scrim" onClick={busy ? undefined : onClose}>
      <div className="aef-ops__dialog aef-ops__dialog--wide" role="dialog" aria-modal="true" aria-labelledby="ops-fin-title" onClick={e => e.stopPropagation()}>
        <div className="aef-ops__dialog-head">
          <div>
            <h2 id="ops-fin-title" className="aef-ops__dialog-title">Finalizar {acao.nome}</h2>
            <p className="aef-ops__hint">{houveChamada ? (passo === 1 ? "Ajustar a frequência" : "Relatório da ação") : `Passo ${passo} de 2: ${passo === 1 ? "quem foi" : "como foi a ação"}`}</p>
          </div>
          <button type="button" className="aef-ops__btn aef-ops__btn--outline" onClick={onClose} disabled={busy}>Fechar</button>
        </div>

        <div className="aef-ops__dialog-body aef-ops__form">
          {passo === 1 && (parts.length === 0 ? (
            <p className="aef-ops__note aef-ops__note--amber">Ninguém foi escalado nesta ação. Se alguém foi, adicione na aba Equipe antes de finalizar, senão a ação não vai aparecer no histórico dessas pessoas.</p>
          ) : (
            <>
              <div className="aef-ops__fin-bar">
                <span className="aef-ops__hint" style={{ marginTop: 0 }}>{faltam ? `Falta marcar ${faltam} de ${parts.length}` : `Todos os ${parts.length} marcados`}</span>
                {faltam > 0 && (
                  <button type="button" className="aef-ops__btn aef-ops__btn--quiet" onClick={() => setPresencas(prev => Object.fromEntries(parts.map(p => [p.id, prev[p.id] || resto])))}>
                    {houveChamada ? "Marcar o resto como “faltou”" : "Marcar o resto como “foi”"}
                  </button>
                )}
              </div>
              {houveChamada && <p className="aef-ops__hint" style={{ marginTop: 0 }}>Quem chegou já veio marcado pela chamada de hoje.</p>}
              <ul className="aef-ops__presencas">
                {ordenadas.map(part => {
                  const { nome, sub } = nomeDe(part);
                  return (
                    <li key={part.id} className="aef-ops__presenca">
                      <div className="aef-ops__person-main">
                        <div className="aef-ops__person-name">{nome}</div>
                        <div className="aef-ops__hint" style={{ marginTop: 0 }}>{part.papel === "organizador" ? "Organizador" : sub}</div>
                      </div>
                      <div className="aef-ops__seg" role="radiogroup" aria-label={`Presença de ${nome}`}>
                        {PRESENCAS.map(([id, label, tone]) => (
                          <button key={id} type="button" role="radio" aria-checked={presencas[part.id] === id} data-tone={tone} className="aef-ops__seg-btn"
                            onClick={() => setPresencas(prev => ({ ...prev, [part.id]: id }))}>
                            {label}
                          </button>
                        ))}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          ))}

          {passo === 2 && (
            <>
              {houveChamada && (() => {
                const conta = id => parts.filter(p => presencas[p.id] === id).length;
                const [foi, faltou, just] = ["presente", "falta", "justificada"].map(conta);
                return (
                  <div className="aef-fin__freq">
                    <Icon name="check" size={16} strokeWidth={2.5} />
                    <span><strong>Frequência da chamada:</strong> {foi} {foi === 1 ? "foi" : "foram"} · {faltou} {faltou === 1 ? "faltou" : "faltaram"}{just ? ` · ${just} justificou` : ""}</span>
                    <button type="button" className="aef-ops__link-btn" onClick={() => setPasso(1)}>Ajustar</button>
                  </div>
                );
              })()}
              <div className="aef-ops__field">
                <label className="aef-ops__label" htmlFor="ops-fin-publico">Pessoas atendidas</label>
                <input id="ops-fin-publico" className="aef-ops__input aef-ops__input--short" type="number" min="0" inputMode="numeric" placeholder="Ex: 180" value={rel.publico} onChange={e => setRel(r => ({ ...r, publico: e.target.value }))} />
              </div>
              <fieldset className="aef-ops__field aef-ops__fieldset">
                <legend className="aef-ops__label">O que foi servido ou entregue</legend>
                {rel.servido.map((s, i) => (
                  <div key={i} className="aef-ops__servido-row">
                    <input className="aef-ops__input" aria-label="Item" placeholder="Item" value={s.item} onChange={e => setServido(i, "item", e.target.value)} />
                    <input className="aef-ops__input aef-ops__input--short" aria-label="Quantidade" placeholder="Qtd." value={s.qtd} onChange={e => setServido(i, "qtd", e.target.value)} />
                    <button type="button" className="aef-ops__icon-btn" aria-label={`Tirar ${s.item || "item"}`} onClick={() => setRel(r => ({ ...r, servido: r.servido.filter((_, j) => j !== i) }))}>
                      <Icon name="trash" size={15} />
                    </button>
                  </div>
                ))}
                <button type="button" className="aef-ops__btn aef-ops__btn--quiet aef-ops__btn--start" onClick={() => setRel(r => ({ ...r, servido: [...r.servido, { item: "", qtd: "" }] }))}>
                  <span aria-hidden="true"><Icon name="plus" size={15} /></span>Adicionar item
                </button>
              </fieldset>
              {(estoque.length > 0 || baixas.length > 0) && (
                <fieldset className="aef-ops__field aef-ops__fieldset aef-fin__estoque">
                  <legend className="aef-ops__label">Saiu do Inventário</legend>
                  <p className="aef-ops__hint" style={{ marginTop: 0 }}>Ao finalizar, isso sai do estoque (o que vence primeiro sai primeiro) e fica no histórico do item.</p>
                  {baixas.map((b, i) => {
                    const g = totalDe(b.nome);
                    const passou = g && Number(b.qtd) > g.total;
                    return (
                      <div key={i} className="aef-fin__baixa">
                        <div className="aef-ops__servido-row">
                          <select className="aef-ops__select" aria-label="Item do Inventário" value={b.nome} onChange={e => setBaixa(i, "nome", e.target.value)}>
                            <option value="">Escolha o item</option>
                            {b.nome && !g && <option value={b.nome}>{b.nome} (acabou)</option>}
                            {estoque.map(x => <option key={x.nome} value={x.nome}>{x.nome}</option>)}
                          </select>
                          <input className="aef-ops__input aef-ops__input--short" type="number" min="0" step="any" inputMode="decimal" aria-label={`Quantidade de ${b.nome || "item"}`} placeholder="Qtd." value={b.qtd} onChange={e => setBaixa(i, "qtd", e.target.value)} />
                          <button type="button" className="aef-ops__icon-btn" aria-label={`Não dar baixa em ${b.nome || "item"}`} onClick={() => setBaixas(l => l.filter((_, j) => j !== i))}>
                            <Icon name="trash" size={15} />
                          </button>
                        </div>
                        {g && <small className="aef-fin__tem" data-passou={passou || undefined}>{passou ? `Só tem ${g.total} ${g.unidade} no Inventário` : `Tem ${g.total} ${g.unidade}`}</small>}
                        {b.nome && !g && invItens && <small className="aef-fin__tem" data-passou>Não tem mais no Inventário</small>}
                      </div>
                    );
                  })}
                  {estoque.length > 0 && (
                    <button type="button" className="aef-ops__btn aef-ops__btn--quiet aef-ops__btn--start" onClick={() => setBaixas(l => [...l, { nome: "", qtd: "" }])}>
                      <span aria-hidden="true"><Icon name="plus" size={15} /></span>Item do Inventário
                    </button>
                  )}
                </fieldset>
              )}
              <div className="aef-ops__field">
                <label className="aef-ops__label" htmlFor="ops-fin-resumo">Como foi a ação</label>
                <textarea id="ops-fin-resumo" className="aef-ops__textarea" placeholder="O que aconteceu, o que deu certo, o que dá para melhorar na próxima" value={rel.resumo} onChange={e => setRel(r => ({ ...r, resumo: e.target.value }))} />
              </div>
              <RegistrosEditor voluntarios={voluntariosAcao} value={registros} onChange={setRegistros} idPrefix="ops-fin" />
              <p className="aef-ops__note">Depois de finalizada, a ação fica travada e entra no histórico de cada pessoa. Só o Super Admin consegue reabrir.</p>
            </>
          )}
          {erro && <p className="aef-ops__error" role="alert">{erro}</p>}
        </div>

        <div className="aef-ops__dialog-foot">
          {passo === 1 ? (
            <button type="button" className="aef-ops__btn aef-ops__btn--primary aef-ops__btn--grow" disabled={faltam > 0} onClick={() => setPasso(2)}>
              {houveChamada ? "Voltar ao relatório" : "Próximo: relatório"}
            </button>
          ) : (
            <>
              {!houveChamada && <button type="button" className="aef-ops__btn aef-ops__btn--outline" disabled={busy} onClick={() => setPasso(1)}>Voltar</button>}
              <button type="button" className="aef-ops__btn aef-ops__btn--primary aef-ops__btn--grow" disabled={busy} onClick={finalizar}>
                {busy ? "Finalizando…" : "Finalizar ação"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Final report of a finished action ───────────────────────────────────────
export function AcaoRelatorio({ acao, parts, equipe, user }) {
  const nomeDe = useNomeParticipante(equipe);
  const rel = acao.relatorio;
  const [feedbacks, setFeedbacks] = useState(null);
  const [dando, setDando] = useState(false);
  useEffect(() => {
    let alive = true;
    listFeedbacks(acao.id).then(rows => { if (alive) setFeedbacks(rows); }).catch(() => { if (alive) setFeedbacks([]); });
    return () => { alive = false; };
  }, [acao.id]);
  const meu = feedbacks?.find(f => f.membroId === user?.id);
  const organizou = parts.some(p => p.membroId && p.membroId === user?.id);
  if (!rel) {
    return (
      <div className="aef-ops__panel aef-ops__empty">
        <p className="aef-ops__hint">Esta ação foi concluída antes do relatório final existir no AEF Hub.</p>
      </div>
    );
  }
  const vols = parts.filter(p => p.papel === "voluntario");
  const presentes = parts.filter(p => p.presenca === "presente");
  const ausentes = parts.filter(p => p.presenca !== "presente");
  const quando = new Date(rel.finalizadaEm);

  return (
    <div className="aef-ops__panel aef-ops__panel--pad aef-ops__stack aef-ops__relatorio">
      <ul className="aef-ops__figures aef-ops__figures--4">
        <li className="aef-ops__figure"><span className="aef-ops__figure-label">Pessoas atendidas</span><span className="aef-ops__figure-value">{rel.publico ?? "Não informado"}</span></li>
        <li className="aef-ops__figure"><span className="aef-ops__figure-label">Voluntários que foram</span><span className="aef-ops__figure-value">{vols.filter(p => p.presenca === "presente").length} de {vols.length}</span></li>
        <li className="aef-ops__figure"><span className="aef-ops__figure-label">Organizadores</span><span className="aef-ops__figure-value">{parts.filter(p => p.papel === "organizador").length}</span></li>
        <li className="aef-ops__figure" data-tone={parts.some(p => p.presenca === "falta") ? "red" : undefined}><span className="aef-ops__figure-label">Faltas</span><span className="aef-ops__figure-value">{parts.filter(p => p.presenca === "falta").length}</span></li>
      </ul>

      {parts.some(p => p.presencaCapacitacao === "presente") && (
        <p className="aef-ops__hint" style={{ marginTop: 0 }}><strong>Capacitação:</strong> {vols.filter(p => p.presencaCapacitacao === "presente").length} de {vols.length} voluntários foram.</p>
      )}

      {rel.resumo && <section><h3 className="aef-ops__h3">Como foi</h3><p className="aef-ops__prose">{rel.resumo}</p></section>}

      {rel.servido.length > 0 && (
        <section>
          <h3 className="aef-ops__h3">Servido ou entregue</h3>
          <ul className="aef-ops__servido">
            {rel.servido.map((s, i) => <li key={i}><span>{s.item}</span><span className="aef-ops__servido-qtd">{s.qtd}</span></li>)}
          </ul>
        </section>
      )}

      {rel.ocorrencias && ["rh", "super_admin"].includes(user?.profileId) && <section><h3 className="aef-ops__h3">Ocorrências (registro antigo, só o RH vê)</h3><p className="aef-ops__prose aef-ops__note aef-ops__note--amber">{rel.ocorrencias}</p></section>}

      <section>
        <h3 className="aef-ops__h3">Quem foi <span className="aef-ops__count">{presentes.length}</span></h3>
        {presentes.length === 0 ? <p className="aef-ops__hint">Ninguém registrado.</p> : (
          <ul className="aef-ops__names">
            {presentes.map(p => <li key={p.id}>{nomeDe(p).nome}{p.papel === "organizador" && <span className="aef-ops__hint" style={{ marginTop: 0 }}> organizador</span>}</li>)}
          </ul>
        )}
      </section>

      {ausentes.length > 0 && (
        <section>
          <h3 className="aef-ops__h3">Não foram <span className="aef-ops__count">{ausentes.length}</span></h3>
          <ul className="aef-ops__names">
            {ausentes.map(p => {
              const pres = presencaInfo(p.presenca);
              return <li key={p.id}>{nomeDe(p).nome} <span className="aef-ops__tag" data-tone={pres?.[2]}>{pres?.[1]}</span></li>;
            })}
          </ul>
        </section>
      )}

      <section>
        <div className="aef-ops__fin-bar">
          <h3 className="aef-ops__h3">Feedback da equipe <span className="aef-ops__count">{feedbacks?.length ?? ""}</span></h3>
          {organizou && feedbackAberto(acao) && (
            <button type="button" className="aef-ops__btn aef-ops__btn--outline" onClick={() => setDando(true)}>{meu ? "Editar meu feedback" : "Dar meu feedback"}</button>
          )}
        </div>
        {feedbacks === null ? <p className="aef-ops__hint">Carregando…</p> : feedbacks.length === 0 ? (
          <p className="aef-ops__hint">{feedbackAberto(acao) ? `Ninguém deu feedback ainda. Fica aberto até ${FEEDBACK_DIAS} dias depois da ação.` : "Nenhum feedback registrado."}</p>
        ) : (
          <ul className="aef-ops__feedbacks">
            {feedbacks.map(f => (
              <li key={f.id}>
                <p className="aef-ops__prose">{f.texto}</p>
                <span className="aef-ops__hint" style={{ marginTop: 0 }}>{f.autor || "Organizador"}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {dando && (
        <FeedbackDialog acao={acao} user={user} atual={meu} onClose={() => setDando(false)}
          onSaved={fb => { setFeedbacks(prev => [fb, ...(prev || []).filter(f => f.id !== fb.id)]); setDando(false); }} />
      )}

      <RelatorioFinalDoc acao={acao} user={user}
        presentes={presentes.map(p => nomeDe(p).nome)} ausentes={ausentes.map(p => nomeDe(p).nome)}
        podeEntregar={organizou || user?.profileId === "super_admin" || (user?.allowedModules || []).includes("operacoes")} />

      <p className="aef-ops__hint">
        Finalizada{rel.finalizadaPor ? ` por ${rel.finalizadaPor}` : ""} em {quando.toLocaleDateString("pt-BR")} às {quando.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}.
      </p>
    </div>
  );
}
