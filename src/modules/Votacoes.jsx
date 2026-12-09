import { useEffect, useState } from "react";
import { enviarDocumento, juridicoErrorMessage } from "@/data/juridico";
import {
  PUBLICO, REGRA, VOTO_LABEL, abrirVotacao, apurar, encerrarVotacao, marcarAtaArquivada,
  meuVoto, possoVotar, votacaoErrorMessage, votar,
} from "@/data/votacoes";
import "../operacoes.css";

const fechaComEsc = onClose => {
  const fechar = e => { if (e.key === "Escape") onClose(); };
  window.addEventListener("keydown", fechar);
  return () => window.removeEventListener("keydown", fechar);
};

const dataHora = iso => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

// "encerra em 2 dias", "encerra em 5h", "encerrada em 10/12/2026 14:00"
export function prazoVotacao(v) {
  const fim = v.encerradaEm || v.encerraEm;
  const falta = new Date(fim).getTime() - Date.now();
  if (v.encerradaEm || falta <= 0) return `encerrada em ${dataHora(fim)}`;
  const h = Math.ceil(falta / 3600000);
  if (h < 24) return `encerra em ${h}h`;
  const d = Math.round(h / 24);
  return `encerra em ${d} ${d === 1 ? "dia" : "dias"}`;
}

