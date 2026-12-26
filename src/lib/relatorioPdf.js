import { jsPDF } from "jspdf";

// The Relatório Final in the look of the Relatório Anual: red cover band, Gagalin title, big numbers.
// The public PDF on the website (assets/js/relatorio-pdf.js there) is a sibling: change one, check the other.
const VERMELHO = [218, 13, 23], ESCURO = [165, 10, 18], TINTA = [36, 22, 22], SUAVE = [109, 90, 90], FUNDO = [255, 249, 246], LINHA = [234, 213, 209], ROSA = [251, 228, 225], BRANCO = [255, 255, 255];
const W = 595.28, H = 841.89, M = 51, FIM = H - 74, UTIL = W - 2 * M;

let recursos = null;
const base64 = async url => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(url);
  const blob = await res.blob();
  return new Promise((ok, erro) => {
    const leitor = new FileReader();
    leitor.onload = () => ok(leitor.result.split(",")[1]);
    leitor.onerror = erro;
    leitor.readAsDataURL(blob);
  });
};
// Rejects after 8 seconds: finishing an action never waits for the look (the caller falls back to the plain PDF).
const carregar = () => {
  recursos = recursos || Promise.race([
    Promise.all(["gagalin.ttf", "outfit-regular.ttf", "outfit-bold.ttf", "logo-branco.png", "mao-marca-dagua.png"].map(n => base64(`/pdf/${n}`))),
    new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 8000)),
  ]).catch(e => { recursos = null; throw e; });
  return recursos;
};

// the PDF fonts have no emoji and few symbols: swap the common ones, drop the rest
const texto = v => String(v ?? "").replace(/\r\n?|[\u2028\u2029]/g, "\n").replace(/\u2212/g, "-").replace(/[\u00A0\t]/g, " ")
  .replace(/[^\n\x20-\x7E\u00A1-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC]/g, "").replace(/ {2,}/g, " ").trim();
const paraTitulo = v => texto(v).toUpperCase().replace(/\u00AA/g, "A").replace(/\u00BA/g, "O").replace(/[<>^|~\u00A4\u00A6\u00A7\u00AC\u00AD]/g, "").replace(/ {2,}/g, " ").trim();
const brl = v => texto(Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));

