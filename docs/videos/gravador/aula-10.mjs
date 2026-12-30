import { aula } from "./aula.mjs";
await aula({ n: 10, titulo: "Liberar alguém da equipe no Hub", usuario: "Matheus Lima" }, async p => {
  // some do vídeo o que só existe no demo: aviso de demonstração e campo de senha
  await p.js(`(()=>{const f=()=>{document.querySelectorAll("p,span,div").forEach(e=>{if(e.childElementCount<3&&e.textContent.startsWith("Modo de demonstração"))e.style.display="none"});document.querySelectorAll("label").forEach(l=>{if(l.textContent.startsWith("Senha (só")){(l.parentElement.querySelector("input")===null?l:l.parentElement.querySelectorAll("input").length===1?l.parentElement:l).style.display="none"}})};new MutationObserver(f).observe(document.body,{childList:true,subtree:true})})()`);
  await p.clica("css:nav button:nth-of-type(2)"); await p.clica("Pessoas"); await p.zz(400);
  p.leg("Em Pessoas, no RH, abra Acessos.");
  await p.toque("Acessos", 1.9, 600);
  p.leg("Toque em Novo acesso e ponha o e-mail Google.");
  await p.toque("Novo acesso", 1.5, 700); await p.digita("css:[role=dialog] input", "Júlia Castro"); await p.digita("css:[role=dialog] input[type=email]", "julia@exemplo.org"); await p.pausa(.5);
  p.leg("Ponha o cargo e escolha o perfil.");
  await p.valor("css:[role=dialog] input[placeholder*=Coordenadora]", "Apoio de Marketing", .7); await p.rola("Perfil de acesso", .15); await p.pausa(1.8); await p.toque("Liberar acesso", 1.1, 1100); await p.pausa(1.2);
  p.leg("Mudou a diretoria? Atualize o cargo aqui.");
  await p.js(`[...document.querySelectorAll("[role=dialog] button")].find(b=>b.textContent.trim()==="Fechar")?.click()`); await p.zz(500);
  await p.toque("Rebeca Souza", 1.7, 800); await p.foco("css:[role=dialog] input[placeholder*=Coordenadora]", 2);
});
