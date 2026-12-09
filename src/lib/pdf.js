import { jsPDF } from "jspdf";

// AEF letterhead as a real PDF: logo, red rules, title, sections of label/value rows,
// footer with the CNPJ and page numbers on every page.
const RED = [181, 18, 27];
const TITLE = [138, 28, 28];
const INK = [34, 34, 34];
const LABEL = [68, 68, 68];
const GRAY = [102, 102, 102];
const RULE = [238, 238, 238];
const ROW_RULE = [241, 241, 241];

const ORG = "ASSOCIAÇÃO AMOR EM FOCO · CNPJ 53.757.788/0001-41";

// logo: { dataUrl, ratio } (width / height) or null for a text header
export function criarPdf({ titulo, subtitulo, secoes, rodape, logo, anexos = [] }) {
  const doc = new jsPDF({ unit: "pt", format: "a4", compress: true });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 48;
  const BOTTOM = H - 64; // leave room for the footer
  const usable = W - 2 * M;
  let y = M;

  const fonte = (estilo, tamanho, cor) => {
    doc.setFont("helvetica", estilo);
    doc.setFontSize(tamanho);
    if (cor) doc.setTextColor(...cor);
  };
  const regua = (cor, espessura, yy) => {
    doc.setDrawColor(...cor);
    doc.setLineWidth(espessura);
    doc.line(M, yy, W - M, yy);
  };
  const novaPagina = () => { doc.addPage(); y = M; };
  const cabe = altura => { if (y + altura > BOTTOM) novaPagina(); };

  // header
  if (logo?.dataUrl) {
    const h = 46;
    const w = h * (logo.ratio || 1);
    doc.addImage(logo.dataUrl, "PNG", (W - w) / 2, y, w, h, undefined, "FAST");
    y += h + 12;
  } else {
    fonte("bold", 14, RED);
    doc.text("AMOR EM FOCO", W / 2, y + 14, { align: "center" });
    y += 26;
  }
  regua(RED, 2.2, y);
  y += 30;

  fonte("bold", 17, TITLE);
  const tituloLinhas = doc.splitTextToSize(titulo, usable);
  doc.text(tituloLinhas, W / 2, y, { align: "center" });
  y += tituloLinhas.length * 20;
  if (subtitulo) {
    fonte("normal", 10.5, GRAY);
    const linhas = doc.splitTextToSize(subtitulo, usable);
    doc.text(linhas, W / 2, y - 4, { align: "center" });
    y += linhas.length * 14;
  }
  y += 6;

  // sections
  const labelW = usable * 0.34;
  const gap = 12;
  const valX = M + labelW + gap;
  const valW = usable - labelW - gap;
  const lead = 13.5;

  for (const sec of secoes) {
    cabe(56);
    y += 16;
    fonte("bold", 12, TITLE);
    doc.text(sec.titulo, M, y);
    y += 7;
    regua(RULE, 0.8, y);
    y += 2;

    sec.linhas.forEach(([rotulo, valor], i) => {
      fonte("bold", 9.5);
      const L = doc.splitTextToSize(String(rotulo ?? ""), labelW);
      fonte("normal", 10);
      const texto = valor === null || valor === undefined || String(valor).trim() === "" ? "—" : String(valor);
      const V = doc.splitTextToSize(texto, valW);
      const n = Math.max(L.length, V.length);

      // keep at least the first lines of a row together with its label
      cabe(Math.min(n, 3) * lead + 10);
      if (i > 0) regua(ROW_RULE, 0.6, y);
      y += 5;
      for (let k = 0; k < n; k++) {
        if (y + lead > BOTTOM) novaPagina();
        y += lead;
        if (L[k]) { fonte("bold", 9.5, LABEL); doc.text(L[k], M, y - 3); }
        if (V[k] !== undefined) { fonte("normal", 10, INK); doc.text(V[k], valX, y - 3); }
      }
      y += 5;
    });
  }

  // attachments (receipt photos): one per page, as big as fits
  for (const a of anexos) {
    novaPagina();
    fonte("bold", 11, TITLE);
    const t = doc.splitTextToSize(a.titulo || "Anexo", usable);
    doc.text(t, M, y + 4);
    y += t.length * 14 + 8;
    const maxH = BOTTOM - y;
    const k = Math.min(usable / a.largura, maxH / a.altura);
    const w = a.largura * k;
    const h = a.altura * k;
    doc.addImage(a.dataUrl, "JPEG", M + (usable - w) / 2, y, w, h, undefined, "FAST");
  }

  // footer on every page
  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    const fy = H - 46;
    regua(RED, 2.2, fy);
    fonte("bold", 8.5, GRAY);
    doc.text(ORG, M, fy + 14);
    fonte("normal", 8.5, GRAY);
    if (rodape) doc.text(doc.splitTextToSize(rodape, usable - 70)[0], M, fy + 26);
    doc.text(`Página ${p} de ${total}`, W - M, fy + 26, { align: "right" });
  }

  doc.setProperties({ title: titulo, subject: subtitulo || "", creator: "AEF Hub", author: "Associação Amor em Foco" });
  return doc.output("blob");
}
