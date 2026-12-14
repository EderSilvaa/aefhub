import { useState } from "react";
import { Icon } from "@/components/Icon";
import { copiarTexto } from "@/lib/copiar";
import { estoquePorNome, useEstoque } from "@/modules/Inventario";

// POP (Procedimento Operacional Padrão) of one action, in the shape the team works in:
// the route of the day (time · what · where), the functions (who does what, with their tasks)
// and, for food actions, the menu. Routine actions (Café de Rua, Sopão) start from the last
// action of the same type, so the POP evolves with the team instead of being fixed.
// Stored in acoes.pop as { versao: 2, turno, roteiro, funcoes, cardapio, origem }.

export const TURNOS = ["Manhã", "Tarde", "Noite", "Dia todo"];
export const FUNCOES_SUGERIDAS = ["Coordenação", "Cozinha", "Motoristas", "Distribuição", "Acolhimento", "Segurança", "Fotos", "Limpeza e estoque", "Compras", "Montagem", "Recepção", "Brincadeiras"];

const t = item => ({ item, status: "pendente" });
const fn = (nome, tarefas) => ({ nome, pessoas: [], tarefas: tarefas.map(t) });
const r = (hora, oque, local = "") => ({ hora, oque, local });
const c = (item, qtd) => ({ item, qtd, responsavel: "", status: "pendente" });

const ANTES = ["Abrir inscrições e fazer o sorteio", "Montar o grupo da ação no WhatsApp", "Passar as orientações (capacitação)", "Dividir os carros", "Fazer a lista de presença"];
const FOTOS = ["Registrar a ação sem mostrar rosto sem permissão", "Mandar as fotos para o Marketing"];

const MODELOS = {
  "Café de Rua": () => ({
    turno: "Manhã",
    roteiro: [r("05:00", "Preparo do café e montagem dos pães", "Base"), r("06:00", "Encontro da equipe e saída dos carros"), r("06:30", "1ª parada"), r("07:15", "2ª parada"), r("08:00", "3ª parada"), r("09:00", "Retorno, limpeza e devolução do material", "Base")],
    funcoes: [
      fn("Coordenação", [...ANTES, "Definir as paradas do dia"]),
      fn("Cozinha", ["Preparar o café com leite", "Montar os pães", "Separar as frutas", "Encher as garrafas térmicas"]),
      fn("Motoristas", ["Levar equipe e material", "Seguir o roteiro das paradas"]),
      fn("Distribuição", ["Servir com luva e touca", "Organizar a fila com calma", "Controlar copos e descartáveis"]),
      fn("Acolhimento", ["Conversar com quem chega", "Anotar quem precisa de ajuda (saúde, documentos)"]),
      fn("Fotos", FOTOS),
      fn("Limpeza e estoque", ["Recolher o lixo de cada parada", "Devolver garrafas e sobras ao inventário"]),
      fn("Compras", ["Comprar o que faltar", "Guardar notas e comprovantes"]),
    ],
    cardapio: [c("Café com leite", "20 L"), c("Pão com recheio", "200 un"), c("Fruta", "150 un"), c("Água", "2 fardos")],
  }),
  "Sopão da Noite": () => ({
    turno: "Noite",
    roteiro: [r("15:00", "Preparo da sopa", "Base"), r("18:30", "Encontro da equipe e divisão dos carros", "Base"), r("19:00", "Saída"), r("19:30", "1ª parada"), r("20:15", "2ª parada"), r("21:00", "3ª parada"), r("22:00", "Retorno, limpeza e volta para casa", "Base")],
    funcoes: [
      fn("Coordenação", [...ANTES, "Definir as paradas da noite", "Combinar a volta para casa de todo mundo"]),
      fn("Cozinha", ["Preparar a sopa", "Manter a sopa quente nas térmicas e panelões", "Levar conchas, potes e colheres"]),
      fn("Motoristas", ["Levar equipe e panelas", "Deixar cada voluntário em casa ou em local seguro na volta"]),
      fn("Distribuição", ["Servir a sopa quente com cuidado", "Entregar pão e colher", "Organizar a fila"]),
      fn("Acolhimento", ["Conversar com quem chega", "Anotar quem precisa de ajuda (saúde, documentos)"]),
      fn("Segurança", ["Ninguém fica sozinho: andar sempre em dupla", "Lanterna e celular carregado", "Ficar de olho no grupo nas paradas"]),
      fn("Fotos", FOTOS),
      fn("Limpeza e estoque", ["Recolher o lixo de cada parada", "Lavar e devolver panelas e térmicas"]),
      fn("Compras", ["Comprar os ingredientes", "Guardar notas e comprovantes"]),
    ],
    cardapio: [c("Sopa", "40 L"), c("Pão", "200 un"), c("Suco ou água", "20 L"), c("Potes e colheres", "200 un")],
  }),
  "Ceia de Natal": () => ({
    turno: "Noite",
    roteiro: [r("14:00", "Preparo da ceia", "Base"), r("17:00", "Montagem do espaço"), r("18:30", "Recepção das famílias"), r("19:30", "Ceia"), r("21:00", "Entrega dos presentes"), r("22:00", "Limpeza e retorno")],
    funcoes: [
      fn("Coordenação", [...ANTES, "Confirmar o local e a lista de famílias"]),
      fn("Cozinha", ["Preparar a ceia", "Montar os pratos"]),
      fn("Montagem", ["Arrumar mesas e decoração", "Montar a mesa dos presentes"]),
      fn("Recepção", ["Receber as famílias e conferir a lista", "Organizar a entrega dos presentes"]),
      fn("Brincadeiras", ["Atividades com as crianças"]),
      fn("Fotos", FOTOS),
      fn("Limpeza e estoque", ["Limpar o espaço", "Devolver o material ao inventário"]),
      fn("Compras", ["Comprar os ingredientes e presentes", "Guardar notas e comprovantes"]),
    ],
    cardapio: [c("Prato principal", ""), c("Acompanhamentos", ""), c("Sobremesa", ""), c("Bebida", "")],
  }),
};

