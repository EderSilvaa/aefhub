import fs from "node:fs";
import { aula, D } from "./aula.mjs";
const foto = `data:image/jpeg;base64,${fs.readFileSync(`${D}/foto.jpg`).toString("base64")}`;
await aula({ n: 11, titulo: "Cuidar dos pedidos e proteger rostos", usuario: "Duda Martins", trocas: { "/src/data/marketing.js": [[/https:\/\/picsum.photos\/seed\/[a-z0-9]+\/400\/300/g, foto]] } }, async p => {
  await p.clica("css:nav button:nth-of-type(5)"); await p.zz(500);
  p.leg("Os pedidos de todos chegam em Demandas.");
  await p.foco("Demandas", 1.8); await p.rola("Fila de demandas", .08); await p.pausa(1.2);
  p.leg("Mude o status até Entregue.");
  await p.valor("css:.aef-mkt__status-select", "em_producao", 1.2); await p.valor("css:.aef-mkt__status-select", "entregue", 1.2);
  await p.topo(); await p.zz(150);
  p.leg("No Calendário, agende o post e o responsável.");
  await p.toque("Calendário", 1.8, 600); await p.rola("Agendar postagem", .08); await p.digita("css:#mkt-cal-titulo", "Café de Rua: seja voluntário"); await p.valor("css:#mkt-cal-data", "2025-04-18", .4);
  const id = await p.js(`[...document.querySelector("#mkt-cal-resp").options||[]].find(o=>o.value)?.value||""`); if (id) await p.valor("css:#mkt-cal-resp", id, .7);
  await p.toque("Adicionar ao calendário", .9, 900); await p.pausa(1); await p.topo(); await p.zz(150);
  p.leg("Antes de postar crianças, use a Proteção.");
  await p.toque("Proteção", 1.8, 600); await p.toque("css:.aef-mkt__thumb", 1.1, 6000);
  p.leg("O Hub cobre os rostos. Confira um por um.");
  await p.rola("css:.aef-mkt__stage", .4); await p.foco("css:.aef-mkt__stage", 2.4); await p.toque("css:.aef-mkt__confirm", .9); await p.toque("Salvar no Acervo", 1, 1500); await p.pausa(1.6);
});
