// Turns the flat list of Drive folders (from the "acervo" function) into what the Acervo shows:
// albums with date, year, kind of action, cover and count. Pure functions: no network here.

export const TIPOS_ACERVO = ["Ceia de Natal", "Café de Rua", "Sopão da Noite", "Saúde", "Jurídico", "Orfanato", "Lar de Idosos", "Autismo", "Arrecadação", "Educacional", "Outro"];
export const MATERIAL = "Logos e materiais";
export const ID_LOGOS = "logos"; // the album that joins every logo folder; it does not exist in the Drive

const PISTAS = [
  ["Ceia de Natal", /\bceias?\b|\bnatal\b/], ["Café de Rua", /\bcafes?\b/], ["Sopão da Noite", /\bsop(ao|a|oes)\b/],
  ["Saúde", /\bsaude\b/], ["Jurídico", /\bjuridic[oa]\b/], ["Orfanato", /\borfanatos?\b|\babrigos?\b/],
  ["Lar de Idosos", /\bidos[oa]s?\b/], ["Autismo", /\bautis(mo|ta|tas)\b/],
  ["Arrecadação", /\barrecada(cao|coes)\b|\bdoac(ao|oes)\b|\bcampanha\b/], ["Educacional", /\beduca\w*\b|\bescolas?\b/],
];
// Folders that are only a part of an action ("Dia 1", "Vídeos", "Editadas"), not an action of their own
const PARTE = /^(\d+[\s._-]*)?(dia|parte|camera|cam|manha|tarde|noite|fotos?|videos?|fotograf\w*|editad[ao]s?|tratad[ao]s?|originais|brutas?|protegidas?|drone|celular|selecionad[ao]s?)\b/;

// Folders that are not photos of an action: logos, sponsors, artwork, paperwork
const LOGO = /\blogos?\b|\blogomarcas?\b|\bpatrocin\w*|\bparceir[oa]s?\b|\bid(entidade)? visual\b/;
const PAPELADA = /^(\d+\W*)?(materia(l|is)|marcas?|cronogramas?|formularios?|forms|contratos?|documentos?|apresentac\w*|cartinhas?|conteudos?|manua(l|is))\b/;
const PASTA_DAS_FOTOS = /^(\d+\W*)?(fotos|acoes|albuns)\W*$/;
const NUMERADA = /^\d+\s*\.\s*[^\d\s]/; // "4.PATROCINIO", "8. CORRIDA": the sections of Marketing's Drive, but not "28.05.2017 Café"

export const semAcento = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// With only the year known, the day the folder was sent places it inside that year
const chaveData = a => a.data || (a.ano ? (String(a.criadoEm || "").startsWith(String(a.ano)) ? a.criadoEm.slice(0, 10) : `${a.ano}`) : "");
const porData = (a, b) => chaveData(b).localeCompare(chaveData(a)) || String(b.criadoEm || "").localeCompare(String(a.criadoEm || ""));

// "CAFÉ DE RUA 30/08" inside "2026" is 2026-08-30, even if the camera was set to another year
function dataPeloAno(p, ano) {
  const manual = p.data !== p.dataAuto;
  const nome = p.nomeDrive || p.nome || "";
  if (manual || !ano || /20[12]\d|\d{1,2}[-_./ ]\d{1,2}[-_./ ]\d{2}/.test(nome)) return p.data;
  const m = nome.match(/(?:^|\D)(\d{1,2})[/.-](\d{1,2})(?!\d)/);
  if (m) {
    const d = new Date(Date.UTC(ano, m[2] - 1, m[1]));
    if (d.getUTCMonth() === m[2] - 1 && d.getUTCDate() === Number(m[1])) return d.toISOString().slice(0, 10);
  }
  return p.data && !p.data.startsWith(String(ano)) ? null : p.data;
}