const generico = () => ({
  turno: "",
  roteiro: [r("", "Encontro da equipe"), r("", "Início da ação"), r("", "Encerramento e limpeza")],
  funcoes: [
    fn("Coordenação", ANTES),
    fn("Logística", ["Separar o material no inventário", "Transporte da equipe e do material"]),
    fn("Fotos", FOTOS),
    fn("Compras", ["Comprar o que faltar", "Guardar notas e comprovantes"]),
  ],
  cardapio: [],
});

export const popModelo = tipo => ({ versao: 2, origem: "Modelo padrão", ...(MODELOS[tipo] || generico)() });
export const popVazio = () => ({ versao: 2, turno: "", roteiro: [], funcoes: [], cardapio: [] });

// Old POPs (fixed sections with a person per task) shown in the new shape: each section becomes a function.
const SECOES_ANTIGAS = [["afazeres", "Afazeres gerais"], ["procedimentos", "Antes e depois da ação"], ["acao", "Durante a ação"], ["financeiro", "Financeiro"], ["marketing", "Marketing"]];
export function popNormalizado(pop) {
  if (!pop) return null;
  if (pop.versao === 2) return { turno: "", roteiro: [], funcoes: [], cardapio: [], ...pop };
  return {
    versao: 2, turno: "", roteiro: [],
    funcoes: SECOES_ANTIGAS.filter(([k]) => (pop[k] || []).length).map(([k, nome]) => ({
      nome,
      pessoas: [...new Set(pop[k].flatMap(x => (x.responsavel || "").split(/\s*[/,]\s*/)).filter(Boolean))],
      tarefas: pop[k].map(x => ({ item: x.item, status: x.status || "pendente", ...(x.responsavel ? { responsavel: x.responsavel } : {}) })),
    })),
    cardapio: pop.cardapio || [],
  };
}

// Every task with a checkbox (menu items count too): for the progress bar here and on the Dashboard.
export const tarefasDoPop = pop => {
  const p = popNormalizado(pop);
  return p ? [...p.cardapio, ...p.funcoes.flatMap(f => f.tarefas)] : [];
};

// Copy of another action's POP for a new one: same route and functions, nothing done, nobody assigned yet.
export function popDeOutra(pop, rotulo) {
  const p = popNormalizado(pop);
  return {
    ...JSON.parse(JSON.stringify(p)), origem: rotulo,
    funcoes: p.funcoes.map(f => ({ nome: f.nome, pessoas: [], tarefas: f.tarefas.map(x => t(x.item)) })),
    cardapio: p.cardapio.map(x => ({ ...c(x.item, x.qtd || ""), ...(x.servir ? { servir: x.servir } : {}), ...(x.estoque ? { estoque: x.estoque } : {}) })),
  };
}

