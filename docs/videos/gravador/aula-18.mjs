import { aula } from "./aula.mjs";
import { POS_ACAO } from "./exemplos.mjs";
await aula({ n: 18, titulo: "Usar as tags dos voluntários", usuario: "Helena Prado", trocas: POS_ACAO }, async p => {
  await p.clica("css:nav.aef-bottom button:nth-of-type(2)"); await p.clica("Pessoas"); await p.zz(300);
  p.leg("Na ficha da pessoa, toque em + Tag.");
  await p.quieto('css:input[placeholder^="Buscar volunt"]', "Karina"); await p.zz(200); await p.toque("Abrir ficha de Karina Brito", 1.8, 800); await p.toque("css:.aef-tag--add", 1.2, 500);
  p.leg("Escolha uma pronta ou crie a sua.");
  await p.toque("+ Tem carro", 1.5, 400); await p.digita('css:[aria-label="Nova tag"]', "Toca violão", 1); await p.toque("Criar", .7, 400); await p.toque("Pronto", .7, 400); await p.pausa(.9);
  await p.clica("Fechar"); await p.quieto('css:input[placeholder^="Buscar volunt"]', "Flávia"); await p.zz(250);
  p.leg("As com estrela o Hub põe sozinho, pelo pós-ação.");
  await p.clica("Abrir ficha de Flávia Souza"); await p.zz(600); await p.foco("css:.aef-tags--ficha", 2.4); await p.clica("Fechar"); await p.quieto('css:input[placeholder^="Buscar volunt"]', ""); await p.topo(); await p.zz(200);
  p.leg("Em Filtros, ache todo mundo com a mesma tag.");
  await p.toque("Filtros", 1.5, 600); await p.toque("Tem carro", 1, 400); await p.toque("Mostrar", .8, 600); await p.rola("css:.aef-rh__row", .3); await p.pausa(1.4);
  p.leg("Na Equipe da ação, a busca também acha por tag.");
  await p.clica("css:nav.aef-bottom button:nth-of-type(3)"); await p.zz(600); await p.clica("Café de Rua"); await p.zz(700); await p.clica("Equipe"); await p.zz(300); await p.rola("css:#ops-add-vol", .2); await p.digita("css:#ops-add-vol", "carro", 1); await p.pausa(2.2);
});
