// Thumbnails of the Acervo, kept on this device so an album seen before opens at once.
// Everything is erased when the person signs out (limparMiniaturas).
const CAIXA = "aef-acervo-miniaturas";
const MAXIMO = 1500;
const VALE_DIAS = 30;
const endereco = (id, tamanho) => `/__acervo/${encodeURIComponent(id)}/${tamanho}`;
let geracao = 0; // a download that was still running at sign-out must not be stored afterwards
let gravadas = 0;

const abrir = () => (typeof caches === "undefined" ? Promise.resolve(null) : caches.open(CAIXA).catch(() => null));
export const geracaoAtual = () => geracao;

export async function lerMiniatura(id, tamanho) {
  try {
    const guardada = await (await abrir())?.match(endereco(id, tamanho));
    if (!guardada || Date.now() - Number(guardada.headers.get("x-guardada-em")) > VALE_DIAS * 86400_000) return null;
    return await guardada.blob();
  } catch { return null; }
}

export async function guardarMiniatura(id, tamanho, blob, daGeracao) {
  try {
    const caixa = await abrir();
    if (!caixa || daGeracao !== geracao) return;
    await caixa.put(endereco(id, tamanho), new Response(blob, { headers: { "Content-Type": blob.type, "x-guardada-em": String(Date.now()) } }));
    if (daGeracao !== geracao) { await caches.delete(CAIXA); return; }
    gravadas += 1;
    if (gravadas % 100 === 1) { // the oldest ones leave when there are too many
      const chaves = await caixa.keys();
      if (chaves.length > MAXIMO) await Promise.all(chaves.slice(0, chaves.length - MAXIMO + 200).map(c => caixa.delete(c)));
    }
  } catch { /* no space or private window: the photo still shows, only is not kept */ }
}

export async function limparMiniaturas() {
  geracao += 1;
  try { if (typeof caches !== "undefined") await caches.delete(CAIXA); } catch { /* nothing kept */ }
}
