import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { conferirInscricaoRapida, EXPERIENCIA_OPCOES, GENERO_OPCOES, getAcaoPublica, inscrever, inscreverRapido, inscricaoErrorMessage, quandoFecha } from "@/data/inscricoes";
import "../operacoes.css";

const NAO_ACHOU = {
  nao_achei: "Não encontramos uma ficha com esses dados. Confira o número e a data, ou preencha o formulário completo.",
  espere: "Foram muitas tentativas com esse número. Tente de novo mais tarde ou preencha o formulário completo.",
};
const vazia = v => v == null || v === "" || (Array.isArray(v) && v.length === 0);

// The message shown right under the field that needs fixing.
function ErroCampo({ id, msg }) {
  if (!msg) return null;
  return <p id={id} className="aef-ops__error" role="alert" style={{ marginTop: 4 }}>{msg}</p>;
}

const semAcento = t => (t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
// "26/04/2025" -> "Sábado, "
const diaDaSemana = dataBR => {
  const [d, m, y] = (dataBR || "").split("/").map(Number);
  if (!d || !m || !y) return "";
  return `${DIAS[new Date(y, m - 1, d).getDay()]}, `;
};

const LEGENDA_NOTA = { 1: "Muito ruim", 2: "Ruim", 3: "Regular", 4: "Bom", 5: "Ótimo" };

// One extra question of the action's form (also used by the evaluation pages).
export function Pergunta({ q, value, onChange, erro }) {
  const id = `pub-q-${q.id}`;
  const rotulo = `${q.texto}${q.obrigatoria ? " *" : ""}`;
  if (q.tipo === "nota") {
    return (
      <div className="aef-ops__field" data-campo={`q-${q.id}`}>
        <span className="aef-ops__label" id={id}>{rotulo}</span>
        <div className="aef-pub__notas" role="radiogroup" aria-labelledby={id}>
          {[1, 2, 3, 4, 5].map(n => (
            <button key={n} type="button" role="radio" aria-checked={value === n} className="aef-ops__nota aef-pub__nota" onClick={() => onChange(value === n ? null : n)}>
              <span>{n}</span><small>{LEGENDA_NOTA[n]}</small>
            </button>
          ))}
        </div>
        <ErroCampo id={`${id}-erro`} msg={erro} />
      </div>
    );
  }
  if (q.tipo === "curta") {
    return (
      <div className="aef-ops__field" data-campo={`q-${q.id}`}>
        <label className="aef-ops__label" htmlFor={id}>{rotulo}</label>
        <input id={id} className="aef-ops__input" type="text" maxLength={200} value={value || ""} onChange={e => onChange(e.target.value)}
          aria-invalid={erro ? true : undefined} aria-describedby={erro ? `${id}-erro` : undefined} />
        <ErroCampo id={`${id}-erro`} msg={erro} />
      </div>
    );
  }
  if (q.tipo === "texto") {
    return (
      <div className="aef-ops__field" data-campo={`q-${q.id}`}>
        <label className="aef-ops__label" htmlFor={id}>{rotulo}</label>
        <textarea id={id} className="aef-ops__textarea" rows={3} maxLength={500} value={value || ""} onChange={e => onChange(e.target.value)}
          aria-invalid={erro ? true : undefined} aria-describedby={erro ? `${id}-erro` : undefined} />
        <ErroCampo id={`${id}-erro`} msg={erro} />
      </div>
    );
  }
  const opcoes = q.tipo === "simnao" ? [["sim", "Sim"], ["nao", "Não"]] : (q.opcoes || []).map(o => [o, o]);
  const varias = q.tipo === "varias";
  const marcado = o => (varias ? (value || []).includes(o) : value === o);
  const escolher = o => onChange(varias ? (marcado(o) ? value.filter(x => x !== o) : [...(value || []), o]) : o);
  // short options (Sim/Não, P/M/G/GG…) sit side by side instead of one per line
  const lado = opcoes.length <= 6 && opcoes.every(([, t]) => String(t).length <= 10);
  return (
    <div className="aef-ops__field" data-campo={`q-${q.id}`}>
      <span className="aef-ops__label" id={id}>{rotulo}</span>
      {varias && <span className="aef-ops__hint" style={{ marginTop: 0 }}>Pode marcar mais de uma.</span>}
      <div className={`aef-ops__choices${lado ? " aef-pub__lado" : ""}`} role={varias ? "group" : "radiogroup"} aria-labelledby={id}>
        {opcoes.map(([valor, texto]) => (
          <button key={valor} type="button" role={varias ? "checkbox" : "radio"} aria-checked={marcado(valor)} className="aef-ops__choice" onClick={() => escolher(valor)}>
            <span className={varias ? "aef-ops__radio aef-pub__box" : "aef-ops__radio"} aria-hidden="true" />
            {texto}
          </button>
        ))}
      </div>
      <ErroCampo id={`${id}-erro`} msg={erro} />
    </div>
  );
}

// The page volunteers open from the WhatsApp group: /inscricao/<action id>. No login.
export function InscricaoPublica({ acaoId }) {
  const [acao, setAcao] = useState(undefined); // undefined loading, null not found
  const [loadErro, setLoadErro] = useState("");
  const [form, setForm] = useState({ nome: "", nascimento: "", genero: "", experiencia: null, telefone: "", emergNome: "", emergTel: "", autorizaImagem: false, termo: false });
  const [respostas, setRespostas] = useState({});
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState(""); // "ok" | "ja_inscrito"
  const [erro, setErro] = useState(""); // server error, shown above the button
  const [campoErro, setCampoErro] = useState(null); // { campo, msg }: shown under the field
  // who already signed up for this action from this phone: a second sign-up needs a deliberate tap
  const chaveAparelho = `aef_inscrito_${acaoId}`;
  const [jaNoAparelho, setJaNoAparelho] = useState(() => { try { return localStorage.getItem(chaveAparelho) || ""; } catch { return ""; } });
  const [outraPessoa, setOutraPessoa] = useState(false);
  const formRef = useRef(null);
  // "completo": every field · "rapida": WhatsApp + birth date · "achada": the record was found, only the action's questions
  const [modo, setModo] = useState("completo");
  const trocarModo = m => { setModo(m); setErro(""); setCampoErro(null); };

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
  const limparErro = campo => setCampoErro(c => (c?.campo === campo ? null : c));
  const set = campo => e => { limparErro(campo); setForm(p => ({ ...p, [campo]: e.target.value })); };
  const erroDe = campo => (campoErro?.campo === campo ? campoErro.msg : "");
  const invalido = campo => (campoErro?.campo === campo ? { "aria-invalid": true, "aria-describedby": `pub-erro-${campo}` } : {});

  // takes the person to the field: scroll it into view and put the cursor there
  useEffect(() => {
    if (!campoErro) return;
    const alvo = formRef.current?.querySelector(`[data-campo="${campoErro.campo}"]`);
    if (!alvo) return;
    alvo.scrollIntoView({ behavior: "smooth", block: "center" });
    alvo.querySelector("input, select, textarea, button")?.focus({ preventScroll: true });
  }, [campoErro]);

  const conferir = async () => {
    const problema =
      form.telefone.replace(/\D/g, "").length < 10 ? ["telefone", "Digite um WhatsApp válido, com DDD."]
      : !form.nascimento ? ["nascimento", "Informe sua data de nascimento."]
      : null;
    if (problema) { setCampoErro({ campo: problema[0], msg: problema[1] }); return; }
    setCampoErro(null);
    setEnviando(true);
    try {
      const r = await conferirInscricaoRapida(acaoId, form);
      if (NAO_ACHOU[r]) setErro(NAO_ACHOU[r]); else setModo("achada");
    } catch (error) {
      setErro(inscricaoErrorMessage(error));
    }
    setEnviando(false);
  };

  const submeter = async event => {
    event.preventDefault();
    setErro("");
    if (modo === "rapida") { conferir(); return; }
    const completo = modo === "completo";
    const faltando = acao.perguntas.find(q => q.obrigatoria && vazia(respostas[q.id]));
    const problema =
      completo && form.nome.trim().length < 3 ? ["nome", "Digite seu nome completo."]
      : form.telefone.replace(/\D/g, "").length < 10 ? ["telefone", "Digite um WhatsApp válido, com DDD."]
      : !form.nascimento ? ["nascimento", "Informe sua data de nascimento."]
      : completo && !form.genero ? ["genero", "Escolha uma opção de gênero."]
      : !form.experiencia ? ["experiencia", "Conta pra gente se você já participou de alguma ação."]
      : completo && form.emergNome.trim().length < 2 ? ["emergNome", "Diga o nome de quem a gente avisa."]
      : completo && form.emergTel.replace(/\D/g, "").length < 10 ? ["emergTel", "Digite o telefone com DDD."]
      : faltando ? [`q-${faltando.id}`, "Responda esta pergunta."]
      : !form.termo ? ["termo", "É necessário concordar com o termo de compromisso."]
      : null;
    if (problema) { setCampoErro({ campo: problema[0], msg: problema[1] }); return; }
    setCampoErro(null);
    setEnviando(true);
    try {
      const limpas = Object.fromEntries(Object.entries(respostas).filter(([, v]) => !vazia(v)));
      const { emergNome, emergTel, ...resto } = form;
      const r = completo
        ? await inscrever(acaoId, { ...resto, emergencia: `${emergNome.trim()} · ${emergTel.trim()}`, respostas: limpas })
        : await inscreverRapido(acaoId, { ...resto, respostas: limpas });
      if (NAO_ACHOU[r]) { setModo("rapida"); setErro(NAO_ACHOU[r]); setEnviando(false); return; }
      const quem = completo ? form.nome.trim() : "Você";
      try { localStorage.setItem(chaveAparelho, quem); } catch { /* private mode */ }
      setJaNoAparelho(quem);
      setResultado(r);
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
            {/* with a cover photo the logo would compete with it: the photo leads */}
            {!acao?.capa && <img className="aef-ops__public-logo" src="/logo-vermelha.png" alt="Amor em Foco" />}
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
                {semAcento(acao.tipo) !== semAcento(acao.nome) && <span className="aef-ops__public-type">{acao.tipo}</span>}
                <h1 id="pub-title" className="aef-ops__h3">{acao.nome}</h1>
                <ul className="aef-pub__quando">
                  <li><Icon name="calendar" size={14} />{diaDaSemana(acao.data)}{acao.data}</li>
                  {acao.horario && <li><Icon name="clock" size={14} />{acao.horario.replace(":", "h")}</li>}
                  {acao.local && <li><Icon name="pin" size={14} />{acao.local}</li>}
                </ul>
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
              ) : acao.aberta && jaNoAparelho && !outraPessoa ? (
                <div className="aef-ops__public-done" role="status">
                  <span className="aef-ops__public-done-icon" aria-hidden="true"><Icon name="check" size={32} strokeWidth={2.5} /></span>
                  <h2 className="aef-ops__dialog-title">Você já está inscrito!</h2>
                  <p className="aef-ops__hint">
                    <strong>{jaNoAparelho}</strong> já se inscreveu nesta ação por este celular. Não precisa enviar de novo: o resultado do sorteio sai no grupo.
                  </p>
                  <p className="aef-ops__hint aef-pub__aviso">Inscrição repetida não aumenta a chance no sorteio e pode tirar você da lista.</p>
                  <button type="button" className="aef-ops__link-btn" onClick={() => setOutraPessoa(true)}>Quero inscrever outra pessoa</button>
                </div>
              ) : !acao.aberta ? (
                <div className="aef-ops__public-done" role="status">
                  <h2 className="aef-ops__dialog-title">{acao.concluida ? "Esta ação já aconteceu" : "Inscrições fechadas"}</h2>
                  <p className="aef-ops__hint">As inscrições desta ação não estão abertas agora. Fique de olho no grupo para a próxima.</p>
                </div>
              ) : (
                <>
                  {acao.fechaEm && <p className="aef-pub__prazo"><Icon name="alert" size={14} />Inscrições até <strong>{quandoFecha(acao.fechaEm)}</strong></p>}
                  {acao.descricao && <div className="aef-ops__public-desc">{acao.descricao}</div>}
                  <form ref={formRef} className="aef-ops__form" onSubmit={submeter} noValidate>
                    {modo === "completo" && (
                      <button type="button" className="aef-pub__rapida" onClick={() => trocarModo("rapida")}>
                        <span><strong>Já me inscrevi antes</strong><small>Só WhatsApp e data de nascimento</small></span>
                        <span aria-hidden="true">›</span>
                      </button>
                    )}
                    {modo === "rapida" && (
                      <div>
                        <h2 className="aef-ops__h3">Já me inscrevi antes</h2>
                        <p className="aef-ops__hint">Use o mesmo WhatsApp da outra inscrição.</p>
                      </div>
                    )}
                    {modo === "achada" && (
                      <p className="aef-pub__achada" role="status"><Icon name="check" size={16} strokeWidth={2.5} /><span><strong>Achamos sua ficha!</strong> Falta só isto:</span></p>
                    )}
                    {modo === "completo" && <div className="aef-ops__field" data-campo="nome">
                      <label className="aef-ops__label" htmlFor="pub-nome">Nome completo *</label>
                      <input id="pub-nome" className="aef-ops__input" type="text" autoComplete="name" value={form.nome} onChange={set("nome")} placeholder="Seu nome" {...invalido("nome")} />
                      <ErroCampo id="pub-erro-nome" msg={erroDe("nome")} />
                    </div>}
                    {modo !== "achada" && <div className="aef-ops__field" data-campo="telefone">
                      <label className="aef-ops__label" htmlFor="pub-tel">Seu WhatsApp *</label>
                      <input id="pub-tel" className="aef-ops__input" type="tel" autoComplete="tel" value={form.telefone} onChange={set("telefone")} placeholder="(91) 9XXXX-XXXX" {...invalido("telefone")} />
                      <ErroCampo id="pub-erro-telefone" msg={erroDe("telefone")} />
                    </div>}
                    {modo !== "achada" && <div className={modo === "completo" ? "aef-ops__row2" : undefined}>
                      <div className="aef-ops__field" data-campo="nascimento">
                        <label className="aef-ops__label" htmlFor="pub-nasc">Data de nascimento *</label>
                        <input id="pub-nasc" className="aef-ops__input" type="date" autoComplete="bday" min="1920-01-01" max={hojeISO} value={form.nascimento} onChange={set("nascimento")} {...invalido("nascimento")} />
                        <ErroCampo id="pub-erro-nascimento" msg={erroDe("nascimento")} />
                      </div>
                      {modo === "completo" && <div className="aef-ops__field" data-campo="genero">
                        <label className="aef-ops__label" htmlFor="pub-genero">Gênero *</label>
                        <select id="pub-genero" className="aef-ops__input" value={form.genero} onChange={set("genero")} {...invalido("genero")}>
                          <option value="">Escolha</option>
                          {GENERO_OPCOES.map(([id, texto]) => <option key={id} value={id}>{texto}</option>)}
                        </select>
                        <ErroCampo id="pub-erro-genero" msg={erroDe("genero")} />
                      </div>}
                    </div>}
                    {modo !== "rapida" && <>
                    <div className="aef-ops__field" data-campo="experiencia">
                      <span className="aef-ops__label" id="pub-exp">Você já participou de alguma ação do Amor em Foco? *</span>
                      <div className="aef-ops__choices" role="radiogroup" aria-labelledby="pub-exp">
                        {EXPERIENCIA_OPCOES.map(opt => (
                          <button key={opt.id} type="button" role="radio" aria-checked={form.experiencia === opt.id} className="aef-ops__choice" onClick={() => { limparErro("experiencia"); setForm(p => ({ ...p, experiencia: opt.id })); }}>
                            <span className="aef-ops__radio" aria-hidden="true" />
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      <ErroCampo id="pub-erro-experiencia" msg={erroDe("experiencia")} />
                    </div>
                    {modo === "completo" && <fieldset className="aef-pub__grupo">
                      <legend className="aef-ops__label">Contato de emergência *</legend>
                      <span className="aef-ops__hint" style={{ marginTop: 0 }}>Um familiar ou pessoa próxima, caso aconteça algo na ação.</span>
                      <div className="aef-ops__row2">
                        <div className="aef-ops__field" data-campo="emergNome">
                          <label className="aef-ops__label aef-pub__sub" htmlFor="pub-emerg-nome">Nome</label>
                          <input id="pub-emerg-nome" className="aef-ops__input" type="text" maxLength={60} value={form.emergNome} onChange={set("emergNome")} placeholder="Ex.: Maria (mãe)" {...invalido("emergNome")} />
                          <ErroCampo id="pub-erro-emergNome" msg={erroDe("emergNome")} />
                        </div>
                        <div className="aef-ops__field" data-campo="emergTel">
                          <label className="aef-ops__label aef-pub__sub" htmlFor="pub-emerg-tel">Telefone</label>
                          <input id="pub-emerg-tel" className="aef-ops__input" type="tel" maxLength={20} value={form.emergTel} onChange={set("emergTel")} placeholder="(91) 9XXXX-XXXX" {...invalido("emergTel")} />
                          <ErroCampo id="pub-erro-emergTel" msg={erroDe("emergTel")} />
                        </div>
                      </div>
                    </fieldset>}

                    {acao.perguntas.map(q => (
                      <Pergunta key={q.id} q={q} value={respostas[q.id]} erro={erroDe(`q-${q.id}`)} onChange={v => { limparErro(`q-${q.id}`); setRespostas(r => ({ ...r, [q.id]: v })); }} />
                    ))}

                    <div className="aef-ops__note aef-ops__stack" style={{ gap: "var(--space-xs)" }} data-campo="termo">
                      <span className="aef-ops__label">Termo de compromisso</span>
                      <p>
                        Declaro que participarei do treinamento online obrigatório, comparecerei à ação no horário marcado, seguirei as orientações da diretoria e estou ciente de que minha inscrição não garante a vaga (será definida por sorteio).
                      </p>
                      <label className="aef-ops__checkline">
                        <input type="checkbox" checked={form.termo} onChange={e => { limparErro("termo"); setForm(p => ({ ...p, termo: e.target.checked })); }} {...invalido("termo")} />
                        Sim, concordo. *
                      </label>
                      <ErroCampo id="pub-erro-termo" msg={erroDe("termo")} />
                      <label className="aef-ops__checkline aef-pub__imagem">
                        <input type="checkbox" checked={form.autorizaImagem} onChange={e => setForm(p => ({ ...p, autorizaImagem: e.target.checked }))} />
                        <span>Autorizo o uso da minha imagem (fotos e vídeos da ação) nas redes do Amor em Foco. <small>Opcional</small></span>
                      </label>
                    </div>
                    </>}
                    {erro && <p className="aef-ops__error" role="alert">{erro}</p>}
                    <button type="submit" className="aef-ops__btn aef-ops__btn--primary aef-ops__btn--block" disabled={enviando}>
                      {modo === "rapida" ? (enviando ? "Conferindo…" : "Continuar") : enviando ? "Enviando…" : "Quero participar"}
                    </button>
                    {modo !== "completo" && (
                      <button type="button" className="aef-ops__link-btn aef-pub__voltar" disabled={enviando} onClick={() => trocarModo("completo")}>
                        {modo === "achada" ? "Mudou algum dado seu? Preencha o formulário completo" : "Preencher o formulário completo"}
                      </button>
                    )}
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
