import { aula } from "./aula.mjs";
import { POS_ACAO } from "./exemplos.mjs";
await aula({ n: 29, titulo: "Tirar o relatório do seu setor", usuario: "Flávia Moraes", trocas: POS_ACAO }, async p => {
  p.leg("No início, toque em Relatório.");
  await p.toque("Relatório", 1.8, 1000); await p.pausa(1);
  p.leg("Escolha o período: mês, três meses ou ano.");
  await p.valor("css:.aef-rel__controls label:last-of-type select", "trimestre", 1.2); await p.zz(500);
  p.leg("O Hub junta ações, presenças e tarefas do setor.");
  await p.rola("css:.aef-rel__folha h2, .aef-rel__folha h3", .1); await p.pausa(2.4);
  p.leg("Imprima ou salve em PDF para a reunião.");
  await p.foco("Imprimir ou salvar PDF", 2.4);
});
