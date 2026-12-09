import { useEffect, useRef, useState } from "react";
import { formatarTelefone, soDigitos } from "@/lib/format";
import { GENERO_OPCOES } from "@/data/inscricoes";
import { Icon } from "@/components/Icon";
import { useVoluntariosActions } from "@/data/VoluntariosContext";
import { TagsDaFicha } from "@/components/TagsVoluntario";
import { getSaude, removeFoto, saveSaude, SEM_AREA, updateVoluntario, uploadFoto, voluntarioErrorMessage } from "@/data/voluntarios";
import { acaoErrorMessage, historicoVoluntario, listOcorrencias, tipoRegistro, volId } from "@/data/acoes";
import { addApoio, entregaLabel, listApoios, listReconhecimentos, marcoInfo, proximosSelos, removeApoio, selosDe, TIPOS_APOIO, tipoApoioLabel } from "@/data/reconhecimento";

const PRESENCA_LABEL = { presente: ["Foi", "green"], falta: ["Faltou", "red"], justificada: ["Justificou", "amber"] };

// Two absences without justification in 12 months: RH gets a nudge, the decision stays with them.
export const FALTAS_PARA_AVISO = 2;
export const pontosNegativos = person => (person.faltas12m || 0) + (person.negativos12m || 0);
export const sugerePenalidade = person => pontosNegativos(person) >= FALTAS_PARA_AVISO && (person.status || "") !== "penalizado" && !person.penalizado;
export const motivoAviso = person => [
  person.faltas12m ? `${person.faltas12m} ${person.faltas12m === 1 ? "falta" : "faltas"} sem justificar` : "",
  person.negativos12m ? `${person.negativos12m} ${person.negativos12m === 1 ? "ocorrência" : "ocorrências"}` : "",
].filter(Boolean).join(" e ");

export const STATUS_VOLUNTARIO = [
  ["novo", "Novo cadastro", "blue"],
  ["ativo", "Ativo", "green"],
  ["inativo", "Inativo", "neutral"],
  ["penalizado", "Penalizado", "red"],
];
export const statusInfo = status => STATUS_VOLUNTARIO.find(([id]) => id === status) || STATUS_VOLUNTARIO[0];

// Photo when there is one, initials otherwise.
export function VolAvatar({ person, url, size = "sm" }) {
  return (
    <span className={`aef-vol__avatar aef-vol__avatar--${size}`} aria-hidden="true">
      {url ? <img src={url} alt="" /> : person.initials}
    </span>
  );
}

// database rows carry status; the demo sample only has flags
const statusDe = person => person.status || (person.penalizado ? "penalizado" : person.novato ? "novo" : person.verified ? "ativo" : "inativo");

const formatDate = iso => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "");

