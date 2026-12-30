import { aula } from "./aula.mjs";
await aula({ n: 22, titulo: "Fazer a chamada no dia da ação", usuario: "Flávia Moraes", inicio: "2025-04-26T07:10:00" }, async p => {
  await p.ir("/?abrir=acao&id=demo-1", 1200);
  p.leg("No dia da ação, abra a aba Equipe.");
  await p.toque("Equipe", 1.9, 700);
  p.leg("A chamada já está aberta, contando quem chegou.");
  await p.rola("css:.aef-eq__chamada", .15); await p.foco("css:.aef-eq__chamada", 2);
  p.leg("Chegou alguém? Toque em Chegou?");
  for (let i = 0; i < 4; i++) await p.toque('css:.aef-eq__chegou[aria-pressed="false"]', i ? .7 : 1.6, 450);
  await p.pausa(.8);
  p.leg("Em Capacitação, marque quem veio ao treinamento.");
  await p.rola("css:.aef-eq__modo", .15); await p.toque("Capacitação", 1.8, 600); await p.toque('css:.aef-eq__chegou[aria-pressed="false"]', .8, 500); await p.pausa(1);
  p.leg("Ao finalizar a ação, as presenças já vêm marcadas.");
  await p.rola("css:.aef-eq__modo", .15); await p.toque("Dia da ação", .9, 500); await p.pausa(2);
});
