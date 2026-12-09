// Reads a receipt photo or a Pix screenshot on the phone itself (nothing is sent anywhere):
// - the NFC-e QR code (jsQR) gives the store's CNPJ, and sometimes the day and the total;
// - PaddleOCR (ppu-paddle-ocr, models downloaded once and cached) reads the text: total, date, store.
// Every field stays editable: the person checks before saving.

let servico = null;
async function ocr() {
  if (!servico) {
    servico = (async () => {
      // PP-OCRv6 tiny (~6 MB, multilingual): in our tests it read Pix screenshots and receipts better than the Latin v5 model
      const { PaddleOcrService, V6_TINY_MODEL } = await import("ppu-paddle-ocr/web");
      const s = new PaddleOcrService({ model: V6_TINY_MODEL, processing: { engine: "canvas-native" } });
      await s.initialize();
      return s;
    })().catch(e => { servico = null; throw e; });
  }
  return servico;
}

// image file → canvas, the longest side at most `max` px
async function paraCanvas(file, max = 1800) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return c;
}

async function lerQr(canvas) {
  const { default: jsQR } = await import("jsqr");
  const ctx = canvas.getContext("2d");
  const tentar = (w, h) => {
    const t = document.createElement("canvas");
    t.width = w; t.height = h;
    t.getContext("2d").drawImage(canvas, 0, 0, w, h);
    const d = t.getContext("2d").getImageData(0, 0, w, h);
    return jsQR(d.data, w, h, { inversionAttempts: "dontInvert" })?.data || null;
  };
  const d = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(d.data, canvas.width, canvas.height)?.data
    || tentar(Math.round(canvas.width * 0.6), Math.round(canvas.height * 0.6))
    || null;
}

// ─── NFC-e QR code ───────────────────────────────────────────────────────────
// key (44 digits): UF(2) AAMM(4) CNPJ(14) modelo(2) série(3) número(9) tpEmis(1) código(8) DV(1)
export function lerQrNfce(texto) {
  if (!texto) return null;
  const chave = (texto.match(/\d{44}/) || [])[0];
  if (!chave) return null;
  const r = { chave, cnpj: chave.slice(6, 20), mes: `20${chave.slice(2, 4)}-${chave.slice(4, 6)}` };
  // version 2, issued offline: p=chave|2|amb|dia|valor|...
  const p = (texto.split(/[?&]p=/)[1] || "").split("&")[0].split("|");
  if (p.length >= 5 && /^\d{1,2}$/.test(p[3]) && /^\d+(\.\d+)?$/.test(p[4])) {
    r.data = `${r.mes}-${p[3].padStart(2, "0")}`;
    r.valor = Number(p[4]);
  }
  // version 1: ...&vNF=12.34&dhEmi=<hex of the date>
  const vnf = texto.match(/vNF=([\d.]+)/i);
  if (vnf) r.valor = Number(vnf[1]);
  const dh = texto.match(/dhEmi=([0-9a-f]+)/i);
  if (dh) {
    try {
      const iso = dh[1].match(/../g).map(h => String.fromCharCode(parseInt(h, 16))).join("");
      if (/^\d{4}-\d{2}-\d{2}/.test(iso)) r.data = iso.slice(0, 10);
    } catch { /* not hex text */ }
  }
  return r;
}

