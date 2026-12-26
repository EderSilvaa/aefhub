import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { acaoErrorMessage, getAcao, updateAcao } from "@/data/acoes";
import { juridicoErrorMessage, linkDocumento, listDocumentos } from "@/data/juridico";
import {
  arquivarPlano, avaliarPlano, enviarArquivoPlano, enviarPlano, faltando, faltandoNoPlano, PLANO_COM_ARQUIVO, gerarRelatorioFinal, PARECERES, PERGUNTAS_PLANO, PERGUNTAS_RELATORIO,
  listPareceres, PLANO_STATUS, respostaTexto, salvarPlano,
} from "@/data/planos";
import { GastosEditor, somaGastos } from "@/components/GastosEditor";
import "../operacoes.css";

const quando = iso => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "");
const diasAte = dataISO => {
  if (!dataISO) return null;
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  return Math.round((new Date(dataISO + "T00:00:00") - hoje) / 86400000);
};

// The questions of a template (plan or final report), editable or read-only.
export function FormularioPerguntas({ perguntas, respostas, onChange, disabled, prefixo }) {
  const set = (id, v) => onChange({ ...respostas, [id]: v });
  if (disabled) {
    return (
      <dl className="aef-plano__lido">
        {perguntas.map(q => (
          <div key={q.id}><dt>{q.texto}</dt><dd>{respostaTexto(q, respostas?.[q.id])}</dd></div>
        ))}
      </dl>
    );
  }
  return (
    <div className="aef-ops__form">
      {perguntas.map(q => {
        const id = `${prefixo}-${q.id}`;
        const rotulo = <>{q.texto}{q.obrigatoria ? " *" : ""}</>;
        if (q.tipo === "gastos") {
          return <GastosEditor key={q.id} idPrefix={id} value={respostas?.[q.id] || []}
            onChange={lista => onChange({ ...respostas, [q.id]: lista, ...(lista.length ? { despesas: somaGastos(lista) } : {}) })} />;
        }
        if (q.tipo === "varias") {
          const atual = respostas?.[q.id] || [];
          return (
            <fieldset key={q.id} className="aef-ops__field aef-plano__fieldset">
              <legend className="aef-ops__label">{rotulo}</legend>
              <div className="aef-plano__opcoes">
                {q.opcoes.map(o => (
                  <label key={o} className="aef-ops__checkline">
                    <input type="checkbox" checked={atual.includes(o)} onChange={e => set(q.id, e.target.checked ? [...atual, o] : atual.filter(x => x !== o))} />
                    {o}
                  </label>
                ))}
              </div>
            </fieldset>
          );
        }
        return (
          <div key={q.id} className="aef-ops__field">
            <label className="aef-ops__label" htmlFor={id}>{rotulo}</label>
            {q.tipo === "longo" ? (
              <textarea id={id} className="aef-ops__textarea" rows={3} maxLength={2000} value={respostas?.[q.id] || ""} placeholder={q.dica || ""} onChange={e => set(q.id, e.target.value)} />
            ) : (
              <input id={id} className="aef-ops__input" maxLength={300}
                type={q.tipo === "numero" || q.tipo === "dinheiro" ? "number" : "text"}
                inputMode={q.tipo === "numero" ? "numeric" : q.tipo === "dinheiro" ? "decimal" : undefined}
                min={q.tipo === "numero" || q.tipo === "dinheiro" ? 0 : undefined} step={q.tipo === "dinheiro" ? "0.01" : undefined}
                value={respostas?.[q.id] ?? ""} placeholder={q.dica || ""}
                onChange={e => set(q.id, q.tipo === "numero" || q.tipo === "dinheiro" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value)} />
            )}
          </div>
        );
      })}
    </div>
  );
}

