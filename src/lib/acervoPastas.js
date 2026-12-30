// Turns the flat list of Drive folders (from the "acervo" function) into what the Acervo shows:
// albums with date, year, kind of action, cover and count. Pure functions: no network here.

export const TIPOS_ACERVO = ["Ceia de Natal", "Café de Rua", "Sopão da Noite", "Saúde", "Jurídico", "Orfanato", "Lar de Idosos", "Autismo", "Arrecadação", "Educacional", "Outro"];

const PISTAS = [
  ["Ceia de Natal", /\bceias?\b|\bnatal\b/], ["Café de Rua", /\bcafes?\b/], ["Sopão da Noite", /\bsop(ao|a|oes)\b/],
  ["Saúde", /\bsaude\b/], ["Jurídico", /\bjuridic[oa]\b/], ["Orfanato", /\borfanatos?\b|\babrigos?\b/],
  ["Lar de Idosos", /\bidos[oa]s?\b/], ["Autismo", /\bautis(mo|ta|tas)\b/],
  ["Arrecadação", /\barrecada(cao|coes)\b|\bdoac(ao|oes)\b|\bcampanha\b/], ["Educacional", /\beduca\w*\b|\bescolas?\b/],
];
// Folders that are only a part of an action ("Dia 1", "Vídeos", "Editadas"), not an action of their own
const PARTE = /^(\d+[\s._-]*)?(dia|parte|camera|cam|manha|tarde|noite|fotos?|videos?|fotograf\w*|editad[ao]s?|tratad[ao]s?|originais|brutas?|protegidas?|drone|celular|selecionad[ao]s?)\b/;

export const semAcento = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const chaveData = a => a.data || (a.ano ? `${a.ano}` : "");
const porData = (a, b) => chaveData(b).localeCompare(chaveData(a)) || String(b.criadoEm || "").localeCompare(String(a.criadoEm || ""));

export function montarAcervo(lista, raizId) {
  const mapa = new Map(lista.map(p => [p.id, p]));
  const filhos = new Map();
  lista.forEach(p => { if (p.paiId) filhos.set(p.paiId, [...(filhos.get(p.paiId) || []), p]); });

  const prontas = new Map();
  const montar = (p, herdado) => {
    const nomes = semAcento(`${p.nome} ${p.nomeDrive || ""}`);
    const tipo = p.tipo || PISTAS.find(([, pista]) => pista.test(nomes))?.[0] || herdado.tipo;
    const oculta = !!p.oculta || herdado.oculta;
    const ano = p.ano || herdado.ano;
    const dentro = (filhos.get(p.id) || []).map(f => montar(f, { tipo, oculta, ano })).filter(f => f.fotos + f.videos > 0);
    const visiveis = dentro.filter(f => !f.oculta || oculta);
    const datada = visiveis.filter(f => f.dataCerta && f.data).sort(porData)[0];
    const comCapa = [...visiveis].sort(porData).find(f => f.capaId);
    // the date: the folder's own, then its newest part, then the year in the name; last, when it was sent to the Drive
    const data = p.data || datada?.data || (ano ? null : String(p.criadoEm || "").slice(0, 10) || null);
    const pronta = {
      ...p, tipo: tipo || "Outro", oculta, ocultaPropria: !!p.oculta,
      proprias: p.fotos + p.videos,
      fotos: visiveis.reduce((n, f) => n + f.fotos, p.fotos),
      videos: visiveis.reduce((n, f) => n + f.videos, p.videos),
      data, dataCerta: !!(p.data || datada),
      ano: data ? Number(data.slice(0, 4)) : ano || null,
      capaId: p.capaId || comCapa?.capaId || null,
      subpastas: dentro.sort(porData),
    };
    prontas.set(p.id, pronta);
    return pronta;
  };
  const raiz = mapa.get(raizId);
  const topo = raiz ? montar(raiz, { tipo: null, oculta: false, ano: null }) : { subpastas: [] };

  // An album is a folder with the photos of one action, however deep it is in the Drive
  const albuns = [];
  const colher = (p, pai) => {
    const partes = p.subpastas;
    const dentroDe = pai && pai.id !== raizId && pai.paiId !== raizId ? pai.nome : null; // "2.FOTOS" on every card says nothing
    const soPartes = partes.length > 0 && partes.every(f => !f.subpastas.length && PARTE.test(semAcento(f.nome)));
    const inteiro = !partes.length || p.proprias >= (p.fotos + p.videos) / 2 || (soPartes && !PARTE.test(semAcento(p.nomeDrive || p.nome)));
    if (inteiro) { albuns.push({ ...p, dentroDe }); return; }
    if (p.proprias) albuns.push({ ...p, dentroDe, avulsas: true, fotos: mapa.get(p.id).fotos, videos: mapa.get(p.id).videos });
    partes.forEach(f => colher(f, p));
  };
  topo.subpastas.forEach(p => colher(p, topo));
  albuns.sort(porData);

  const caminho = id => {
    const trilha = [];
    for (let p = mapa.get(id); p && p.paiId; p = mapa.get(p.paiId)) trilha.unshift({ id: p.id, nome: p.nome });
    return trilha;
  };
  return { raizId, topo: topo.subpastas, albuns, pasta: id => prontas.get(id) || null, caminho };
}

// Photos split by day, newest day first; by month when there are too many days. Photos with no known day go last.
export function porDia(arquivos) {
  const dias = new Set(arquivos.map(a => a.dia).filter(Boolean));
  const chave = dias.size > 15 ? a => (a.dia ? a.dia.slice(0, 7) : "") : a => a.dia || "";
  const grupos = new Map();
  arquivos.forEach(a => { const k = chave(a); grupos.set(k, [...(grupos.get(k) || []), a]); });
  return [...grupos.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([dia, itens]) => ({ dia, itens: dia ? [...itens].sort((a, b) => String(a.criadoEm || "").localeCompare(String(b.criadoEm || ""))) : itens }));
}
