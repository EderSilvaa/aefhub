import { aula } from "./aula.mjs";
import { PLANO } from "./exemplos.mjs";
await aula({ n: 5, titulo: "Criar a ação e enviar o Plano de Ação", usuario: "Flávia Moraes" }, async p => {
  await p.clica("css:nav button:nth-of-type(3)"); await p.zz(500);
  p.leg("Em Operações, toque em + Nova.");
  await p.toque("Nova", 1.5, 600);
  p.leg("Preencha nome, tipo, data e local.");
  await p.digita("css:[role=dialog] input", "Café de Rua, Maio"); await p.valor("css:[role=dialog] input[type=date]", "2025-05-24", .5); await p.valor("css:[role=dialog] select", "Café de Rua", .6); await p.foco("Local", .8);
  p.leg("Dá para copiar de uma ação anterior.");
  await p.foco("Copiar de uma ação anterior", 2.2); await p.toque("Criar ação", .9, 1200);
  p.leg("Responda o Plano de Ação e envie.");
  if (!(await p.js("!!__acha('css:textarea[id*=objetivo]')"))) { await p.toque("Café de Rua, Maio", 1, 900); }
  await p.digita("css:[id*=-objetivo]", PLANO.objetivo, 6); await p.quieto("css:[id*=-publico]", PLANO.publico); await p.quieto("css:[id*=-beneficiarios]", "180"); await p.quieto("css:textarea[id*=-equipe]", PLANO.equipe); await p.quieto("css:[id*=-logistica]", PLANO.logistica); await p.quieto("css:[id*=-orcamento]", "650");
  await p.rola("css:[id*=-logistica]", .2, 16); await p.pausa(.8); await p.toque("Caixa da AEF", .7); await p.toque("Enviar ao Financeiro", 1, 800);
  p.leg("O Financeiro dá o parecer em até 5 dias.");
  await p.rola("Aguardando parecer", .1); await p.foco("Aguardando parecer", 2.2);
  p.leg("Se o Financeiro for responsável, vai à Presidência.");
  await p.pausa(2.4);
});
