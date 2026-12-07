import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/Icon";
import { listEquipe } from "@/data/acoes";
import { formatarMedia, intervaloDe, PERIODOS, relatorioDoSetor, veTodosOsSetores } from "@/data/formularios";
import "../relatorio.css";

const br = iso => iso.split("-").reverse().join("/");
const PRESENCA = { presente: "presente", falta: "faltou", justificada: "justificou" };

// The sector report: who is in the sector, how the team did in the actions of the period,
// pending feedbacks and the sector evaluations RH sent. Prints (or saves as PDF) as one clean sheet.
export function RelatorioSetor({ user, onClose }) {
  const todos = veTodosOsSetores(user);
  const minhaArea = user?.area || user?.department || "";
  const [setores, setSetores] = useState(minhaArea ? [minhaArea] : []);
  const [area, setArea] = useState(minhaArea);
  const [periodo, setPeriodo] = useState("mes");
  const [rel, setRel] = useState(null);
  const [erro, setErro] = useState("");
  const fecharRef = useRef(null);

  useEffect(() => {
    fecharRef.current?.focus();
    const onKey = e => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    document.body.classList.add("aef-rel-aberto");
    return () => { window.removeEventListener("keydown", onKey); document.body.classList.remove("aef-rel-aberto"); };
  }, [onClose]);

  useEffect(() => {
    if (!todos) return;
    listEquipe().then(eq => {
      const lista = [...new Set([...eq.map(m => m.area), minhaArea].filter(Boolean))].sort((a, b) => a.localeCompare(b));
      setSetores(lista);
      setArea(a => a || lista[0] || "");
    }).catch(() => {});
  }, [todos, minhaArea]);

  useEffect(() => {
    if (!area) return;
    let alive = true;
    setRel(null);
    setErro("");
    relatorioDoSetor(area, periodo)
      .then(r => { if (alive) setRel(r); })
      .catch(() => { if (alive) setErro("Não foi possível montar o relatório. Se o sistema acabou de ser atualizado, confira se o SQL 018 já rodou no Supabase."); });
    return () => { alive = false; };
  }, [area, periodo]);

  const { de, ate } = useMemo(() => intervaloDe(periodo), [periodo]);
  const periodoLabel = PERIODOS.find(([id]) => id === periodo)?.[1] || "";
  const emitido = new Date().toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

  return createPortal(
    <div className="aef-rel" role="dialog" aria-modal="true" aria-labelledby="rel-title">
      <div className="aef-rel__bar">
        <div className="aef-rel__controls">
          {todos ? (
            <label className="aef-rel__control">
              <span>Setor</span>
              <select value={area} onChange={e => setArea(e.target.value)}>
                {setores.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
          ) : null}
          <label className="aef-rel__control">
            <span>Período</span>
            <select value={periodo} onChange={e => setPeriodo(e.target.value)}>
              {PERIODOS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
        </div>
        <div className="aef-rel__actions">
          <button type="button" className="aef-rel__btn aef-rel__btn--primary" disabled={!rel} onClick={() => window.print()}>
            <Icon name="printer" size={15} /> Imprimir ou salvar PDF
          </button>
          <button ref={fecharRef} type="button" className="aef-rel__btn" onClick={onClose}>Fechar</button>
        </div>
      </div>

      <div className="aef-rel__scroll">
        <article className="aef-rel__folha">
          <header className="aef-rel__head">
            <img src="/logo-vermelha.png" alt="Amor em Foco" className="aef-rel__logo" />
            <div>
              <p className="aef-rel__kicker">Relatório do setor</p>
              <h1 id="rel-title" className="aef-rel__title">{area || "Sem setor definido"}</h1>
              <p className="aef-rel__sub">{periodoLabel}: {br(de)} a {br(ate)} · emitido em {emitido}{user?.name ? ` por ${user.name}` : ""}</p>
            </div>
          </header>

          {!area && <p className="aef-rel__hint">Seu cadastro não tem setor. Peça ao RH para preencher a sua área em Membros &amp; acessos.</p>}
          {area && !rel && !erro && <p className="aef-rel__hint" role="status">Montando o relatório…</p>}
          {erro && <p className="aef-rel__hint" role="alert">{erro}</p>}

          {rel && (
            <>
              <ul className="aef-rel__figures">
                <li><span>Membros</span><strong>{rel.totais.membros}</strong></li>
                <li><span>Ações com o setor</span><strong>{rel.totais.acoes}</strong></li>
                <li><span>Presença da equipe</span><strong>{rel.totais.presenca == null ? "—" : `${rel.totais.presenca}%`}</strong></li>
                <li data-alerta={rel.totais.faltas > 0 || undefined}><span>Faltas</span><strong>{rel.totais.faltas}</strong></li>
                <li data-alerta={rel.totais.feedbacksPendentes > 0 || undefined}><span>Feedbacks não enviados</span><strong>{rel.totais.feedbacksPendentes}</strong></li>
              </ul>

              <section className="aef-rel__section">
                <h2>Membros do setor</h2>
                {rel.membros.length === 0 ? <p className="aef-rel__hint">Nenhum membro ativo com esta área.</p> : (
                  <table className="aef-rel__table">
                    <thead>
                      <tr><th scope="col">Nome</th><th scope="col">Escalado</th><th scope="col">Presenças</th><th scope="col">Faltas</th><th scope="col">Justificou</th><th scope="col">Feedbacks</th></tr>
                    </thead>
                    <tbody>
                      {rel.membros.map(m => (
                        <tr key={m.id}>
                          <th scope="row"><span className="aef-rel__nome">{m.nome}</span>{m.cargo && <span className="aef-rel__cargo">{m.cargo}</span>}</th>
                          <td data-label="Escalado">{m.escalas}</td>
                          <td data-label="Presenças">{m.presentes}</td>
                          <td data-label="Faltas" data-alerta={m.faltas > 0 || undefined}>{m.faltas}</td>
                          <td data-label="Justificou">{m.justificadas}</td>
                          <td data-label="Feedbacks">{m.presentes ? `${m.feedbacks} de ${m.presentes}` : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <p className="aef-rel__note">Escalado: ações do período em que a pessoa estava na organização. Feedbacks: enviados nas ações em que esteve presente.</p>
              </section>

              <section className="aef-rel__section">
                <h2>Ações no período</h2>
                {rel.acoes.length === 0 ? <p className="aef-rel__hint">Ninguém do setor foi escalado em ações neste período.</p> : (
                  <ul className="aef-rel__acoes">
                    {rel.acoes.map(a => (
                      <li key={a.id}>
                        <div className="aef-rel__acao-head"><strong>{a.nome}</strong><span>{br(a.dataISO)}{a.concluida ? "" : " · ainda não finalizada"}</span></div>
                        <p>{a.equipe.map(e => `${e.nome}${a.concluida && e.presenca ? ` (${PRESENCA[e.presenca]})` : ""}`).join(", ")}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="aef-rel__section">
                <h2>Avaliação do setor</h2>
                {rel.avaliacoes.length === 0 ? (
                  <p className="aef-rel__hint">Nenhuma avaliação deste setor respondida no período. O RH cria e envia em RH &gt; Avaliações.</p>
                ) : rel.avaliacoes.map(av => {
                  const notas = av.resumo.filter(q => q.tipo === "nota" && q.media != null);
                  const textos = av.resumo.filter(q => q.tipo === "texto" && q.textos.length);
                  return (
                    <div key={av.form.id} className="aef-rel__aval">
                      <p className="aef-rel__aval-title"><strong>{av.form.titulo}</strong> · {av.respostas} {av.respostas === 1 ? "resposta" : "respostas"}</p>
                      <ul className="aef-rel__bars">
                        {notas.map(q => (
                          <li key={q.id} data-alerta={q.media < 3 || undefined}>
                            <span className="aef-rel__bar-label">{q.texto}</span>
                            <span className="aef-rel__track" aria-hidden="true"><span style={{ width: `${(q.media / 5) * 100}%` }} /></span>
                            <span className="aef-rel__bar-value">{formatarMedia(q.media)}</span>
                          </li>
                        ))}
                      </ul>
                      {textos.map(q => (
                        <div key={q.id} className="aef-rel__textos">
                          <p className="aef-rel__textos-title">{q.texto}</p>
                          <ul>{q.textos.map((t, i) => <li key={i}>{t}</li>)}</ul>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </section>

              <p className="aef-rel__rodape">Amor em Foco · relatório interno. Indicadores para acompanhamento e apoio da equipe, nunca para punição ou comparação isolada.</p>
            </>
          )}
        </article>
      </div>
    </div>,
    document.body,
  );
}

export default RelatorioSetor;