// Financeiro's review: approve, approve with changes, or recommend not doing it (art. 59).
export function ParecerPlano({ acao, user, daPresidencia, onClose, onDone }) {
  const [status, setStatus] = useState("aprovado");
  const [parecer, setParecer] = useState("");
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");
  const confirmar = async () => {
    setBusy(true); setErro("");
    let atualizada;
    try {
      atualizada = await avaliarPlano(acao, status, parecer, user, updateAcao, getAcao);
    } catch (e) {
      setErro(acaoErrorMessage(e));
      setBusy(false);
      return;
    }
    let aviso = "";
    try { await arquivarPlano(atualizada, user, daPresidencia); } catch (e) { aviso = `Parecer salvo, mas o documento não foi para Documentos: ${juridicoErrorMessage(e)}`; }
    setBusy(false);
    onDone(atualizada, aviso);
  };
  return (
    <div className="aef-ops aef-ops__scrim" onClick={onClose}>
      <div className="aef-ops__dialog aef-ops__dialog--wide" role="dialog" aria-modal="true" aria-labelledby="parecer-title" onClick={e => e.stopPropagation()}>
        <div className="aef-ops__dialog-head">
          <div style={{ minWidth: 0 }}>
            <h2 id="parecer-title" className="aef-ops__dialog-title">Plano de Ação: {acao.nome}</h2>
            <div className="aef-ops__meta" style={{ marginTop: "var(--space-2xs)" }}>
              <span>{acao.data}</span>{acao.responsavel && <span>{acao.responsavel}</span>}<span>enviado em {quando(acao.planoEnviadoEm)}</span>
            </div>
          </div>
          <button type="button" className="aef-ops__btn aef-ops__btn--outline" onClick={onClose}>Fechar</button>
        </div>
        <div className="aef-ops__dialog-body aef-ops__stack">
          <FormularioPerguntas perguntas={PERGUNTAS_PLANO} respostas={acao.plano || {}} disabled />
          <fieldset className="aef-ops__field aef-plano__fieldset">
            <legend className="aef-ops__label">{daPresidencia ? "Parecer da Presidência" : "Parecer do Financeiro"}</legend>
            <div className="aef-ops__choices" role="radiogroup">
              {PARECERES.map(([id, texto]) => (
                <button key={id} type="button" role="radio" aria-checked={status === id} className="aef-ops__choice" onClick={() => setStatus(id)}>
                  <span className="aef-ops__radio" aria-hidden="true" />{texto}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="aef-ops__field">
            <label className="aef-ops__label" htmlFor="parecer-texto">{status === "aprovado" ? "Observação (opcional)" : status === "aprovado_ajustes" ? "Quais ajustes? *" : "Por quê? *"}</label>
            <textarea id="parecer-texto" className="aef-ops__textarea" rows={3} value={parecer} onChange={e => setParecer(e.target.value)} />
            {status === "nao_recomendado" && <p className="aef-ops__hint">A decisão final é da Coordenação Geral.</p>}
          </div>
          {erro && <p className="aef-ops__error" role="alert">{erro}</p>}
        </div>
        <div className="aef-ops__dialog-foot">
          <button type="button" className="aef-ops__btn aef-ops__btn--outline aef-ops__btn--grow" disabled={busy} onClick={onClose}>Cancelar</button>
          <button type="button" className="aef-ops__btn aef-ops__btn--primary aef-ops__btn--grow2" disabled={busy} onClick={confirmar}>{busy ? "Salvando…" : "Confirmar parecer"}</button>
        </div>
      </div>
    </div>
  );
}

// "Plano de Ação" tab inside an action.
export function AcaoPlano({ acao, onChange, user, editable, relatoriosPendentes = [] }) {
  const [respostas, setRespostas] = useState(acao.plano || {});
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [avaliando, setAvaliando] = useState(false);
  const [enviandoArq, setEnviandoArq] = useState(false);
  const [quemAvalia, setQuemAvalia] = useState(null); // { daPresidencia, posso }
  useEffect(() => {
    let alive = true;
    listPareceres([acao], user).then(r => { if (alive) setQuemAvalia(r[acao.id] || null); }).catch(() => {});
    return () => { alive = false; };
  }, [acao, user]);
  const daPresidencia = !!quemAvalia?.daPresidencia;
  const paraQuem = daPresidencia ? "à Presidência" : "ao Financeiro";
  const status = acao.planoStatus || "rascunho";
  const info = PLANO_STATUS[status] || PLANO_STATUS.rascunho;
  const concluida = acao.status === "concluída" || acao.status === "cancelada";
  const podeEditar = editable && !concluida && status === "rascunho";
  const mudou = JSON.stringify(respostas) !== JSON.stringify(acao.plano || {});
  const dias = diasAte(acao.dataISO);

  const rodar = async (tarefa, ok) => {
    setBusy(true); setErro(""); setAviso("");
    try { onChange(await tarefa()); if (ok) setAviso(ok); } catch (e) { setErro(acaoErrorMessage(e)); }
    setBusy(false);
  };
  // the ready plan as a file: saved at once (with the draft) so it is not lost if the page closes
  const anexarArquivo = async file => {
    if (!file) return;
    setEnviandoArq(true); setErro(""); setAviso("");
    try {
      const arquivo = await enviarArquivoPlano(acao, file, user);
      const novas = { ...respostas, arquivo };
      setRespostas(novas);
      onChange(await salvarPlano(acao, novas, updateAcao));
      setAviso(`Arquivo do plano anexado. Agora preencha o orçamento e de onde vem o recurso, e envie ${paraQuem}.`);
    } catch (e) { setErro(juridicoErrorMessage(e)); }
    setEnviandoArq(false);
  };
  const tirarArquivo = () => {
    if (!confirm("Tirar o arquivo do plano? Ele continua guardado em Documentos.")) return;
    const { arquivo, ...resto } = respostas;
    setRespostas(resto);
    rodar(() => salvarPlano(acao, resto, updateAcao), "Arquivo tirado do plano.");
  };
  const abrirArquivo = async arq => {
    try {
      const url = await linkDocumento(arq);
      if (url) window.open(url, "_blank", "noopener");
    } catch (e) { setErro(juridicoErrorMessage(e)); }
  };
  const planoVisto = podeEditar ? respostas : (acao.plano || {});
  const arq = planoVisto.arquivo;
  const enviar = () => {
    const falta = faltandoNoPlano(respostas);
    if (falta.length) { setErro(`Responda: ${falta[0].texto}`); return; }
    rodar(() => enviarPlano(acao, respostas, updateAcao), `Plano enviado ${paraQuem}.`);
  };

  return (
    <div className="aef-ops__panel aef-ops__panel--pad aef-ops__stack">
      <div className="aef-ops__status-row">
        <div>
          <h2 className="aef-ops__h2">Plano de Ação <span className="aef-ops__tag" data-tone={info.tone}>{info.label}</span></h2>
          <p className="aef-ops__hint">
            {status === "rascunho" && `Responda as perguntas e envie ${paraQuem}, que tem até 5 dias para dar o parecer.`}
            {status === "enviado" && `Enviado em ${quando(acao.planoEnviadoEm)}. Sem resposta em 5 dias, vai direto para a Coordenação Geral.`}
            {daPresidencia && ["rascunho", "enviado"].includes(status) && " Como alguém do Financeiro é responsável por esta ação, quem dá o parecer é o presidente ou o vice."}
            {["aprovado", "aprovado_ajustes", "nao_recomendado"].includes(status) && `Parecer ${acao.planoAvaliadoPor ? `de ${acao.planoAvaliadoPor} ` : ""}em ${quando(acao.planoAvaliadoEm)}. O documento está em Documentos > Planos & Relatórios de ação.`}
          </p>
        </div>
        <div className="aef-ops__row-btns">
          {status === "enviado" && acao.status !== "cancelada" && quemAvalia?.posso && (
            <button type="button" className="aef-ops__btn aef-ops__btn--primary" onClick={() => setAvaliando(true)}>Dar parecer</button>
          )}
          {editable && !concluida && ["enviado", "aprovado_ajustes", "nao_recomendado"].includes(status) && (
            <button type="button" className="aef-ops__btn aef-ops__btn--outline" disabled={busy}
              onClick={() => { if (status === "enviado" || confirm("Editar o plano? Ele volta para rascunho e precisa ser enviado de novo.")) rodar(() => salvarPlano(acao, acao.plano || {}, updateAcao)); }}>
              {status === "enviado" ? "Voltar para rascunho" : "Editar e reenviar"}
            </button>
          )}
        </div>
      </div>

      {acao.planoParecer && status !== "rascunho" && status !== "enviado" && (
        <p className="aef-ops__note" data-tone={info.tone}><strong>{status === "aprovado_ajustes" ? "Ajustes pedidos:" : status === "nao_recomendado" ? "Motivo:" : "Observação:"}</strong> {acao.planoParecer}</p>
      )}
      {podeEditar && dias !== null && dias < 15 && dias >= 0 && (
        <p className="aef-ops__note aef-ops__note--amber">Faltam {dias} dias para a ação. O Regimento pede o plano com 15 dias de antecedência; em urgência, a Coordenação Geral pode autorizar.</p>
      )}
      {podeEditar && relatoriosPendentes.length > 0 && (
        <p className="aef-ops__note aef-ops__note--amber">
          Lembrete: {relatoriosPendentes.map(a => a.nome).join(", ")} ainda {relatoriosPendentes.length === 1 ? "está" : "estão"} sem Relatório Final. Dá para enviar este plano, mas entregue o relatório pendente assim que puder.
        </p>
      )}
      {podeEditar && (
        <p className="aef-ops__hint">Antes da aprovação, não faça compras, contratações nem campanhas para a ação.</p>
      )}

      {(podeEditar || arq) && (
        <section className="aef-plano__arquivo" aria-label="Plano em arquivo">
          {arq ? (
            <div className="aef-plano__arq-linha">
              <span className="aef-plano__arq-icone" aria-hidden="true"><Icon name="file" size={18} /></span>
              <span className="aef-plano__arq-nome"><strong>Plano em arquivo</strong><small>{arq.nome}</small></span>
              <button type="button" className="aef-ops__btn aef-ops__btn--outline" onClick={() => abrirArquivo(arq)}>Abrir</button>
              {podeEditar && <button type="button" className="aef-ops__link-btn" disabled={busy || enviandoArq} onClick={tirarArquivo}>Tirar</button>}
            </div>
          ) : (
            <label className="aef-plano__arq-enviar" data-busy={enviandoArq || undefined}>
              <input type="file" className="aef-ops__file" disabled={enviandoArq}
                accept=".pdf,.doc,.docx,.odt,.jpg,.jpeg,.png,application/pdf,image/*,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={e => { anexarArquivo(e.target.files?.[0]); e.target.value = ""; }} />
              <Icon name="upload" size={18} />
              <span><strong>{enviandoArq ? "Enviando o arquivo…" : "Já tem o plano pronto? Envie o arquivo"}</strong>
                <small>PDF, Word ou foto, até 20 MB. Com o arquivo, só o orçamento e de onde vem o recurso são obrigatórios.</small></span>
            </label>
          )}
        </section>
      )}

      <FormularioPerguntas perguntas={PERGUNTAS_PLANO.map(q => (arq && !PLANO_COM_ARQUIVO.includes(q.id) ? { ...q, obrigatoria: false } : q))}
        respostas={planoVisto} onChange={setRespostas} disabled={!podeEditar} prefixo={`plano-${acao.id}`} />

      {erro && <p className="aef-ops__error" role="alert">{erro}</p>}
      {aviso && <p className="aef-ops__hint" role="status">{aviso}</p>}

      {podeEditar && (
        <div className="aef-ops__row-btns">
          <button type="button" className="aef-ops__btn aef-ops__btn--outline" disabled={busy || !mudou} onClick={() => rodar(() => salvarPlano(acao, respostas, updateAcao), "Rascunho salvo.")}>Salvar rascunho</button>
          <button type="button" className="aef-ops__btn aef-ops__btn--primary" disabled={busy} onClick={enviar}>{busy ? "Enviando…" : `Enviar ${paraQuem}`}</button>
        </div>
      )}

      {avaliando && (
        <ParecerPlano acao={acao} user={user} daPresidencia={daPresidencia} onClose={() => setAvaliando(false)}
          onDone={(atualizada, problema) => { setAvaliando(false); onChange(atualizada); setAviso(problema || "Parecer registrado e plano arquivado em Documentos."); }} />
      )}
    </div>
  );
}

// Final report document (art. 62), at the end of the report tab.
export function RelatorioFinalDoc({ acao, presentes, ausentes, user, podeEntregar }) {
  const [doc, setDoc] = useState(undefined);
  const [respostas, setRespostas] = useState({});
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");
  useEffect(() => {
    let alive = true;
    listDocumentos()
      .then(rows => { if (alive) setDoc(rows.find(d => d.acaoId === acao.id && d.origem === "relatorio_final" && d.vigente) || null); })
      .catch(() => { if (alive) setDoc(null); });
    return () => { alive = false; };
  }, [acao.id]);

  const prazo = acao.dataISO ? new Date(new Date(acao.dataISO + "T12:00").getTime() + 15 * 86400000).toLocaleDateString("pt-BR") : "";
  const abrir = async () => {
    try { const url = await linkDocumento(doc); if (url) window.open(url, "_blank", "noopener,noreferrer"); } catch (e) { setErro(juridicoErrorMessage(e)); }
  };
  const gerar = async () => {
    const falta = faltando(PERGUNTAS_RELATORIO, respostas);
    if (falta.length) { setErro(`Responda: ${falta[0].texto}`); return; }
    setBusy(true); setErro("");
    try { setDoc(await gerarRelatorioFinal(acao, { presentes, ausentes, respostas, user })); } catch (e) { setErro(juridicoErrorMessage(e)); }
    setBusy(false);
  };

  if (doc === undefined) return <p className="aef-ops__hint">Carregando o Relatório Final…</p>;
  return (
    <section className="aef-plano__relatorio">
      <h3 className="aef-ops__h3">Relatório Final</h3>
      {doc ? (
        <div className="aef-ops__status-row">
          <p className="aef-ops__ok">Entregue em {doc.data}{doc.responsavel ? ` por ${doc.responsavel}` : ""}. Está em Documentos.</p>
          <button type="button" className="aef-ops__btn aef-ops__btn--outline" onClick={abrir}>Abrir documento</button>
        </div>
      ) : podeEntregar ? (
        <>
          <p className="aef-ops__hint">Data, equipe presente, pessoas atendidas e ocorrências já entram sozinhos. Responda só o resto. Prazo: {prazo} (15 dias após a ação).</p>
          <FormularioPerguntas perguntas={PERGUNTAS_RELATORIO} respostas={respostas} onChange={setRespostas} prefixo={`rel-${acao.id}`} />
          <div className="aef-ops__row-btns">
            <button type="button" className="aef-ops__btn aef-ops__btn--primary" disabled={busy} onClick={gerar}>{busy ? "Gerando…" : "Gerar Relatório Final"}</button>
          </div>
        </>
      ) : (
        <p className="aef-ops__hint">Ainda não entregue. Quem organizou a ação entrega até {prazo}.</p>
      )}
      {erro && <p className="aef-ops__error" role="alert">{erro}</p>}
    </section>
  );
}
