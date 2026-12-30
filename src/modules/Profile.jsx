import { useEffect, useRef, useState } from "react";
import { acaoErrorMessage, feedbackAberto, historicoMembro, listFeedbacks } from "@/data/acoes";
import { atualizarMeuContato, definirEntrada, desdeLabel, removerMinhaFoto, tempoDeCasa, trocarMinhaFoto } from "@/data/membros";
import { supabase } from "@/lib/supabase";
import { FeedbackDialog } from "@/modules/AcaoEquipe";
import { Icon } from "@/components/Icon";
import { BotaoInstalar, ControleNotificacoes } from "@/pwa/AppInstalavel";
import "../profile.css";
import { ChapeuAniversario } from "@/components/ChapeuAniversario";
import { AjustarFoto } from "@/components/AjustarFoto";
import { ControleClaude } from "@/components/ControleClaude";
import { MESES, aniversarioLabel, ehAniversario } from "@/lib/aniversario";
import { definirAniversario } from "@/data/membros";

// ─── PROFILE DRAWER ──────────────────────────────────────────────────────────
export const CARGOS_OPCOES = [
  "Diretor(a) Geral", "Diretor(a) de Operações", "Diretor(a) Financeiro(a)",
  "Coordenador(a)", "Tech & Marketing", "Comunicação", "Logística",
  "Saúde", "Jurídico", "Educação", "Voluntário(a)", "Outro",
];

const contatoDe = user => ({
  telefone: user.telefone || user.phone || "",
  cidade: user.cidade || user.city || "",
});

// what this person did in one action, in a word
const hojeISO = () => new Date().toLocaleDateString("sv-SE");
const ehProxima = h => !["concluída", "cancelada"].includes(h.status) && h.dataISO >= hojeISO();
const situacao = h => {
  if (ehProxima(h)) return { texto: "Vai participar", tom: "proxima" };
  if (h.status === "cancelada") return { texto: "Não aconteceu", tom: "neutra" };
  if (h.status !== "concluída") return { texto: "Falta finalizar", tom: "neutra" };
  if (h.presenca === "presente") return { texto: h.papel === "organizador" ? "Organizou" : "Participou", tom: "feita" };
  if (h.presenca === "justificada") return { texto: "Justificou", tom: "neutra" };
  if (h.presenca === "falta") return { texto: "Faltou", tom: "neutra" };
  return { texto: "Sem presença", tom: "neutra" };
};

