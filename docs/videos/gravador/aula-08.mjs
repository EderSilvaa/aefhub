import { aula, D } from "./aula.mjs";
await aula({ n: 8, titulo: "Finalizar a ação e entregar o relatório", tela: "pc", usuario: "Flávia Moraes", inicio: "2025-04-26T15:00:00" }, async p => {
  await p.ir("/?abrir=acao&id=demo-1", 1200);
  p.leg("Depois da ação, toque em Finalizar ação.");
  await p.toque("Finalizar ação", 1.9, 600);
  p.leg("Marque quem foi, faltou ou justificou.");
  const nomes = await p.js(`[...document.querySelectorAll("[role=dialog] .aef-ops__seg")].map(e=>e.getAttribute("aria-label"))`);
  for (let i = 0; i < nomes.length; i++) { const alvo = `css:[role=dialog] [aria-label="${nomes[i]}"] button:nth-child(${i === 1 ? 3 : 1})`; if (i < 3) await p.toque(alvo, i ? .5 : 1, 200); else await p.clica(alvo); }
  await p.pausa(.7); await p.toque("Próximo: relatório", .9, 600);
  p.leg("Conte como foi e quantas pessoas atendeu.");
  await p.digita("css:#ops-fin-publico", "180"); await p.quieto("css:[role=dialog] [aria-label=Item]", "Café da manhã").catch(() => {}); await p.quieto("css:[role=dialog] [aria-label=Quantidade]", "180").catch(() => {});
  await p.digita("css:#ops-fin-resumo", "Servimos café, pão e fruta na praça. A fila andou bem e a conversa rendeu.", 5); await p.pausa(.8);
  p.leg("Confira antes: depois, só o Super Admin muda.");
  await p.toque("css:[role=dialog] .aef-ops__dialog-foot .aef-ops__btn--primary", 2, 1500);
  p.leg("No Relatório Final, ponha a foto da nota.");
  await p.rola("Gasto com comprovante", .3); await p.foco("Gasto com comprovante", 1.8);
  await p.arquivo(".aef-gastos input[type=file]", `${D}/nota.jpg`); await p.pausa(.8);
  for (let i = 0; i < 60 && !(await p.js(`!!document.querySelector(".aef-gasto__ok,.aef-gasto__erro")`)); i++) await p.zz(400);
  p.leg("O Hub lê valor, data e loja. Confira.");
  await p.rola("css:.aef-gasto", .3); await p.foco("css:.aef-gasto", 2.4); await p.quieto("css:.aef-gasto input", "Pães, leite e café");
  await p.quieto("css:[id$=-receitas]", "300"); await p.quieto("css:[id$=-materiais]", "Sobraram 20 copos, devolvidos ao estoque."); await p.quieto("css:[id$=-licoes]", "Chegar meia hora antes para montar as mesas.");
  await p.rola("Gerar Relatório Final", .8); await p.toque("Gerar Relatório Final", 1.1, 2500);
  p.leg("Pronto: o PDF vai sozinho para Documentos.");
  await p.foco("css:.aef-plano__relatorio", 1.6); await p.clica("css:.aef-nav__list li:last-child button"); await p.zz(700); await p.rola("Relatório Final — Café", .3); await p.foco("Relatório Final — Café", 2);
});
