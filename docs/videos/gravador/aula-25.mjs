import { aula } from "./aula.mjs";
await aula({ n: 25, titulo: "Repetir ou cancelar uma ação", usuario: "Helena Prado" }, async p => {
  await p.ir("/?abrir=acao&id=demo-2", 1200);
  p.leg("Vai fazer de novo? Abra a ação que já passou.");
  await p.pausa(2); 
  p.leg("Toque em Repetir esta ação e mude a data.");
  await p.toque("Repetir esta ação", 1.8, 800); await p.valor("css:#ops-nova-data", "2025-06-14", .8);
  p.leg("O Hub avisa o que vem copiado da anterior.");
  await p.foco("css:#ops-nova-base", 2.4); await p.clica("Fechar"); await p.zz(200);
  await p.ir("/?abrir=acao&id=demo-1", 1200);
  p.leg("Não vai acontecer? Desça até o fim do Plano.");
  await p.rola("A ação não vai acontecer", .6); await p.toque("A ação não vai acontecer", 1.8, 700);
  p.leg("Conte o que houve. O relato fica em Documentos.");
  await p.digita("css:#ops-cancel-motivo", "A praça estará em obra e não achamos outro local a tempo.", 4); await p.pausa(.6); await p.foco("Encerrar ação", 2);
});
