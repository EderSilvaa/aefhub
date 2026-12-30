import { aula } from "./aula.mjs";
await aula({ n: 9, titulo: "Receber um voluntário novo", usuario: "Matheus Lima",
  // no demo a ficha só mostra: na gravação ela também edita, e a mudança vale até o fim do vídeo
  trocas: { "/src/data/VoluntariosContext.jsx": [["enabled ? { replace, requestFotos, fotoUrls } : null", "({ replace: u => setDemoTags(p => ({ ...p, [u.id]: u })), requestFotos: () => {}, fotoUrls: {} })"], ["...demoTags[id] ? { tags: demoTags[id] } : {}", "...(demoTags[id] || {})"]],
    "/src/data/voluntarios.js": [["export async function updateVoluntario(id, fields) {", 'export async function updateVoluntario(id, fields) {\n  return { id, status: fields.status, novato: false, verified: true, origem: "", area: fields.area || "Sem área", rawArea: fields.area || "" };'], ["export async function getSaude(id) {", 'export async function getSaude(id) {\n  return "";']] } }, async p => {
  await p.clica("css:nav.aef-bottom button:nth-of-type(2)"); await p.zz(500);
  p.leg("No RH, abra Pessoas e toque em Ver inscrições.");
  await p.toque("Pessoas", 1.9, 600); await p.toque("Ver inscrições", 1.4, 700); await p.pausa(.6);
  p.leg("Abra a ficha e fale com a pessoa.");
  await p.toque("Abrir ficha de Marina", 1.6, 900); await p.pausa(1.4); await p.rola("WhatsApp", .4); await p.foco("WhatsApp", 1.4);
  p.leg("Depois da conversa, mude para Ativo.");
  await p.rola("css:#vol-status", .3); await p.valor("css:#vol-status", "ativo", .9); await p.valor("css:#vol-area", "Alimentação", .6); await p.toque("Salvar ficha", 1, 900); await p.pausa(1.2);
  p.leg("Chegou fora do site? Cadastre em + Novo.");
  await p.js(`document.querySelector(".aef-vol__foot button")?.click()`); await p.zz(500); await p.topo(); await p.zz(150); await p.toque("Novo", 1.8, 700); await p.pausa(1.6);
});