export function montarAcervo(lista, raizId) {
  const mapa = new Map(lista.map(p => [p.id, p]));
  const filhos = new Map();
  lista.forEach(p => { if (p.paiId) filhos.set(p.paiId, [...(filhos.get(p.paiId) || []), p]); });

  const prontas = new Map();
  const montar = (p, herdado) => {
    const nomes = semAcento(`${p.nome} ${p.nomeDrive || ""}`);
    const doDrive = semAcento(p.nomeDrive || p.nome);
    const pelaPista = PISTAS.find(([, pista]) => pista.test(nomes))?.[0];
    const secao = p.paiId === raizId && NUMERADA.test(doDrive) && !PASTA_DAS_FOTOS.test(doDrive);
    // what Marketing chose wins; inside a material folder everything is material
    const material = p.tipo ? p.tipo === MATERIAL : herdado.tipo === MATERIAL || (!pelaPista && p.paiId && (secao || LOGO.test(doDrive) || PAPELADA.test(doDrive)));
    const tipo = p.tipo || (material ? MATERIAL : pelaPista || herdado.tipo);
    const logo = material && (herdado.logo || LOGO.test(doDrive));
    const secaoNome = herdado.secaoNome || (p.paiId === raizId && !PASTA_DAS_FOTOS.test(doDrive) ? p.nome : null);
    const propria = dataPeloAno(p, herdado.ano);
    const oculta = !!p.oculta || herdado.oculta;
    const ano = p.ano || herdado.ano;
    const dentro = (filhos.get(p.id) || []).map(f => montar(f, { tipo, oculta, ano, logo, secaoNome })).filter(f => f.fotos + f.videos > 0);
    const visiveis = dentro.filter(f => !f.oculta || oculta);
    const datada = visiveis.filter(f => f.dataCerta && f.data).sort(porData)[0];
    const comCapa = [...visiveis].sort(porData).find(f => f.capaId);
    // the date: the folder's own, then its newest part, then the year in the name; last, when it was sent to the Drive
    const data = propria || datada?.data || (ano ? null : String(p.criadoEm || "").slice(0, 10) || null);
    const pronta = {
      ...p, tipo: tipo || "Outro", logo, secaoNome, oculta, ocultaPropria: !!p.oculta,
      proprias: p.fotos + p.videos,
      fotos: visiveis.reduce((n, f) => n + f.fotos, p.fotos),
      videos: visiveis.reduce((n, f) => n + f.videos, p.videos),
      data, dataCerta: !!(propria || datada),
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
  const materiais = [];
  const logos = [];
  const colher = (p, pai) => {
    if (p.tipo === MATERIAL) { // every folder with files of its own is a card; logos all go to one album
      if (p.proprias && p.logo) logos.push(p);
      else if (p.proprias) materiais.push({ ...p, dentroDe: p.secaoNome !== p.nome ? p.secaoNome : null, fotos: mapa.get(p.id).fotos, videos: mapa.get(p.id).videos });
      p.subpastas.forEach(f => colher(f, p));
      return;
    }
    const partes = p.subpastas;
    const dentroDe = pai && pai.id !== raizId && pai.paiId !== raizId && !/^20\d{2}$/.test(pai.nome.trim()) ? pai.nome : null; // "2.FOTOS" on every card says nothing
    const soPartes = partes.length > 0 && partes.every(f => !f.subpastas.length && PARTE.test(semAcento(f.nome)));
    const soAno = /^20\d{2}$/.test((p.nomeDrive || p.nome).trim()); // "2017" with loose photos is still a year, not an action
    const inteiro = !partes.length || (!soAno && p.proprias >= (p.fotos + p.videos) / 2) || (soPartes && !PARTE.test(semAcento(p.nomeDrive || p.nome)));
    if (inteiro) { albuns.push({ ...p, dentroDe }); return; }
    if (p.proprias) albuns.push({ ...p, dentroDe, avulsas: true, fotos: mapa.get(p.id).fotos, videos: mapa.get(p.id).videos });
    partes.forEach(f => colher(f, p));
  };
  topo.subpastas.forEach(p => colher(p, topo));
  albuns.sort(porData);
  materiais.sort((a, b) => String(b.criadoEm || "").localeCompare(String(a.criadoEm || "")));
  const logosVisiveis = logos.filter(p => !p.oculta);
  if (logosVisiveis.length) {
    const soma = campo => logosVisiveis.reduce((n, p) => n + mapa.get(p.id)[campo], 0);
    // the cover: the AEF's own logo when there is one ("1.LOGO")
    const capa = logosVisiveis.find(p => p.capaId && p.paiId === raizId) || logosVisiveis.find(p => p.capaId);
    prontas.set(ID_LOGOS, {
      id: ID_LOGOS, junta: logosVisiveis.map(p => p.id), nome: "Todas as logos", nomeDrive: "Todas as logos logo marca parceiros patrocinadores", tipo: MATERIAL,
      fotos: soma("fotos"), videos: soma("videos"), proprias: 1, capaId: capa?.capaId || null, data: null, ano: null, oculta: false, subpastas: [],
    });
  }

  const caminho = id => {
    const trilha = [];
    for (let p = mapa.get(id); p && p.paiId; p = mapa.get(p.paiId)) trilha.unshift({ id: p.id, nome: p.nome });
    return trilha;
  };
  return { raizId, topo: topo.subpastas, albuns, materiais, logos: prontas.get(ID_LOGOS) || null, pasta: id => prontas.get(id) || null, caminho };
}

// "3. ESTRELA DÁLVA" → "ESTRELA DÁLVA": the number is only the order in the Drive
export const semNumero = nome => String(nome || "").replace(/^\d+\s*[.)-]\s*/, "").trim() || nome;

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
