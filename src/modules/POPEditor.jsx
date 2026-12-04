import { useState } from "react";
import { Icon } from "@/components/Icon";

// POP (Procedimento Operacional Padrão) of one action: sections of tasks with who is in charge.
export const POP_SECOES = [
  { key: "cardapio", label: "Cardápio", comQtd: true },
  { key: "afazeres", label: "Afazeres Gerais" },
  { key: "procedimentos", label: "Procedimentos Pré e Pós Ação" },
  { key: "acao", label: "Durante a Ação" },
  { key: "financeiro", label: "Financeiro" },
  { key: "marketing", label: "Marketing" },
];

const tarefa = (item, extra = {}) => ({ item, responsavel: "", status: "pendente", ...extra });

// Starting point with what every action needs; the team edits it to fit.
export function popModelo(tipo) {
  const comida = ["Café de Rua", "Sopão da Noite", "Ceia de Natal"].includes(tipo);
  return {
    cardapio: comida ? [tarefa("Prato principal", { qtd: "" }), tarefa("Bebida", { qtd: "" }), tarefa("Sobremesa ou fruta", { qtd: "" })] : [],
    afazeres: [tarefa("Verificar inventário (garrafas, descartáveis, luvas, sacos de lixo)"), tarefa("Fazer as compras necessárias")],
    procedimentos: [
      tarefa("Abrir inscrições e divulgar o link"),
      tarefa("Realizar sorteio e divulgar a lista"),
      tarefa("Incluir os sorteados no grupo da ação"),
      tarefa("Ministrar capacitação"),
      tarefa("Dividir carros"),
      tarefa("Devolver sobras e materiais ao estoque"),
    ],
    acao: [tarefa("Ponto de encontro e horário"), tarefa("Lista de presença")],
    financeiro: [tarefa("Fazer compras"), tarefa("Guardar notas e comprovantes")],
    marketing: [tarefa("Bater fotos"), tarefa("Cobertura durante a ação")],
  };
}

const copia = pop => JSON.parse(JSON.stringify(pop));
// drop empty rows and keep every section present
const limpo = pop => Object.fromEntries(POP_SECOES.map(s => [s.key, (pop[s.key] || [])
  .map(t => ({ ...t, item: (t.item || "").trim(), responsavel: (t.responsavel || "").trim(), ...(s.comQtd ? { qtd: (t.qtd || "").trim() } : {}) }))
  .filter(t => t.item)]));

export function POPEditor({ inicial, pessoas = [], onSalvar, onCancelar }) {
  const [rascunho, setRascunho] = useState(() => {
    const base = copia(inicial);
    POP_SECOES.forEach(s => { base[s.key] = base[s.key] || []; });
    return base;
  });
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");

  const mudar = (secao, i, campo, valor) => setRascunho(p => ({ ...p, [secao]: p[secao].map((t, j) => (j === i ? { ...t, [campo]: valor } : t)) }));
  const adicionar = (secao, comQtd) => setRascunho(p => ({ ...p, [secao]: [...p[secao], tarefa("", comQtd ? { qtd: "" } : {})] }));
  const remover = (secao, i) => setRascunho(p => ({ ...p, [secao]: p[secao].filter((_, j) => j !== i) }));
  const mover = (secao, i, d) => setRascunho(p => {
    const lista = [...p[secao]];
    const j = i + d;
    if (j < 0 || j >= lista.length) return p;
    [lista[i], lista[j]] = [lista[j], lista[i]];
    return { ...p, [secao]: lista };
  });

  const salvar = async () => {
    const final = limpo(rascunho);
    if (!Object.values(final).some(l => l.length)) { setErro("Escreva pelo menos uma tarefa."); return; }
    setBusy(true); setErro("");
    try { await onSalvar(final); } catch (error) { setErro(error?.message || "Não foi possível salvar o POP."); setBusy(false); }
  };

  return (
    <div className="aef-ops__panel aef-ops__panel--pad aef-ops__stack">
      <p className="aef-ops__hint" style={{ marginTop: 0 }}>
        Escreva as tarefas de cada parte da ação e quem cuida de cada uma. Linhas sem texto são descartadas ao salvar.
      </p>
      <datalist id="pop-pessoas">{pessoas.map(p => <option key={p} value={p} />)}</datalist>
      {POP_SECOES.map(s => (
        <section key={s.key} className="aef-ops__stack" style={{ gap: "var(--space-xs)" }} aria-labelledby={`pop-ed-${s.key}`}>
          <h3 id={`pop-ed-${s.key}`} className="aef-ops__h3">{s.label} <span className="aef-ops__count">{rascunho[s.key].length}</span></h3>
          {rascunho[s.key].map((t, i) => (
            <div key={i} style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
              <input className="aef-ops__input" style={{ flex: "3 1 220px" }} aria-label={`${s.label}: tarefa ${i + 1}`} placeholder={s.comQtd ? "Ex.: Café com leite" : "Ex.: Verificar pães"}
                value={t.item} onChange={e => mudar(s.key, i, "item", e.target.value)} />
              {s.comQtd && (
                <input className="aef-ops__input" style={{ flex: "1 1 90px" }} aria-label={`${s.label}: quantidade ${i + 1}`} placeholder="Qtd. Ex.: 20L"
                  value={t.qtd || ""} onChange={e => mudar(s.key, i, "qtd", e.target.value)} />
              )}
              <input className="aef-ops__input" style={{ flex: "2 1 150px" }} list="pop-pessoas" autoComplete="off" aria-label={`${s.label}: responsável ${i + 1}`} placeholder="Responsável"
                value={t.responsavel || ""} onChange={e => mudar(s.key, i, "responsavel", e.target.value)} />
              <span style={{ display: "flex", gap: 2 }}>
                <button type="button" className="aef-ops__icon-btn" aria-label="Subir tarefa" disabled={i === 0} onClick={() => mover(s.key, i, -1)}>
                  <span style={{ display: "inline-flex", transform: "rotate(-90deg)" }}><Icon name="chevronRight" size={15} /></span>
                </button>
                <button type="button" className="aef-ops__icon-btn" aria-label="Descer tarefa" disabled={i === rascunho[s.key].length - 1} onClick={() => mover(s.key, i, 1)}>
                  <span style={{ display: "inline-flex", transform: "rotate(90deg)" }}><Icon name="chevronRight" size={15} /></span>
                </button>
                <button type="button" className="aef-ops__icon-btn" aria-label={`Tirar ${t.item || "tarefa"}`} onClick={() => remover(s.key, i)}>
                  <Icon name="trash" size={15} />
                </button>
              </span>
            </div>
          ))}
          <div>
            <button type="button" className="aef-ops__btn aef-ops__btn--quiet" onClick={() => adicionar(s.key, s.comQtd)}>+ Adicionar em {s.label}</button>
          </div>
        </section>
      ))}
      {erro && <p className="aef-ops__error" role="alert">{erro}</p>}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
        <button type="button" className="aef-ops__btn aef-ops__btn--outline" disabled={busy} onClick={onCancelar}>Cancelar</button>
        <button type="button" className="aef-ops__btn aef-ops__btn--primary" disabled={busy} onClick={salvar}>{busy ? "Salvando…" : "Salvar POP"}</button>
      </div>
    </div>
  );
}
