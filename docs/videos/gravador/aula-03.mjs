import { aula } from "./aula.mjs";
await aula({ n: 3, titulo: "Abrir uma votação e votar", usuario: "Flávia Moraes" }, async p => {
  p.leg("Em + Criar, toque em Abrir votação.");
  await p.toque("Criar", 1.2); await p.toque("Abrir votação", 1.1, 600);
  p.leg("Escreva a pergunta, quem vota e até quando.");
  await p.digita("css:[role=dialog] input[type=text], [role=dialog] input:not([type])", "Mudar o Café de Rua para o sábado"); await p.toque("Todos os membros", .8);
  await p.foco("css:[role=dialog] select", 1.2); await p.toque("css:[role=dialog] button[type=submit]", 1, 900);
  p.leg("Para votar, abra a votação e escolha.");
  await p.rola("Mural", .08); await p.pausa(1); await p.toque("Votar", 1.1, 700); await p.toque("css:.aef-vot__opcao[data-v=sim]", 1.2, 700); await p.pausa(1.2);
  p.leg("No fim do prazo, o resultado sai sozinho.");
  await p.rola("css:[role=dialog] .aef-vot__full", .8); await p.pausa(2.4);
});
