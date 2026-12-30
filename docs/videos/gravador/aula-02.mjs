import { aula } from "./aula.mjs";
await aula({ n: 2, titulo: "Escrever um aviso para a equipe", usuario: "Flávia Moraes" }, async p => {
  p.leg("No início, toque em + Criar.");
  await p.toque("Criar", 1.4);
  p.leg("Escolha Escrever aviso e escreva.");
  await p.toque("Escrever aviso", 1.2, 600); await p.digita("css:[role=dialog] textarea", "Pessoal, o preparo do Café de Rua é sexta às 19h, na sede. Tragam avental!", 4); await p.pausa(1);
  p.leg("Se for importante, fixe por alguns dias.");
  await p.toque("Fixar por 3 dias", 1.3); await p.pausa(.6); await p.toque("Publicar aviso", 1, 900);
  p.leg("Pronto: está no Mural e no sino de todos.");
  await p.rola("Mural", .08); await p.foco("css:.aef-dash__feed > *:first-child, .aef-dash__mural li, ul li article", .1); await p.pausa(2.2);
});
