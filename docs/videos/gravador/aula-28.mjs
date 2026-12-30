import { aula } from "./aula.mjs";
await aula({ n: 28, titulo: "Completar o seu perfil", usuario: "Flávia Moraes" }, async p => {
  p.leg("Toque nas suas iniciais para abrir o perfil.");
  await p.toque("css:header button[aria-label*=erfil], button[aria-label*=erfil]", 1.9, 800);
  p.leg("Na câmera, coloque a sua foto.");
  await p.foco("css:.aef-prof__avatar", 1.9);
  p.leg("Diga quando você entrou no Amor em Foco.");
  await p.toque("css:.aef-prof__casa", 1.7, 500); await p.valor("css:.aef-prof__card--focus input[type=date]", "2022-08-20", .7); await p.toque("css:.aef-prof__card--focus button[type=submit]", .8, 800); await p.pausa(.8);
  p.leg("Informe o aniversário e o Mural lembra todo mundo.");
  await p.toque("css:.aef-prof__inline-btn", 1.9, 500); await p.rola("css:[aria-labelledby=prof-niver]", .5); await p.valor("css:[aria-labelledby=prof-niver] label:nth-of-type(1) select", "18", .4); await p.valor("css:[aria-labelledby=prof-niver] label:nth-of-type(2) select", "9", .5); await p.toque("css:[aria-labelledby=prof-niver] button[type=submit]", .8, 800);
  p.leg("Dali você também instala o Hub no celular.");
  await p.rola("Instalar o app no celular", .5); await p.foco("Instalar o app no celular", 2.3);
});
