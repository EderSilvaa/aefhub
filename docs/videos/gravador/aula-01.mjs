import { aula } from "./aula.mjs";
await aula({ n: 1, titulo: "Entrar no Hub e receber avisos", entrar: false,
  // no celular de verdade as notificações existem; no demo a gravação simula esse estado
  trocas: { "/src/pwa/notificacoes.js": [["estadoNotificacoes().then", 'Promise.resolve(window.__lig ? "ligado" : "desligado").then'], ["ligar: rodar(ligarNotificacoes)", 'ligar: rodar(async () => { window.__lig = true; return "ligado"; })']] } }, async p => {
  await p.ir("/", 300);
  await p.js(`localStorage.setItem("aef_instalar_dispensado_em",String(Date.now()));localStorage.setItem("aef_notif_dispensado_em",String(Date.now()));localStorage.setItem("aef_boas_vindas_v1:flavia.operacoes@amoremfoco.org","1")`);
  await p.ir("/?video=4", 800);
  p.leg("Entre com a conta Google que o RH liberou.");
  await p.toque("css:.aef-login__google", 1.8, 2200);
  p.leg("Este é o início. O que é novo aparece aqui.");
  await p.pausa(1.4); await p.rola("Próximas ações", .1); await p.pausa(1.2); await p.rola("Mural", .08); await p.pausa(1.6);
  await p.topo(); await p.zz(150);
  p.leg("O sino mostra o que espera por você.");
  await p.toque("Notificações", 1.4); await p.pausa(1.8); await p.toque("Fechar", .7);
  p.leg("Nas suas iniciais, ligue as notificações.");
  await p.toque("css:header button[aria-label*=erfil], button[aria-label*=erfil]", 1.5, 700); await p.toque("Ligar notificações", 1.3, 700); await p.pausa(1.8);
});
