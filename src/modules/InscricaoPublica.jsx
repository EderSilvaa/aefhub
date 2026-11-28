import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { EXPERIENCIA_OPCOES, GENERO_OPCOES, getAcaoPublica, inscrever, inscricaoErrorMessage } from "@/data/inscricoes";
import "../operacoes.css";

const vazia = v => v == null || v === "" || (Array.isArray(v) && v.length === 0);

// One extra question of the action's form.
function Pergunta({ q, value, onChange }) {
  const id = `pub-q-${q.id}`;
  const rotulo = `${q.texto}${q.obrigatoria ? " *" : ""}`;
  if (q.tipo === "texto") {
    return (
      <div className="aef-ops__field">
        <label className="aef-ops__label" htmlFor={id}>{rotulo}</label>
        <textarea id={id} className="aef-ops__textarea" rows={3} maxLength={500} value={value || ""} onChange={e => onChange(e.target.value)} />
      </div>
    );
  }
  const opcoes = q.tipo === "simnao" ? [["sim", "Sim"], ["nao", "Não"]] : (q.opcoes || []).map(o => [o, o]);
  const varias = q.tipo === "varias";
  const marcado = o => (varias ? (value || []).includes(o) : value === o);
  const escolher = o => onChange(varias ? (marcado(o) ? value.filter(x => x !== o) : [...(value || []), o]) : o);
  return (
    <div className="aef-ops__field">
      <span className="aef-ops__label" id={id}>{rotulo}</span>
      {varias && <span className="aef-ops__hint" style={{ marginTop: 0 }}>Pode marcar mais de uma.</span>}
      <div className="aef-ops__choices" role={varias ? "group" : "radiogroup"} aria-labelledby={id}>
        {opcoes.map(([valor, texto]) => (
          <button key={valor} type="button" role={varias ? "checkbox" : "radio"} aria-checked={marcado(valor)} className="aef-ops__choice" onClick={() => escolher(valor)}>
            <span className={varias ? "aef-ops__radio aef-pub__box" : "aef-ops__radio"} aria-hidden="true" />
            {texto}
          </button>
        ))}
      </div>
    </div>
  );
}

