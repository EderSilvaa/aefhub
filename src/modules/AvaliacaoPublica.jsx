import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { Pergunta } from "@/modules/InscricaoPublica";
import { avaliacaoErrorMessage, getAvaliacaoPublica, responderAvaliacao } from "@/data/formularios";
import "../operacoes.css";

const vazia = v => v == null || v === "" || (Array.isArray(v) && v.length === 0);

const KICKER = { autoavaliacao: "Autoavaliação do voluntário", setor: "Avaliação de setor", livre: "Avaliação" };

// The evaluation page RH sends by link: /avaliacao/<id>. No login, same look as the sign-up page.
export function AvaliacaoPublica({ formId }) {
  const [form, setForm] = useState(undefined); // undefined loading, null not found
  const [loadErro, setLoadErro] = useState("");
  const [nome, setNome] = useState("");
  const [respostas, setRespostas] = useState({});
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [erro, setErro] = useState("");
  const [campoErro, setCampoErro] = useState(null); // { campo, msg }
  const formRef = useRef(null);

  useEffect(() => {
    let alive = true;
    getAvaliacaoPublica(formId)
      .then(row => { if (alive) setForm(row); })
      .catch(() => { if (alive) { setForm(null); setLoadErro("Não foi possível carregar a página. Confira sua internet e tente de novo."); } });
    return () => { alive = false; };
  }, [formId]);

  useEffect(() => {
    document.title = form ? `${form.titulo} · Amor em Foco` : "Avaliação · Amor em Foco";
  }, [form]);

  useEffect(() => {
    if (!campoErro) return;
    const alvo = formRef.current?.querySelector(`[data-campo="${campoErro.campo}"]`);
    if (!alvo) return;
    alvo.scrollIntoView({ behavior: "smooth", block: "center" });
    alvo.querySelector("input, select, textarea, button")?.focus({ preventScroll: true });
  }, [campoErro]);

  const submeter = async event => {
    event.preventDefault();
    setErro("");
    const faltando = form.perguntas.find(q => q.obrigatoria && vazia(respostas[q.id]));
    if (faltando) { setCampoErro({ campo: `q-${faltando.id}`, msg: "Responda esta pergunta." }); return; }
    if (!form.perguntas.some(q => !vazia(respostas[q.id]))) { setErro("Responda pelo menos uma pergunta."); return; }
    setCampoErro(null);
    setEnviando(true);
    try {
      const limpas = Object.fromEntries(Object.entries(respostas).filter(([, v]) => !vazia(v)));
      await responderAvaliacao(formId, nome, limpas);
      setEnviado(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setErro(avaliacaoErrorMessage(error));
    }
    setEnviando(false);
  };

  const subtitulo = form?.acaoNome ? `${form.acaoNome}${form.acaoData ? ` · ${form.acaoData}` : ""}` : form?.setor ? `Setor: ${form.setor}` : "";

  return (
    <div className="aef-ops aef-pub">
      <main className="aef-ops__dialog aef-ops__dialog--public aef-pub__card" aria-labelledby="pub-title">
        <div className="aef-ops__dialog-body aef-ops__stack">
          <div className="aef-ops__public-brand">
            <img className="aef-ops__public-logo" src="/logo-vermelha.png" alt="Amor em Foco" />
            <p className="aef-ops__hint aef-pub__kicker">{KICKER[form?.tipo] || "Avaliação"}</p>
          </div>

          {form === undefined && <p className="aef-ops__hint" role="status" style={{ textAlign: "center" }}>Carregando…</p>}

          {form === null && (
            <div className="aef-ops__public-done" role="alert">
              <h1 id="pub-title" className="aef-ops__dialog-title">{loadErro ? "Algo deu errado" : "Avaliação não encontrada"}</h1>
              <p className="aef-ops__hint">{loadErro || "Confira se o link está completo ou peça um novo para quem enviou."}</p>
            </div>
          )}

          {form && (
            <>
              <div className="aef-ops__public-action">
                <h1 id="pub-title" className="aef-ops__h3">{form.titulo}</h1>
                {subtitulo && (
                  <span className="aef-ops__meta-item aef-ops__hint" style={{ marginTop: 0 }}>
                    <span aria-hidden="true"><Icon name={form.acaoNome ? "calendar" : "users"} size={13} /></span>{subtitulo}
                  </span>
                )}
              </div>

              {enviado ? (
                <div className="aef-ops__public-done" role="status">
                  <span className="aef-ops__public-done-icon" aria-hidden="true"><Icon name="check" size={32} strokeWidth={2.5} /></span>
                  <h2 className="aef-ops__dialog-title">Avaliação enviada!</h2>
                  <p className="aef-ops__hint">Obrigado por responder. Sua opinião ajuda o Amor em Foco a melhorar. 💛</p>
                </div>
              ) : !form.aberta ? (
                <div className="aef-ops__public-done" role="status">
                  <h2 className="aef-ops__dialog-title">Avaliação encerrada</h2>
                  <p className="aef-ops__hint">Esta avaliação não está mais recebendo respostas.</p>
                </div>
              ) : (
                <>
                  {form.descricao && <div className="aef-ops__public-desc">{form.descricao}</div>}
                  <form ref={formRef} className="aef-ops__form" onSubmit={submeter} noValidate>
                    <div className="aef-ops__field">
                      <label className="aef-ops__label" htmlFor="pub-nome">Seu nome (opcional)</label>
                      <input id="pub-nome" className="aef-ops__input" type="text" autoComplete="name" maxLength={120} value={nome} onChange={e => setNome(e.target.value)} placeholder="Pode deixar em branco" />
                    </div>
                    {form.perguntas.some(q => q.tipo === "nota") && (
                      <p className="aef-ops__hint" style={{ margin: 0 }}>Nas notas, 1 é muito ruim e 5 é ótimo.</p>
                    )}
                    {form.perguntas.map(q => (
                      <Pergunta key={q.id} q={q} value={respostas[q.id]} erro={campoErro?.campo === `q-${q.id}` ? campoErro.msg : ""}
                        onChange={v => { setCampoErro(c => (c?.campo === `q-${q.id}` ? null : c)); setRespostas(r => ({ ...r, [q.id]: v })); }} />
                    ))}
                    <p className="aef-ops__hint" style={{ margin: 0 }}>As respostas ficam guardadas por 6 meses e só a equipe do Amor em Foco vê.</p>
                    {erro && <p className="aef-ops__error" role="alert">{erro}</p>}
                    <button type="submit" className="aef-ops__btn aef-ops__btn--primary aef-ops__btn--block" disabled={enviando}>
                      {enviando ? "Enviando…" : "Enviar avaliação"}
                    </button>
                  </form>
                </>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}

export default AvaliacaoPublica;
