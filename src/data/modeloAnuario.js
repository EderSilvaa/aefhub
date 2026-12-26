// The look of the Relatório Anual, page by page, approved by the team. The Hub fills in what it
// knows (cover, numbers, actions, calendar); Claude only replaces the {{...}} parts.
// Logo and title font come from the live Hub, so the file works on any computer with internet.
const HUB = "https://hub.amoremfoco.org";
const MAO = `${HUB}/logo-vermelha.png`;
const LOGO = `${HUB}/logo-branco-recorte.png`;
const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const POR_PAGINA = 8; // actions that fit on one A4 page

const esc = t => String(t ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const n = v => Number(v || 0).toLocaleString("pt-BR");
const mes = a => Number(a.dataISO.slice(5, 7)) - 1;

const CSS = `@font-face{font-family:Gagalin;src:url(${HUB}/fonts/Gagalin-Regular.ttf)}
@page{size:210mm 297mm;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
:root{--v:#DA0D17;--ve:#A50A12;--t:#241616;--m:#6d5a5a;--p:#FFF9F6;--r:#FBE4E1;--l:#ead5d1}
body{font:400 11.5pt/1.5 Outfit,sans-serif;color:var(--t);background:#cfc6c4;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.pg{width:210mm;height:297mm;padding:20mm 18mm 24mm;background:var(--p);position:relative;overflow:hidden;break-after:page;margin:0 auto}
@media screen{.pg{margin-bottom:8mm}}
h1,h2,h3.g{font-family:Gagalin,sans-serif;font-weight:400;text-transform:uppercase;line-height:1.02}
h2{font-size:38pt;color:var(--v);margin-bottom:8mm;text-wrap:balance}
h3{font-size:14pt;font-weight:700;line-height:1.25}
p{max-width:150mm;text-wrap:pretty}
.lead{font-size:14pt;line-height:1.5;margin-bottom:8mm}
footer{position:absolute;left:18mm;right:18mm;bottom:10mm;display:flex;gap:6mm;align-items:center;font-size:8.5pt;color:var(--m)}
footer b{margin-left:auto;color:var(--t)}
/* capa */
.capa{background:var(--v);color:#fff;padding:20mm 18mm}
.capa .marca{width:62mm}
.capa .mao{position:absolute;width:250mm;right:-78mm;top:46mm;filter:brightness(0) invert(1);opacity:.13;transform:rotate(-8deg)}
.capa .tx{position:absolute;left:18mm;bottom:40mm}
.capa h1{font-size:58pt}.capa .ano{font:400 150pt/.86 Gagalin;margin-top:5mm}
.capa .sub{font-size:14pt;font-weight:500;margin-top:8mm;max-width:none}
/* numeros */
.nums{background:var(--v);color:#fff}.nums h2,.nums footer,.nums footer b{color:#fff}
.nums .gde{font:400 142pt/.9 Gagalin}.nums .gdet{font-size:21pt;font-weight:600;line-height:1.2;margin:3mm 0 12mm;max-width:120mm}
.nums .tr{display:grid;grid-template-columns:repeat(3,1fr);gap:8mm;border-top:1pt solid #ffffff80;padding-top:8mm}
.nums .tr b{display:block;font:400 48pt/1 Gagalin}.nums .tr span{font-size:12pt;font-weight:500;line-height:1.35;display:block;margin-top:2mm}
/* acoes */
.lista{width:100%;border-collapse:collapse}
.lista th{text-align:left;font-size:9.5pt;font-weight:600;color:var(--m);padding-bottom:2.5mm}
.lista td{border-top:.7pt solid var(--l);padding:4.1mm 3mm 4.1mm 0;vertical-align:middle}
.lista .q{width:14mm;font-weight:700;color:var(--v)}.lista .n b{display:block;font-size:12.5pt;line-height:1.25}.lista .n span{font-size:10pt;color:var(--m)}
.lista .bar{width:64mm}.bar div{display:flex;align-items:center;gap:2.5mm;font-weight:700}.bar i{display:block;height:4.5mm;background:var(--v);border-radius:1mm}
.lista .v{width:22mm;text-align:right;padding-right:0;font-variant-numeric:tabular-nums}
.lista tfoot td{border-top:1.6pt solid var(--t);font-weight:700}
/* fotos */
.foto{background:var(--r);border-radius:3mm;position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center}
.foto img{width:34mm;opacity:.28}.foto.larga{height:88mm}.foto.larga img{width:58mm}.foto.media{height:62mm}
.foto figcaption{position:absolute;left:4mm;bottom:3mm;font-size:9pt;font-weight:500;color:var(--ve)}
.dest{margin-bottom:7mm}.dest .tt{display:flex;justify-content:space-between;align-items:baseline;margin:4mm 0 1.5mm}.dest .tt h3{font-size:18pt}.dest .tt b{color:var(--v);font-size:13pt}
.duas{display:grid;grid-template-columns:1fr 1fr;gap:8mm}.duas p{font-size:11pt}
/* setores */
.set{display:grid;grid-template-columns:44mm 1fr;gap:3mm 8mm;border-top:.7pt solid var(--l);padding:6.5mm 0}
.set h3{color:var(--v)}.set ul{list-style:none;display:grid;grid-template-columns:repeat(3,1fr);gap:5mm}
.set li b{display:block;font-size:22pt;line-height:1.1;font-weight:800}.set li{font-size:10.5pt;line-height:1.35;color:var(--m)}.set li b{color:var(--t)}
.falta{border:1.2pt dashed var(--v);border-radius:2.5mm;padding:4mm 5mm;background:#fff;display:flex;flex-direction:column;gap:1mm;font-size:10.5pt}
.falta b{color:var(--ve)}
/* financeiro */
.fin{width:100%;border-collapse:collapse;margin-bottom:8mm}.fin th,.fin td{padding:3.4mm 0;border-top:.7pt solid var(--l);text-align:left}.fin td:last-child,.fin th:last-child{text-align:right}
.fin thead th{border:0;font-size:14pt;font-weight:700}.fin .tot td{border-top:1.6pt solid var(--t);font-weight:700}.vaz{color:var(--ve);font-weight:500}
/* parceiros */
.parc{display:grid;grid-template-columns:repeat(4,1fr);gap:4mm;margin:0 0 12mm}.parc div{height:26mm;border-radius:2.5mm;background:#fff;border:.7pt solid var(--l);display:flex;align-items:center;justify-content:center;text-align:center;font-size:10pt;font-weight:600;color:var(--m)}
.cal{display:grid;grid-template-columns:repeat(12,1fr);gap:1.5mm;margin:5mm 0 4mm}.cal div{height:20mm;border-radius:1.5mm;background:var(--r);display:flex;align-items:flex-end;justify-content:center;padding-bottom:2mm;font-size:9.5pt;font-weight:600;color:var(--m)}.cal .s{background:var(--v);color:#fff}
.blo{border-top:.7pt solid var(--l);padding:6mm 0}.blo ul{padding-left:5mm;margin-top:2mm}.blo li{margin-bottom:1.6mm;max-width:150mm}.blo li::marker{color:var(--v)}
.fim{background:var(--v);color:#fff;display:flex;flex-direction:column;justify-content:center;gap:9mm}
.fim h2{color:#fff;font-size:60pt;margin:0}.fim p{font-size:15pt;max-width:135mm}.fim img{width:58mm}
.foto{cursor:pointer}.foto.cheia img{width:100%;height:100%;object-fit:cover;opacity:1}.foto.cheia figcaption{display:none}
.barra{position:sticky;top:0;z-index:9;display:flex;flex-wrap:wrap;gap:4mm;align-items:center;justify-content:center;padding:3mm;background:#241616;color:#fff;font-size:11pt}
.barra button{font:600 11pt Outfit,sans-serif;border:0;border-radius:2mm;padding:3mm 6mm;background:var(--v);color:#fff;cursor:pointer}
.passou{outline:1.5mm solid #f5a400}
@media print{.barra,.clique{display:none}.passou{outline:0}}
`;

// Screen only: pick each photo with a click, save as PDF, and warn when a text does not fit its page.
const SCRIPT = `document.querySelectorAll(".foto").forEach(f=>f.onclick=()=>{const i=document.createElement("input");i.type="file";i.accept="image/*";i.onchange=()=>{if(!i.files[0])return;f.querySelector("img").src=URL.createObjectURL(i.files[0]);f.classList.add("cheia")};i.click()});
document.querySelector(".barra button").onclick=()=>print();
document.fonts.ready.then(()=>{let p=0;document.querySelectorAll(".pg:not(.capa):not(.fim)").forEach(s=>{const lim=s.querySelector("footer").getBoundingClientRect().top;if([...s.children].some(c=>c.tagName!=="FOOTER"&&c.getBoundingClientRect().bottom>lim)){s.classList.add("passou");p++}});if(p)document.querySelector(".aviso").textContent="Atenção: "+p+" página(s) com texto demais, marcadas em amarelo. Peça ao Claude para encurtar."});`;

const foto = (txt, cls) => `<figure class="foto ${cls}"><img src="${MAO}" alt=""><figcaption>Foto: ${txt}<span class="clique"> (clique para escolher)</span></figcaption></figure>`;
const falta = (setor, txt) => `<div class="falta"><b>A preencher: ${setor}</b><span>${txt}</span></div>`;

// d: what dadosDoAno() returns, with the names already cleaned
export function modeloRelatorioAnual(d) {
  let pag = 1;
  const pagina = (titulo, corpo, cls = "") => `<section class="pg${cls ? ` ${cls}` : ""}"><h2>${titulo}</h2>
${corpo}
<footer><span>Amor em Foco · Relatório Anual ${d.ano}</span><b>${++pag}</b></footer></section>`;

  const lugares = new Set(d.feitas.map(a => (a.local || "").trim().toLowerCase()).filter(Boolean)).size;
  const maior = Math.max(1, ...d.feitas.map(a => a.relatorio?.publico || 0));
  const escalados = d.feitas.reduce((s, a) => s + (a.frequencia?.presentes || 0) + (a.frequencia?.faltas || 0) + (a.frequencia?.justificadas || 0), 0);
  const comAcao = new Set(d.feitas.map(mes));

  const linha = a => {
    const p = a.relatorio?.publico;
    const barra = p == null ? "não informado" : `<i style="width:${(p / maior * 48).toFixed(1)}mm"></i>${n(p)}`;
    return `<tr><td class="q">${MESES[mes(a)]}</td><td class="n"><b>${esc(a.nome)}</b><span>${esc(a.local)}</span></td><td class="bar"><div>${barra}</div></td><td class="v">${n(a.frequencia?.presentes)}</td></tr>`;
  };
  const grupos = [];
  for (let i = 0; i < d.feitas.length; i += POR_PAGINA) grupos.push(d.feitas.slice(i, i + POR_PAGINA));
  const paginasAcoes = () => grupos.map((g, i) => pagina("Ações realizadas", `${i ? "" : `<p class="lead">{{1 ou 2 frases sobre o ano de ações, até 160 letras}}</p>\n`}<table class="lista"><thead><tr><th></th><th>Ação e lugar</th><th>Pessoas atendidas</th><th class="v">Voluntários</th></tr></thead><tbody>
${g.map(linha).join("\n")}
</tbody>${i === grupos.length - 1 ? `<tfoot><tr><td></td><td>Total</td><td>${n(d.atendidos)}</td><td class="v">${n(d.presencas)}</td></tr></tfoot>` : ""}</table>`)).join("\n\n");

  const [m1, ...outros] = [...d.feitas].sort((a, b) => (b.relatorio?.publico || 0) - (a.relatorio?.publico || 0)).slice(0, 3);
  const momentos = () => `${m1 ? `<div class="dest">${foto(esc(m1.nome), "larga")}<div class="tt"><h3>${esc(m1.nome)}</h3>${m1.relatorio?.publico ? `<b>${n(m1.relatorio.publico)} pessoas</b>` : ""}</div><p>{{como foi esta ação, até 180 letras}}</p></div>` : ""}
<div class="duas">${outros.map(a => `<div>${foto(esc(a.nome), "media")}<div class="tt" style="margin-top:4mm"><h3>${esc(a.nome)}</h3></div><p>{{como foi esta ação, até 130 letras}}</p></div>`).join("\n")}</div>`;

  const fin = (titulo, itens, total) => `<table class="fin"><thead><tr><th>${titulo}</th><th></th></tr></thead><tbody>${itens.map(x => `<tr><td>${x}</td><td class="vaz">a preencher</td></tr>`).join("")}<tr class="tot"><td>${total}</td><td class="vaz">a preencher</td></tr></tbody></table>`;

  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=850"><title>Relatório Anual ${d.ano} · Amor em Foco</title>
<link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800&display=block" rel="stylesheet">
<style>
${CSS}</style></head><body>
<div class="barra"><span class="aviso">Clique nos quadros rosa para escolher as fotos. Depois, salve em PDF.</span><button type="button">Salvar em PDF</button></div>

<section class="pg capa"><img class="mao" src="${MAO}" alt=""><img class="marca" src="${LOGO}" alt="Amor em Foco">
<div class="tx"><h1>Relatório anual<br>de atividades</h1><div class="ano">${d.ano}</div><p class="sub">Belém, Pará</p></div></section>

${pagina("O ano em números", `<div class="gde">${n(d.atendidos)}</div><p class="gdet">pessoas atendidas nas nossas ações</p>
<div class="tr"><div><b>${n(d.feitas.length)}</b><span>ações realizadas</span></div><div><b>${n(d.presencas)}</b><span>presenças de voluntários</span></div>${lugares ? `<div><b>${n(lugares)}</b><span>lugares visitados</span></div>` : ""}</div><div style="margin-top:14mm">${foto("uma imagem forte do ano", "larga")}</div>`, "nums")}

${paginasAcoes()}

${pagina("Momentos que marcaram", momentos())}

${pagina("Como cada setor caminhou", `<div class="set"><h3>Gestão de Pessoas</h3><ul><li><b>{{número}}</b>membros ativos</li><li><b>{{número}}</b>voluntários ativos</li><li><b>${escalados ? `${Math.round(d.presencas / escalados * 100)}%` : "{{número}}"}</b>de presença nas ações</li></ul></div>
<div class="set"><h3>Ações</h3><ul><li><b>${n(d.feitas.length)}</b>ações realizadas</li><li><b>${n(d.canceladas.length)}</b>${d.canceladas.length === 1 ? "ação cancelada" : "ações canceladas"}</li><li><b>${n(d.atendidos)}</b>pessoas atendidas</li></ul></div>
<div class="set"><h3>Marketing e Comunicação</h3><ul><li><b>{{número}}</b>campanhas realizadas</li><li><b>{{número}}</b>postagens no ano</li><li><b>{{número}}</b>pessoas alcançadas</li></ul></div>
<div class="set"><h3>Financeiro</h3>${falta("Financeiro", "Receitas, despesas e saldo do período.")}</div><div style="margin-top:6mm">${foto("voluntários em ação", "larga")}</div>`)}

${pagina("Prestação de contas", `${fin("De onde veio", ["Doações", "Patrocínios", "Campanhas e eventos", "Loja solidária"], "Total de receitas")}
${fin("Para onde foi", ["Alimentos", "Transporte e estrutura", "Kits e materiais", "Administração"], "Total de despesas")}
${falta("Financeiro", "Balanço patrimonial do exercício, feito pelo Tesoureiro.")}`)}

${pagina("Quem caminhou com a gente", `<div class="parc"><div>{{parceiro: repita este quadro, até 8}}</div></div>
<h3>Calendário do ano: {{quantas das ações previstas aconteceram}}</h3>
<div class="cal">${MESES.map((m, i) => `<div${comAcao.has(i) ? ' class="s"' : ""}>${m}</div>`).join("")}</div>
<p>Em vermelho, os meses com ação. {{canceladas e motivo, se houver, até 120 letras}}</p><div style="margin-top:9mm">${foto("equipe reunida", "media")}</div>`)}

${pagina("O que aprendemos e o que vem", `<div class="blo"><h3>O que deu certo</h3><ul><li>{{2 ou 3 itens, até 110 letras cada}}</li></ul></div>
<div class="blo"><h3>O que foi difícil</h3><ul><li>{{2 ou 3 itens, até 110 letras cada}}</li></ul></div>
<div class="blo"><h3>Propostas para ${Number(d.ano) + 1}</h3><ul><li>{{2 ou 3 itens, até 110 letras cada}}</li></ul></div>
${falta("Diretoria", "Uma mensagem de encerramento do presidente ou do vice.")}`)}

<section class="pg fim"><img src="${LOGO}" alt="Amor em Foco"><h2>Obrigado por caminhar com a gente</h2><p>Quer apoiar as próximas ações? Fale com o Amor em Foco.</p><p><b>{{contato da AEF}}</b></p></section>
<script>
${SCRIPT}
</script>
</body></html>`;
}