export function Profile({ user, onClose, onLogout, onUpdateUser, onVerTour }) {
  const closeRef = useRef(null);
  const fotoMenuRef = useRef(false);
  const [feedbackDe, setFeedbackDe] = useState(null);

  // Esc closes the drawer (unless the feedback window is open on top of it)
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = e => {
      if (e.key !== "Escape" || feedbackDe) return;
      if (fotoMenuRef.current) setFotoMenu(false); else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, feedbackDe]);

  // ── profile photo: chosen from the device, cropped square, saved right away
  const fotoInput = useRef(null);
  const [fotoMenu, setFotoMenu] = useState(false);
  fotoMenuRef.current = fotoMenu;
  const fotoRef = useRef(null);
  useEffect(() => {
    if (!fotoMenu) return undefined;
    const fora = e => { if (!fotoRef.current?.contains(e.target)) setFotoMenu(false); };
    document.addEventListener("pointerdown", fora);
    return () => document.removeEventListener("pointerdown", fora);
  }, [fotoMenu]);
  const [fotoBusy, setFotoBusy] = useState(false);
  const [fotoErro, setFotoErro] = useState("");
  const escolherFoto = () => { setFotoMenu(false); fotoInput.current?.click(); };
  const [ajustando, setAjustando] = useState(null); // the chosen file, waiting to be framed
  const aoEscolherFoto = e => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) { setFotoErro("Essa imagem é grande demais. Escolha uma de até 15 MB."); return; }
    if (!file.type.startsWith("image/")) { setFotoErro("Escolha um arquivo de imagem."); return; }
    setFotoErro("");
    setAjustando(file);
  };
  const enviarFoto = async corte => {
    setFotoBusy(true); setFotoErro("");
    try {
      const url = await trocarMinhaFoto(user, ajustando, corte);
      onUpdateUser({ ...user, fotoUrl: url });
      setAjustando(null);
    } catch (error) {
      setAjustando(null);
      setFotoErro(error?.message?.startsWith("Não foi") || error?.message?.startsWith("Escolha") ? error.message : "Não foi possível trocar a foto. Tente de novo.");
    } finally {
      setFotoBusy(false);
    }
  };
  const tirarFoto = async () => {
    setFotoMenu(false); setFotoBusy(true); setFotoErro("");
    try {
      await removerMinhaFoto(user);
      onUpdateUser({ ...user, fotoUrl: null });
    } catch {
      setFotoErro("Não foi possível remover a foto. Tente de novo.");
    } finally {
      setFotoBusy(false);
    }
  };

  // ── contact: phone and city are the person's own to change; e-mail is the login
  const [contato, setContato] = useState(() => contatoDe(user));
  const [editando, setEditando] = useState(false);
  const [rascunho, setRascunho] = useState(contato);
  const [contatoErro, setContatoErro] = useState("");
  const [salvandoContato, setSalvandoContato] = useState(false);
  useEffect(() => {
    const novo = contatoDe(user);
    setContato(novo);
    setRascunho(novo);
    setEditando(false);
  }, [user]);

  const salvarContato = async e => {
    e.preventDefault();
    const novo = { email: user.email || "", telefone: rascunho.telefone.trim(), cidade: rascunho.cidade.trim() };
    setSalvandoContato(true); setContatoErro("");
    try {
      if (supabase) await atualizarMeuContato(novo);
    } catch (error) {
      setContatoErro(acaoErrorMessage(error));
      setSalvandoContato(false);
      return;
    }
    setSalvandoContato(false);
    setContato({ telefone: novo.telefone, cidade: novo.cidade });
    onUpdateUser({ ...user, telefone: novo.telefone, phone: novo.telefone, cidade: novo.cidade, city: novo.cidade });
    setEditando(false);
  };
  const cancelarContato = () => { setContatoErro(""); setRascunho(contato); setEditando(false); };

  // ── the day this person joined Amor em Foco, which the time-in-the-org badge counts from
  const desde = user.noAmorDesde || null;
  const tempo = tempoDeCasa(desde);
  const hoje = hojeISO();
  const [editDesde, setEditDesde] = useState(false);
  const [draftDesde, setDraftDesde] = useState(desde || "");
  const [desdeErro, setDesdeErro] = useState("");
  const [salvandoDesde, setSalvandoDesde] = useState(false);
  const salvarDesde = async e => {
    e.preventDefault();
    if (!draftDesde) { setDesdeErro("Escolha a data."); return; }
    if (draftDesde > hoje || draftDesde < "2000-01-01") { setDesdeErro("Informe uma data entre 2000 e hoje."); return; }
    setSalvandoDesde(true); setDesdeErro("");
    try {
      const salvo = supabase ? await definirEntrada(draftDesde) : draftDesde;
      onUpdateUser({ ...user, noAmorDesde: salvo });
      setEditDesde(false);
    } catch (error) {
      setDesdeErro(acaoErrorMessage(error));
    } finally {
      setSalvandoDesde(false);
    }
  };
  const abrirDesde = () => { setDraftDesde(desde || ""); setDesdeErro(""); setEditDesde(true); };

  // ── birthday, day and month only
  const niver = user.aniversario || null;
  const [editNiver, setEditNiver] = useState(false);
  const [draftNiver, setDraftNiver] = useState({ dia: "", mes: "" });
  const [niverErro, setNiverErro] = useState("");
  const [salvandoNiver, setSalvandoNiver] = useState(false);
  const abrirNiver = () => {
    const [m, d] = (niver || "-").split("-");
    setDraftNiver({ dia: d ? String(Number(d)) : "", mes: m ? String(Number(m)) : "" });
    setNiverErro(""); setEditNiver(true);
  };
  const salvarNiver = async (e, limpar = false) => {
    e?.preventDefault();
    let valor = null;
    if (!limpar) {
      const dia = Number(draftNiver.dia), mes = Number(draftNiver.mes);
      if (!dia || !mes) { setNiverErro("Escolha o dia e o mês."); return; }
      if (dia > new Date(2024, mes, 0).getDate()) { setNiverErro("Esse dia não existe nesse mês."); return; }
      valor = `${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
    }
    setSalvandoNiver(true); setNiverErro("");
    try {
      const salvo = supabase ? await definirAniversario(valor) : valor;
      onUpdateUser({ ...user, aniversario: salvo });
      setEditNiver(false);
    } catch (error) {
      setNiverErro(/definir_aniversario|schema cache/i.test(error?.message || "") ? "O aniversário ainda não foi ativado no banco (falta rodar o SQL 025)." : acaoErrorMessage(error));
    } finally {
      setSalvandoNiver(false);
    }
  };

  // ── the member's own actions, from Operações (organized, took part, coming up)
  const [historico, setHistorico] = useState(null);
  const [meusFeedbacks, setMeusFeedbacks] = useState([]);
  useEffect(() => {
    let alive = true;
    historicoMembro(user.id).then(rows => { if (alive) setHistorico(rows); }).catch(() => { if (alive) setHistorico([]); });
    listFeedbacks().then(rows => { if (alive) setMeusFeedbacks(rows.filter(f => f.membroId === user.id)); }).catch(() => {});
    return () => { alive = false; };
  }, [user.id]);
  const feedbackDoUsuario = acaoId => meusFeedbacks.find(f => f.acaoId === acaoId);

  const lista = historico || [];
  const feitas = lista.filter(h => h.status === "concluída" && h.presenca === "presente");
  const numeros = [
    { label: "organizou", value: feitas.filter(h => h.papel === "organizador").length },
    { label: "participou", value: feitas.filter(h => h.papel !== "organizador").length },
    { label: lista.filter(ehProxima).length === 1 ? "próxima" : "próximas", value: lista.filter(ehProxima).length },
  ];
  const [verTodas, setVerTodas] = useState(false);
  const LIMITE = 5;
  const visiveis = verTodas ? lista : lista.slice(0, LIMITE);

  const subtitulo = [user.position, user.department].filter(Boolean).join(" · ");

  return (
    <>
      <div className="aef-prof__scrim" onClick={onClose} />

      <aside className="aef-prof" role="dialog" aria-modal="true" aria-labelledby="prof-name">
        <header className="aef-prof__head">
          <button ref={closeRef} type="button" className="aef-prof__close" onClick={onClose} aria-label="Fechar perfil">
            <span aria-hidden="true">×</span>
          </button>
          <div className="aef-prof__photo" ref={fotoRef}>
            <button type="button" className="aef-prof__avatar" disabled={fotoBusy}
              aria-label={user.fotoUrl ? "Trocar ou remover a foto de perfil" : "Adicionar foto de perfil"}
              aria-expanded={user.fotoUrl ? fotoMenu : undefined}
              onClick={() => (user.fotoUrl ? setFotoMenu(v => !v) : escolherFoto())}>
              {user.fotoUrl ? <img src={user.fotoUrl} alt="" /> : user.initials}
              <span className="aef-prof__photo-badge" aria-hidden="true">{fotoBusy ? "…" : <Icon name="camera" size={14} />}</span>
            </button>
            {fotoMenu && (
              <div className="aef-prof__photo-menu">
                <button type="button" onClick={escolherFoto}>Trocar foto</button>
                <button type="button" onClick={tirarFoto}>Remover foto</button>
              </div>
            )}
            <input ref={fotoInput} type="file" accept="image/*" hidden onChange={aoEscolherFoto} />
            {ajustando && <AjustarFoto file={ajustando} enviando={fotoBusy} onCancel={() => setAjustando(null)} onConfirm={enviarFoto} />}
          </div>
          <div className="aef-prof__who">
            <h2 id="prof-name" className="aef-prof__name">{user.name}{ehAniversario(niver) && <> <ChapeuAniversario size={22} title="Hoje é seu aniversário! Feliz aniversário!" /></>}</h2>
            {subtitulo && <p className="aef-prof__role">{subtitulo}</p>}
            {tempo ? (
              <button type="button" className="aef-prof__casa" onClick={abrirDesde} aria-expanded={editDesde}
                title={`No Amor em Foco desde ${desdeLabel(desde)}. Clique para corrigir.`}>
                <Icon name="heart" size={14} /> {tempo} de Amor em Foco
              </button>
            ) : (
              <button type="button" className="aef-prof__casa aef-prof__casa--vazio" onClick={abrirDesde} aria-expanded={editDesde}>
                <Icon name="plus" size={14} /> Quando você entrou no Amor em Foco?
              </button>
            )}

          </div>
        </header>

        <div className="aef-prof__body">
          {fotoErro && <p className="aef-prof__error aef-prof__card" role="alert">{fotoErro}</p>}
          {editDesde && (
            <section className="aef-prof__card aef-prof__card--focus" aria-labelledby="prof-casa">
              <h3 id="prof-casa" className="aef-prof__h3">Tempo de casa</h3>
              <form className="aef-prof__form" onSubmit={salvarDesde}>
                <label className="aef-prof__field">
                  <span className="aef-prof__label">Quando você entrou no Amor em Foco?</span>
                  <input className="aef-prof__input" type="date" min="2000-01-01" max={hoje} autoFocus
                    value={draftDesde} onChange={e => setDraftDesde(e.target.value)} />
                  <span className="aef-prof__hint">Se não lembrar o dia, pode ser aproximado.</span>
                </label>
                {desdeErro && <p className="aef-prof__error" role="alert">{desdeErro}</p>}
                <div className="aef-prof__form-actions">
                  <button type="button" className="aef-prof__btn aef-prof__btn--outline" onClick={() => setEditDesde(false)} disabled={salvandoDesde}>Cancelar</button>
                  <button type="submit" className="aef-prof__btn aef-prof__btn--primary" disabled={salvandoDesde}>{salvandoDesde ? "Salvando…" : "Salvar"}</button>
                </div>
              </form>
            </section>
          )}

          {/* ── Minhas ações */}
          <section className="aef-prof__card" aria-labelledby="prof-acoes">
            <h3 id="prof-acoes" className="aef-prof__h3">Minhas ações</h3>
            {historico === null ? (
              <p className="aef-prof__muted">Carregando…</p>
            ) : lista.length === 0 ? (
              <p className="aef-prof__empty">Você ainda não foi escalado em nenhuma ação. Quando for, ela aparece aqui, e depois de finalizada você pode deixar seu feedback.</p>
            ) : (
              <>
                <ul className="aef-prof__nums">
                  {numeros.map(n => (
                    <li key={n.label}><strong>{n.value}</strong> {n.label}</li>
                  ))}
                </ul>
                <ul className="aef-prof__hist">
                  {visiveis.map(h => {
                    const s = situacao(h);
                    const podeFeedback = h.papel === "organizador" && h.presenca === "presente" && feedbackAberto(h);
                    return (
                      <li key={h.acaoId} className="aef-prof__hist-row">
                        <div className="aef-prof__hist-main">
                          <span className="aef-prof__hist-name">{h.nome}</span>
                          <span className="aef-prof__hist-date">{h.data}</span>
                        </div>
                        {podeFeedback ? (
                          <button type="button" className="aef-prof__link" onClick={() => setFeedbackDe(h)}>
                            {feedbackDoUsuario(h.acaoId) ? "Editar feedback" : "Dar feedback"}
                          </button>
                        ) : (
                          <span className="aef-prof__pill" data-tom={s.tom}>{s.texto}</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {lista.length > LIMITE && (
                  <button type="button" className="aef-prof__link aef-prof__more" onClick={() => setVerTodas(v => !v)}>
                    {verTodas ? "Mostrar menos" : `Ver todas (${lista.length})`}
                  </button>
                )}
              </>
            )}
          </section>

          {/* ── Contato */}
          <ControleNotificacoes />
          <ControleClaude user={user} />

          <section className="aef-prof__card" aria-labelledby="prof-contato">
            <div className="aef-prof__card-head">
              <h3 id="prof-contato" className="aef-prof__h3">Contato</h3>
              {!editando && <button type="button" className="aef-prof__link" onClick={() => setEditando(true)}>Editar</button>}
            </div>
            {editando ? (
              <form className="aef-prof__form" onSubmit={salvarContato}>
                <div className="aef-prof__field">
                  <span className="aef-prof__label">E-mail</span>
                  <span className="aef-prof__value">{user.email || "—"}</span>
                  <span className="aef-prof__hint">É o e-mail do login. Para trocar, fale com o RH.</span>
                </div>
                <label className="aef-prof__field">
                  <span className="aef-prof__label">Telefone</span>
                  <input className="aef-prof__input" type="tel" inputMode="tel" autoComplete="tel" placeholder="(91) 9 9999-9999"
                    value={rascunho.telefone} onChange={e => setRascunho(d => ({ ...d, telefone: e.target.value }))} autoFocus />
                </label>
                <label className="aef-prof__field">
                  <span className="aef-prof__label">Cidade</span>
                  <input className="aef-prof__input" type="text" autoComplete="address-level2" placeholder="Belém, PA"
                    value={rascunho.cidade} onChange={e => setRascunho(d => ({ ...d, cidade: e.target.value }))} />
                </label>
                {contatoErro && <p className="aef-prof__error" role="alert">{contatoErro}</p>}
                <div className="aef-prof__form-actions">
                  <button type="button" className="aef-prof__btn aef-prof__btn--outline" onClick={cancelarContato} disabled={salvandoContato}>Cancelar</button>
                  <button type="submit" className="aef-prof__btn aef-prof__btn--primary" disabled={salvandoContato}>{salvandoContato ? "Salvando…" : "Salvar"}</button>
                </div>
              </form>
            ) : (
              <dl className="aef-prof__list">
                <div><dt>E-mail</dt><dd>{user.email || "—"}</dd></div>
                <div><dt>Telefone</dt><dd>{contato.telefone || <span className="aef-prof__missing">Não informado</span>}</dd></div>
                <div><dt>Cidade</dt><dd>{contato.cidade || <span className="aef-prof__missing">Não informada</span>}</dd></div>
                <div><dt>Aniversário</dt><dd>
                  <button type="button" className="aef-prof__inline-btn" onClick={abrirNiver} aria-expanded={editNiver}>
                    {niver ? aniversarioLabel(niver) : <span className="aef-prof__missing">Informar</span>}
                  </button>
                </dd></div>
              </dl>
            )}
          </section>
          {editNiver && (
            <section className="aef-prof__card aef-prof__card--focus" aria-labelledby="prof-niver">
              <h3 id="prof-niver" className="aef-prof__h3">Aniversário</h3>
              <form className="aef-prof__form" onSubmit={salvarNiver}>
                <div className="aef-prof__niver">
                  <label className="aef-prof__field">
                    <span className="aef-prof__label">Dia</span>
                    <select className="aef-prof__input" value={draftNiver.dia} autoFocus onChange={e => setDraftNiver(d => ({ ...d, dia: e.target.value }))}>
                      <option value="">Dia</option>
                      {Array.from({ length: 31 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                    </select>
                  </label>
                  <label className="aef-prof__field">
                    <span className="aef-prof__label">Mês</span>
                    <select className="aef-prof__input" value={draftNiver.mes} onChange={e => setDraftNiver(d => ({ ...d, mes: e.target.value }))}>
                      <option value="">Mês</option>
                      {MESES.map((m, i) => <option key={m} value={i + 1}>{m[0].toUpperCase() + m.slice(1)}</option>)}
                    </select>
                  </label>
                </div>
                <span className="aef-prof__hint">Só o dia e o mês. No dia, o Mural deseja feliz aniversário para você.</span>
                {niverErro && <p className="aef-prof__error" role="alert">{niverErro}</p>}
                <div className="aef-prof__form-actions">
                  {niver && <button type="button" className="aef-prof__btn aef-prof__btn--outline" onClick={e => salvarNiver(e, true)} disabled={salvandoNiver}>Remover</button>}
                  <button type="button" className="aef-prof__btn aef-prof__btn--outline" onClick={() => setEditNiver(false)} disabled={salvandoNiver}>Cancelar</button>
                  <button type="submit" className="aef-prof__btn aef-prof__btn--primary" disabled={salvandoNiver}>{salvandoNiver ? "Salvando…" : "Salvar"}</button>
                </div>
              </form>
            </section>
          )}

        </div>

        <footer className="aef-prof__foot">
          <BotaoInstalar className="aef-prof__logout aef-prof__instalar" />
          {onVerTour && (
            <button type="button" className="aef-prof__logout aef-prof__instalar" onClick={onVerTour}>
              <Icon name="star" size={16} /> Ver o tour de boas-vindas
            </button>
          )}
          <button type="button" className="aef-prof__logout" onClick={onLogout}>
            <Icon name="logout" size={16} /> Sair da conta
          </button>
        </footer>

        {feedbackDe && (
          <FeedbackDialog acao={{ id: feedbackDe.acaoId, nome: feedbackDe.nome }} user={user} atual={feedbackDoUsuario(feedbackDe.acaoId)}
            onClose={() => setFeedbackDe(null)}
            onSaved={fb => { setMeusFeedbacks(prev => [fb, ...prev.filter(f => f.id !== fb.id)]); setFeedbackDe(null); }} />
        )}
      </aside>
    </>
  );
}
