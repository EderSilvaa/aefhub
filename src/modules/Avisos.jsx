import { useEffect, useState } from "react";
import { apagarAviso, avisoErrorMessage, criarAviso } from "@/data/avisos";
import "../operacoes.css";

// ─── Escrever aviso ──────────────────────────────────────────────────────────
export function NovoAviso({ user, onClose, onCriado }) {
  const [texto, setTexto] = useState("");
  const [fixarDias, setFixarDias] = useState(0);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  useEffect(() => {
    const fechar = e => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", fechar);
    return () => window.removeEventListener("keydown", fechar);
  }, [onClose]);
  const enviar = async e => {
    e.preventDefault();
    if (texto.trim().length < 2) { setErro("Escreva o aviso."); return; }
    setEnviando(true);
    try {
      await criarAviso({ texto, fixarDias }, user);
      onCriado();
    } catch (err) {
      setErro(avisoErrorMessage(err));
      setEnviando(false);
    }
  };
  return (
    <div className="aef-ops aef-ops__scrim" onClick={onClose}>
      <div className="aef-ops__dialog" role="dialog" aria-modal="true" aria-labelledby="novo-aviso-title" onClick={e => e.stopPropagation()}>
        <div className="aef-ops__dialog-head" style={{ alignItems: "center" }}>
          <h2 id="novo-aviso-title" className="aef-ops__dialog-title">Escrever aviso</h2>
          <button type="button" className="aef-ops__btn aef-ops__btn--outline" onClick={onClose}>Fechar</button>
        </div>
        <form className="aef-ops__dialog-body aef-vot__form" onSubmit={enviar}>
          <label className="aef-dash__field">
            <span>O que você quer avisar?</span>
            <textarea rows={5} maxLength={1000} value={texto} autoFocus onChange={e => setTexto(e.target.value)}
              placeholder="Ex.: Pessoal, a reunião geral é sábado às 16h na sede." />
            <small className="aef-avi__conta">{texto.length}/1000</small>
          </label>
          <fieldset className="aef-vot__group">
            <legend>Fixar no topo do Mural?</legend>
            {[[0, "Não fixar"], [3, "Fixar por 3 dias"], [7, "Fixar por 7 dias"]].map(([d, label]) => (
              <label key={d} className="aef-vot__option" data-on={fixarDias === d || undefined}>
                <input type="radio" name="fixar" checked={fixarDias === d} onChange={() => setFixarDias(d)} />
                <span>{label}</span>
              </label>
            ))}
          </fieldset>
          <p className="aef-dash__hint">Todos os membros veem o aviso no Mural e recebem no sino.</p>
          {erro && <p className="aef-vot__erro" role="alert">{erro}</p>}
          <div className="aef-dash__pedido-row aef-dash__pedido-acoes">
            <button type="button" className="aef-dash__btn aef-dash__btn--quiet" onClick={onClose}>Cancelar</button>
            <button type="submit" className="aef-dash__btn aef-dash__btn--primary" disabled={enviando}>{enviando ? "Publicando…" : "Publicar aviso"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

// Botão de apagar em dois toques (sem caixa de confirmação do navegador).
export function ApagarAviso({ aviso, onApagado }) {
  const [certeza, setCerteza] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    if (!certeza) return undefined;
    const t = setTimeout(() => setCerteza(false), 4000);
    return () => clearTimeout(t);
  }, [certeza]);
  return (
    <button type="button" className="aef-avi__apagar" data-certeza={certeza || undefined} disabled={ocupado}
      onClick={async e => {
        e.stopPropagation();
        if (!certeza) { setCerteza(true); return; }
        setOcupado(true);
        try { await apagarAviso(aviso.id); onApagado(); } catch { setOcupado(false); setCerteza(false); }
      }}>
      {ocupado ? "Apagando…" : certeza ? "Apagar mesmo?" : "Apagar"}
    </button>
  );
}