// Text for the action's WhatsApp group.
export function popParaWhatsApp(acao, pop) {
  const p = popNormalizado(pop);
  const marca = x => (x.status === "concluído" ? "✅" : "▫️");
  const linhas = [`*POP · ${acao.nome}*`, [acao.data, p.turno, acao.local].filter(Boolean).join(" · ")];
  if (p.roteiro.length) {
    linhas.push("", "*⏰ Roteiro*");
    p.roteiro.forEach(x => linhas.push(`${x.hora ? `*${x.hora}* ` : ""}${x.oque}${x.local ? ` (${x.local})` : ""}`));
  }
  if (p.funcoes.length) {
    linhas.push("", "*👥 Quem faz o quê*");
    p.funcoes.forEach(f => {
      linhas.push("", `*${f.nome}:* ${f.pessoas.length ? f.pessoas.join(", ") : "_falta gente_"}`);
      f.tarefas.forEach(x => linhas.push(`${marca(x)} ${x.item}${x.responsavel ? ` → _${x.responsavel}_` : ""}`));
    });
  }
  if (p.cardapio.length) {
    linhas.push("", "*🍽️ Cardápio*");
    p.cardapio.forEach(x => linhas.push(`${marca(x)} ${x.item}${x.servir ? `: ${x.servir}` : ""}${x.qtd && x.qtd !== "—" ? ` · ${x.qtd}` : ""}${x.responsavel ? ` → _${x.responsavel}_` : ""}`));
  }
  return linhas.join("\n");
}

function Check({ feito, rotulo, onToggle, disabled }) {
  return (
    <button type="button" className="aef-ops__check" aria-pressed={feito} aria-label={(feito ? "Desmarcar " : "Concluir ") + rotulo} onClick={onToggle} disabled={disabled}>
      {feito && <Icon name="check" size={12} strokeWidth={3} />}
    </button>
  );
}

function Tarefa({ x, podeMarcar, onToggle, lado, quem }) {
  const feito = x.status === "concluído";
  return (
    <li className="aef-ops__task" data-done={feito ? "true" : undefined}>
      <Check feito={feito} rotulo={x.item} disabled={!podeMarcar} onToggle={onToggle} />
      <div className="aef-ops__task-main">
        <div className="aef-ops__task-name">{x.item}</div>
        {quem || (x.responsavel && <div className="aef-ops__task-qty">{x.responsavel}</div>)}
      </div>
      {lado && <div className="aef-ops__task-owner">{lado}</div>}
    </li>
  );
}

// What will be served, typed right on the menu item; saved when leaving the field.
function OQueServir({ x, onSalvar }) {
  const [texto, setTexto] = useState(x.servir || "");
  const [antes, setAntes] = useState(x.servir || "");
  if ((x.servir || "") !== antes) { setAntes(x.servir || ""); setTexto(x.servir || ""); }
  const salvar = () => { if (texto.trim() !== (x.servir || "")) onSalvar(texto); };
  return (
    <input className="aef-ops__input aef-pop__servir" aria-label={`O que vai ser servido: ${x.item}`} placeholder="O que vai ser servido?"
      value={texto} onChange={e => setTexto(e.target.value)} onBlur={salvar}
      onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }} />
  );
}

// Who does one task: the names already on it (× takes one off) and a list to add another;
// the function's people come first, then the rest of the team.
function QuemFaz({ x, f, pessoas, onMudar }) {
  const nomes = quemDaTarefa(x);
  const daFuncao = (f.pessoas || []).filter(n => !nomes.includes(n));
  const outras = pessoas.filter(n => !nomes.includes(n) && !daFuncao.includes(n));
  return (
    <div className="aef-pop__quem-linha">
      {nomes.map(n => (
        <span key={n} className="aef-pop__chip aef-pop__chip--mini">{n}
          <button type="button" aria-label={`Tirar ${n} de ${x.item}`} onClick={() => onMudar(n, false)}><Icon name="x" size={11} /></button>
        </span>
      ))}
      <select className="aef-pop__quem" data-vazio={nomes.length ? undefined : "true"} aria-label={`Quem faz: ${x.item}`} value=""
        onChange={e => { if (e.target.value) onMudar(e.target.value, true); }}>
        <option value="">{nomes.length ? "+ mais alguém" : "Quem faz? (ninguém ainda)"}</option>
        {daFuncao.length > 0 && <optgroup label={f.nome}>{daFuncao.map(n => <option key={n} value={n}>{n}</option>)}</optgroup>}
        {outras.length > 0 && <optgroup label="Outras pessoas">{outras.map(n => <option key={n} value={n}>{n}</option>)}</optgroup>}
      </select>
    </div>
  );
}

