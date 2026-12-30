import { aula } from "./aula.mjs";
await aula({ n: 21, titulo: "Dividir as tarefas no POP", usuario: "Flávia Moraes" }, async p => {
  await p.ir("/?abrir=acao&id=demo-1", 1200);
  p.leg("Na ação, a aba POP divide o trabalho do dia.");
  await p.toque("POP", 1.9, 600); await p.pausa(.8);
  p.leg("Abra uma função para ver e dividir as tarefas.");
  await p.rola("Quem faz o quê", .08); await p.toque("css:.aef-pop__funcao:first-child .aef-pop__funcao-cab", 1.6, 500); await p.pausa(.8);
  p.leg("Escolha quem faz cada tarefa.");
  await p.rola("css:.aef-pop__funcao:first-child .aef-pop__quem", .4);
  const nome = await p.js(`[...document.querySelector(".aef-pop__funcao:first-child .aef-pop__quem").options].map(o=>o.value).filter(Boolean)[0]`); await p.valor("css:.aef-pop__funcao:first-child .aef-pop__quem", nome, .3); await p.pausa(1);
  p.leg("Terminou? Marque a tarefa como feita.");
  await p.toque("css:.aef-pop__funcao:first-child .aef-ops__task:not([data-done]) button, .aef-pop__funcao:first-child .aef-ops__task:not([data-done]) input", 1.6, 400); await p.pausa(1);
  p.leg("Copie tudo pronto para o grupo do WhatsApp.");
  await p.rola("Copiar p/ WhatsApp", .2); await p.toque("Copiar p/ WhatsApp", 1.8, 500); await p.pausa(1.6);
});
