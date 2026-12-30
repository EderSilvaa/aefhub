import { useState } from "react";
import { apagarContatoSite, CONTATO_SITUACAO, contatoSiteErrorMessage, mudarSituacaoContato } from "@/data/contatosSite";
import { formatarTelefone } from "@/lib/format";

// Who filled the website's Doação and Parceria forms. Resolved ones stay hidden until asked.
export function ContatosSite({ contatos, onChange }) {
  const [verResolvidos, setVerResolvidos] = useState(false);
  const [apagando, setApagando] = useState(null);
  const [busy, setBusy] = useState(null);
  const [erro, setErro] = useState("");
  const resolvidos = contatos.filter(c => c.situacao === "resolvido").length;
  const lista = verResolvidos ? contatos : contatos.filter(c => c.situacao !== "resolvido");

  const fazer = async (id, acao, proximo) => {
    setBusy(id); setErro("");
    try { await acao(); onChange(proximo); setApagando(null); }
    catch (error) { setErro(contatoSiteErrorMessage(error)); }
    setBusy(null);
  };
  const mudar = (id, situacao) => fazer(id, () => mudarSituacaoContato(id, situacao), prev => prev.map(c => (c.id === id ? { ...c, situacao } : c)));
  const apagar = id => fazer(id, () => apagarContatoSite(id), prev => prev.filter(c => c.id !== id));

  if (!contatos.length) return null;
  return (
    <section className="aef-rh__panel aef-contatos" aria-labelledby="contatos-titulo">
      <div className="aef-contatos__head">
        <div>
          <h2 id="contatos-titulo" className="aef-rh__h2">Contatos do site</h2>
          <p className="aef-rh__row-sub">Quem preencheu o formulário de doação ou de parceria. A pessoa também pode ter mandado o e-mail.</p>
        </div>
        {resolvidos > 0 && <button type="button" className="aef-rh__btn aef-rh__btn--outline" aria-pressed={verResolvidos} onClick={() => setVerResolvidos(v => !v)}>{verResolvidos ? "Esconder resolvidos" : `Ver resolvidos (${resolvidos})`}</button>}
      </div>
      {erro && <p className="aef-rh__row-alert aef-contatos__erro" role="alert">{erro}</p>}
      {!lista.length && <p className="aef-rh__row-sub aef-contatos__erro">Nenhum contato esperando resposta.</p>}
      <ul className="aef-rh__forms">
        {lista.map(c => {
          const digitos = c.telefone.replace(/\D/g, "");
          const zap = digitos.length <= 11 ? "55" + digitos : digitos;
          return (
            <li key={c.id} className="aef-rh__record">
              <div className="aef-rh__record-head">
                <div className="min-w-0">
                  <div className="aef-rh__record-name">{c.nome}{c.empresa && ` · ${c.empresa}`}</div>
                  <div className="aef-rh__row-sub">{c.formulario === "parceria" ? "Parceria" : "Doação"}{c.interesse && `: ${c.interesse}`} · {new Date(c.criadoEm).toLocaleDateString("pt-BR")}</div>
                </div>
                <span className="aef-rh__status" data-tone={CONTATO_SITUACAO[c.situacao].tone}>{CONTATO_SITUACAO[c.situacao].label}</span>
              </div>
              {c.mensagem && <p className="aef-rh__record-text aef-contatos__msg">{c.mensagem}</p>}
              <div className="aef-contatos__acoes">
                <a className="aef-rh__btn aef-rh__btn--primary" href={`https://wa.me/${zap}`} target="_blank" rel="noopener noreferrer">WhatsApp {formatarTelefone(c.telefone)}</a>
                {c.email && <a className="aef-rh__btn aef-rh__btn--outline" href={`mailto:${c.email}`}>{c.email}</a>}
                <select className="aef-rh__select" aria-label={`Situação de ${c.nome}`} value={c.situacao} disabled={busy === c.id} onChange={event => mudar(c.id, event.target.value)}>
                  {Object.entries(CONTATO_SITUACAO).map(([valor, cfg]) => <option key={valor} value={valor}>{cfg.label}</option>)}
                </select>
                {apagando === c.id
                  ? <><button type="button" className="aef-rh__btn aef-rh__btn--primary" disabled={busy === c.id} onClick={() => apagar(c.id)}>Apagar de vez</button><button type="button" className="aef-rh__btn aef-rh__btn--outline" onClick={() => setApagando(null)}>Cancelar</button></>
                  : <button type="button" className="aef-rh__btn aef-rh__btn--link" aria-label={`Apagar contato de ${c.nome}`} onClick={() => setApagando(c.id)}>Apagar</button>}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
