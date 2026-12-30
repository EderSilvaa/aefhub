// Ferramentas de uma aula: cada passo vira telas + tempo + toque, guardados em <AULA_DIR>/<n>/tl.json.
import fs from "node:fs";
import { abrir, BASE, D, zz } from "./navegador.mjs";
import { TROCAS } from "./exemplos.mjs";

export async function aula({ n, titulo, tela = "cel", usuario, antes = "", trocas = {}, inicio, entrar = true }, passos) {
  const pasta = `${D}/${n}`;
  fs.rmSync(pasta, { recursive: true, force: true }); fs.mkdirSync(pasta, { recursive: true });
  const todas = { ...TROCAS }; for (const k in trocas) todas[k] = [...(todas[k] || []), ...trocas[k]];
  const c = await abrir({ tela, porta: 9400 + n, trocas: todas, inicio });
  const tl = [], legs = []; let nf = 0, novaLeg = false;
  const { js } = c;
  const grava = async (seg, extra = {}) => { const img = `${String(nf++).padStart(3, "0")}.jpg`; await c.foto(`${pasta}/${img}`); tl.push({ img, seg, leg: legs.length - 1, ...extra }); };
  // the first still after a caption change stays long enough to read it
  const leitura = seg => { if (!novaLeg) return seg; novaLeg = false; return Math.max(seg, 1 + legs.at(-1).length / 26); };
  // "css:..." or the visible text; the open dialog comes first
  await c.cmd("Page.addScriptToEvaluateOnNewDocument", { source: `window.__acha = alvo => {
    const vis = e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
    const dlg = [...document.querySelectorAll("[role=dialog]")].filter(vis).pop();
    for (const raiz of [dlg, document].filter(Boolean)) {
      if (alvo.startsWith("css:")) { const e = [...raiz.querySelectorAll(alvo.slice(4))].filter(vis)[0]; if (e) return e; continue; }
      const cs = [...raiz.querySelectorAll("button,[role=button],a,summary,label,[role=tab],[role=radio],select,h1,h2,h3,h4,strong,li,p,dt,span")].filter(vis);
      const t = e => e.textContent.trim(), a = e => e.getAttribute("aria-label") || "";
      const e = cs.find(e => t(e) === alvo || a(e) === alvo) || cs.find(e => t(e).startsWith(alvo) || a(e).startsWith(alvo));
      if (e) return e.closest("button,[role=button],a,summary,label") || e;
    } return null; };` });
  const ret = alvo => js(`(()=>{const e=__acha(${JSON.stringify(alvo)});if(!e)return null;const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()`);
  const exige = async alvo => { for (let i = 0; i < 12; i++) { const r = await ret(alvo); if (r) return r; await zz(150); } await c.foto(`${pasta}/erro.jpg`); throw new Error(`aula ${n}: não achei "${alvo}"`); };
  // scroll the right container until the target sits at "pos" (0 top .. 1 bottom), filming the way
  const rola = async (alvo, pos = .42, quadros = 12) => {
    await exige(alvo);
    const d = await js(`(()=>{const e=__acha(${JSON.stringify(alvo)});let s=e.parentElement;while(s&&!(s.scrollHeight>s.clientHeight+4&&/(auto|scroll)/.test(getComputedStyle(s).overflowY)))s=s.parentElement;
      if(!s||s===document.body)s=document.scrollingElement;window.__sc=s;const raiz=s===document.scrollingElement,R=raiz?{top:70,height:innerHeight-150}:s.getBoundingClientRect(),r=e.getBoundingClientRect();
      const vai=r.top+Math.min(r.height,R.height)/2-(R.top+R.height*${pos});const max=s.scrollHeight-s.clientHeight;return [s.scrollTop,Math.max(0,Math.min(max,s.scrollTop+vai))]})()`);
    if (Math.abs(d[1] - d[0]) < 10) return;
    for (let i = 1; i <= quadros; i++) { const t = i / quadros, s = t * t * (3 - 2 * t); await js(`__sc.scrollTo({top:${d[0] + (d[1] - d[0]) * s},behavior:"instant"})`); await zz(20); await grava(1 / 24, { rol: true }); }
  };
  const visivel = alvo => js(`(()=>{const e=__acha(${JSON.stringify(alvo)});const r=e.getBoundingClientRect();const nav=e.closest('[role=dialog],nav,header')?0:innerWidth<700?84:0;if(r.top<0||r.bottom>innerHeight-nav)return false;
    const p=document.elementFromPoint(Math.min(innerWidth-2,Math.max(1,r.x+r.width/2)),r.y+Math.min(r.height-3,r.height/2+8));return !!p&&(e.contains(p)||p.contains(e))})()`);
  // abas que passam da largura da tela: traz para dentro antes de tocar
  const deLado = alvo => js(`(()=>{const e=__acha(${JSON.stringify(alvo)}),r=e.getBoundingClientRect();if(r.right>innerWidth||r.left<0){let s=e.parentElement;while(s&&s.scrollWidth<=s.clientWidth+4)s=s.parentElement;if(s)s.scrollTo({left:s.scrollLeft+r.left-(innerWidth-r.width)/2,behavior:"instant"});}})()`);
  const chega = async (alvo, pos) => { await exige(alvo); await deLado(alvo); await zz(60); if (!(await visivel(alvo))) { await rola(alvo, pos); await zz(120); } return exige(alvo); };
  const p = {
    c, js, zz, grava, rola,
    leg: t => { if (t.length > 60) throw new Error(`legenda longa: ${t}`); legs.push(t); novaLeg = true; },
    pausa: async (seg = 1) => grava(leitura(seg)),
    foco: async (alvo, seg = 1.8) => { const r = await chega(alvo); await grava(leitura(seg), { rect: r }); },
    toque: async (alvo, seg = 1, espera = 450) => { const r = await chega(alvo); await grava(leitura(seg), { rect: r, toque: true }); await c.tocar(await exige(alvo)); await zz(espera); },
    digita: async (alvo, texto, passo = 3) => {
      const r = await chega(alvo); await grava(leitura(.55), { rect: r, toque: true }); await c.tocar(r); await zz(120);
      await js(`__acha(${JSON.stringify(alvo)}).focus()`);
      for (let i = 0; i < texto.length; i += passo) { await c.cmd("Input.insertText", { text: texto.slice(i, i + passo) }); await grava(.07, { rect: r }); }
      await js("document.activeElement.blur()"); await zz(60);
    },
    valor: async (alvo, v, seg = .7) => {
      const r = await chega(alvo); await grava(leitura(.55), { rect: r, toque: true });
      await js(`(()=>{const e=__acha(${JSON.stringify(alvo)});const P=e.tagName==="SELECT"?HTMLSelectElement:e.tagName==="TEXTAREA"?HTMLTextAreaElement:HTMLInputElement;Object.getOwnPropertyDescriptor(P.prototype,"value").set.call(e,${JSON.stringify(v)});e.dispatchEvent(new Event(e.tagName==="SELECT"?"change":"input",{bubbles:true}))})()`);
      await zz(150); await grava(seg, { rect: await exige(alvo) });
    },
    // fill without filming (parts that would only take time)
    quieto: async (alvo, v) => { await exige(alvo); await js(`(()=>{const e=__acha(${JSON.stringify(alvo)});const P=e.tagName==="SELECT"?HTMLSelectElement:e.tagName==="TEXTAREA"?HTMLTextAreaElement:HTMLInputElement;Object.getOwnPropertyDescriptor(P.prototype,"value").set.call(e,${JSON.stringify(v)});e.dispatchEvent(new Event(e.tagName==="SELECT"?"change":"input",{bubbles:true}))})()`); await zz(50); },
    arquivo: async (seletor, caminho) => { const { root } = await c.cmd("DOM.getDocument", { depth: 0 }); const { nodeIds } = await c.cmd("DOM.querySelectorAll", { nodeId: root.nodeId, selector: seletor }); await c.cmd("DOM.setFileInputFiles", { nodeId: nodeIds.at(-1), files: [caminho] }); await zz(300); },
    clica: async alvo => { await exige(alvo); await js(`__acha(${JSON.stringify(alvo)}).click()`); await zz(450); },
    ir: (u, ms) => c.ir(u, ms), topo: () => js("scrollTo({top:0,behavior:'instant'})"),
  };
  try {
    if (entrar) await c.entrar(usuario, antes);
    await passos(p);
    fs.writeFileSync(`${pasta}/tl.json`, JSON.stringify({ titulo, tela, legs, tl }));
    console.log(`aula ${n}: ${nf} telas, ${tl.reduce((a, t) => a + t.seg, 1.6).toFixed(1)}s`, c.erros.length ? c.erros : "");
  } catch (e) { fs.writeFileSync(`${pasta}/tl.json`, JSON.stringify({ titulo, tela, legs, tl })); console.log(e.message, c.erros); process.exitCode = 1; } finally { await c.fim(); }
}
export { BASE, D };
