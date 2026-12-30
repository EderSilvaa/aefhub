import { useEffect, useState } from "react";
import { lerPermissaoClaude, minhasCriacoesClaude, salvarPermissaoClaude, TIPO_CRIADO } from "@/data/claude";

// In the profile: turn on or off "Claude can create for me", and see what it created.
export function ControleClaude({ user }) {
  const [pode, setPode] = useState(undefined); // undefined: still loading, or SQL 045 not run yet
  const [criacoes, setCriacoes] = useState([]);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  useEffect(() => {
    let alive = true;
    lerPermissaoClaude().then(v => { if (alive) setPode(!!v); }).catch(() => {});
    minhasCriacoesClaude(user.id).then(r => { if (alive) setCriacoes(r); }).catch(() => {});
    return () => { alive = false; };
  }, [user.id]);
  if (pode === undefined) return null;
  const mudar = async novo => {
    setOcupado(true); setErro("");
    try { await salvarPermissaoClaude(novo, user.id); setPode(novo); } catch { setErro("Não foi possível salvar. Tente de novo."); }
    setOcupado(false);
  };
  return (
    <section className="aef-prof__card" aria-labelledby="prof-claude">
      <h3 id="prof-claude" className="aef-prof__h3">Claude</h3>
      <p className="aef-prof__muted">
        {pode ? "Pode criar por você: pedidos ao Marketing, avisos, ações e rascunhos de plano. Ele sempre mostra antes e espera a sua confirmação."
          : "Se você ligou o Hub no seu Claude, ele só consulta. Dá para deixar que ele também crie pedidos ao Marketing, avisos, ações e rascunhos de plano, sempre com a sua confirmação."}
      </p>
      {erro && <p className="aef-prof__error" role="alert">{erro}</p>}
      <div className="aef-prof__form-actions">
        <button type="button" className={`aef-prof__btn aef-prof__btn--${pode ? "outline" : "primary"}`} style={{ minHeight: 44 }} disabled={ocupado} onClick={() => mudar(!pode)}>
          {ocupado ? "Salvando…" : pode ? "Voltar a só consultar" : "Pode criar por mim"}
        </button>
      </div>
      {criacoes.length > 0 && (
        <ul className="aef-prof__hist" aria-label="Últimas coisas criadas pelo Claude">
          {criacoes.map(c => (
            <li key={c.id} className="aef-prof__hist-row">
              <div className="aef-prof__hist-main">
                <span className="aef-prof__hist-name">{c.titulo}</span>
                <span className="aef-prof__hist-date">{TIPO_CRIADO[c.tipo] || c.tipo} · {new Date(c.criado_em).toLocaleDateString("pt-BR")}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
