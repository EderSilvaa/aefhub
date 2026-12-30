// Chrome sem janela, no modo demonstração, com data e exemplos fixos só dentro deste navegador.
import { spawn } from "node:child_process";
import fs from "node:fs";
export const D = process.env.AULA_DIR;
export const zz = ms => new Promise(r => setTimeout(r, ms));
export const BASE = "http://localhost:5174";
const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
export const TELAS = { cel: { W: 375, H: 698, dpr: 860 / 375 }, pc: { W: 1280, H: 720, dpr: 1.25 } };

export async function abrir({ tela = "cel", porta = 9333, trocas = {}, inicio = "2025-04-10T15:00:00" } = {}) {
  const { W, H, dpr } = TELAS[tela], cel = tela === "cel";
  const perfil = `${D}/perfil-${porta}`;
  fs.rmSync(perfil, { recursive: true, force: true });
  const p = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${porta}`, `--user-data-dir=${perfil}`, "--lang=pt-BR", "--accept-lang=pt-BR", "--no-first-run", "--hide-scrollbars", "--disable-gpu", "about:blank"], { stdio: "ignore" });
  let alvo;
  for (let i = 0; i < 100 && !alvo; i++) { await zz(200); try { alvo = (await (await fetch(`http://127.0.0.1:${porta}/json`)).json()).find(t => t.type === "page"); } catch { /* still starting */ } }
  const ws = new WebSocket(alvo.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; });
  let n = 0; const esp = new Map(), erros = [];
  const cmd = (method, params = {}) => new Promise((ok, no) => { const id = ++n; esp.set(id, d => (d.error ? no(new Error(`${method} ${d.error.message}`)) : ok(d.result))); ws.send(JSON.stringify({ id, method, params })); });
  const troque = async q => {
    const r = await cmd("Fetch.getResponseBody", { requestId: q.requestId });
    let t = r.base64Encoded ? Buffer.from(r.body, "base64").toString("utf8") : r.body;
    const arq = Object.keys(trocas).find(k => q.request.url.includes(k));
    for (const [de, para] of trocas[arq] || []) { if (t.search(de instanceof RegExp ? de : de.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) < 0) erros.push(`troca sem alvo em ${arq}: ${String(de).slice(0, 60)}`); t = t.replace(de, para); }
    await cmd("Fetch.fulfillRequest", { requestId: q.requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "text/javascript" }], body: Buffer.from(t).toString("base64") });
  };
  ws.onmessage = m => {
    const d = JSON.parse(m.data);
    if (d.id) { esp.get(d.id)?.(d); esp.delete(d.id); }
    else if (d.method === "Fetch.requestPaused") troque(d.params).catch(e => erros.push(e.message));
    else if (d.method === "Runtime.exceptionThrown") erros.push(d.params.exceptionDetails.exception?.description?.slice(0, 200) || d.params.exceptionDetails.text);
    else if (d.method === "Page.javascriptDialogOpening") { cmd("Page.handleJavaScriptDialog", { accept: true }); }
  };
  await cmd("Page.enable"); await cmd("Runtime.enable");
  if (Object.keys(trocas).length) await cmd("Fetch.enable", { patterns: Object.keys(trocas).map(k => ({ urlPattern: `*${k}*`, requestStage: "Response" })) });
  await cmd("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: dpr, mobile: cel });
  if (cel) await cmd("Emulation.setTouchEmulationEnabled", { enabled: true });
  await cmd("Emulation.setLocaleOverride", { locale: "pt-BR" });
  await cmd("Page.addScriptToEvaluateOnNewDocument", { source: `
    { const R = Date, d0 = new R(${JSON.stringify(inicio)}).getTime() - R.now();
      window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + d0); } static now() { return R.now() + d0; } }; }
    if (navigator.serviceWorker) navigator.serviceWorker.register = () => new Promise(() => {});
    { const T = [["localhost:5174", "hub.amoremfoco.org"], ["Operacoes", "Operações"], [" · 0 ações", ""]];
      const ver = no => { if (no.nodeType === 3) { for (const [a, b] of T) if (no.nodeValue.includes(a)) no.nodeValue = no.nodeValue.replace(a, b); } else no.childNodes.forEach(ver); };
      new MutationObserver(ms => ms.forEach(m => (m.type === "characterData" ? ver(m.target) : m.addedNodes.forEach(ver)))).observe(document, { subtree: true, childList: true, characterData: true }); }` });
  const js = async e => { const r = await cmd("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || e); return r.result.value; };
  const foto = async arq => { const r = await cmd("Page.captureScreenshot", { format: "jpeg", quality: 95, optimizeForSpeed: true }); fs.writeFileSync(arq, Buffer.from(r.data, "base64")); };
  const tocar = async r => { const x = r[0] + r[2] / 2, y = r[1] + r[3] / 2; for (const type of ["mousePressed", "mouseReleased"]) await cmd("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }); };
  const ir = async (u, ms = 1500) => { await cmd("Page.navigate", { url: /^(https?|file):/.test(u) ? u : BASE + u }); for (let i = 0; i < 60 && !(await js("document.readyState==='complete' && document.body.innerText.trim().length>20").catch(() => false)); i++) await zz(200); await zz(ms); };
  const fim = async () => { try { await cmd("Browser.close"); } catch { /* closing */ } p.kill(); };
  const entrar = async (usuario, antes = "") => {
    await ir("/", 300);
    await js(`localStorage.setItem("aef_instalar_dispensado_em",String(Date.now()));localStorage.setItem("aef_notif_dispensado_em",String(Date.now()));${antes}`);
    const clicar = t => js(`[...document.querySelectorAll("button")].find(b=>b.textContent.trim().startsWith(${JSON.stringify(t)}))?.click()`);
    await clicar(usuario); await zz(300); await clicar("Entrar"); await zz(1500); await clicar("Pular"); await zz(500);
  };
  return { cmd, js, foto, tocar, ir, fim, entrar, erros, H };
}
