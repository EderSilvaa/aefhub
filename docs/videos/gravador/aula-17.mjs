import { aula } from "./aula.mjs";
import { POS_ACAO } from "./exemplos.mjs";
await aula({ n: 17, titulo: "Registrar e acompanhar uma ocorrência", usuario: "Matheus Lima", trocas: POS_ACAO }, async p => {
  await p.clica("css:nav.aef-bottom button:nth-of-type(2)"); await p.zz(500);
  p.leg("No RH, abra Acompanhamento e Ocorrências.");
  await p.toque("Acompanhamento", 1.8, 600); await p.toque("Ocorrências", 1.2, 600); await p.pausa(.7);
  p.leg("Toque em Registrar e diga sobre quem é.");
  await p.toque("Registrar", 1.7, 500); await p.valor("css:#rh-oc-voluntario", "(91) 98123-4509", .6); await p.valor("css:#rh-oc-acao", "demo-2", .6);
  p.leg("Escolha o tipo e conte o que aconteceu.");
  await p.valor("css:#rh-oc-tipo", "saiu_antes", .6); await p.digita("css:#rh-oc-descricao", "Precisou sair uma hora antes e não avisou a coordenação.", 4); await p.toque("css:form.aef-rh__form button[type=submit]", 1, 800);
  p.leg("Anote a providência e mude a situação.");
  await p.rola("css:.aef-rh__record", .25); await p.valor("css:.aef-rh__record select", "acompanhamento", .7); await p.digita("css:.aef-rh__record input", "Conversa marcada para sexta", 3); await p.toque("Salvar", .9, 700); await p.pausa(1);
  p.leg("É confidencial: só o RH e o Super Admin veem.");
  await p.topo(); await p.zz(150); await p.foco("Confidencial", 2.4);
});
