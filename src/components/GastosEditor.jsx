import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { lerComprovante } from "@/lib/lerComprovante";

// Expenses of the final report, each with its receipt (photo of the nota or Pix screenshot, or a PDF).
// The photo is read on the phone and fills value, date and store; the person checks and fixes.
// value: [{ id, descricao, loja, data, valor, arquivo (File, only in memory), arquivoNome, lido }]

const novoId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
export const brl = v => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const somaGastos = lista => Math.round((lista || []).reduce((s, g) => s + (Number(g.valor) || 0), 0) * 100) / 100;

const ETAPAS = { fila: "Esperando a vez…", qr: "Procurando o QR code da nota…", texto: "Lendo a nota…", loja: "Buscando o nome da loja…" };

function Miniatura({ arquivo }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!arquivo || !arquivo.type?.startsWith("image/")) return undefined;
    const u = URL.createObjectURL(arquivo);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [arquivo]);
  if (url) return <img className="aef-gasto__mini" src={url} alt="Comprovante" />;
  return <span className="aef-gasto__mini aef-gasto__mini--pdf" aria-hidden="true"><Icon name="file" size={20} /></span>;
}

export function GastosEditor({ value = [], onChange, idPrefix }) {
  const lista = value || [];
  const atual = useRef(lista);
  atual.current = lista;
  // the reading finishes seconds later: it must use the latest onChange (with the latest answers), not the one from when it started
  const avisar = useRef(onChange);
  avisar.current = onChange;
  const [lendo, setLendo] = useState({}); // id → etapa
  const [primeira, setPrimeira] = useState(false);
  const inputs = useRef({});

  const mudar = (id, patch) => avisar.current(atual.current.map(g => (g.id === id ? { ...g, ...patch } : g)));
  const tirar = id => avisar.current(atual.current.filter(g => g.id !== id));

  const ler = async (id, arquivo) => {
    if (!arquivo.type.startsWith("image/")) return;
    if (!localStorage.getItem("aef_leitor_nota_ok")) setPrimeira(true);
    setLendo(l => ({ ...l, [id]: "fila" }));
    try {
      const r = await lerComprovante(arquivo, etapa => setLendo(l => ({ ...l, [id]: etapa })));
      try { localStorage.setItem("aef_leitor_nota_ok", "1"); } catch { /* private mode */ }
      const g = atual.current.find(x => x.id === id);
      if (g && r.lido) {
        // fills only what is still blank: never overwrites what the person typed
        const achou = r.valor || r.data || r.loja;
        const patch = { lido: achou ? true : "erro" };
        if (!g.valor && r.valor) patch.valor = r.valor;
        if (!g.data && r.data) patch.data = r.data;
        if (!g.loja && r.loja) patch.loja = r.loja;
        if (!g.descricao && r.tipo === "pix") patch.descricao = "Pix";
        mudar(id, patch);
      }
    } catch {
      mudar(id, { lido: "erro" });
    }
    setPrimeira(false);
    setLendo(l => { const n = { ...l }; delete n[id]; return n; });
  };

  const anexar = (id, file) => {
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) { alert("O arquivo tem mais de 20 MB."); return; }
    if (id) {
      mudar(id, { arquivo: file, arquivoNome: file.name, lido: false });
      ler(id, file);
    } else {
      const g = { id: novoId(), descricao: "", loja: "", data: "", valor: "", arquivo: file, arquivoNome: file.name };
      onChange([...atual.current, g]);
      ler(g.id, file);
    }
  };

  const escolher = id => inputs.current[id || "novo"]?.click();
  const inputArquivo = id => (
    <input ref={el => { inputs.current[id || "novo"] = el; }} type="file" accept="image/*,application/pdf" hidden
      onChange={e => { anexar(id, e.target.files?.[0]); e.target.value = ""; }} />
  );

  return (
    <fieldset className="aef-ops__field aef-ops__fieldset aef-gastos">
      <legend className="aef-ops__label">Gastos e comprovantes</legend>
      <p className="aef-ops__hint" style={{ marginTop: 0 }}>Tire foto da nota ou escolha o print do Pix: o Hub lê o valor, a data e a loja. Confira antes de gerar. As fotos vão no PDF do relatório.</p>

      {lista.map((g, i) => {
        const etapa = lendo[g.id];
        const pre = `${idPrefix}-g${i}`;
        return (
          <div key={g.id} className="aef-gasto">
            <div className="aef-gasto__topo">
              {g.arquivo ? (
                <button type="button" className="aef-gasto__anexo" onClick={() => escolher(g.id)} aria-label="Trocar comprovante">
                  <Miniatura arquivo={g.arquivo} />
                </button>
              ) : g.arquivoNome ? (
                <span className="aef-gasto__mini aef-gasto__mini--pdf" aria-hidden="true"><Icon name="file" size={20} /></span>
              ) : (
                <button type="button" className="aef-gasto__anexo aef-gasto__anexo--vazio" onClick={() => escolher(g.id)} aria-label="Anexar comprovante">
                  <Icon name="camera" size={18} />
                </button>
              )}
              {inputArquivo(g.id)}
              <div className="aef-gasto__status">
                {etapa ? (
                  <span className="aef-gasto__lendo" role="status"><span className="aef-gasto__spin" aria-hidden="true" />{ETAPAS[etapa] || "Lendo…"}</span>
                ) : g.lido === true ? (
                  <span className="aef-gasto__ok">Lido da foto: confira</span>
                ) : g.lido === "erro" ? (
                  <span className="aef-gasto__erro">Não deu para ler. Preencha à mão.</span>
                ) : g.arquivoNome ? (
                  <span className="aef-gasto__nome">{g.arquivoNome}</span>
                ) : (
                  <span className="aef-gasto__nome">Sem comprovante</span>
                )}
                {primeira && etapa && <small>Na primeira vez o leitor é baixado (uns 6 MB). Depois fica no celular.</small>}
              </div>
              <button type="button" className="aef-ops__icon-btn" aria-label={`Tirar o gasto ${g.descricao || i + 1}`} onClick={() => tirar(g.id)}>
                <Icon name="trash" size={15} />
              </button>
            </div>
            <div className="aef-gasto__campos">
              <label className="aef-gasto__campo aef-gasto__campo--largo">
                <span>O que foi</span>
                <input id={`${pre}-o`} className="aef-ops__input" placeholder="Ex.: pães, gás, transporte" value={g.descricao} onChange={e => mudar(g.id, { descricao: e.target.value })} />
              </label>
              <label className="aef-gasto__campo aef-gasto__campo--largo">
                <span>Onde (loja ou quem recebeu)</span>
                <input className="aef-ops__input" placeholder="Ex.: Padaria Bom Pão" value={g.loja} onChange={e => mudar(g.id, { loja: e.target.value })} />
              </label>
              <label className="aef-gasto__campo">
                <span>Data</span>
                <input className="aef-ops__input" type="date" value={g.data || ""} onChange={e => mudar(g.id, { data: e.target.value })} />
              </label>
              <label className="aef-gasto__campo">
                <span>Valor (R$)</span>
                <input className="aef-ops__input" type="number" min="0" step="0.01" inputMode="decimal" placeholder="0,00" value={g.valor ?? ""} onChange={e => mudar(g.id, { valor: e.target.value === "" ? "" : Number(e.target.value) })} />
              </label>
            </div>
          </div>
        );
      })}

      {inputArquivo(null)}
      <div className="aef-gastos__add">
        <button type="button" className="aef-ops__btn aef-ops__btn--primary" onClick={() => escolher(null)}>
          <span aria-hidden="true"><Icon name="camera" size={15} /></span>Gasto com comprovante
        </button>
        <button type="button" className="aef-ops__btn aef-ops__btn--quiet" onClick={() => onChange([...lista, { id: novoId(), descricao: "", loja: "", data: "", valor: "" }])}>
          <span aria-hidden="true"><Icon name="plus" size={15} /></span>Sem comprovante
        </button>
      </div>
      {lista.length > 0 && <p className="aef-gastos__total">Total dos gastos: <strong>{brl(somaGastos(lista))}</strong></p>}
    </fieldset>
  );
}
