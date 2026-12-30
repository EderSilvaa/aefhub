import { aula } from "./aula.mjs";
import { PESSOAS, guarda, inscricao } from "./exemplos.mjs";
await aula({ n: 6, titulo: "Abrir as inscrições e chamar os voluntários", usuario: "Flávia Moraes",
  antes: guarda("aef_demo_insc_cfg_demo-1", { abertas: false, descricao: "Vamos servir o café da manhã para quem vive nas ruas do centro. O preparo começa às 5h.", capaPath: "", formulario: { perguntas: [], horario: "06:00" } }) + guarda("aef_demo_inscricoes", [inscricao(PESSOAS[0], 9, "demo-2")]) }, async p => {
  await p.ir("/?abrir=acao&id=demo-1", 1200);
  p.leg("Na aba Inscrições, toque em Abrir.");
  await p.toque("Inscrições", 1.9, 600); await p.pausa(.6); await p.toque("Abrir", 1.2, 700); await p.pausa(1.2);
  p.leg("Copie o link e mande no grupo.");
  await p.toque("css:.aef-insc__link button", 1.9, 400); await p.pausa(1.3);
  p.leg("Quem é novo preenche a ficha.");
  await p.ir("/inscricao/demo-1", 700); await p.pausa(1.8); await p.rola("Nome completo", .1); await p.pausa(1.5);
  p.leg("Quem já veio usa só WhatsApp e nascimento.");
  await p.rola("Já me inscrevi antes", .4); await p.toque("Já me inscrevi antes", 1.8, 500);
  await p.digita("css:#pub-tel", "(91) 90000-0109", 2); await p.valor("css:#pub-nasc", "1998-08-20"); await p.toque("Continuar", .9, 600);
  await p.pausa(1.1); await p.toque("Sim, já participei de Café", .8); await p.toque("Sim, concordo", .8); await p.toque("Quero participar", .9, 900); await p.pausa(1.8);
  p.leg("Os inscritos aparecem aqui.");
  await p.js(`(()=>{const k="aef_demo_inscricoes",l=JSON.parse(localStorage.getItem(k));localStorage.setItem(k,JSON.stringify([...l,...${JSON.stringify(PESSOAS.slice(1).map((x, i) => inscricao(x, i)))}]))})()`);
  await p.ir("/?abrir=acao&id=demo-1", 1200); await p.clica("Inscrições"); await p.pausa(1.2); await p.rola("css:.aef-insc__cab", .05); await p.pausa(.6); await p.foco("css:.aef-insc__pessoa", 2.4);
});
