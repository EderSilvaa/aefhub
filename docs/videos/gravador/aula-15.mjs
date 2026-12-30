import { aula } from "./aula.mjs";
import { FEEDBACKS, POS_ACAO } from "./exemplos.mjs";
await aula({ n: 15, titulo: "Ler os feedbacks da equipe", usuario: "Matheus Lima", trocas: { "/src/data/acoes.js": [...POS_ACAO["/src/data/acoes.js"], FEEDBACKS] } }, async p => {
  await p.clica("css:nav.aef-bottom button:nth-of-type(2)"); await p.zz(600);
  p.leg("No RH, abra a aba Feedbacks.");
  await p.toque("Feedbacks", 1.8, 700); await p.pausa(.8);
  p.leg("Os três números resumem o que chegou.");
  await p.foco("css:.aef-fb__nums", 2);
  p.leg("Veja quem foi destaque e por quê.");
  await p.rola("css:.aef-fb__card--destaque", .3); await p.foco("css:.aef-fb__card--destaque", 2);
  p.leg("Leia o que cada organizador contou.");
  await p.rola("O que a equipe contou", .1); await p.pausa(2.6);
  p.leg("As notas mostram quem está indo bem.");
  await p.rola("Por pessoa", .15); await p.pausa(2.4);
});
