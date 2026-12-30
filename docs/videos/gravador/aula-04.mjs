import { aula } from "./aula.mjs";
await aula({ n: 4, titulo: "Pedir uma arte ao Marketing", usuario: "Flávia Moraes" }, async p => {
  p.leg("Em + Criar, toque em Pedir ao Marketing.");
  await p.toque("Criar", 1.3); await p.toque("Pedir ao Marketing", 1.2, 600);
  p.leg("Diga o que precisa e para quando.");
  await p.digita("css:[role=dialog] input", "Arte para chamar voluntários do Café de Rua"); await p.valor("css:[role=dialog] input[type=date]", "2025-04-18");
  await p.digita("css:[role=dialog] textarea", "Para o Instagram, com data, hora e o link de inscrição.", 4); await p.toque("Enviar pedido", 1, 900);
  p.leg("O pedido chega direto para eles.");
  await p.pausa(1.2); await p.toque("css:nav button[aria-label*=Marketing], nav button:nth-of-type(5)", .9, 900); await p.rola("Fila de demandas", .1); await p.foco("css:.aef-mkt__list > li", 2.6);
});
