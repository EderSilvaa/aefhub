import { useEffect, useState } from "react";
import { juridicoErrorMessage } from "@/data/juridico";
import { LINK_TRANSPARENCIA, publicarNoSite, tirarDoSite, versaoPublica } from "@/data/transparencia";

const brl = v => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// Documentos > a Relatório Final > "Publicar no site": shows exactly what will be public before sending.
export function PublicarNoSite({ doc, publicado, onMudou, onClose }) {
  const [versao, setVersao] = useState(null);
  const [conferi, setConferi] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const [feito, setFeito] = useState("");
  const jaNoSite = publicado?.conteudo;

  useEffect(() => {
    let alive = true;
    versaoPublica(doc).then(v => {
      if (!alive) return;
      // already on the site: start from the texts that were reviewed, not from the internal ones
      setVersao(jaNoSite ? { ...v, conteudo: { ...v.conteudo, local: jaNoSite.local || "", resumo: jaNoSite.resumo || "" } } : v);
    }).catch(e => { if (alive) setErro(juridicoErrorMessage(e)); });
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.id]);
  useEffect(() => {
    const esc = e => { if (e.key === "Escape" && !ocupado) onClose(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose, ocupado]);

  const c = versao?.conteudo;
  const mudar = campo => e => { setConferi(false); setFeito(""); setVersao(v => ({ ...v, conteudo: { ...v.conteudo, [campo]: e.target.value } })); };
  const fazer = async (acao, aviso) => {
    setOcupado(true); setErro(""); setFeito("");
    try { onMudou(await acao()); setFeito(aviso); setConferi(false); } catch (e) { setErro(juridicoErrorMessage(e)); }
    setOcupado(false);
  };
  const tirar = () => {
    if (confirm("Tirar este relatório do site? O documento continua aqui no Hub, e dá para publicar de novo.")) fazer(() => tirarDoSite(doc.acaoId), "Saiu do site.");
  };
  const linhas = c ? [
    ["Pessoas atendidas", c.publico], ["Voluntários", c.voluntarios],
    ["Servido ou entregue", c.servido.filter(s => s.item.trim()).map(s => (s.qtd ? `${s.item}: ${s.qtd}` : s.item)).join(", ")],
    ["Receitas", c.receitas == null ? null : brl(c.receitas)], ["Despesas", c.despesas == null ? null : brl(c.despesas)],
  ].filter(([, v]) => v != null && v !== "") : [];

  return (
    <div className="aef-jur__sheet-scrim" onClick={() => { if (!ocupado) onClose(); }}>
      <div className="aef-jur__sheet" role="dialog" aria-modal="true" aria-labelledby="jur-site-t" onClick={e => e.stopPropagation()}>
        <div className="aef-jur__sheet-head">
          <h2 id="jur-site-t" className="aef-jur__h2">{publicado ? "Relatório no site" : "Publicar no site"}</h2>
          <button type="button" className="aef-jur__btn aef-jur__btn--ghost" disabled={ocupado} onClick={onClose}>Fechar</button>
        </div>
        <div className="aef-jur__sheet-body">
          <p className="aef-jur__desc">Isto é o que <strong>qualquer pessoa na internet</strong> vai ver na aba Transparência do site. Nomes da equipe, faltas, comprovantes e ocorrências não vão.</p>
          {!versao && !erro && <p className="aef-jur__desc" role="status">Montando a versão pública…</p>}
          {c && (
            <>
              <div className="aef-jur__site-ficha">
                <strong>{versao.nome}</strong><span>{versao.data}</span>
                <dl>{linhas.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
              </div>
              <div className="aef-jur__field">
                <label className="aef-jur__label" htmlFor="jur-site-local">Lugar</label>
                <input id="jur-site-local" className="aef-jur__input aef-jur__site-lugar" maxLength={120} value={c.local} onChange={mudar("local")} />
              </div>
              <div className="aef-jur__field">
                <label className="aef-jur__label" htmlFor="jur-site-resumo">Como foi</label>
                <textarea id="jur-site-resumo" className="aef-jur__input aef-jur__site-texto" rows={6} maxLength={3000} value={c.resumo} onChange={mudar("resumo")} />
                <p className="aef-jur__field-note">O que você mudar aqui muda só no site. O relatório do Hub fica igual.</p>
              </div>
              <label className="aef-jur__toggle">
                <input type="checkbox" checked={conferi} onChange={e => setConferi(e.target.checked)} />
                <span><span className="aef-jur__toggle-title">Li tudo e pode ir para o site</span><br /><span className="aef-jur__toggle-note">Sem nome, endereço, telefone ou dado de saúde de alguém.</span></span>
              </label>
            </>
          )}
          {feito && <p className="aef-jur__anual-ok" role="status">{feito} <a href={LINK_TRANSPARENCIA} target="_blank" rel="noopener noreferrer">Abrir a Transparência</a></p>}
          {erro && <p className="aef-jur__error" role="alert">{erro}</p>}
        </div>
        <div className="aef-jur__sheet-foot">
          {publicado
            ? <button type="button" className="aef-jur__btn aef-jur__btn--outline" disabled={ocupado} onClick={tirar}>Tirar do site</button>
            : <button type="button" className="aef-jur__btn aef-jur__btn--outline" disabled={ocupado} onClick={onClose}>Cancelar</button>}
          <button type="button" className="aef-jur__btn aef-jur__btn--primary" disabled={!conferi || ocupado} onClick={() => fazer(() => publicarNoSite(doc, c), "Está no site.")}>{ocupado ? "Aguarde…" : publicado ? "Atualizar" : "Publicar"}</button>
        </div>
      </div>
    </div>
  );
}
