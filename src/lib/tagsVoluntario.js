// Tags dos voluntários.
// Manuais: o RH coloca na ficha (ficam gravadas em voluntarios.tags).
// Automáticas: o Hub calcula do pós-ação dos últimos 12 meses (ocorrências, notas e presença).

export const TAGS_SUGERIDAS = ["Tem carro", "Primeiros socorros", "Fotografia", "Cozinha", "Fala em público", "Liderança"];

export const normalizarTag = texto => texto.replace(/\s+/g, " ").trim().slice(0, 30);
const chave = texto => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
export const mesmaTag = (a, b) => chave(a) === chave(b);

const media = lista => (lista.length ? lista.reduce((s, n) => s + n, 0) / lista.length : null);

// person carries (from VoluntariosContext): destaques12m, atrasos12m, faltas12m, notas12m { criterio: [notas] }
export function tagsAutomaticas(person) {
  const tags = [];
  const notas = person.notas12m || {};
  const pont = notas.pontualidade || [];
  const comp = notas.comprometimento || [];
  const destaques = person.destaques12m || 0;
  const atrasos = person.atrasos12m || 0;
  const faltas = person.faltas12m || 0;
  if (destaques > 0) tags.push({ id: "auto-destaque", label: "Destaque", tone: "green", motivo: destaques === 1 ? "Recebeu destaque numa ação no último ano" : `Recebeu ${destaques} destaques no último ano` });
  if (comp.length >= 2 && media(comp) >= 4.5) tags.push({ id: "auto-proativo", label: "Proativo", tone: "green", motivo: `Média ${media(comp).toFixed(1).replace(".", ",")} em comprometimento (${comp.length} avaliações)` });
  if (pont.length >= 2 && media(pont) >= 4.5 && atrasos === 0) tags.push({ id: "auto-pontual", label: "Pontual", tone: "green", motivo: `Média ${media(pont).toFixed(1).replace(".", ",")} em pontualidade e nenhum atraso` });
  if (atrasos >= 2) tags.push({ id: "auto-atrasa", label: "Costuma atrasar", tone: "amber", motivo: `${atrasos} atrasos registrados no último ano` });
  if (faltas >= 2) tags.push({ id: "auto-faltas", label: "Faltas", tone: "red", motivo: `Faltou sem justificar ${faltas} vezes no último ano` });
  return tags;
}

// every tag of the person, automatic first, as plain labels (for filtering)
export const todasAsTags = person => [...tagsAutomaticas(person).map(t => t.label), ...(person.tags || [])];
