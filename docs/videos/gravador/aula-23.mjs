import { aula } from "./aula.mjs";
await aula({ n: 23, titulo: "Saber com quem está cada coisa", usuario: "Flávia Moraes" }, async p => {
  await p.clica("css:nav.aef-bottom button:nth-of-type(3)"); await p.zz(500);
  p.leg("Em Ops, abra o Inventário.");
  await p.toque("Inventário", 1.8, 700); await p.pausa(.8);
  p.leg("Veja com quem está cada material.");
  await p.rola("css:.aef-inv__groups section", .1); await p.pausa(2);
  p.leg("Mudou de mão? Abra o item e passe adiante.");
  await p.topo(); await p.digita('css:[aria-label="Buscar no inventário"]', "caixa de som", 2); await p.zz(200); await p.toque("css:.aef-inv__groups li button, .aef-inv__groups li", 1, 600); await p.toque("Passar para outra pessoa", 1, 600); await p.digita("css:#inv-transf-para", "Matheus Lima", 2); await p.toque("css:[role=dialog] .aef-ops__dialog-foot button:last-child", .9, 700);
  await p.quieto('css:[aria-label="Buscar no inventário"]', ""); await p.topo(); await p.zz(200);
  p.leg("Chegou doação? Registre em Doações.");
  await p.toque("css:.aef-inv__view:nth-child(3)", 1.7, 500); await p.toque("css:.aef-inv__novo", .9, 600);
  await p.digita("css:#inv-novo-nome", "Leite em pó", 2); await p.digita("css:#inv-novo-qtd", "20", 1); await p.digita("css:#inv-novo-doador", "Campanha da escola", 3); await p.quieto("css:#inv-novo-val", "2025-05-02"); if (await p.js('!!document.querySelector("#inv-novo-resp")')) await p.digita("css:#inv-novo-resp", "Flávia Moraes", 3);
  await p.toque("css:[role=dialog] .aef-ops__dialog-foot button:last-child", .9, 800);
  p.leg("O que vence antes fica no topo da lista.");
  await p.rola("css:.aef-inv__dica", .15); await p.pausa(2.4);
});