// Store name from the CNPJ (public data, BrasilAPI). Only the store's CNPJ goes out.
export async function nomeDoCnpj(cnpj) {
  try {
    const res = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`);
    if (!res.ok) return "";
    const j = await res.json();
    return titulo(j.nome_fantasia || j.razao_social || "");
  } catch {
    return "";
  }
}

const titulo = s => s.toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\b(Ltda|Me|Eireli|S\/?A)\b/gi, x => x.toUpperCase()).trim();

// ─── Reading the text ────────────────────────────────────────────────────────
const MESES = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };
const dinheiro = /(?:R\s?\$\s*)?(\d{1,3}(?:[.\s]\d{3})*,\d{2}|\d+,\d{2})/g;
const paraNumero = s => Number(s.replace(/[.\s]/g, "").replace(",", "."));

function achaValor(linhas) {
  // in order: what was paid, then the total; the value is on the same line or the next one
  const chaves = [/valor\s*(a\s*)?pag(ar|o)/i, /valor\s*total/i, /total\s*(a\s*pagar|r\$|geral)?/i, /^valor\b/i, /valor\s*(da\s*)?(transfer|transa|pix)/i];
  for (const re of chaves) {
    for (let i = 0; i < linhas.length; i++) {
      if (!re.test(linhas[i]) || /troco|desconto|tribut|imposto|aprox|itens|qtd/i.test(linhas[i])) continue;
      for (const l of [linhas[i], linhas[i + 1] || ""]) {
        const m = [...l.matchAll(dinheiro)];
        if (m.length) return paraNumero(m[m.length - 1][1]);
      }
    }
  }
  // Pix screenshot: usually a single "R$ 180,00" in big letters
  const comRs = linhas.flatMap(l => [...l.matchAll(/R\s?\$\s*(\d{1,3}(?:[.\s]\d{3})*,\d{2}|\d+,\d{2})/g)].map(m => paraNumero(m[1])));
  if (comRs.length) return Math.max(...comRs);
  return null;
}

function achaData(texto) {
  const hoje = new Date();
  const ok = (a, m, d) => {
    if (a < 100) a += 2000;
    const dt = new Date(a, m - 1, d);
    if (dt.getMonth() !== m - 1 || dt > hoje || a < hoje.getFullYear() - 2) return null;
    return `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  };
  for (const m of texto.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/g)) {
    const r = ok(Number(m[3]), Number(m[2]), Number(m[1]));
    if (r) return r;
  }
  // "09 DEZ 2026", "9 de dezembro de 2026"
  for (const m of texto.matchAll(/\b(\d{1,2})\s*(?:de\s+)?([a-zç]{3})[a-zç]*\.?\s*(?:de\s+)?(\d{4})\b/gi)) {
    const mes = MESES[m[2].toLowerCase().replace("ç", "c")];
    if (mes) { const r = ok(Number(m[3]), mes, Number(m[1])); if (r) return r; }
  }
  return null;
}

function achaLoja(linhas) {
  // Pix: the name after "Para", "Destino", "Recebedor", "Favorecido"
  for (let i = 0; i < linhas.length; i++) {
    const m = linhas[i].match(/^(para|destino|destinat[aá]rio|recebedor|favorecido|quem recebeu|nome do recebedor)\s*:?\s*(.*)$/i);
    if (!m) continue;
    const resto = m[2].trim();
    const nome = resto.length > 2 ? resto : (linhas[i + 1] || "");
    if (nome && !/cpf|cnpj|chave|institui|banco|ag[eê]ncia/i.test(nome)) return titulo(nome);
  }
  // receipt: the first line at the top that looks like a name (not a header, number or address)
  const ignora = /cnpj|cpf|danfe|nfc|documento|auxiliar|nota fiscal|consumidor|eletr[oô]nica|extrato|cupom|rua|av\.|avenida|tel|fone|cep|ie:|insc|comprovante|pix|transfer|^\W*$|\d{4,}/i;
  const nome = linhas.slice(0, 6).find(l => l.length >= 4 && !ignora.test(l) && /\p{L}{3}/u.test(l));
  return nome ? titulo(nome) : "";
}

export function extrairDados(texto) {
  const linhas = texto.split(/\n+/).map(l => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const cnpj = (texto.match(/\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}/) || [])[0]?.replace(/\D/g, "") || "";
  return {
    valor: achaValor(linhas),
    data: achaData(texto),
    loja: achaLoja(linhas),
    cnpj,
    tipo: /\bpix\b/i.test(texto) ? "pix" : "nota",
  };
}

// One reading at a time: the reader can't take two images at once.
let fila = Promise.resolve();
export function lerComprovante(file, onEtapa = () => {}) {
  const vez = fila.then(() => lerAgora(file, onEtapa));
  fila = vez.catch(() => {});
  return vez;
}

// The whole thing. onEtapa tells the screen what is happening (the first time downloads the reader).
async function lerAgora(file, onEtapa) {
  if (!file.type.startsWith("image/")) return { lido: false };
  const canvas = await paraCanvas(file);
  onEtapa("qr");
  const qr = lerQrNfce(await lerQr(canvas).catch(() => null));
  onEtapa("texto");
  const servicoOcr = await ocr();
  const res = await servicoOcr.recognize(canvas, { flatten: false });
  const texto = res.text || "";
  const d = extrairDados(texto);
  const cnpj = qr?.cnpj || d.cnpj;
  let loja = d.loja;
  // the name printed at the top wins; the CNPJ lookup covers a photo where it couldn't be read
  if (!loja && cnpj && d.tipo !== "pix") {
    onEtapa("loja");
    loja = await nomeDoCnpj(cnpj);
  }
  return {
    lido: true,
    valor: qr?.valor ?? d.valor,
    data: qr?.data || d.data,
    loja,
    tipo: qr ? "nota" : d.tipo,
    texto,
  };
}

// Small JPEG for the report's PDF (keeps the file light).
export async function imagemParaPdf(file, max = 1400) {
  const c = await paraCanvas(file, max);
  return { dataUrl: c.toDataURL("image/jpeg", 0.82), largura: c.width, altura: c.height };
}