export function VoluntarioFicha({ person, canEdit, areas, onClose, userId }) {
  const actions = useVoluntariosActions();
  const editable = canEdit && !!actions;
  const fotoUrl = actions?.fotoUrls[person.fotoPath];
  const fileRef = useRef(null);
  const [draft, setDraft] = useState({ area: person.rawArea ?? (person.area === SEM_AREA ? "" : person.area), formacao: person.formation || "", status: statusDe(person), observacoes: person.observacoes || person.motivoPenalidade || "", whatsapp: formatarTelefone(person.whatsapp) });
  const [saude, setSaude] = useState({ loaded: false, text: "", draft: "" });
  const [busy, setBusy] = useState("");
  const [feedback, setFeedback] = useState("");

  useEffect(() => { actions?.requestFotos([person.fotoPath]); }, [actions, person.fotoPath]);

  const [historico, setHistorico] = useState(null);
  const [registros, setRegistros] = useState([]);
  useEffect(() => {
    let alive = true;
    historicoVoluntario(volId(person)).then(rows => { if (alive) setHistorico(rows); }).catch(() => { if (alive) setHistorico([]); });
    // RH sees every note; others only what they wrote
    listOcorrencias(volId(person)).then(rows => { if (alive) setRegistros(rows); }).catch(() => {});
    return () => { alive = false; };
  }, [person]);

  // help outside the actions and what RH already did, both kept by RH
  const [apoios, setApoios] = useState([]);
  const [reconhecimentos, setReconhecimentos] = useState([]);
  const [novoApoio, setNovoApoio] = useState(null);
  const [apoioErro, setApoioErro] = useState("");
  useEffect(() => {
    if (!canEdit) return;
    let alive = true;
    listApoios(volId(person)).then(rows => { if (alive) setApoios(rows); }).catch(() => {});
    listReconhecimentos(volId(person)).then(rows => { if (alive) setReconhecimentos(rows); }).catch(() => {});
    return () => { alive = false; };
  }, [canEdit, person]);
  const contagem = { acoes: person.actions || 0, apoios: apoios.length };
  const selos = selosDe(contagem);
  const proximos = proximosSelos(contagem);
  const hojeISO = new Date().toLocaleDateString("sv-SE");
  const salvarApoio = async () => {
    setApoioErro("");
    try {
      const salvo = await addApoio({ voluntarioId: volId(person), ...novoApoio }, userId);
      setApoios(prev => [salvo, ...prev]);
      setNovoApoio(null);
    } catch (error) {
      setApoioErro(acaoErrorMessage(error));
    }
  };
  const apagarApoio = async id => {
    try {
      await removeApoio(id);
      setApoios(prev => prev.filter(a => a.id !== id));
    } catch (error) {
      setApoioErro(acaoErrorMessage(error));
    }
  };

  useEffect(() => {
    if (!editable) return;
    let alive = true;
    getSaude(person.id)
      .then(text => { if (alive) setSaude({ loaded: true, text, draft: text }); })
      .catch(() => { if (alive) setSaude({ loaded: true, text: "", draft: "" }); });
    return () => { alive = false; };
  }, [editable, person.id]);

  useEffect(() => {
    const onKey = event => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const run = async (label, task, okMessage) => {
    setBusy(label);
    setFeedback("");
    try {
      await task();
      setFeedback(okMessage);
    } catch (error) {
      setFeedback(voluntarioErrorMessage(error));
    }
    setBusy("");
  };

  const save = () => run("salvar", async () => {
    const updated = await updateVoluntario(person.id, {
      area: draft.area.trim() || null,
      formacao: draft.formacao.trim() || null,
      status: draft.status,
      observacoes: draft.observacoes.trim() || null,
      // digits only, like the sign-up page stores it, so the next sign-up finds this record
      whatsapp: soDigitos(draft.whatsapp).replace(/^55(?=\d{10,11}$)/, "") || null,
    });
    actions.replace(updated);
    if (saude.loaded && saude.draft.trim() !== saude.text) {
      const text = await saveSaude(person.id, saude.draft);
      setSaude({ loaded: true, text, draft: text });
    }
  }, "Ficha salva.");

  const pickPhoto = event => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    run("foto", async () => {
      const updated = await uploadFoto(person, file);
      actions.replace(updated);
      actions.requestFotos([updated.fotoPath]);
    }, "Foto atualizada.");
  };

  const dropPhoto = () => run("foto", async () => {
    actions.replace(await removeFoto(person));
  }, "Foto removida.");

  const [, label, tone] = statusInfo(draft.status);
  const penalizado = draft.status === "penalizado";

  return (
    <>
      <div className="aef-vol__scrim" onClick={onClose} />
      <aside className="aef-vol" role="dialog" aria-modal="true" aria-labelledby="vol-ficha-nome">
        <header className="aef-vol__head">
          <div className="aef-vol__photo">
            <VolAvatar person={person} url={fotoUrl} size="lg" />
            {editable && (
              <div className="aef-vol__photo-actions">
                <button type="button" className="aef-rh__btn aef-rh__btn--outline" disabled={!!busy} onClick={() => fileRef.current?.click()}>
                  {busy === "foto" ? "Enviando…" : person.fotoPath ? "Trocar foto" : "Adicionar foto"}
                </button>
                {person.fotoPath && <button type="button" className="aef-rh__btn aef-rh__btn--link" disabled={!!busy} onClick={dropPhoto}>Remover</button>}
                <input ref={fileRef} className="aef-vol__file" type="file" accept="image/*" onChange={pickPhoto} />
              </div>
            )}
          </div>
          <div className="aef-vol__title">
            <h2 id="vol-ficha-nome" className="aef-vol__name">{person.name}</h2>
            <div className="aef-vol__tags">
              <span className="aef-vol__tag" data-tone={tone}>{label}</span>
              <span className="aef-rh__sector" data-tone="neutral">{draft.area || SEM_AREA}</span>
            </div>
          </div>
          <button type="button" className="aef-rh__btn aef-rh__btn--outline" onClick={onClose}>Fechar</button>
        </header>

        <div className="aef-vol__body">
          {penalizado && draft.observacoes && !editable && <p className="aef-vol__alert">{draft.observacoes}</p>}

          {sugerePenalidade(person) && (
            <p className="aef-vol__suggest" role="note">
              <strong>Sugerir penalidade?</strong> {motivoAviso(person)} nos últimos 12 meses. Veja o histórico abaixo e decida se cabe penalidade.
            </p>
          )}

          <TagsDaFicha person={person} canEdit={canEdit} />

          <section className="aef-vol__section">
            <h3 className="aef-vol__h3">Na AEF</h3>
            <dl className="aef-vol__info">
              <div><dt>Última ação</dt><dd>{person.ultimaAcao ? `${person.ultimaAcao}, ${formatDate(person.ultimaAcaoData + "T12:00")}` : "Nenhuma ação registrada"}</dd></div>
              <div><dt>Ações feitas</dt><dd>{person.actions || 0}</dd></div>
              <div><dt>Faltas</dt><dd>{person.faltas ? `${person.faltas}${person.faltas12m !== person.faltas ? `, ${person.faltas12m} no último ano` : ""}` : "Nenhuma"}</dd></div>
            </dl>
          </section>

          <section className="aef-vol__section">
            <h3 className="aef-vol__h3">Selos</h3>
            {selos.length === 0 ? <p className="aef-vol__muted">Nenhum selo ainda. O primeiro vem com a primeira ação ou o primeiro apoio.</p> : (
              <ul className="aef-vol__selos">
                {selos.map(m => <li key={m.id} className="aef-vol__selo" data-kind={m.tipo}>{m.label}</li>)}
              </ul>
            )}
            {proximos.length > 0 && (
              <p className="aef-vol__muted">{proximos.map(p => `${p.faltam === 1 ? "Falta" : "Faltam"} ${p.faltam} para "${p.label}"`).join(" · ")}</p>
            )}
          </section>

          {canEdit && (
            <section className="aef-vol__section">
              <div className="aef-vol__section-head">
                <h3 className="aef-vol__h3">Apoios fora das ações</h3>
                {!novoApoio && (
                  <button type="button" className="aef-rh__btn aef-rh__btn--link" onClick={() => { setApoioErro(""); setNovoApoio({ tipo: "doacao", descricao: "", data: hojeISO }); }}>
                    Registrar apoio
                  </button>
                )}
              </div>
              {novoApoio && (
                <div className="aef-vol__apoio-form">
                  <div className="aef-rh__field">
                    <label className="aef-rh__label" htmlFor="vol-apoio-tipo">Tipo de apoio</label>
                    <select id="vol-apoio-tipo" className="aef-rh__select" value={novoApoio.tipo} onChange={e => setNovoApoio(a => ({ ...a, tipo: e.target.value }))}>
                      {TIPOS_APOIO.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
                    </select>
                  </div>
                  <div className="aef-rh__field">
                    <label className="aef-rh__label" htmlFor="vol-apoio-desc">O que foi feito</label>
                    <input id="vol-apoio-desc" className="aef-rh__input" value={novoApoio.descricao} onChange={e => setNovoApoio(a => ({ ...a, descricao: e.target.value }))} placeholder="Ex.: doou 30 kits de higiene" />
                  </div>
                  <div className="aef-rh__field">
                    <label className="aef-rh__label" htmlFor="vol-apoio-data">Data</label>
                    <input id="vol-apoio-data" className="aef-rh__input" type="date" max={hojeISO} value={novoApoio.data} onChange={e => setNovoApoio(a => ({ ...a, data: e.target.value }))} />
                  </div>
                  <div className="aef-vol__inline-actions">
                    <button type="button" className="aef-rh__btn aef-rh__btn--outline" onClick={() => setNovoApoio(null)}>Cancelar</button>
                    <button type="button" className="aef-rh__btn aef-rh__btn--primary" onClick={salvarApoio}>Salvar apoio</button>
                  </div>
                </div>
              )}
              {apoioErro && <p className="aef-vol__feedback" role="alert">{apoioErro}</p>}
              {apoios.length === 0 ? (
                !novoApoio && <p className="aef-vol__muted">Doação, carona, preparo, arte ou ajuda profissional: quem ajuda sem ir à ação também conta.</p>
              ) : (
                <ul className="aef-vol__hist">
                  {apoios.map(a => (
                    <li key={a.id}>
                      <div className="aef-vol__hist-main">
                        <span className="aef-vol__hist-name">{a.descricao || tipoApoioLabel(a.tipo)}</span>
                        <span className="aef-vol__muted">{tipoApoioLabel(a.tipo)}, {formatDate(a.data + "T12:00")}</span>
                      </div>
                      <button type="button" className="aef-rh__btn aef-rh__btn--link" onClick={() => apagarApoio(a.id)}>Apagar</button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {canEdit && reconhecimentos.length > 0 && (
            <section className="aef-vol__section">
              <h3 className="aef-vol__h3">Reconhecimentos recebidos</h3>
              <ul className="aef-vol__hist">
                {reconhecimentos.map(r => (
                  <li key={r.id}>
                    <div className="aef-vol__hist-main">
                      <span className="aef-vol__hist-name">{marcoInfo(r.marco).label}</span>
                      <span className="aef-vol__muted">{formatDate(r.feitoEm)}{r.observacao ? `, ${r.observacao}` : ""}</span>
                    </div>
                    <span className="aef-vol__tag" data-tone="green">{entregaLabel(r.entrega)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="aef-vol__section">
            <h3 className="aef-vol__h3">Histórico de ações</h3>
            {historico === null ? <p className="aef-vol__muted">Carregando…</p> : historico.length === 0 ? (
              <p className="aef-vol__muted">Ainda não participou de nenhuma ação pelo AEF Hub.</p>
            ) : (
              <ul className="aef-vol__hist">
                {historico.map(h => {
                  const [texto, tom] = h.status === "cancelada" ? ["Não aconteceu", "neutral"] : h.status !== "concluída" ? ["Escalado", "blue"] : PRESENCA_LABEL[h.presenca] || ["Sem registro", "neutral"];
                  return (
                    <li key={h.acaoId}>
                      <div className="aef-vol__hist-main">
                        <span className="aef-vol__hist-name">{h.nome}</span>
                        <span className="aef-vol__muted">{h.data}{h.papel === "organizador" ? ", organizador" : ""}</span>
                      </div>
                      <span className="aef-vol__tag" data-tone={tom}>{texto}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {registros.length > 0 && (
            <section className="aef-vol__section">
              <h3 className="aef-vol__h3">Registros dos organizadores</h3>
              <ul className="aef-vol__hist">
                {registros.map(r => {
                  const [, texto, tom] = tipoRegistro(r.tipo);
                  return (
                    <li key={r.id}>
                      <div className="aef-vol__hist-main">
                        <span className="aef-vol__hist-name">{r.descricao || texto}</span>
                        <span className="aef-vol__muted">{r.acaoNome || "Fora de ação"}, {formatDate(r.criadoEm)}{r.autor ? `, por ${r.autor}` : ""}</span>
                      </div>
                      <span className="aef-vol__tag" data-tone={tom}>{texto}</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section className="aef-vol__section">
            <h3 className="aef-vol__h3">Cadastro</h3>
            <dl className="aef-vol__info">
              {person.idadeCadastro && <div><dt>Idade no cadastro</dt><dd>{person.idadeCadastro} anos</dd></div>}
              {person.cadastradoEm && <div><dt>Cadastrado em</dt><dd>{formatDate(person.cadastradoEm)}</dd></div>}
              {person.nascimento && <div><dt>Nascimento</dt><dd>{formatDate(person.nascimento + "T12:00")}</dd></div>}
              {person.genero && <div><dt>Gênero</dt><dd>{GENERO_OPCOES.find(([id]) => id === person.genero)?.[1] || person.genero}</dd></div>}
              {person.autorizaImagem !== null && person.autorizaImagem !== undefined && <div><dt>Uso de imagem</dt><dd>{person.autorizaImagem ? "Autorizado" : "Não autorizado"}</dd></div>}
              {person.id && <div><dt>WhatsApp</dt><dd>{person.whatsapp ? formatarTelefone(person.whatsapp) : "Não informado"}</dd></div>}
              <div><dt>Contato de emergência</dt><dd>{person.telefone || "Não informado"}</dd></div>
              {person.comoConheceu && <div><dt>Como conheceu</dt><dd>{person.comoConheceu}</dd></div>}
              {person.email && <div><dt>E-mail</dt><dd>{person.email}</dd></div>}
              {person.interesseSite && <div><dt>Quer ajudar em</dt><dd>{person.interesseSite}</dd></div>}
              {person.mensagemSite && <div><dt>Mensagem enviada pelo site</dt><dd>{person.mensagemSite}</dd></div>}
            </dl>
          </section>

          {editable ? (
            <section className="aef-vol__section aef-vol__form">
              <h3 className="aef-vol__h3">Acompanhamento do RH</h3>
              <div className="aef-rh__field">
                <label className="aef-rh__label" htmlFor="vol-status">Status</label>
                <select id="vol-status" className="aef-rh__select" value={draft.status} onChange={e => setDraft(d => ({ ...d, status: e.target.value }))}>
                  {STATUS_VOLUNTARIO.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
                </select>
              </div>
              <div className="aef-rh__field">
                <label className="aef-rh__label" htmlFor="vol-area">Área</label>
                <input id="vol-area" className="aef-rh__input" list="vol-areas" value={draft.area} onChange={e => setDraft(d => ({ ...d, area: e.target.value }))} placeholder="Ex.: Alimentação" />
                <datalist id="vol-areas">{areas.map(area => <option key={area} value={area} />)}</datalist>
              </div>
              <div className="aef-rh__field">
                <label className="aef-rh__label" htmlFor="vol-whatsapp">WhatsApp do voluntário</label>
                <input id="vol-whatsapp" className="aef-rh__input" type="tel" value={draft.whatsapp} onChange={e => setDraft(d => ({ ...d, whatsapp: e.target.value }))} placeholder="(91) 9XXXX-XXXX" />
              </div>
              <div className="aef-rh__field">
                <label className="aef-rh__label" htmlFor="vol-formacao">Profissão ou formação</label>
                <input id="vol-formacao" className="aef-rh__input" value={draft.formacao} onChange={e => setDraft(d => ({ ...d, formacao: e.target.value }))} placeholder="Ex.: Enfermagem" />
              </div>
              <div className="aef-rh__field">
                <label className="aef-rh__label" htmlFor="vol-obs">{penalizado ? "Motivo da penalidade" : "Observações"}</label>
                <textarea id="vol-obs" className="aef-rh__textarea" value={draft.observacoes} onChange={e => setDraft(d => ({ ...d, observacoes: e.target.value }))} placeholder={penalizado ? "O que aconteceu e o que foi combinado" : "Algo que o RH precisa lembrar"} />
              </div>
              <div className="aef-rh__field">
                <label className="aef-rh__label" htmlFor="vol-saude">Saúde (só RH vê)</label>
                <textarea id="vol-saude" className="aef-rh__textarea" disabled={!saude.loaded} value={saude.draft} onChange={e => setSaude(s => ({ ...s, draft: e.target.value }))} placeholder={saude.loaded ? "Doença, deficiência, alergia ou medicamento" : "Carregando…"} />
              </div>
            </section>
          ) : null}

          {feedback && <p className="aef-vol__feedback" role="status">{feedback}</p>}
        </div>

        {editable && (
          <div className="aef-vol__foot">
            <button type="button" className="aef-rh__btn aef-rh__btn--outline" onClick={onClose}>Cancelar</button>
            <button type="button" className="aef-rh__btn aef-rh__btn--primary" disabled={!!busy} onClick={save}>{busy === "salvar" ? "Salvando…" : "Salvar ficha"}</button>
          </div>
        )}
      </aside>
    </>
  );
}

export default VoluntarioFicha;
