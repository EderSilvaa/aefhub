import { aula } from "./aula.mjs";
import { POS_ACAO } from "./exemplos.mjs";
await aula({ n: 14, titulo: "Dar feedback depois da ação", usuario: "Flávia Moraes", trocas: POS_ACAO }, async p => {
  p.leg("Até 7 dias depois da ação, abra seu perfil.");
  await p.toque("css:header button[aria-label*=erfil], button[aria-label*=erfil]", 1.8, 800);
  p.leg("Em Minhas ações, toque em Dar feedback.");
  await p.toque("Dar feedback", 1.8, 800);
  p.leg("Conte como foi para você.");
  await p.digita("css:#ops-fb-texto", "O mutirão funcionou. Na próxima, chegar 30 minutos antes para montar as mesas.", 5); await p.pausa(.6);
  p.leg("Dê nota de 1 a 5 aos voluntários.");
  await p.rola("Avaliação dos voluntários", .1); await p.toque("css:.aef-ops__aval-item:first-child .aef-ops__aval-head", 1.2, 400);
  for (let i = 1; i <= 6; i++) { const a = `css:.aef-ops__aval-item:first-child .aef-ops__aval-row:nth-of-type(${i}) .aef-ops__nota:nth-child(${i === 4 ? 4 : 5})`; if (i < 3) await p.toque(a, .6, 200); else await p.clica(a); }
  await p.pausa(1.1);
  p.leg("Alguém mandou bem? Marque como destaque.");
  await p.rola("Adicionar ocorrência ou destaque", .45); await p.toque("Adicionar ocorrência ou destaque", 1.4, 400);
  const v = await p.js(`document.querySelector('[aria-label="Ocorrência 1: sobre quem"] optgroup option').value`);
  await p.valor('css:[aria-label="Ocorrência 1: sobre quem"]', v, .4); await p.valor('css:[aria-label="Ocorrência 1: tipo"]', "destaque", .5); await p.digita("css:#ops-fb-desc-0", "Acolheu todo mundo na fila", 3); await p.pausa(.5);
  p.leg("Só a coordenação e o RH leem o que você enviou.");
  await p.toque("Enviar feedback", 2, 900); await p.pausa(1.4);
});
