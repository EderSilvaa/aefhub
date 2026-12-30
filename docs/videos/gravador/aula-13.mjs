import fs from "node:fs";
import { aula, D } from "./aula.mjs";
await aula({ n: 13, titulo: "Fazer o Relatório Anual", tela: "pc", usuario: "Helena Prado" }, async p => {
  await p.clica("css:.aef-nav__list li:last-child button"); await p.zz(700);
  p.leg("Em Documentos, toque em Relatório Anual.");
  await p.toque("Relatório Anual", 1.8, 900);
  p.leg("Escolha o ano e veja o que está faltando.");
  await p.foco("css:#jur-anual-ano", 1.5); await p.foco("css:.aef-jur__anual-falta", 1.8);
  p.leg("Copie o pedido e cole numa conversa do Claude.");
  await p.toque("Copiar pedido", 1.8, 600); await p.pausa(1.6);
  p.leg("Abra o arquivo que ele fizer e escolha as fotos.");
  await p.ir(`file:///${D}/anuario.html`, 2500); await p.pausa(1.6); await p.rola("css:figure.foto.larga", .5, 20); await p.toque("css:figure.foto.larga", 1);
  await p.js(`(()=>{const i=document.querySelector("figure.foto.larga img");i.src=${JSON.stringify("data:image/jpeg;base64," + fs.readFileSync(`${D}/foto-protegida.jpg`).toString("base64"))};i.parentElement.classList.add("cheia")})()`); await p.zz(500); await p.pausa(1.2);
  p.leg("Salve em PDF antes de fechar a página.");
  await p.foco("Salvar em PDF", 2.6);
});
