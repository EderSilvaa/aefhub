import { aula } from "./aula.mjs";
await aula({ n: 12, titulo: "Publicar um relatório no site", tela: "pc", usuario: "Helena Prado",
  trocas: { "/rest/v1/rpc/transparencia_do_site": [] } }, async p => {
  await p.clica("css:.aef-nav__list li:last-child button"); await p.zz(700);
  p.leg("Em Documentos, filtre os Relatórios Finais.");
  await p.toque("Filtros", 1.7, 600); await p.toque("Relatórios Finais", 1, 500); await p.toque("Mostrar", .8, 600);
  p.leg("No relatório, toque no ícone de link.");
  await p.foco("Relatório Final — Ação de Saúde", 1.6); await p.toque("css:.aef-jur__icon-btn[title*=site]", 1.4, 900);
  p.leg("Leia tudo: qualquer pessoa vai ver.");
  await p.pausa(2); await p.rola("css:#jur-site-resumo", .4); await p.foco("css:#jur-site-resumo", 1.8);
  p.leg("Tire nomes de pessoas do texto e publique.");
  await p.toque("Li tudo e pode ir para o site", 1.6); await p.toque("css:[role=dialog] .aef-jur__sheet-foot .aef-jur__btn--primary", 1.1, 900); await p.pausa(1);
  const pub = await p.js(`localStorage.getItem("aef_demo_transparencia")`), hub = await p.js("location.href");
  p.leg("Ele aparece na Transparência do site.");
  const linhas = JSON.stringify(Object.values(JSON.parse(pub)).map(x => ({ titulo: "Ação de Saúde — Guamá", data: "2025-03-22", conteudo: x.conteudo })));
  // o site de teste mostra o relatório de exemplo, sem falar com o banco de verdade
  await p.c.cmd("Page.addScriptToEvaluateOnNewDocument", { source: `{const f=window.fetch;window.fetch=(u,...a)=>String(u).includes("transparencia_do_site")?Promise.resolve(new Response(${JSON.stringify(linhas)},{status:200})):String(u).includes("supabase.co")?Promise.reject(new Error("fora da gravação")):f(u,...a);}` });
  await p.ir("http://127.0.0.1:8093/transparencia", 1500); await p.js(`document.querySelectorAll("details").forEach(d=>d.open=true)`); await p.zz(300);
  await p.rola("Ação de Saúde — Guamá", .25, 16); await p.pausa(2.4);
  p.leg("Errou? No Hub, toque em Tirar do site.");
  await p.ir(hub, 900); await p.clica("css:.aef-nav__list li:last-child button"); await p.zz(700); await p.toque("css:.aef-jur__icon-btn[title*=site]", 1.4, 900); await p.foco("Tirar do site", 2.6);
});