// The page volunteers open from the WhatsApp group: /inscricao/<action id>. No login.
export function InscricaoPublica({ acaoId }) {
  const [acao, setAcao] = useState(undefined); // undefined loading, null not found
  const [loadErro, setLoadErro] = useState("");
  const [form, setForm] = useState({ nome: "", nascimento: "", genero: "", experiencia: null, telefone: "", emergencia: "", autorizaImagem: false, termo: false });
  const [respostas, setRespostas] = useState({});
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState(""); // "ok" | "ja_inscrito"
  const [erro, setErro] = useState("");

  useEffect(() => {
    let alive = true;
    getAcaoPublica(acaoId)
      .then(row => { if (alive) setAcao(row); })
      .catch(() => { if (alive) { setAcao(null); setLoadErro("Não foi possível carregar a página. Confira sua internet e tente de novo."); } });
    return () => { alive = false; };
  }, [acaoId]);

  useEffect(() => {
    document.title = acao ? `Inscrição: ${acao.nome} · Amor em Foco` : "Inscrição · Amor em Foco";
  }, [acao]);

  const hojeISO = new Date().toLocaleDateString("sv-SE");
  const set = campo => e => setForm(p => ({ ...p, [campo]: e.target.value }));

  const submeter = async event => {
    event.preventDefault();
    setErro("");
    if (form.nome.trim().length < 3) return setErro("Digite seu nome completo.");
    if (form.telefone.replace(/\D/g, "").length < 10) return setErro("Digite um WhatsApp válido, com DDD.");
    if (!form.nascimento) return setErro("Informe sua data de nascimento.");
    if (!form.genero) return setErro("Escolha uma opção de gênero.");
    if (!form.experiencia) return setErro("Conta pra gente se você já participou de alguma ação.");
    if (!form.emergencia.trim()) return setErro("Digite um contato de emergência.");
    const faltando = acao.perguntas.find(q => q.obrigatoria && vazia(respostas[q.id]));
    if (faltando) return setErro(`Responda: ${faltando.texto}`);
    if (!form.termo) return setErro("É necessário concordar com o termo de compromisso.");
    setEnviando(true);
    try {
      const limpas = Object.fromEntries(Object.entries(respostas).filter(([, v]) => !vazia(v)));
      setResultado(await inscrever(acaoId, { ...form, respostas: limpas }));
    } catch (error) {
      setErro(inscricaoErrorMessage(error));
    }
    setEnviando(false);
  };

  return (
    <div className="aef-ops aef-pub">
      <main className="aef-ops__dialog aef-ops__dialog--public aef-pub__card" aria-labelledby="pub-title">
        {acao?.capa && (
          <div className="aef-ops__public-cover"><img src={acao.capa} alt="" /></div>
        )}
        <div className="aef-ops__dialog-body aef-ops__stack">
          <div className="aef-ops__public-brand">
            <img className="aef-ops__public-logo" src="/logo-vermelha.png" alt="Amor em Foco" />
            <p className="aef-ops__hint aef-pub__kicker">Inscrição de voluntário</p>
          </div>

          {acao === undefined && <p className="aef-ops__hint" role="status" style={{ textAlign: "center" }}>Carregando…</p>}

          {acao === null && (
            <div className="aef-ops__public-done" role="alert">
              <h1 id="pub-title" className="aef-ops__dialog-title">{loadErro ? "Algo deu errado" : "Ação não encontrada"}</h1>
              <p className="aef-ops__hint">{loadErro || "Confira se o link está completo ou peça um novo no grupo."}</p>
            </div>
          )}

          {acao && (
            <>
              <div className="aef-ops__public-action">
                <span className="aef-ops__public-type">{acao.tipo}</span>
                <h1 id="pub-title" className="aef-ops__h3">{acao.nome}</h1>
                <span className="aef-ops__meta-item aef-ops__hint" style={{ marginTop: 0 }}><span aria-hidden="true"><Icon name="calendar" size={13} /></span>{acao.data}{acao.local ? ` · ${acao.local}` : ""}</span>
              </div>

              {resultado ? (
                <div className="aef-ops__public-done" role="status">
                  <span className="aef-ops__public-done-icon" aria-hidden="true"><Icon name="check" size={32} strokeWidth={2.5} /></span>
                  <h2 className="aef-ops__dialog-title">{resultado === "ja_inscrito" ? "Você já está inscrito!" : "Inscrição confirmada!"}</h2>
                  <p className="aef-ops__hint">
                    {resultado === "ja_inscrito"
                      ? "Encontramos sua inscrição nesta ação. Não precisa enviar de novo. O resultado do sorteio será divulgado no grupo."
                      : "O resultado do sorteio será divulgado no grupo. Obrigado por se voluntariar. 💛"}
                  </p>
                </div>
              ) : !acao.aberta ? (
                <div className="aef-ops__public-done" role="status">
                  <h2 className="aef-ops__dialog-title">{acao.concluida ? "Esta ação já aconteceu" : "Inscrições fechadas"}</h2>
                  <p className="aef-ops__hint">As inscrições desta ação não estão abertas agora. Fique de olho no grupo para a próxima.</p>
                </div>
              ) : (
                <>
                  {acao.descricao && <div className="aef-ops__public-desc">{acao.descricao}</div>}
                  <form className="aef-ops__form" onSubmit={submeter} noValidate>
                    <div className="aef-ops__field">
                      <label className="aef-ops__label" htmlFor="pub-nome">Nome completo *</label>
                      <input id="pub-nome" className="aef-ops__input" type="text" autoComplete="name" value={form.nome} onChange={set("nome")} placeholder="Seu nome" />
                    </div>
                    <div className="aef-ops__field">
                      <label className="aef-ops__label" htmlFor="pub-tel">Seu WhatsApp *</label>
                      <input id="pub-tel" className="aef-ops__input" type="tel" autoComplete="tel" value={form.telefone} onChange={set("telefone")} placeholder="(91) 9XXXX-XXXX" />
                    </div>
                    <div className="aef-ops__row2">
                      <div className="aef-ops__field">
                        <label className="aef-ops__label" htmlFor="pub-nasc">Data de nascimento *</label>
                        <input id="pub-nasc" className="aef-ops__input" type="date" autoComplete="bday" min="1920-01-01" max={hojeISO} value={form.nascimento} onChange={set("nascimento")} />
                      </div>
                      <div className="aef-ops__field">
                        <label className="aef-ops__label" htmlFor="pub-genero">Gênero *</label>
                        <select id="pub-genero" className="aef-ops__input" value={form.genero} onChange={set("genero")}>
                          <option value="">Escolha</option>
                          {GENERO_OPCOES.map(([id, texto]) => <option key={id} value={id}>{texto}</option>)}
                        </select>
                      </div>
                    </div>
                    <div className="aef-ops__field">
                      <span className="aef-ops__label" id="pub-exp">Você já participou de alguma ação do Amor em Foco? *</span>
                      <div className="aef-ops__choices" role="radiogroup" aria-labelledby="pub-exp">
                        {EXPERIENCIA_OPCOES.map(opt => (
                          <button key={opt.id} type="button" role="radio" aria-checked={form.experiencia === opt.id} className="aef-ops__choice" onClick={() => setForm(p => ({ ...p, experiencia: opt.id }))}>
                            <span className="aef-ops__radio" aria-hidden="true" />
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="aef-ops__field">
                      <label className="aef-ops__label" htmlFor="pub-emerg">Contato de emergência *</label>
                      <input id="pub-emerg" className="aef-ops__input" type="text" maxLength={120} value={form.emergencia} onChange={set("emergencia")} placeholder="Nome e telefone de um familiar ou pessoa próxima" />
                    </div>

                    {acao.perguntas.map(q => (
                      <Pergunta key={q.id} q={q} value={respostas[q.id]} onChange={v => setRespostas(r => ({ ...r, [q.id]: v }))} />
                    ))}

                    <label className="aef-ops__checkline">
                      <input type="checkbox" checked={form.autorizaImagem} onChange={e => setForm(p => ({ ...p, autorizaImagem: e.target.checked }))} />
                      Autorizo o uso da minha imagem (fotos e vídeos da ação) nas redes do Amor em Foco.
                    </label>

                    <div className="aef-ops__note aef-ops__stack" style={{ gap: "var(--space-xs)" }}>
                      <span className="aef-ops__label">Termo de compromisso</span>
                      <p>
                        Declaro que participarei do treinamento online obrigatório, comparecerei à ação no horário marcado, seguirei as orientações da diretoria e estou ciente de que minha inscrição não garante a vaga (será definida por sorteio).
                      </p>
                      <label className="aef-ops__checkline">
                        <input type="checkbox" checked={form.termo} onChange={e => setForm(p => ({ ...p, termo: e.target.checked }))} />
                        Sim, concordo. *
                      </label>
                    </div>
                    {erro && <p className="aef-ops__error" role="alert">{erro}</p>}
                    <button type="submit" className="aef-ops__btn aef-ops__btn--primary aef-ops__btn--block" disabled={enviando}>
                      {enviando ? "Enviando…" : "Quero participar"}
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

export default InscricaoPublica;
