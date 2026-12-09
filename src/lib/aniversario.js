// Aniversário dos membros: guardado só como dia e mês ("MM-DD").

export const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

const mmdd = (d = new Date()) => `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// true on the day itself (29 February birthdays are celebrated on 28 February in other years)
export function ehAniversario(aniversario, hoje = new Date()) {
  if (!aniversario) return false;
  if (aniversario === mmdd(hoje)) return true;
  const bissexto = new Date(hoje.getFullYear(), 1, 29).getMonth() === 1;
  return aniversario === "02-29" && !bissexto && mmdd(hoje) === "02-28";
}

// "15 de março"
export function aniversarioLabel(aniversario) {
  if (!aniversario) return "";
  const [m, d] = aniversario.split("-").map(Number);
  return `${d} de ${MESES[m - 1]}`;
}
