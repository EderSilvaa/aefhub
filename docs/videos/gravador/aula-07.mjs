import { aula } from "./aula.mjs";
import { PESSOAS, guarda, inscricao } from "./exemplos.mjs";
await aula({ n: 7, titulo: "Sortear e montar a equipe", usuario: "Flávia Moraes",
  antes: guarda("aef_demo_insc_cfg_demo-1", { abertas: true, descricao: "", capaPath: "", formulario: { perguntas: [], horario: "06:00" } }) + guarda("aef_demo_inscricoes", PESSOAS.map((x, i) => inscricao(x, i))) }, async p => {
  await p.ir("/?abrir=acao&id=demo-1", 1200);
  await p.js("window.open=()=>null");
  p.leg("Tem mais gente que vaga? Use o Sorteio.");
  await p.js("__acha('Sorteio').scrollIntoView({inline:'end',block:'nearest'})"); await p.toque("Sorteio", 1.5, 600); await p.toque("Realizar sorteio", 1.1, 600);
  p.leg("Ponha as vagas e toque em Realizar sorteio.");
  await p.valor("css:#ops-vagas", "4", .8); await p.valor("css:#ops-min-novatos", "1", .8); await p.rola("css:[role=dialog] .aef-ops__pool", .1, 16); await p.pausa(.8); await p.toque("css:[role=dialog] .aef-ops__dialog-foot .aef-ops__btn--primary", 1.1, 1200);
  p.leg("Chame no WhatsApp e marque quem confirmou.");
  await p.rola("css:[role=dialog] .aef-ops__draw-head", .06); await p.foco("css:[role=dialog] .aef-ops__draw .aef-ops__person", 1.4);
  for (let i = 1; i <= 4; i++) { const alvo = `css:[role=dialog] .aef-ops__draw .aef-ops__person:nth-child(${i}) [data-tipo=sim]`; if (i === 1) await p.toque(alvo, .9, 300); else if (i === 2) await p.toque(alvo, .5, 300); else await p.clica(alvo); }
  await p.pausa(.6); await p.toque("Fechar", .6, 500);
  p.leg("Coloque os confirmados na equipe.");
  await p.toque("Colocar", 1.3, 900);
  p.leg("Na aba Equipe, confira quem vai.");
  await p.rola("Equipe", .1); await p.js("__acha('Equipe').scrollIntoView({inline:'center',block:'nearest'})"); await p.toque("Equipe", 1, 600); await p.rola("Voluntários", .1); await p.pausa(1.6);
  p.leg("Quem coordena é quem finaliza a ação.");
  await p.rola("Organização", .12); await p.foco("css:.aef-eq__papel", 2.6);
});
