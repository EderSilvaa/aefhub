import { aula } from "./aula.mjs";
await aula({ n: 16, titulo: "Conhecer a Rede do Amor em Foco", usuario: "Matheus Lima" }, async p => {
  await p.clica("css:nav.aef-bottom button:nth-of-type(2)"); await p.zz(500);
  p.leg("No RH, a aba Pessoas guarda toda a Rede.");
  await p.toque("Pessoas", 1.9, 600); await p.pausa(1);
  p.leg("Busque por nome, área ou profissão.");
  await p.digita('css:input[placeholder^="Buscar volunt"]', "enfermagem", 1); await p.pausa(.8); await p.rola('css:input[placeholder^="Buscar volunt"]', .12); await p.pausa(1.4);
  p.leg("A ficha mostra contato, ações, faltas e selos.");
  await p.toque("Abrir ficha de Dra. Ana Paula", 1.4, 800); await p.pausa(1.2); await p.rola("Histórico de ações", .3); await p.pausa(1.4); await p.toque("Fechar", .6);
  await p.quieto('css:input[placeholder^="Buscar volunt"]', ""); await p.topo(); await p.zz(200);
  p.leg("Use Filtros para juntar área, status e tags.");
  await p.toque("Filtros", 1.6, 600); await p.toque("Logística", .8, 400); await p.toque("Mostrar", .8, 600); await p.pausa(1);
  p.leg("Membros são as pessoas da organização.");
  await p.topo(); await p.zz(150); await p.toque("Membros", 1.6, 600); await p.pausa(1.2);
  p.leg("Em Empresas ficam os parceiros e o que fizeram.");
  await p.toque("Empresas", 1.8, 600); await p.pausa(.9); await p.digita('css:input[placeholder^="Buscar empresa"]', "Econômico", 1); await p.pausa(1.8);
});