// secoes: { titulo, texto } | { titulo, itens: [[item, qtd]] } | { titulo, barras: [[rotulo, valor]], itens }
export async function criarRelatorioPdf({ nome, linhaDeApoio, numeros, secoes, rodape, anexos = [] }) {
  const [gagalin, regular, bold, logo, mao] = await carregar();
  const doc = new jsPDF({ unit: "pt", format: "a4", compress: true });
  for (const [arq, dados, fonte, estilo] of [["gagalin.ttf", gagalin, "Gagalin", "normal"], ["outfit.ttf", regular, "Outfit", "normal"], ["outfit-b.ttf", bold, "Outfit", "bold"]]) {
    doc.addFileToVFS(arq, dados);
    doc.addFont(arq, fonte, estilo);
  }
  const letra = (fonte, tamanho, cor, estilo = "normal") => { doc.setFont(fonte, estilo); doc.setFontSize(tamanho); doc.setTextColor(...cor); };
  const fundo = () => { doc.setFillColor(...FUNDO); doc.rect(0, 0, W, H, "F"); };
  let y = 0;
  const novaPagina = () => { doc.addPage(); fundo(); y = 56; };
  const cabe = altura => { if (y + altura > FIM) novaPagina(); };

  // cover band: grows with the name of the action
  const titulo = paraTitulo(nome) || "RELATÓRIO FINAL";
  let corpo = 46;
  let linhas;
  for (;; corpo -= 2) {
    letra("Gagalin", corpo, BRANCO);
    linhas = doc.splitTextToSize(titulo, UTIL - 20);
    if (linhas.length <= (corpo > 30 ? 2 : 4) || corpo <= 18) break;
  }
  letra("Outfit", 13, BRANCO);
  const apoio = doc.splitTextToSize(texto(linhaDeApoio), UTIL - 20);
  const faixa = 168 + linhas.length * corpo * 1.05 + apoio.length * 17;
  fundo();
  doc.setFillColor(...VERMELHO);
  doc.rect(0, 0, W, faixa, "F");
  doc.saveGraphicsState();
  doc.rect(0, 0, W, faixa, null);
  doc.clip();
  doc.discardPath();
  doc.addImage(mao, "PNG", W - 285, faixa - 268, 360, 292, "mao", "FAST");
  doc.restoreGraphicsState();
  doc.addImage(logo, "PNG", M, 40, 122, 57, "logo", "FAST");
  letra("Outfit", 11, BRANCO, "bold");
  doc.text("Relatório Final", W - M, 72, { align: "right" });
  y = 130 + corpo * 0.78;
  letra("Gagalin", corpo, BRANCO);
  for (const l of linhas) { doc.text(l, M, y); y += corpo * 1.05; }
  letra("Outfit", 13, BRANCO);
  y += 13 - corpo * 0.3;
  for (const l of apoio) { doc.text(l, M, y); y += 17; }
  y = faixa;

  if (numeros.length) {
    let x = M;
    numeros.forEach(([v, rotulo], i) => {
      const n = Number(v).toLocaleString("pt-BR");
      letra("Gagalin", i ? 48 : 76, i ? TINTA : VERMELHO);
      doc.text(n, x, y + 96);
      const largura = doc.getTextWidth(n);
      letra("Outfit", 13, TINTA, "bold");
      doc.text(rotulo, x, y + 118);
      x += Math.max(largura, doc.getTextWidth(rotulo)) + 48;
    });
    y += 124;
  }

  const paragrafos = v => {
    for (const p of texto(v).split(/\n+/)) {
      letra("Outfit", 11.5, TINTA);
      for (const l of doc.splitTextToSize(p, UTIL - 30)) {
        if (y + 17 > FIM) { novaPagina(); letra("Outfit", 11.5, TINTA); }
        y += 17;
        doc.text(l, M, y);
        if (/^https?:\/\/\S+$/.test(p)) doc.link(M, y - 12, UTIL - 30, 17, { url: p });
      }
      y += 5;
    }
  };
  const lista = itens => itens.forEach(([item, valor, detalhe], i) => {
    letra("Outfit", 11.5, TINTA, "bold");
    const v = doc.splitTextToSize(texto(valor), 150);
    const lv = Math.max(0, ...v.map(l => doc.getTextWidth(l)));
    letra("Outfit", 11.5, TINTA);
    const nomes = doc.splitTextToSize(texto(item), UTIL - lv - 16);
    letra("Outfit", 9.5, SUAVE);
    const extra = detalhe ? doc.splitTextToSize(texto(detalhe), UTIL - lv - 16) : [];
    const altura = Math.max(nomes.length * 15 + extra.length * 13, v.length * 15) + 12;
    cabe(altura);
    if (i) { doc.setDrawColor(...LINHA); doc.setLineWidth(0.7); doc.line(M, y + 2, W - M, y + 2); }
    letra("Outfit", 11.5, TINTA);
    nomes.forEach((l, k) => doc.text(l, M, y + 18 + k * 15));
    letra("Outfit", 9.5, SUAVE);
    extra.forEach((l, k) => doc.text(l, M, y + 17 + nomes.length * 15 + k * 13));
    letra("Outfit", 11.5, TINTA, "bold");
    v.forEach((l, k) => doc.text(l, W - M, y + 18 + k * 15, { align: "right" }));
    y += altura;
  });
  const barras = valores => {
    const maior = Math.max(1, ...valores.map(([, v]) => Number(v)));
    valores.forEach(([rotulo, v, cor]) => {
      cabe(46);
      letra("Outfit", 11.5, TINTA);
      doc.text(rotulo, M, y + 18);
      letra("Outfit", 15, TINTA, "bold");
      doc.text(brl(v), W - M, y + 18, { align: "right" });
      if (valores.length < 2) { y += 30; return; }
      doc.setFillColor(...ROSA);
      doc.roundedRect(M, y + 27, UTIL, 7, 3.5, 3.5, "F");
      const larg = UTIL * Math.max(0, Number(v)) / maior;
      if (larg > 7) { doc.setFillColor(...(cor === "vermelho" ? VERMELHO : cor === "claro" ? LINHA : TINTA)); doc.roundedRect(M, y + 27, larg, 7, 3.5, 3.5, "F"); }
      y += 46;
    });
  };

  for (const s of secoes) {
    // the title never stays alone at the bottom of a page
    cabe(s.barras?.length ? 50 + s.barras.length * 46 : 92);
    y += 32;
    letra("Outfit", 15, VERMELHO, "bold");
    doc.text(s.titulo, M, y);
    y += 8;
    if (s.barras?.length) barras(s.barras);
    if (s.itens?.length) lista(s.itens);
    if (s.texto) paragrafos(s.texto);
  }

  // receipt photos: one per page, as big as fits
  for (const a of anexos) {
    novaPagina();
    letra("Outfit", 13, VERMELHO, "bold");
    const t = doc.splitTextToSize(texto(a.titulo || "Anexo"), UTIL);
    doc.text(t, M, y + 4);
    y += t.length * 17 + 8;
    const k = Math.min(UTIL / a.largura, (FIM - y) / a.altura);
    doc.addImage(a.dataUrl, "JPEG", M + (UTIL - a.largura * k) / 2, y, a.largura * k, a.altura * k, undefined, "FAST");
  }

  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    letra("Outfit", 8.5, SUAVE);
    doc.text("Associação Amor em Foco  ·  CNPJ 53.757.788/0001-41", M, H - 42);
    doc.text(doc.splitTextToSize(texto(rodape), UTIL - 60)[0], M, H - 30);
    letra("Outfit", 8.5, ESCURO, "bold");
    doc.text(`${p}/${total}`, W - M, H - 30, { align: "right" });
  }
  doc.setProperties({ title: `Relatório Final: ${texto(nome)}`, author: "Associação Amor em Foco", creator: "AEF Hub" });
  return doc.output("blob");
}