// One function: name, who, and the tasks (closed until tapped, so the list stays short on the phone).
// Whoever can edit the POP adds people and picks who does each task right here, without Editar.
function FuncaoCard({ f, podeMarcar, pessoas, onToggle, onPessoa, onQuem }) {
  const [aberta, setAberta] = useState(false);
  const feitas = f.tarefas.filter(x => x.status === "concluído").length;
  return (
    <article className="aef-ops__panel aef-pop__funcao" data-aberta={aberta || undefined}>
      <button type="button" className="aef-pop__funcao-cab" aria-expanded={aberta} onClick={() => setAberta(v => !v)} disabled={!f.tarefas.length && !podeMarcar}>
        <span className="aef-pop__funcao-txt">
          <strong>{f.nome}</strong>
          <span className="aef-pop__pessoas" data-vazio={f.pessoas.length ? undefined : "true"}>{f.pessoas.length ? f.pessoas.join(", ") : "Ninguém ainda"}</span>
        </span>
        {f.tarefas.length > 0 && <span className="aef-ops__pop-count" data-tone={feitas === f.tarefas.length ? "green" : undefined}>{feitas}/{f.tarefas.length}</span>}
        {(f.tarefas.length > 0 || podeMarcar) && <span className="aef-ops__chev" aria-hidden="true"><Icon name="chevronRight" size={16} /></span>}
      </button>
      {aberta && podeMarcar && (
        <div className="aef-pop__quem-funcao">
          <span className="aef-pop__quem-rotulo">Pessoas em {f.nome}</span>
          <Pessoas lista={f.pessoas || []} rotulo={f.nome} listaId="pop-pessoas-ver" onAdd={n => onPessoa(n, true)} onTirar={n => onPessoa(n, false)} />
        </div>
      )}
      {aberta && f.tarefas.length > 0 && (
        <ul className="aef-ops__tasks">
          {f.tarefas.map((x, i) => (
            <Tarefa key={i} x={x} podeMarcar={podeMarcar} onToggle={() => onToggle(i, x)}
              quem={podeMarcar ? <QuemFaz x={x} f={f} pessoas={pessoas} onMudar={(n, entra) => onQuem(i, x, n, entra)} /> : null} />
          ))}
        </ul>
      )}
    </article>
  );
}

