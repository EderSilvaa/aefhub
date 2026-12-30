import { aula } from "./aula.mjs";
await aula({ n: 19, titulo: "Agradecer quem ajuda: selos e apoios", usuario: "Matheus Lima" }, async p => {
  await p.clica("css:nav.aef-bottom button:nth-of-type(2)"); await p.clica("Pessoas"); await p.zz(300); await p.quieto('css:input[placeholder^="Buscar volunt"]', "Beatriz"); await p.zz(200);
  p.leg("Ajudou sem ir à ação? Abra a ficha da pessoa.");
  await p.toque("Abrir ficha de Beatriz Mendes", 1.9, 800);
  p.leg("Toque em Registrar apoio e conte o que foi.");
  await p.rola("Registrar apoio", .3); await p.toque("Registrar apoio", 1.5, 500); await p.valor("css:#vol-apoio-tipo", "transporte", .6); await p.digita("css:#vol-apoio-desc", "Levou as mesas de carro", 3); await p.toque("Salvar apoio", .8, 700);
  p.leg("Ações e apoios viram selos na ficha.");
  await p.rola("Selos", .25); await p.pausa(2); await p.clica("Fechar"); await p.topo(); await p.zz(200);
  p.leg("Acompanhamento lista quem falta agradecer.");
  await p.toque("Acompanhamento", 1.6, 900); await p.pausa(.8); await p.rola("Primeiro apoio", .4); await p.pausa(1);
  p.leg("Mande a mensagem pronta e marque como feito.");
  await p.foco("Mandar mensagem", 1.6); await p.toque("Marcar como feito", .9, 500); await p.valor("css:.aef-rec__form select", "certificado", .7); await p.toque("Confirmar", .8, 700); await p.pausa(1.4);
});