// ─── Abrir votação ───────────────────────────────────────────────────────────
export function NovaVotacao({ user, onClose, onAberta }) {
  const [form, setForm] = useState({ titulo: "", descricao: "", publico: "todos", regra: "simples", dias: 3 });
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  useEffect(() => fechaComEsc(onClose), [onClose]);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const enviar = async e => {
    e.preventDefault();
    if (form.titulo.trim().length < 3) { setErro("Escreva o que vai ser votado."); return; }
    setEnviando(true);
    try {
      await abrirVotacao(form, user);
      onAberta(form.titulo.trim());
    } catch (err) {
      setErro(votacaoErrorMessage(err));
      setEnviando(false);
    }
  };
  return (
    <div className="aef-ops aef-ops__scrim" onClick={onClose}>
      <div className="aef-ops__dialog" role="dialog" aria-modal="true" aria-labelledby="nova-votacao-title" onClick={e => e.stopPropagation()}>
        <div className="aef-ops__dialog-head" style={{ alignItems: "center" }}>
          <h2 id="nova-votacao-title" className="aef-ops__dialog-title">Abrir votação</h2>
          <button type="button" className="aef-ops__btn aef-ops__btn--outline" onClick={onClose}>Fechar</button>
        </div>
        <form className="aef-ops__dialog-body aef-vot__form" onSubmit={enviar}>
          <label className="aef-dash__field">
            <span>O que vai ser votado?</span>
            <input value={form.titulo} maxLength={140} autoFocus onChange={e => set("titulo", e.target.value)} placeholder="Ex.: Mudar o Café de Rua para o sábado" />
          </label>
          <label className="aef-dash__field">
            <span>Explique a proposta (opcional)</span>
            <textarea rows={3} maxLength={2000} value={form.descricao} onChange={e => set("descricao", e.target.value)} placeholder="Contexto, valores, o que muda se for aprovada…" />
          </label>
          <fieldset className="aef-vot__group">
            <legend>Quem vota</legend>
            {Object.entries(PUBLICO).map(([id, label]) => (
              <label key={id} className="aef-vot__option" data-on={form.publico === id || undefined}>
                <input type="radio" name="publico" value={id} checked={form.publico === id} onChange={() => set("publico", id)} />
                <span>{label}</span>
              </label>
            ))}
          </fieldset>
          <fieldset className="aef-vot__group">
            <legend>Como é aprovada</legend>
            {Object.entries(REGRA).map(([id, r]) => (
              <label key={id} className="aef-vot__option aef-vot__option--tall" data-on={form.regra === id || undefined}>
                <input type="radio" name="regra" value={id} checked={form.regra === id} onChange={() => set("regra", id)} />
                <span><strong>{r.label}</strong><small>{r.ajuda}</small></span>
              </label>
            ))}
          </fieldset>
          <label className="aef-dash__field">
            <span>Prazo para votar</span>
            <select value={form.dias} onChange={e => set("dias", Number(e.target.value))}>
              {[1, 2, 3, 5, 7, 15].map(d => <option key={d} value={d}>{d} {d === 1 ? "dia" : "dias"}</option>)}
            </select>
          </label>
          <p className="aef-dash__hint">Quem pode votar recebe uma notificação no sino. A votação também aparece no Mural.</p>
          {erro && <p className="aef-vot__erro" role="alert">{erro}</p>}
          <div className="aef-dash__pedido-row aef-dash__pedido-acoes">
            <button type="button" className="aef-dash__btn aef-dash__btn--quiet" onClick={onClose}>Cancelar</button>
            <button type="submit" className="aef-dash__btn aef-dash__btn--primary" disabled={enviando}>{enviando ? "Abrindo…" : "Abrir votação"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Ata ─────────────────────────────────────────────────────────────────────
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export function gerarAtaVotacao(v, nomeMembro) {
  const r = apurar(v);
  const fim = dataHora(v.encerradaEm || v.encerraEm);
  const linhas = v.eleitores.map(id => {
    const voto = v.votos.find(x => x.membroId === id)?.voto;
    return `<tr><td>${esc(nomeMembro(id) || "Membro")}</td><td>${voto ? VOTO_LABEL[voto] : "Não votou"}</td></tr>`;
  }).join("");
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Ata — ${esc(v.titulo)}</title><style>
body{font-family:Georgia,serif;max-width:720px;margin:40px auto;padding:0 24px;color:#1D1D1F;line-height:1.6}
h1{font-size:22px;border-bottom:2px solid #D70D16;padding-bottom:10px}
h2{font-size:16px;margin-top:28px;color:#851811}
.meta{background:#F5F5F7;padding:14px 18px;border-radius:8px;font-size:14px;margin:16px 0}
table{width:100%;border-collapse:collapse;margin-top:8px}
th,td{padding:10px 12px;border-bottom:1px solid #E8E8ED;text-align:left;font-size:14px}
th{background:#F5F5F7;font-weight:700;font-size:12px;text-transform:uppercase;letter-spacing:.5px}
.resultado{padding:18px 22px;border-radius:10px;margin-top:18px;font-weight:600}
.aprovado{background:rgba(34,197,94,.10);color:#15803D;border:1px solid rgba(34,197,94,.3)}
.reprovado{background:rgba(215,13,22,.08);color:#D70D16;border:1px solid rgba(215,13,22,.3)}
.assinatura{margin-top:40px;padding-top:20px;border-top:1px solid #E8E8ED;font-size:12px;color:#6E6E73}
</style></head><body>
<h1>Ata de Votação — Amor em Foco</h1>
<div class="meta"><b>Aberta por:</b> ${esc(nomeMembro(v.criadaPor) || "Membro")} em ${dataHora(v.criadaEm)}<br/><b>Encerrada em:</b> ${fim}<br/><b>Quem vota:</b> ${PUBLICO[v.publico]} (${r.total})<br/><b>Regra:</b> ${REGRA[v.regra].label}</div>
<h2>Pauta</h2>
<p><b>${esc(v.titulo)}</b></p>
${v.descricao ? `<p>${esc(v.descricao)}</p>` : ""}
<h2>Apuração</h2>
<table><thead><tr><th>Membro</th><th>Voto</th></tr></thead><tbody>${linhas}</tbody></table>
<h2>Resultado</h2>
<div class="resultado ${r.aprovada ? "aprovado" : "reprovado"}">${r.aprovada ? "✓ APROVADA" : "✗ REPROVADA"} — ${r.sim} aprovaram · ${r.nao} reprovaram · ${r.abster} se abstiveram · ${r.total - r.votaram} não votaram</div>
<div class="assinatura">Documento gerado pelo AEF Hub em ${dataHora(new Date().toISOString())}.</div>
</body></html>`;
}

// ─── Ver e votar ─────────────────────────────────────────────────────────────
export function ModalVotacao({ votacao: v, user, nomeMembro, onClose, onMudou }) {
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [confirmarEncerrar, setConfirmarEncerrar] = useState(false);
  useEffect(() => fechaComEsc(onClose), [onClose]);
  const r = apurar(v);
  const meu = meuVoto(v, user);
  const podeVotar = possoVotar(v, user) && !r.encerrada;
  const podeEncerrar = !r.encerrada && (v.criadaPor === Number(user?.id) || user?.profileId === "super_admin");
  const pct = n => (r.total ? (n / r.total) * 100 : 0);

  const agir = async fn => {
    setErro(""); setOcupado(true);
    try { await fn(); await onMudou(); } catch (e) { setErro(votacaoErrorMessage(e)); }
    setOcupado(false);
  };
  const arquivar = () => agir(async () => {
    const nome = `Ata de votação — ${v.titulo}.html`;
    try {
      await enviarDocumento(new File([gerarAtaVotacao(v, nomeMembro)], nome, { type: "text/html" }), { categoria: "estatuto", responsavel: "Gerada pelo Hub", nome });
    } catch (e) { throw new Error(juridicoErrorMessage(e)); }
    await marcarAtaArquivada(v.id);
  });

  return (
    <div className="aef-ops aef-ops__scrim" onClick={onClose}>
      <div className="aef-ops__dialog aef-vot" role="dialog" aria-modal="true" aria-labelledby="votacao-title" onClick={e => e.stopPropagation()}>
        <div className="aef-ops__dialog-head" style={{ alignItems: "center" }}>
          <span className="aef-vot__status" data-estado={r.encerrada ? (r.aprovada ? "aprovada" : "reprovada") : "aberta"}>
            {r.encerrada ? (r.aprovada ? "Aprovada" : "Reprovada") : "Votação aberta"}
          </span>
          <button type="button" className="aef-ops__btn aef-ops__btn--outline" onClick={onClose}>Fechar</button>
        </div>
        <div className="aef-ops__dialog-body aef-vot__body">
          <div>
            <h2 id="votacao-title" className="aef-vot__titulo">{v.titulo}</h2>
            <p className="aef-dash__hint">Aberta por {nomeMembro(v.criadaPor) || "um membro"} · {prazoVotacao(v)}</p>
          </div>
          {v.descricao && <p className="aef-vot__desc">{v.descricao}</p>}
          <p className="aef-vot__regra">{PUBLICO[v.publico]} · {REGRA[v.regra].label}: {REGRA[v.regra].ajuda}</p>

          <section aria-label="Resultado">
            <div className="aef-vot__res-head">
              <span>{r.encerrada ? "Resultado" : "Resultado parcial"}</span>
              <span>{r.votaram} de {r.total} votaram</span>
            </div>
            <div className="aef-vot__barra" aria-hidden="true">
              {r.sim > 0 && <span data-v="sim" style={{ width: `${pct(r.sim)}%` }} />}
              {r.nao > 0 && <span data-v="nao" style={{ width: `${pct(r.nao)}%` }} />}
              {r.abster > 0 && <span data-v="abster" style={{ width: `${pct(r.abster)}%` }} />}
            </div>
            <p className="aef-vot__contagem"><b data-v="sim">{r.sim}</b> aprovar · <b data-v="nao">{r.nao}</b> reprovar · <b>{r.abster}</b> abster</p>
          </section>

          {podeVotar && (
            <section aria-label="Seu voto">
              <p className="aef-vot__label">{meu ? "Seu voto (dá para trocar até encerrar)" : "Seu voto"}</p>
              <div className="aef-vot__opcoes">
                {[["sim", "Aprovar"], ["nao", "Reprovar"], ["abster", "Abster"]].map(([id, label]) => (
                  <button key={id} type="button" className="aef-vot__opcao" data-v={id} aria-pressed={meu === id} disabled={ocupado}
                    onClick={() => agir(() => votar(v.id, id, user))}>{label}</button>
                ))}
              </div>
            </section>
          )}
          {!possoVotar(v, user) && !r.encerrada && <p className="aef-dash__hint">{v.publico === "diretoria" ? "Esta votação é só para a Diretoria." : "Você entrou no Hub depois que esta votação abriu."} Você acompanha o resultado.</p>}

          <details className="aef-vot__quem">
            <summary>Quem votou o quê</summary>
            <ul>
              {v.eleitores.map(id => {
                const voto = v.votos.find(x => x.membroId === id)?.voto;
                return (
                  <li key={id}>
                    <span>{nomeMembro(id) || "Membro"}{id === Number(user?.id) && <small> (você)</small>}</span>
                    <span className="aef-vot__tag" data-v={voto || "nenhum"}>{voto ? VOTO_LABEL[voto] : r.encerrada ? "Não votou" : "Aguardando"}</span>
                  </li>
                );
              })}
            </ul>
          </details>

          {erro && <p className="aef-vot__erro" role="alert">{erro}</p>}

          {r.encerrada && !v.ataArquivada && (
            <button type="button" className="aef-dash__btn aef-dash__btn--primary aef-vot__full" disabled={ocupado} onClick={arquivar}>
              {ocupado ? "Arquivando…" : "Gerar ata e arquivar em Documentos"}
            </button>
          )}
          {r.encerrada && v.ataArquivada && <p className="aef-dash__hint">A ata desta votação está em Documentos.</p>}

          {podeEncerrar && (confirmarEncerrar ? (
            <div className="aef-vot__confirma">
              <p>Encerrar agora? Ninguém mais poderá votar e o resultado fica como está.</p>
              <div className="aef-dash__pedido-row aef-dash__pedido-acoes">
                <button type="button" className="aef-dash__btn aef-dash__btn--quiet" onClick={() => setConfirmarEncerrar(false)}>Voltar</button>
                <button type="button" className="aef-dash__btn aef-dash__btn--primary" disabled={ocupado} onClick={() => agir(() => encerrarVotacao(v.id)).then(() => setConfirmarEncerrar(false))}>Encerrar votação</button>
              </div>
            </div>
          ) : (
            <button type="button" className="aef-dash__btn aef-dash__btn--quiet aef-vot__full" onClick={() => setConfirmarEncerrar(true)}>Encerrar antes do prazo</button>
          ))}
        </div>
      </div>
    </div>
  );
}