// Read view: what the team opens on the phone before and during the action.
export function POPView({ acao, pop, podeMarcar, podeEditar, pessoas = [], onToggle, onPessoa, onQuem, onServir, onEditar }) {
  const p = popNormalizado(pop);
  const [aviso, setAviso] = useState("");
  const copiar = () => copiarTexto(popParaWhatsApp(acao, pop)).then(ok => {
    setAviso(ok ? "Copiado. É só colar no grupo da ação." : "Não deu para copiar neste aparelho.");
    setTimeout(() => setAviso(""), 3500);
  });
  const semGente = p.funcoes.filter(f => !f.pessoas.length).length;

  return (
    <div className="aef-pop">
      <div className="aef-pop__barra">
        <div className="aef-pop__info">
          {p.turno && <span className="aef-ops__tag" data-tone={p.turno === "Noite" ? "purple" : "amber"}>{p.turno}</span>}
          {semGente > 0 && <span className="aef-ops__tag" data-tone="red">{semGente === 1 ? "1 função sem gente" : `${semGente} funções sem gente`}</span>}
        </div>
        <div className="aef-pop__acoes">
          <button type="button" className="aef-ops__btn aef-ops__btn--outline" onClick={copiar}>Copiar p/ WhatsApp</button>
          {podeEditar && <button type="button" className="aef-ops__btn aef-ops__btn--primary" onClick={onEditar}>Editar</button>}
        </div>
      </div>
      {aviso && <p className="aef-ops__hint" role="status" style={{ marginTop: 0 }}>{aviso}</p>}
      {p.origem && <p className="aef-pop__origem">Começou do {p.origem === "Modelo padrão" ? "modelo padrão" : `POP de ${p.origem}`}.</p>}

      {p.roteiro.length > 0 && (
        <section className="aef-ops__panel aef-pop__bloco" aria-labelledby="pop-roteiro">
          <h3 id="pop-roteiro" className="aef-pop__h">Roteiro</h3>
          <ol className="aef-pop__roteiro">
            {p.roteiro.map((x, i) => (
              <li key={i}>
                <span className="aef-pop__hora">{x.hora || "—"}</span>
                <span className="aef-pop__passo"><strong>{x.oque}</strong>{x.local && <small>{x.local}</small>}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {p.funcoes.length > 0 && (
        <section aria-labelledby="pop-funcoes">
          <h3 id="pop-funcoes" className="aef-pop__h aef-pop__h--fora">Quem faz o quê</h3>
          {podeMarcar && <datalist id="pop-pessoas-ver">{pessoas.map(n => <option key={n} value={n} />)}</datalist>}
          <div className="aef-pop__funcoes">
            {p.funcoes.map((f, fi) => (
              <FuncaoCard key={fi} f={f} podeMarcar={podeMarcar} pessoas={pessoas}
                onToggle={(i, x) => onToggle("funcoes", fi, i, { funcao: f.nome, item: x.item, feito: x.status !== "concluído" })}
                onPessoa={(n, entra) => onPessoa(fi, f.nome, n, entra)}
                onQuem={(i, x, n, entra) => onQuem(fi, f.nome, i, x.item, n, entra)} />
            ))}
          </div>
        </section>
      )}

      {p.cardapio.length > 0 && (
        <section className="aef-ops__panel aef-pop__bloco" aria-labelledby="pop-cardapio">
          <h3 id="pop-cardapio" className="aef-pop__h">Cardápio</h3>
          <ul className="aef-ops__tasks">
            {p.cardapio.map((x, i) => (
              <Tarefa key={i} x={x} podeMarcar={podeMarcar} lado={x.qtd && x.qtd !== "—" ? x.qtd : ""} onToggle={() => onToggle("cardapio", null, i, { item: x.item, feito: x.status !== "concluído" })}
                quem={podeMarcar && onServir
                  ? <><OQueServir x={x} onSalvar={texto => onServir(i, x.item, texto)} />{x.responsavel && <div className="aef-ops__task-qty">{x.responsavel}</div>}</>
                  : (x.servir || x.responsavel) && <div className="aef-ops__task-qty">{[x.servir, x.responsavel].filter(Boolean).join(" · ")}</div>} />
            ))}
          </ul>
        </section>
      )}

      {!p.roteiro.length && !p.funcoes.length && !p.cardapio.length && (
        <p className="aef-ops__panel aef-ops__empty aef-ops__hint">O POP está vazio. Toque em Editar para montar o roteiro e as funções.</p>
      )}
    </div>
  );
}

// Changes to the POP, applied to whatever version is saved now (see mudarPop): the function and
// the task are found by name (the position is only a hint), so someone else's edit in the
// meantime doesn't send the change to the wrong place. Saved as version 2 from then on.
const clonarPop = pop => JSON.parse(JSON.stringify(popNormalizado(pop) || popVazio()));
const acharFuncao = (p, fi, nome) => (p.funcoes[fi] && p.funcoes[fi].nome === nome ? p.funcoes[fi] : p.funcoes.find(f => f.nome === nome));
const acharTarefa = (lista, i, item) => (lista[i] && lista[i].item === item ? lista[i] : lista.find(x => x.item === item));
const mesmoNome = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const quemDaTarefa = x => (x.responsavel || "").split(/\s*,\s*/).filter(Boolean);
const juntarQuem = (x, nomes) => { if (nomes.length) x.responsavel = nomes.join(", "); else delete x.responsavel; };

// alvo = { funcao, item, feito }: marks the task as done (feito true) or not done
export function marcarNoPop(pop, grupo, fi, i, alvo) {
  const p = clonarPop(pop);
  const lista = grupo === "cardapio" ? p.cardapio : acharFuncao(p, fi, alvo.funcao)?.tarefas;
  const x = lista && acharTarefa(lista, i, alvo.item);
  if (x) x.status = alvo.feito ? "concluído" : "pendente";
  return p;
}

// puts a person in a function (entra true) or takes them out (and off that function's tasks)
export function pessoaNaFuncao(pop, fi, funcao, pessoa, entra) {
  const p = clonarPop(pop);
  const f = acharFuncao(p, fi, funcao);
  if (!f) return p;
  f.pessoas = f.pessoas || [];
  if (entra) { if (!f.pessoas.some(n => mesmoNome(n, pessoa))) f.pessoas.push(pessoa.trim()); }
  else {
    f.pessoas = f.pessoas.filter(n => n !== pessoa);
    f.tarefas.forEach(x => juntarQuem(x, quemDaTarefa(x).filter(n => n !== pessoa)));
  }
  return p;
}

// what will be served in one menu item ("" = not decided yet)
export function servirNoCardapio(pop, i, item, texto) {
  const p = clonarPop(pop);
  const x = acharTarefa(p.cardapio, i, item);
  if (!x) return p;
  if (texto.trim()) x.servir = texto.trim(); else delete x.servir;
  return p;
}

// puts a person on one task (entra true) or takes them off; more than one person can share a task.
// Whoever takes a task also joins the function.
export function quemFazTarefa(pop, fi, funcao, i, item, pessoa, entra) {
  const p = clonarPop(pop);
  const f = acharFuncao(p, fi, funcao);
  const x = f && acharTarefa(f.tarefas, i, item);
  if (!x) return p;
  const nomes = quemDaTarefa(x);
  if (entra) {
    if (!nomes.some(n => mesmoNome(n, pessoa))) juntarQuem(x, [...nomes, pessoa]);
    f.pessoas = f.pessoas || [];
    if (!f.pessoas.some(n => mesmoNome(n, pessoa))) f.pessoas.push(pessoa);
  } else juntarQuem(x, nomes.filter(n => n !== pessoa));
  return p;
}

const limpar = p => ({
  ...p,
  roteiro: p.roteiro.map(x => ({ hora: x.hora || "", oque: (x.oque || "").trim(), local: (x.local || "").trim() })).filter(x => x.oque),
  funcoes: p.funcoes.map(f => ({ ...f, nome: f.nome.trim(), tarefas: f.tarefas.map(x => ({ ...x, item: x.item.trim() })).filter(x => x.item) })).filter(f => f.nome),
  cardapio: p.cardapio.map(x => {
    const { servir, ...resto } = x;
    return { ...resto, item: x.item.trim(), qtd: (x.qtd || "").trim(), ...((servir || "").trim() ? { servir: servir.trim() } : {}) };
  }).filter(x => x.item),
});

function Pessoas({ lista, onChange, onAdd, onTirar, rotulo, listaId = "pop-pessoas" }) {
  const [nova, setNova] = useState("");
  const add = () => {
    const nome = nova.trim();
    if (nome && !lista.some(n => n.toLowerCase() === nome.toLowerCase())) (onAdd ? onAdd(nome) : onChange([...lista, nome]));
    setNova("");
  };
  return (
    <div className="aef-pop__chips">
      {lista.map(n => (
        <span key={n} className="aef-pop__chip">{n}
          <button type="button" aria-label={`Tirar ${n} de ${rotulo}`} onClick={() => (onTirar ? onTirar(n) : onChange(lista.filter(x => x !== n)))}><Icon name="x" size={12} /></button>
        </span>
      ))}
      <input className="aef-ops__input aef-pop__chip-input" list={listaId} autoComplete="off" placeholder="+ pessoa" aria-label={`Adicionar pessoa em ${rotulo || "função"}`}
        value={nova} onChange={e => setNova(e.target.value)} onBlur={add}
        onKeyDown={e => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } }} />
    </div>
  );
}

const Lixeira = ({ rotulo, onClick }) => (
  <button type="button" className="aef-ops__icon-btn aef-pop__lixo" aria-label={rotulo} onClick={onClick}><Icon name="trash" size={15} /></button>
);

export function POPEditor({ inicial, pessoas = [], onSalvar, onCancelar }) {
  const [p, setP] = useState(() => JSON.parse(JSON.stringify(popNormalizado(inicial) || popVazio())));
  const invItens = useEstoque();
  const estoque = invItens ? estoquePorNome(invItens) : [];
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");

  const set = (campo, valor) => setP(x => ({ ...x, [campo]: valor }));
  const mudarLista = (campo, i, patch) => setP(x => ({ ...x, [campo]: x[campo].map((it, j) => (j === i ? { ...it, ...patch } : it)) }));
  const tirar = (campo, i) => setP(x => ({ ...x, [campo]: x[campo].filter((_, j) => j !== i) }));
  const mudarFuncao = (fi, patch) => mudarLista("funcoes", fi, patch);
  const mudarTarefa = (fi, i, item) => setP(x => ({ ...x, funcoes: x.funcoes.map((f, j) => (j === fi ? { ...f, tarefas: f.tarefas.map((tt, k) => (k === i ? { ...tt, item } : tt)) } : f)) }));
  const moverFuncao = (fi, d) => setP(x => {
    const l = [...x.funcoes]; const j = fi + d;
    if (j < 0 || j >= l.length) return x;
    [l[fi], l[j]] = [l[j], l[fi]];
    return { ...x, funcoes: l };
  });
  const faltam = FUNCOES_SUGERIDAS.filter(n => !p.funcoes.some(f => f.nome.trim().toLowerCase() === n.toLowerCase()));

  const salvar = async () => {
    const final = limpar(p);
    if (!final.roteiro.length && !final.funcoes.length && !final.cardapio.length) { setErro("Coloque pelo menos um horário, uma função ou um item."); return; }
    setBusy(true); setErro("");
    try { await onSalvar(final); } catch (error) { setErro(error?.message || "Não foi possível salvar o POP."); setBusy(false); }
  };

  return (
    <div className="aef-pop aef-pop--editor">
      <datalist id="pop-pessoas">{pessoas.map(n => <option key={n} value={n} />)}</datalist>

      <section className="aef-ops__panel aef-pop__bloco">
        <div className="aef-pop__h-linha">
          <h3 className="aef-pop__h">Roteiro</h3>
          <select className="aef-ops__select aef-pop__turno" aria-label="Turno" value={p.turno || ""} onChange={e => set("turno", e.target.value)}>
            <option value="">Turno</option>
            {TURNOS.map(x => <option key={x}>{x}</option>)}
          </select>
        </div>
        <p className="aef-ops__hint" style={{ marginTop: 0 }}>Horários e paradas do dia. Mude à vontade a cada ação.</p>
        {p.roteiro.map((x, i) => (
          <div key={i} className="aef-pop__linha-roteiro">
            <input className="aef-ops__input" type="time" aria-label={`Horário ${i + 1}`} value={x.hora} onChange={e => mudarLista("roteiro", i, { hora: e.target.value })} />
            <input className="aef-ops__input" aria-label={`O que acontece ${i + 1}`} placeholder="O que acontece" value={x.oque} onChange={e => mudarLista("roteiro", i, { oque: e.target.value })} />
            <input className="aef-ops__input" aria-label={`Local ${i + 1}`} placeholder="Onde (opcional)" value={x.local} onChange={e => mudarLista("roteiro", i, { local: e.target.value })} />
            <Lixeira rotulo={`Tirar o horário ${x.oque || i + 1}`} onClick={() => tirar("roteiro", i)} />
          </div>
        ))}
        <button type="button" className="aef-ops__btn aef-ops__btn--quiet" onClick={() => set("roteiro", [...p.roteiro, r("", "")])}>+ Horário ou parada</button>
      </section>

      <section>
        <h3 className="aef-pop__h aef-pop__h--fora">Quem faz o quê</h3>
        <div className="aef-pop__funcoes">
          {p.funcoes.map((f, fi) => (
            <article key={fi} className="aef-ops__panel aef-pop__funcao">
              <div className="aef-pop__funcao-topo">
                <input className="aef-ops__input aef-pop__funcao-nome" aria-label={`Nome da função ${fi + 1}`} placeholder="Nome da função" value={f.nome} onChange={e => mudarFuncao(fi, { nome: e.target.value })} />
                <button type="button" className="aef-ops__icon-btn" aria-label={`Subir ${f.nome || "função"}`} disabled={fi === 0} onClick={() => moverFuncao(fi, -1)}>
                  <span style={{ display: "inline-flex", transform: "rotate(-90deg)" }}><Icon name="chevronRight" size={15} /></span>
                </button>
                <Lixeira rotulo={`Tirar a função ${f.nome}`} onClick={() => tirar("funcoes", fi)} />
              </div>
              <Pessoas lista={f.pessoas} rotulo={f.nome} onChange={pessoasNovas => mudarFuncao(fi, { pessoas: pessoasNovas })} />
              {f.tarefas.map((x, i) => (
                <div key={i} className="aef-pop__linha">
                  <input className="aef-ops__input" aria-label={`${f.nome}: tarefa ${i + 1}`} placeholder="Tarefa" value={x.item} onChange={e => mudarTarefa(fi, i, e.target.value)} />
                  <Lixeira rotulo={`Tirar ${x.item || "tarefa"}`} onClick={() => mudarFuncao(fi, { tarefas: f.tarefas.filter((_, k) => k !== i) })} />
                </div>
              ))}
              <button type="button" className="aef-ops__btn aef-ops__btn--quiet" onClick={() => mudarFuncao(fi, { tarefas: [...f.tarefas, t("")] })}>+ Tarefa</button>
            </article>
          ))}
        </div>
        <div className="aef-pop__nova-funcao">
          <button type="button" className="aef-ops__btn aef-ops__btn--outline" onClick={() => set("funcoes", [...p.funcoes, fn("", [])])}>+ Nova função</button>
          {faltam.slice(0, 6).map(n => (
            <button key={n} type="button" className="aef-pop__sugestao" onClick={() => set("funcoes", [...p.funcoes, fn(n, [])])}>+ {n}</button>
          ))}
        </div>
      </section>

      <section className="aef-ops__panel aef-pop__bloco">
        <h3 className="aef-pop__h">Cardápio</h3>
        {p.cardapio.length === 0 && <p className="aef-ops__hint" style={{ marginTop: 0 }}>Só para ações com comida.</p>}
        {p.cardapio.map((x, i) => (
          <div key={i} className="aef-pop__linha aef-pop__linha--cardapio">
            <input className="aef-ops__input" aria-label={`Item ${i + 1}`} placeholder="Ex.: Café com leite" value={x.item} onChange={e => mudarLista("cardapio", i, { item: e.target.value })} />
            <input className="aef-ops__input" aria-label={`Quantidade ${i + 1}`} placeholder="Qtd." value={x.qtd || ""} onChange={e => mudarLista("cardapio", i, { qtd: e.target.value })} />
            <Lixeira rotulo={`Tirar ${x.item || "item"}`} onClick={() => tirar("cardapio", i)} />
            <input className="aef-ops__input aef-pop__servir-editor" aria-label={`${x.item || "Item"}: o que vai ser servido`} placeholder="O que vai ser servido? Ex.: arroz, frango e farofa" value={x.servir || ""} onChange={e => mudarLista("cardapio", i, { servir: e.target.value })} />
            {(estoque.length > 0 || x.estoque) && (
              <label className="aef-pop__estoque">
                <Icon name="box" size={14} />
                <select className="aef-ops__select" aria-label={`${x.item || "Item"}: sai do Inventário`} value={x.estoque || ""} onChange={e => mudarLista("cardapio", i, { estoque: e.target.value || undefined })}>
                  <option value="">Não sai do Inventário</option>
                  {x.estoque && !estoque.some(g => g.nome === x.estoque) && <option value={x.estoque}>{x.estoque} (acabou)</option>}
                  {estoque.map(g => <option key={g.nome} value={g.nome}>{g.nome} · tem {g.total} {g.unidade}</option>)}
                </select>
              </label>
            )}
          </div>
        ))}
        {estoque.length > 0 && p.cardapio.length > 0 && <p className="aef-ops__hint">Ligue o item ao Inventário e, ao finalizar a ação, a baixa já vem preenchida.</p>}
        <button type="button" className="aef-ops__btn aef-ops__btn--quiet" onClick={() => set("cardapio", [...p.cardapio, c("", "")])}>+ Item</button>
      </section>

      {erro && <p className="aef-ops__error" role="alert">{erro}</p>}
      <div className="aef-pop__salvar">
        <button type="button" className="aef-ops__btn aef-ops__btn--outline" disabled={busy} onClick={onCancelar}>Cancelar</button>
        <button type="button" className="aef-ops__btn aef-ops__btn--primary aef-ops__btn--grow" disabled={busy} onClick={salvar}>{busy ? "Salvando…" : "Salvar POP"}</button>
      </div>
    </div>
  );
}
