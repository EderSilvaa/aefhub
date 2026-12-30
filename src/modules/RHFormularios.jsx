import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { EditorPerguntas } from "@/modules/EditorPerguntas";
import { RHSectionTitle } from "@/modules/RH";
import {
  abrirFecharFormulario, apagarFormulario, formatarMedia, GUARDAR_MESES, linkDaAvaliacao, listFormularios, listRespostas,
  MODELOS, resumoDasRespostas, salvarFormulario, TIPOS_FORMULARIO, TIPOS_PERGUNTA_AVALIACAO, tipoFormularioLabel,
} from "@/data/formularios";
import "../operacoes.css";
import "../rh.css";

const mesAtual = () => new Date().toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
const tituloSugerido = (tipo, acao, setor) =>
  tipo === "autoavaliacao" ? `Autoavaliação${acao ? `: ${acao.nome}` : ""}`
  : tipo === "setor" ? `Avaliação do setor${setor ? ` ${setor}` : ""} · ${mesAtual()}`
  : "";

const quandoBR = iso => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });

// Create or edit an evaluation page. Kind and target first, then title, intro and questions.
function NovaAvaliacao({ inicial, acoes, setores, onSaved, onClose }) {
  const editando = !!inicial;
  const [tipo, setTipo] = useState(inicial?.tipo || "autoavaliacao");
  const [acaoId, setAcaoId] = useState(inicial?.acaoId || "");
  const [setor, setSetor] = useState(inicial?.setor || "");
  const [titulo, setTitulo] = useState(inicial?.titulo || tituloSugerido("autoavaliacao"));
  const [tituloMexido, setTituloMexido] = useState(editando);
  const [descricao, setDescricao] = useState(inicial?.descricao ?? "");
  const [perguntas, setPerguntas] = useState(inicial?.perguntas || MODELOS.autoavaliacao);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const fecharRef = useRef(null);

  useEffect(() => {
    fecharRef.current?.focus();
    const onKey = e => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // until RH types a title, it follows the kind, action and sector
  useEffect(() => {
    if (!tituloMexido) setTitulo(tituloSugerido(tipo, acoes.find(a => a.id === acaoId), setor));
  }, [tipo, acaoId, setor, tituloMexido, acoes]);

  const trocarTipo = novo => {
    setTipo(novo);
    setPerguntas(MODELOS[novo]);
    setErro("");
  };

  const salvar = async () => {
    setErro("");
    if (tipo === "autoavaliacao" && !acaoId) return setErro("Escolha a ação.");
    if (tipo === "setor" && !setor) return setErro("Escolha o setor.");
    if (titulo.trim().length < 3) return setErro("Dê um título para a avaliação.");
    if (!perguntas.length) return setErro("Coloque pelo menos uma pergunta.");
    setSalvando(true);
    try {
      onSaved(await salvarFormulario({ tipo, titulo, descricao, acaoId: tipo === "autoavaliacao" ? acaoId : null, setor: tipo === "setor" ? setor : null, perguntas }, inicial?.id));
    } catch {
      setErro("Não foi possível salvar. Confira sua internet e tente de novo.");
      setSalvando(false);
    }
  };

  return (
    <div className="aef-ops__scrim" onClick={onClose}>
      <div className="aef-ops__dialog aef-ops__dialog--wide" role="dialog" aria-modal="true" aria-labelledby="av-nova-title" onClick={e => e.stopPropagation()}>
        <div className="aef-ops__dialog-head">
          <h2 id="av-nova-title" className="aef-ops__dialog-title">{editando ? "Editar avaliação" : "Nova avaliação"}</h2>
          <button ref={fecharRef} type="button" className="aef-ops__icon-btn" aria-label="Fechar" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>
        <div className="aef-ops__dialog-body aef-ops__stack">
          {!editando && (
            <div className="aef-ops__field">
              <span className="aef-ops__label" id="av-tipo">Tipo</span>
              <div className="aef-ops__choices" role="radiogroup" aria-labelledby="av-tipo">
                {TIPOS_FORMULARIO.map(([id, label, dica]) => (
                  <button key={id} type="button" role="radio" aria-checked={tipo === id} className="aef-ops__choice" onClick={() => trocarTipo(id)}>
                    <span className="aef-ops__radio" aria-hidden="true" />
                    <span><strong>{label}</strong><br /><span className="aef-ops__hint" style={{ margin: 0 }}>{dica}</span></span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {tipo === "autoavaliacao" && (
            <div className="aef-ops__field">
              <label className="aef-ops__label" htmlFor="av-acao">Ação</label>
              <select id="av-acao" className="aef-ops__input" value={acaoId} onChange={e => setAcaoId(e.target.value)}>
                <option value="">Escolha a ação</option>
                {acoes.map(a => <option key={a.id} value={a.id}>{a.nome} · {a.data}</option>)}
              </select>
            </div>
          )}
          {tipo === "setor" && (
            <div className="aef-ops__field">
              <label className="aef-ops__label" htmlFor="av-setor">Setor avaliado</label>
              <select id="av-setor" className="aef-ops__input" value={setor} onChange={e => setSetor(e.target.value)}>
                <option value="">Escolha o setor</option>
                {setores.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
              <span className="aef-ops__hint">O resultado entra no relatório desse setor.</span>
            </div>
          )}
          <div className="aef-ops__field">
            <label className="aef-ops__label" htmlFor="av-titulo">Título</label>
            <input id="av-titulo" className="aef-ops__input" maxLength={120} value={titulo} onChange={e => { setTituloMexido(true); setTitulo(e.target.value); }} />
          </div>
          <div className="aef-ops__field">
            <label className="aef-ops__label" htmlFor="av-desc">Texto de abertura (opcional)</label>
            <textarea id="av-desc" className="aef-ops__textarea" rows={3} maxLength={600} value={descricao} onChange={e => setDescricao(e.target.value)}
              placeholder="Ex.: Leva 2 minutos. Suas respostas ajudam a melhorar as próximas ações." />
          </div>
          <EditorPerguntas key={tipo} perguntas={perguntas} onChange={setPerguntas} tipos={TIPOS_PERGUNTA_AVALIACAO} titulo="Perguntas"
            dica={tipo === "livre" ? "Comece pela primeira pergunta." : "Já vem com as perguntas do modelo. Pode tirar, mudar a ordem ou acrescentar."} />
          {erro && <p className="aef-ops__error" role="alert">{erro}</p>}
        </div>
        <div className="aef-ops__dialog-foot">
          <button type="button" className="aef-ops__btn aef-ops__btn--outline" onClick={onClose}>Cancelar</button>
          <button type="button" className="aef-ops__btn aef-ops__btn--primary" disabled={salvando} onClick={salvar}>{salvando ? "Salvando…" : editando ? "Salvar" : "Criar e pegar o link"}</button>
        </div>
      </div>
    </div>
  );
}

// The results of one page: averages, choice counts and the written answers.
function Resultados({ form, respostas, onVoltar }) {
  const resumo = resumoDasRespostas(form.perguntas, respostas);
  const notas = resumo.filter(q => q.tipo === "nota" && q.media != null);
  const mediaGeral = notas.length ? notas.reduce((s, q) => s + q.media, 0) / notas.length : null;
  const outras = resumo.filter(q => q.tipo === "simnao" || q.tipo === "uma" || q.tipo === "varias");
  const textos = resumo.filter(q => q.textos && q.textos.length);
  return (
    <div>
      <button type="button" className="aef-rh__btn aef-rh__btn--link" onClick={onVoltar} style={{ marginBottom: "var(--space-sm)" }}>← Todas as avaliações</button>
      <RHSectionTitle title={form.titulo} description={`${tipoFormularioLabel(form.tipo)} · ${respostas.length} ${respostas.length === 1 ? "resposta" : "respostas"}${mediaGeral != null ? ` · média geral ${formatarMedia(mediaGeral)}` : ""}`} />
      {!respostas.length && <section className="aef-rh__panel aef-rh__panel--pad"><p className="aef-rh__hint">Ninguém respondeu ainda. Copie o link e mande no grupo.</p></section>}
      {respostas.length > 0 && (
        <div className="aef-rh__grid aef-rh__grid--half" style={{ marginBottom: "var(--space-md)" }}>
          {notas.length > 0 && (
            <section className="aef-rh__panel aef-rh__panel--pad">
              <h2 className="aef-rh__h2">Notas</h2>
              <p className="aef-rh__hint" style={{ marginBottom: "var(--space-md)" }}>Média de cada pergunta, de 1 a 5.</p>
              <ul className="aef-rh__bars">
                {notas.map(q => (
                  <li key={q.id} className="aef-rh__bar-row" data-tone={q.media < 3 ? "red" : undefined}>
                    <span className="aef-rh__bar-label">{q.texto}</span>
                    <span className="aef-rh__bar-value">{formatarMedia(q.media)}</span>
                    <span className="aef-rh__track" role="presentation"><span style={{ width: `${(q.media / 5) * 100}%` }} /></span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {outras.length > 0 && (
            <section className="aef-rh__panel aef-rh__panel--pad">
              <h2 className="aef-rh__h2" style={{ marginBottom: "var(--space-md)" }}>Escolhas</h2>
              {outras.map(q => (
                <div key={q.id} style={{ marginBottom: "var(--space-md)" }}>
                  <p className="aef-rh__hint" style={{ marginBottom: "var(--space-2xs)", color: "var(--color-ink)" }}>{q.texto}</p>
                  <ul className="aef-rh__bars">
                    {q.contagem.map(c => (
                      <li key={c.texto} className="aef-rh__bar-row">
                        <span className="aef-rh__bar-label">{c.texto}</span>
                        <span className="aef-rh__bar-value">{c.n}</span>
                        <span className="aef-rh__track" role="presentation"><span style={{ width: `${q.total ? (c.n / q.total) * 100 : 0}%` }} /></span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          )}
        </div>
      )}
      {textos.map(q => (
        <section key={q.id} style={{ marginBottom: "var(--space-md)" }}>
          <h2 className="aef-rh__h2" style={{ marginBottom: "var(--space-sm)" }}>{q.texto}</h2>
          <ul className="aef-rh__panel aef-rh__records">
            {respostas.filter(r => r.respostas[q.id]).map(r => (
              <li key={r.id} className="aef-rh__record">
                <div className="aef-rh__meta"><span>{r.nome || "Sem nome"}</span><span>{quandoBR(r.enviadoEm)}</span></div>
                <p className="aef-rh__record-text">{r.respostas[q.id]}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

// RH > Avaliações: the pages RH sends by link (volunteer self-evaluation, sector evaluation, blank).
export function RHFormularios({ acoes, equipe }) {
  const [forms, setForms] = useState(null);
  const [respostas, setRespostas] = useState([]);
  const [erro, setErro] = useState("");
  const [editor, setEditor] = useState(null); // null closed, {} new, form editing
  const [aberto, setAberto] = useState(null); // form id with results open
  const [copiado, setCopiado] = useState(null);
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    let alive = true;
    listFormularios()
      .then(async lista => {
        const resp = await listRespostas(lista.map(f => f.id));
        if (alive) { setForms(lista); setRespostas(resp); }
      })
      .catch(() => { if (alive) { setForms([]); setErro("Não foi possível carregar as avaliações. Se acabou de atualizar o sistema, confira se o SQL 018 já rodou no Supabase."); } });
    return () => { alive = false; };
  }, []);

  const setores = useMemo(() => [...new Set(equipe.map(m => m.area).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [equipe]);
  const acoesOrdenadas = useMemo(() => [...acoes].sort((a, b) => b.dataISO.localeCompare(a.dataISO)), [acoes]);
  const nomeAcao = id => acoes.find(a => a.id === id)?.nome || "";

  // returns false when the browser blocks the clipboard: then the link is shown to copy by hand
  const copiar = async form => {
    try {
      await navigator.clipboard.writeText(linkDaAvaliacao(form.id));
      setCopiado(form.id);
      setTimeout(() => setCopiado(c => (c === form.id ? null : c)), 2500);
      return true;
    } catch {
      setAviso(`Copie o link e mande no grupo: ${linkDaAvaliacao(form.id)}`);
      return false;
    }
  };

  const salvo = form => {
    const novo = !forms.some(f => f.id === form.id);
    setForms(prev => (novo ? [form, ...prev] : prev.map(f => (f.id === form.id ? form : f))));
    setEditor(null);
    if (novo) copiar(form).then(ok => { if (ok) setAviso(`"${form.titulo}" criada. O link já foi copiado: é só colar no grupo.`); });
  };

  const alternar = async form => {
    try {
      const atualizado = await abrirFecharFormulario(form.id, !form.aberta);
      setForms(prev => prev.map(f => (f.id === form.id ? atualizado : f)));
    } catch { setAviso("Não foi possível mudar agora. Tente de novo."); }
  };

  const apagar = async form => {
    const n = respostas.filter(r => r.formId === form.id).length;
    if (!window.confirm(`Apagar "${form.titulo}"${n ? ` e as ${n} respostas` : ""}? Não dá para desfazer.`)) return;
    try {
      await apagarFormulario(form.id);
      setForms(prev => prev.filter(f => f.id !== form.id));
      setRespostas(prev => prev.filter(r => r.formId !== form.id));
    } catch { setAviso("Não foi possível apagar agora. Tente de novo."); }
  };

  const [menu, setMenu] = useState(null); // form id with the "more" menu open
  useEffect(() => {
    if (menu === null) return undefined;
    const fechar = e => { if (!e.target.closest?.(".aef-av__mais")) setMenu(null); };
    document.addEventListener("pointerdown", fechar);
    return () => document.removeEventListener("pointerdown", fechar);
  }, [menu]);

  // só depois de todos os hooks: sair antes deles deixa a tela em branco
  const formAberto = forms?.find(f => f.id === aberto);
  if (formAberto) return <Resultados form={formAberto} respostas={respostas.filter(r => r.formId === formAberto.id)} onVoltar={() => setAberto(null)} />;

  const recebendo = (forms || []).filter(f => f.aberta);
  const encerradas = (forms || []).filter(f => !f.aberta);

  const cartao = f => {
    const n = respostas.filter(r => r.formId === f.id).length;
    const sobre = f.acaoId ? (nomeAcao(f.acaoId) || "Ação apagada") : f.setor || "";
    return (
      <li key={f.id} className="aef-rh__panel aef-av__card" data-aberta={f.aberta ? "sim" : "nao"}>
        <div className="aef-av__top">
          <div className="min-w-0">
            <div className="aef-av__titulo">{f.titulo}</div>
            <div className="aef-av__meta">{tipoFormularioLabel(f.tipo)}{sobre ? ` · ${sobre}` : ""} · {quandoBR(f.criadoEm)}</div>
          </div>
          <div className="aef-av__mais">
            <button type="button" className="aef-av__mais-btn" aria-label={`Mais opções de ${f.titulo}`} aria-expanded={menu === f.id} onClick={() => setMenu(m => (m === f.id ? null : f.id))}>⋯</button>
            {menu === f.id && (
              <div className="aef-av__menu" role="menu">
                <button type="button" role="menuitem" onClick={() => { setMenu(null); setEditor(f); }}>Editar perguntas</button>
                <button type="button" role="menuitem" onClick={() => { setMenu(null); alternar(f); }}>{f.aberta ? "Encerrar respostas" : "Reabrir respostas"}</button>
                <button type="button" role="menuitem" className="aef-av__menu-perigo" onClick={() => { setMenu(null); apagar(f); }}>Apagar</button>
              </div>
            )}
          </div>
        </div>
        <div className="aef-av__acoes">
          <button type="button" className="aef-av__respostas" onClick={() => setAberto(f.id)} disabled={!n}>
            <strong>{n}</strong> {n === 1 ? "resposta" : "respostas"}{n > 0 && <Icon name="chevronRight" size={14} />}
          </button>
          {f.aberta && (
            <button type="button" className="aef-rh__btn aef-rh__btn--outline aef-av__copiar" onClick={() => copiar(f)}>
              <Icon name={copiado === f.id ? "check" : "link"} size={14} /> {copiado === f.id ? "Link copiado" : "Copiar link"}
            </button>
          )}
        </div>
      </li>
    );
  };

  return (
    <div className="aef-av">
      <RHSectionTitle
        title="Avaliações"
        description={`Formulários que você manda por link no grupo, sem login. As respostas ficam guardadas por ${GUARDAR_MESES} meses.`}
        action={<button type="button" className="aef-rh__btn aef-rh__btn--primary" onClick={() => setEditor({})}><Icon name="plus" size={15} /> Nova</button>}
      />
      {aviso && <p className="aef-rh__notice" role="status" style={{ overflowWrap: "anywhere" }}>{aviso}</p>}
      {erro && <p className="aef-rh__hint" role="alert" style={{ color: "var(--color-accent-strong)" }}>{erro}</p>}
      {forms === null && <p className="aef-rh__hint" role="status">Carregando…</p>}
      {forms?.length === 0 && !erro && (
        <section className="aef-rh__panel aef-av__vazio">
          <h2 className="aef-rh__h2">Nenhuma avaliação ainda</h2>
          <ul>
            <li><strong>Autoavaliação de ação:</strong> cada voluntário conta como foi a ação para ele.</li>
            <li><strong>Avaliação de setor:</strong> a equipe avalia como um setor está funcionando.</li>
          </ul>
          <p className="aef-rh__hint">As perguntas já vêm prontas do modelo. Você cria, copia o link e manda no grupo.</p>
          <button type="button" className="aef-rh__btn aef-rh__btn--primary" onClick={() => setEditor({})}><Icon name="plus" size={15} /> Criar a primeira</button>
        </section>
      )}
      {recebendo.length > 0 && (
        <section className="aef-av__grupo">
          <h2 className="aef-fb__h2">Recebendo respostas <span>{recebendo.length}</span></h2>
          <ul className="aef-av__lista">{recebendo.map(cartao)}</ul>
        </section>
      )}
      {encerradas.length > 0 && (
        <section className="aef-av__grupo">
          <h2 className="aef-fb__h2">Encerradas <span>{encerradas.length}</span></h2>
          <ul className="aef-av__lista">{encerradas.map(cartao)}</ul>
        </section>
      )}
      {editor && (
        <NovaAvaliacao inicial={editor.id ? editor : null} acoes={acoesOrdenadas} setores={setores} onSaved={salvo} onClose={() => setEditor(null)} />
      )}
    </div>
  );
}

export default RHFormularios;
