import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { loadMember } from "@/lib/googleAuth";
import { lerPermissaoClaude, salvarPermissaoClaude } from "@/data/claude";
import { GoogleMark } from "@/modules/Login";
import "../login.css";
import "../autorizar.css";

// /oauth/consent: when someone connects the Hub to Claude (the "mcp" function), Supabase sends them here
// to say yes or no, and whether Claude may also create things for them (SQL 045). It uses this person's own login and permissions.
const GUARDA = "aef_oauth_authorization_id";

export function AutorizarClaude() {
  const [estado, setEstado] = useState("carregando"); // carregando | entrar | nao_membro | pedido | enviando | feito | erro
  const [pedido, setPedido] = useState(null);
  const [membro, setMembro] = useState(null);
  const [mensagem, setMensagem] = useState("");

  const daUrl = new URLSearchParams(window.location.search).get("authorization_id");
  if (daUrl) sessionStorage.setItem(GUARDA, daUrl);
  const authorizationId = daUrl || sessionStorage.getItem(GUARDA);

  useEffect(() => {
    let ativo = true;
    (async () => {
      if (!supabase) {
        // demo mode: /oauth/consent?authorization_id=demo shows the screen with made-up data, nothing connects
        if (authorizationId === "demo") { setMembro({ name: "Usuário de exemplo" }); setPedido({ client: { name: "Claude" } }); setEstado("pedido"); return; }
        setEstado("erro"); setMensagem("O conector do Claude só funciona no Hub de verdade (hub.amoremfoco.org)."); return;
      }
      if (!authorizationId) { setEstado("erro"); setMensagem("Este link não veio do Claude. Comece de novo pelo Claude, em Conectores."); return; }
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!ativo) return;
        if (!session) { setEstado("entrar"); return; }
        const m = await loadMember(session);
        if (!ativo) return;
        if (!m) { setEstado("nao_membro"); return; }
        setMembro(m);
        const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);
        if (!ativo) return;
        if (error) throw error;
        if (!("authorization_id" in data) && data.redirect_url) {
          // already connected before: only stop here if this person never said whether Claude may create
          const jaRespondeu = await lerPermissaoClaude().then(v => v !== null, () => true);
          if (!ativo) return;
          if (jaRespondeu) { window.location.replace(data.redirect_url); return; }
        }
        setPedido(data);
        setEstado("pedido");
      } catch (e) {
        console.error(e);
        if (!ativo) return;
        setEstado("erro");
        setMensagem("Este pedido de conexão expirou ou não é mais válido. Volte ao Claude e tente conectar de novo.");
      }
    })();
    return () => { ativo = false; };
  }, [authorizationId]);

  const entrar = () => {
    setEstado("enviando");
    supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/oauth/consent?authorization_id=${encodeURIComponent(authorizationId)}` },
    });
  };

  const decidir = async (aprovar, podeCriar = false) => {
    if (!supabase) { setEstado("feito"); setMensagem(aprovar ? `Modo demonstração: aqui o Claude ficaria conectado, ${podeCriar ? "podendo consultar e criar" : "só consultando"}.` : "Modo demonstração: pedido recusado."); return; }
    setEstado("enviando");
    if (aprovar) {
      try { await salvarPermissaoClaude(podeCriar, membro.id); } catch (e) {
        console.error(e);
        if (podeCriar) { setEstado("erro"); setMensagem("Não foi possível guardar a sua permissão para criar. Volte ao Claude e tente conectar de novo."); return; }
      }
    }
    if (!pedido.authorization_id && pedido.redirect_url) { // was already connected: nothing left to approve
      sessionStorage.removeItem(GUARDA);
      if (aprovar) window.location.assign(pedido.redirect_url);
      else { setEstado("feito"); setMensagem("Nada mudou. Para desligar a conexão, use as configurações do Claude."); }
      return;
    }
    const fn = aprovar ? supabase.auth.oauth.approveAuthorization : supabase.auth.oauth.denyAuthorization;
    const { data, error } = await fn.call(supabase.auth.oauth, authorizationId, { skipBrowserRedirect: true });
    if (error || !data?.redirect_url) {
      setEstado("erro");
      setMensagem("Não foi possível concluir. Volte ao Claude e tente conectar de novo.");
      return;
    }
    sessionStorage.removeItem(GUARDA);
    window.location.assign(data.redirect_url);
  };

  return (
    <div className="aef-login">
      <section className="aef-login__brand" aria-label="Amor em Foco">
        <img className="aef-login__logo" src="/logo-branco.png" alt="Amor em Foco" />
        <p className="aef-login__purpose">Plataforma interna de gestão.</p>
      </section>

      <main className="aef-login__main">
        <div className="aef-login__panel">
          {estado === "carregando" && (
            <header role="status" aria-live="polite">
              <h1 className="aef-login__title">Um instante…</h1>
              <p className="aef-login__sub">Conferindo o pedido de conexão.</p>
            </header>
          )}

          {estado === "entrar" && (
            <>
              <header>
                <h1 className="aef-login__title">Conectar o Claude ao Hub</h1>
                <p className="aef-login__sub">Entre com a sua conta do AEF Hub para continuar.</p>
              </header>
              <div className="aef-login__fields">
                <button type="button" className="aef-login__google" onClick={entrar}>
                  <GoogleMark />
                  Entrar com Google
                </button>
              </div>
            </>
          )}

          {estado === "nao_membro" && (
            <header role="alert">
              <h1 className="aef-login__title">Acesso não liberado</h1>
              <p className="aef-login__sub">Esta conta do Google não é de um membro ativo do AEF Hub. Peça acesso a quem cuida de RH → Acessos.</p>
            </header>
          )}

          {(estado === "pedido" || (estado === "enviando" && pedido)) && pedido && (
            <>
              <header>
                <h1 className="aef-login__title">Conectar o Claude ao Hub?</h1>
                <p className="aef-login__sub">
                  <strong>{pedido.client?.name || "O Claude"}</strong> quer usar o AEF Hub em nome de <strong>{membro?.name}</strong>.
                </p>
              </header>
              <div className="aef-oauth__lista">
                <p className="aef-oauth__rotulo">Ele pode consultar</p>
                <ul>
                  <li>ações, inscrições e equipe (em números)</li>
                  <li>votações e avisos do mural</li>
                  <li>frequência, resumo do ano e suas pendências</li>
                  <li>inventário, pedidos ao Marketing e títulos de documentos</li>
                </ul>
                <p className="aef-oauth__rotulo">Se você deixar, também pode criar</p>
                <ul>
                  <li>pedidos ao Marketing e avisos no mural</li>
                  <li>ações novas e rascunhos do Plano de Ação</li>
                </ul>
                <p className="aef-oauth__nota">Ele mostra como vai ficar e só cria depois que você confirmar. Tudo sai em seu nome. Avisos e ações novas notificam a equipe.</p>
                <p className="aef-oauth__rotulo">Ele nunca faz</p>
                <ul>
                  <li>mudar ou apagar o que já existe, votar ou dar parecer</li>
                  <li>mostrar telefone, documentos ou saúde de voluntários</li>
                  <li>mostrar mais do que você já vê no Hub</li>
                </ul>
                <p className="aef-oauth__nota">A autorização usa o seu próprio acesso ao Hub. <strong>Só permita se foi você quem começou a conexão no Claude.</strong> Dá para desconectar quando quiser, nas configurações do Claude, e mudar a permissão de criar no seu perfil do Hub.</p>
              </div>
              <div className="aef-oauth__botoes">
                <button type="button" className="aef-login__submit" disabled={estado === "enviando"} aria-busy={estado === "enviando"} onClick={() => decidir(true, true)}>
                  {estado === "enviando" ? "Conectando…" : "Permitir consultar e criar"}
                </button>
                <button type="button" className="aef-oauth__recusar" disabled={estado === "enviando"} onClick={() => decidir(true, false)}>
                  Permitir só consultar
                </button>
                <button type="button" className="aef-oauth__recusar" disabled={estado === "enviando"} onClick={() => decidir(false)}>
                  Recusar
                </button>
              </div>
            </>
          )}

          {estado === "enviando" && !pedido && (
            <header role="status" aria-live="polite">
              <h1 className="aef-login__title">Abrindo o Google…</h1>
            </header>
          )}

          {estado === "feito" && (
            <header role="status">
              <h1 className="aef-login__title">Pronto</h1>
              <p className="aef-login__sub">{mensagem}</p>
            </header>
          )}

          {estado === "erro" && (
            <header role="alert">
              <h1 className="aef-login__title">Não deu certo</h1>
              <p className="aef-login__sub">{mensagem}</p>
            </header>
          )}
        </div>
      </main>
    </div>
  );
}
