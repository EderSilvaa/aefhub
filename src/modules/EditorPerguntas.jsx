import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { TIPOS_PERGUNTA, tipoPerguntaLabel } from "@/data/inscricoes";

const NOVA = { texto: "", opcoes: "", obrigatoria: false };

// Extra questions on the action's public sign-up page (saved in acoes.formulario).
// With onChange instead of onSave it reports every change and has no save button (RH evaluation pages).
export function EditorPerguntas({ perguntas, busy, onSave, onChange, tipos = TIPOS_PERGUNTA, titulo = "Perguntas extras",
  dica = "Além de nome, WhatsApp, nascimento, gênero e contato de emergência, que todo formulário já pede." }) {
  const [lista, setLista] = useState(perguntas);
  const avisar = useRef(onChange);
  avisar.current = onChange;
  const primeira = useRef(true);
  useEffect(() => {
    if (primeira.current) { primeira.current = false; return; }
    avisar.current?.(lista);
  }, [lista]);
  const rotuloTipo = id => tipos.find(([key]) => key === id)?.[1] || tipoPerguntaLabel(id);
  const [nova, setNova] = useState(null);
  const [erro, setErro] = useState("");
  const mudou = JSON.stringify(lista) !== JSON.stringify(perguntas);
  const comOpcoes = tipo => tipo === "uma" || tipo === "varias";

  const adicionar = () => {
    setErro("");
    const texto = nova.texto.trim();
    if (texto.length < 3) return setErro("Escreva a pergunta.");
    const opcoes = comOpcoes(nova.tipo) ? [...new Set(nova.opcoes.split("\n").map(o => o.trim()).filter(Boolean))] : undefined;
    if (opcoes && opcoes.length < 2) return setErro("Coloque pelo menos duas opções, uma por linha.");
    setLista(prev => [...prev, { id: `q${Date.now().toString(36)}`, texto, tipo: nova.tipo, obrigatoria: nova.obrigatoria, ...(opcoes ? { opcoes } : {}) }]);
    setNova(null);
  };
  const mover = (idx, delta) => setLista(prev => {
    const next = [...prev];
    const [item] = next.splice(idx, 1);
    next.splice(idx + delta, 0, item);
    return next;
  });

  return (
    <div className="aef-ops__field">
      <span className="aef-ops__label">{titulo}</span>
      {dica && <p className="aef-ops__hint" style={{ marginTop: 0 }}>{dica}</p>}
      {lista.length > 0 && (
        <ul className="aef-ops__people aef-perg__list">
          {lista.map((q, idx) => (
            <li key={q.id} className="aef-ops__person">
              <div className="aef-ops__person-main">
                <div className="aef-ops__person-name">{q.texto}{q.obrigatoria && <span className="aef-ops__tag">Obrigatória</span>}</div>
                <div className="aef-ops__meta">
                  <span>{rotuloTipo(q.tipo)}</span>
                  {q.opcoes && <span>{q.opcoes.join(" · ")}</span>}
                </div>
              </div>
              <div className="aef-perg__btns">
                <button type="button" className="aef-ops__icon-btn" disabled={idx === 0} aria-label={`Subir: ${q.texto}`} onClick={() => mover(idx, -1)}>↑</button>
                <button type="button" className="aef-ops__icon-btn" disabled={idx === lista.length - 1} aria-label={`Descer: ${q.texto}`} onClick={() => mover(idx, 1)}>↓</button>
                <button type="button" className="aef-ops__icon-btn" aria-label={`Remover: ${q.texto}`} onClick={() => setLista(prev => prev.filter(x => x.id !== q.id))}>
                  <Icon name="trash" size={14} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {nova ? (
        <div className="aef-perg__form">
          <div className="aef-ops__field">
            <label className="aef-ops__label" htmlFor="perg-texto">Pergunta</label>
            <input id="perg-texto" className="aef-ops__input" value={nova.texto} maxLength={200} onChange={e => setNova(n => ({ ...n, texto: e.target.value }))} placeholder="Ex.: Você tem carro e pode dar carona?" />
          </div>
          <div className="aef-ops__field">
            <label className="aef-ops__label" htmlFor="perg-tipo">Tipo de resposta</label>
            <select id="perg-tipo" className="aef-ops__input" value={nova.tipo} onChange={e => setNova(n => ({ ...n, tipo: e.target.value }))}>
              {tipos.map(([id, texto]) => <option key={id} value={id}>{texto}</option>)}
            </select>
          </div>
          {comOpcoes(nova.tipo) && (
            <div className="aef-ops__field">
              <label className="aef-ops__label" htmlFor="perg-opcoes">Opções (uma por linha)</label>
              <textarea id="perg-opcoes" className="aef-ops__textarea" rows={4} value={nova.opcoes} onChange={e => setNova(n => ({ ...n, opcoes: e.target.value }))} placeholder={"P\nM\nG\nGG"} />
            </div>
          )}
          <label className="aef-ops__checkline">
            <input type="checkbox" checked={nova.obrigatoria} onChange={e => setNova(n => ({ ...n, obrigatoria: e.target.checked }))} />
            Resposta obrigatória
          </label>
          {erro && <p className="aef-ops__error" role="alert">{erro}</p>}
          <div className="aef-ops__row-btns">
            <button type="button" className="aef-ops__btn aef-ops__btn--outline" onClick={() => { setNova(null); setErro(""); }}>Cancelar</button>
            <button type="button" className="aef-ops__btn aef-ops__btn--primary" onClick={adicionar}>Adicionar pergunta</button>
          </div>
        </div>
      ) : (
        <button type="button" className="aef-ops__btn aef-ops__btn--outline" onClick={() => setNova({ ...NOVA, tipo: tipos[0][0] })}>+ Nova pergunta</button>
      )}

      {mudou && !onChange && (
        <div className="aef-ops__row-btns">
          <button type="button" className="aef-ops__btn aef-ops__btn--primary" disabled={busy} onClick={() => onSave(lista)}>Salvar perguntas</button>
          <button type="button" className="aef-ops__btn aef-ops__btn--outline" disabled={busy} onClick={() => setLista(perguntas)}>Desfazer</button>
        </div>
      )}
    </div>
  );
}

export default EditorPerguntas;
