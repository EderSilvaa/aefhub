import fs from "node:fs";
import { aula, D } from "./aula.mjs";
const foto = `data:image/jpeg;base64,${fs.readFileSync(`${D}/foto-protegida.jpg`).toString("base64")}`;
await aula({ n: 24, titulo: "Deixar a inscrição com a cara da ação", usuario: "Helena Prado", trocas: { "/src/data/marketing.js": [[/https:\/\/picsum.photos\/seed\/[a-z0-9]+\/400\/300/g, foto]] } }, async p => {
  await p.ir("/?abrir=acao&id=demo-1", 1200); await p.clica("Inscrições"); await p.zz(300); await p.clica("css:.aef-insc__topo button"); await p.zz(500);
  p.leg("Na aba Inscrições, toque em Personalizar.");
  await p.toque("css:.aef-insc__pagina", 1.9, 700);
  p.leg("Escolha uma foto de capa do Acervo.");
  await p.toque("Escolher do Acervo", 1.7, 1200); await p.toque("css:.aef-escacv__pasta", .9, 1000); await p.toque("css:.aef-escacv__foto", .9, 2500); await p.pausa(1);
  p.leg("Diga o horário e explique a ação.");
  await p.rola("Horário de chegada", .2); await p.valor("css:[id^=ops-hora-]", "06:30", .5); await p.digita("css:[id^=ops-desc-]", "Vamos servir café da manhã na Praça da República. Leve água e vá de tênis.", 5); await p.toque("Salvar descrição", .8, 700);
  p.leg("Precisa saber algo mais? Crie uma pergunta.");
  await p.rola("+ Nova pergunta", .4); await p.toque("+ Nova pergunta", 1.5, 500); await p.digita("css:#perg-texto", "Você pode dar carona?", 2); await p.toque("Adicionar pergunta", .7, 500); await p.toque("Salvar perguntas", .8, 800); await p.clica("Fechar"); await p.zz(300);
  p.leg("É assim que o voluntário vê a página.");
  await p.ir("/inscricao/demo-1", 1200); await p.pausa(2.2); await p.rola("Nome completo", .3); await p.pausa(1.2);
});
