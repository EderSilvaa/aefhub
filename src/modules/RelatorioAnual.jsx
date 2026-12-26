import { useEffect, useMemo, useState } from "react";
import { listAcoes } from "@/data/acoes";
import { juridicoErrorMessage } from "@/data/juridico";
import { anoPadrao, anosComAcoes, dadosDoAno, pedidoRelatorioAnual } from "@/data/relatorioAnual";
import { copiarTexto } from "@/lib/copiar";

// Documentos > "Relatório Anual": what the year has so far and the ready request for Claude (art. 71).
export function RelatorioAnual({ docs, onVerRelatorios, onClose }) {
  const [acoes, setAcoes] = useState(null);
  const [ano, setAno] = useState("");
  const [erro, setErro] = useState("");
  const [copiado, setCopiado] = useState("");
  useEffect(() => {
    let alive = true;
    listAcoes().then(lista => { if (alive) { setAcoes(lista); setAno(anoPadrao(anosComAcoes(lista))); } })
      .catch(e => { if (alive) setErro(juridicoErrorMessage(e)); });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    const esc = e => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);
  const dados = useMemo(() => (acoes ? dadosDoAno(ano, acoes, docs) : null), [acoes, ano, docs]);
  const pedido = useMemo(() => (dados ? pedidoRelatorioAnual(dados) : ""), [dados]);
  const copiar = async () => setCopiado((await copiarTexto(pedido)) ? "ok" : "falhou");
  return (
    <div className="aef-jur__sheet-scrim" onClick={onClose}>
      <div className="aef-jur__sheet" role="dialog" aria-modal="true" aria-labelledby="jur-anual-t" onClick={e => e.stopPropagation()}>
        <div className="aef-jur__sheet-head">
          <h2 id="jur-anual-t" className="aef-jur__h2">Relatório Anual</h2>
          <button type="button" className="aef-jur__btn aef-jur__btn--ghost" onClick={onClose}>Fechar</button>
        </div>
        <div className="aef-jur__sheet-body">
          <p className="aef-jur__desc">O anuário da AEF (Regimento, art. 71). O Hub junta as ações e os Relatórios Finais do ano num pedido pronto, já com o modelo do documento. É só colar no Claude: ele escreve os textos e devolve o arquivo para baixar.</p>
          {erro && <p className="aef-jur__error" role="alert">{erro}</p>}
          {!dados && !erro && <p className="aef-jur__desc" role="status">Juntando os dados…</p>}
          {dados && (
            <>
              <div>
                <label className="aef-jur__label" htmlFor="jur-anual-ano">Ano</label>
                <select id="jur-anual-ano" className="aef-jur__select aef-jur__anual-ano" value={ano} onChange={e => { setAno(e.target.value); setCopiado(""); }}>
                  {(anosComAcoes(acoes).length ? anosComAcoes(acoes) : [ano]).map(a => <option key={a} value={a}>{a}</option>)}
                </select>
              </div>
              <dl className="aef-jur__anual-nums">
                <div><dt>Ações realizadas</dt><dd>{dados.feitas.length}</dd></div>
                <div><dt>Pessoas atendidas</dt><dd>{dados.atendidos.toLocaleString("pt-BR")}</dd></div>
                <div><dt>Relatórios Finais</dt><dd>{dados.comRelatorio} de {dados.feitas.length}</dd></div>
              </dl>
              {dados.semRelatorio.length > 0 && (
                <p className="aef-jur__anual-falta"><strong>Sem Relatório Final:</strong> {dados.semRelatorio.map(a => `${a.nome} (${a.data})`).join(", ")}. Entregue antes, para o documento sair completo.</p>
              )}
              {dados.abertas.length > 0 && (
                <p className="aef-jur__anual-falta"><strong>Ainda não finalizadas:</strong> {dados.abertas.map(a => `${a.nome} (${a.data})`).join(", ")}. Só entram como realizadas depois de finalizar.</p>
              )}
              <details className="aef-jur__anual-ver">
                <summary>Ver o pedido antes de copiar</summary>
                <textarea className="aef-jur__input" readOnly rows={12} value={pedido} aria-label="Pedido para o Claude" onFocus={e => e.target.select()} />
              </details>
              <p className="aef-jur__desc">Não vão nomes da equipe nem de voluntários, comprovantes ou ocorrências. Os textos dos relatórios vão como foram escritos: dê uma olhada antes. O Financeiro completa a prestação de contas.</p>
              {copiado === "ok" && <p className="aef-jur__anual-ok" role="status">Copiado! Abra uma conversa nova no Claude e cole.</p>}
              {copiado === "falhou" && <p className="aef-jur__error" role="alert">O navegador não deixou copiar. Abra "Ver o pedido antes de copiar", selecione tudo e copie.</p>}
            </>
          )}
        </div>
        <div className="aef-jur__sheet-foot">
          <button type="button" className="aef-jur__btn aef-jur__btn--outline" onClick={onVerRelatorios}>Ver os relatórios</button>
          <button type="button" className="aef-jur__btn aef-jur__btn--primary" disabled={!dados?.feitas.length} onClick={copiar}>{copiado === "ok" ? "Copiar de novo" : "Copiar pedido"}</button>
        </div>
      </div>
    </div>
  );
}