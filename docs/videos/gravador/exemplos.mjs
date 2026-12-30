// Exemplos inventados que entram só no navegador da gravação (o código do Hub não muda).
const vol = (v, i) => ({ id: 500 + i, acao_id: "demo-1", voluntario_id: v, membro_id: null, papel: "voluntario", presenca: null, coordena: false });
const org = (m, i, coordena) => ({ id: 520 + i, acao_id: "demo-1", voluntario_id: null, membro_id: m, papel: "organizador", presenca: null, coordena });
const equipe = [vol("(91) 98123-4501", 0), vol("(91) 98123-4502", 1), vol("(91) 98123-4503", 2), org(4, 0, true), org(5, 1, false),
  ...[vol("(91) 98123-4501", 40), vol("(91) 98123-4503", 41), vol("(91) 98123-4504", 42), vol("(91) 98123-4505", 43)].map(p => ({ ...p, acao_id: "demo-2", presenca: "presente" }))];
export const PLANO = {
  objetivo: "Servir café da manhã e conversar com quem vive nas ruas do centro.", publico: "Pessoas em situação de rua do centro de Belém", beneficiarios: 180,
  equipe: "Flavia: coordenação · Duda: fotos", logistica: "2 carros, 4 garrafas térmicas, copos e pães.", orcamento: 650, fontes: ["Caixa da AEF", "Doações"],
};
export const TROCAS = {
  "/src/lib/access.js": [['name: "Eder Silva", email: "eder@', 'name: "Helena Prado", email: "helena@'], ['name: "Flavia Moraes"', 'name: "Flávia Moraes"']],
  "/src/data/operacoes.js": [['data: "24/12/2026"', 'data: "20/12/2025"'], ['nome: "Ceia de Natal 2026"', 'nome: "Ceia de Natal"'], ['data: "19/04/2025"', 'data: "22/03/2025"']],
  "/src/data/acoes.js": [["local: null", 'local: a.id === 2 ? "Praça Benedito Monteiro" : "Praça da República"'], ["participacoes: []", `participacoes: ${JSON.stringify(equipe)}`], ["? { plano: {},", `? { plano: ${JSON.stringify(PLANO)},`],
    ["publico_atendido: 85,", 'publico_atendido: 85, resumo: "Médicos e enfermeiras voluntários atenderam as famílias na praça. A fila andou bem e todo mundo saiu com orientação e remédio.", servido: [{ item: "Consultas", qtd: "85" }, { item: "Kits de higiene", qtd: "60" }],']],
  "/src/data/juridico.js": [["(19/04/2025).pdf", "(22/03/2025).pdf"], ['enviado_em: "2025-04-28', 'enviado_em: "2025-03-31'], ['enviado_em: "2026-11-20', 'enviado_em: "2025-01-20'], ['enviado_em: "2026-10-02', 'enviado_em: "2025-02-10']],
  "/src/data/marketing.js": [[/2026-08-/g, "2025-04-"], [/2026-09-/g, "2025-05-"], [/\/08\/2026/g, "/04/2025"], [/Eder Silva/g, "Helena Prado"]],
  // quem chegou pelo site e ainda espera a conversa com o RH
  "/src/data/rh.js": [["export const volunteers = [", `export const volunteers = [${["Marina Falcão", "Jonas Queiroz"].map((name, i) => JSON.stringify({ id: `demo-site-${i}`, name, area: "Sem área", rawArea: "", formation: i ? "Enfermagem" : "Pedagogia", actions: 0, initials: i ? "JQ" : "MF", verified: false, novato: true, penalizado: false, status: "novo", origem: "site", telefone: `(91) 90000-020${i}`, whatsapp: `9190000020${i}` })).join(",")},`]],
  "/src/data/avisos.js": [["reunião geral de dezembro é sábado (13/12)", "reunião geral de abril é sábado (12/04)"]],
  "/src/data/votacoes.js": [["Aprovação do orçamento da Ceia de Natal", "Aprovação do orçamento da Ceia"], ["Ceia de Natal 2026", "Ceia de Natal"]],
};
export const PESSOAS = [["Patrícia Nogueira", "1998-08-20", "cafe_rua"], ["Bruna Teles", "1999-03-12", "cafe_rua"], ["Caio Menezes", "2001-07-30", "primeira_vez"], ["Denise Araújo", "1994-11-05", "cafe_rua"], ["Heitor Pimentel", "2003-01-22", "primeira_vez"], ["Lorena Batista", "1997-09-14", "outra_acao"], ["Otávio Reis", "1990-05-08", "cafe_rua"], ["Tainá Moreira", "2000-12-19", "primeira_vez"]];
export const inscricao = ([nome, nascimento, experiencia], i, acao = "demo-1") => ({ id: 100 + i, acao_id: acao, voluntario_id: "demo-x" + i, experiencia, autoriza_imagem: true, respostas: {}, inscrito_em: `2025-04-10T1${i}:00:00Z`, voluntarios: { nome, whatsapp: "9190000010" + i, contato_emergencia: "Maria · (91) 90000-0000", nascimento, genero: "prefiro_nao_dizer", status: "ativo" } });
export const guarda = (chave, valor) => `localStorage.setItem(${JSON.stringify(chave)},${JSON.stringify(JSON.stringify(valor))});`;

// ── Aulas 14 em diante ──
// nomes que lembram gente de verdade saem do inventário e do POP de exemplo; as datas acompanham o relógio da gravação
const nomes = [[/Arícia/g, "Helena"], [/Aleffe/g, "Matheus"]];
TROCAS["/src/data/operacoes.js"].push(...nomes);
TROCAS["/src/modules/Inventario.jsx"] = [...nomes, [/"2026-(0[789]|1[0-2])-/g, '"2025-03-']];
// pós-ação de exemplo na Ação de Saúde: quem organizou, o que contaram, notas e destaques
export const POS_ACAO = {
  "/src/data/acoes.js": [
    ["participacoes: [", `participacoes: [${[org(4, 60, true), org(5, 61, false)].map(p => JSON.stringify({ ...p, acao_id: "demo-2", presenca: "presente" })).join(",")},`],
    ["const acaoId = demo.acoes[0]?.id;", 'const acaoId = "demo-2";'], ["dias(40)", "dias(17)"], ["dias(30)", "dias(16)"],
  ],
};
export const FEEDBACKS = ["feedbacks: [],", `feedbacks: ${JSON.stringify([
  { id: 801, acao_id: "demo-2", membro_id: 5, texto: "A fila andou bem, mas faltou uma placa mostrando onde era a triagem.", criado_em: "2025-04-09T14:00:00Z" },
  { id: 802, acao_id: "demo-2", membro_id: 4, texto: "O mutirão com os médicos funcionou. Na próxima, chegar 30 minutos antes para montar as mesas.", criado_em: "2025-04-09T12:00:00Z" }])},`];
