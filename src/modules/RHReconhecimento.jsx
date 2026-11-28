import { useEffect, useState } from "react";
import { useVoluntarios } from "@/data/VoluntariosContext";
import { acaoErrorMessage, volId } from "@/data/acoes";
import {
  ENTREGAS, entregaLabel, listApoios, listReconhecimentos, marcoInfo, mensagemDeReconhecimento,
  pendentesDeReconhecimento, registrarReconhecimento, whatsappDe, whatsappLink,
} from "@/data/reconhecimento";
import { RHFigures, RHSectionTitle } from "@/modules/RH";

// The caretaker's queue: volunteers who reached a badge and were not thanked yet.
export function RHReconhecimento({ user, equipe }) {
  const volunteers = useVoluntarios();
  const [apoios, setApoios] = useState(null);
  const [feitos, setFeitos] = useState([]);
  const [erro, setErro] = useState("");
  const [marcando, setMarcando] = useState(null); // { key, entrega, observacao }
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all([listApoios(), listReconhecimentos()])
      .then(([aps, recs]) => { if (alive) { setApoios(aps); setFeitos(recs); } })
      .catch(error => { if (alive) { setApoios([]); setErro(acaoErrorMessage(error)); } });
    return () => { alive = false; };
  }, []);

  const ano = new Date().getFullYear();
  const pendentes = pendentesDeReconhecimento(volunteers, apoios || [], feitos, volId)
    .sort((x, y) => y.marco.n - x.marco.n || x.person.name.localeCompare(y.person.name));
  const nomeVol = id => volunteers.find(v => volId(v) === id)?.name || "Voluntário";
  const nomeMembro = id => equipe.find(m => m.id === id)?.nome || "";
  const keyDe = item => `${item.voluntarioId}|${item.marco.id}`;

  const confirmar = async item => {
    setSalvando(true);
    setErro("");
    try {
      const salvo = await registrarReconhecimento({
        voluntarioId: item.voluntarioId, marco: item.marco.id, entrega: marcando.entrega, observacao: marcando.observacao,
      }, user?.id);
      setFeitos(prev => [salvo, ...prev]);
      setMarcando(null);
    } catch (error) {
      setErro(error?.code === "23505" ? "Esse reconhecimento já foi registrado." : acaoErrorMessage(error));
    }
    setSalvando(false);
  };

  return (
    <div>
      <RHSectionTitle
        title="Reconhecimentos"
        description="Voluntários que chegaram a um selo e ainda não receberam um obrigado. Mande a mensagem e marque o que foi entregue, para ninguém ser esquecido nem receber duas vezes."
      />
      <RHFigures items={[
        { label: "A fazer", value: apoios ? pendentes.length : "…", tone: pendentes.length ? "amber" : undefined },
        { label: `Feitos em ${ano}`, value: feitos.filter(r => new Date(r.feitoEm).getFullYear() === ano).length, tone: "green" },
        { label: `Apoios em ${ano}`, value: apoios ? apoios.filter(a => a.data.startsWith(String(ano))).length : "…", detail: "Ajuda fora das ações" },
      ]} />

      {erro && <p className="aef-vol__feedback" role="alert" style={{ marginBottom: "var(--space-md)" }}>{erro}</p>}

      <section style={{ marginBottom: "var(--space-xl)" }}>
        <h2 className="aef-rh__h2" style={{ marginBottom: "var(--space-sm)" }}>A fazer</h2>
        {apoios === null ? <p className="aef-rh__hint">Carregando…</p> : pendentes.length === 0 ? (
          <div className="aef-rh__panel aef-rh__empty">
            <h3 className="aef-rh__h2">Tudo em dia</h3>
            <p className="aef-rh__desc">Quando alguém chegar a um selo (primeira ação, 10 ou 20 ações, ou um apoio), aparece aqui.</p>
          </div>
        ) : (
          <ul className="aef-rh__panel aef-rh__records">
            {pendentes.map(item => {
              const key = keyDe(item);
              const telefone = whatsappDe(item.person);
              const link = whatsappLink(telefone, mensagemDeReconhecimento(item.person.name, item.marco.id));
              const aberto = marcando?.key === key;
              return (
                <li key={key} className="aef-rh__record">
                  <div className="aef-rh__record-head">
                    <div>
                      <div className="aef-rh__record-name">{item.person.name}</div>
                      <div className="aef-rh__meta">
                        <span>{item.person.area}</span>
                        {!telefone && <span>Sem WhatsApp na ficha</span>}
                      </div>
                    </div>
                    <span className="aef-vol__selo" data-kind={item.marco.tipo}>{item.marco.label}</span>
                  </div>
                  {aberto ? (
                    <div className="aef-rec__form">
                      <div className="aef-rh__field">
                        <label className="aef-rh__label" htmlFor={`rec-entrega-${key}`}>O que foi feito</label>
                        <select id={`rec-entrega-${key}`} className="aef-rh__select" value={marcando.entrega} onChange={e => setMarcando(m => ({ ...m, entrega: e.target.value }))}>
                          {ENTREGAS.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
                        </select>
                      </div>
                      <div className="aef-rh__field">
                        <label className="aef-rh__label" htmlFor={`rec-obs-${key}`}>Observação (opcional)</label>
                        <input id={`rec-obs-${key}`} className="aef-rh__input" value={marcando.observacao} onChange={e => setMarcando(m => ({ ...m, observacao: e.target.value }))} placeholder="Ex.: entregue na ação de dezembro" />
                      </div>
                      <div className="aef-rec__actions">
                        <button type="button" className="aef-rh__btn aef-rh__btn--outline" disabled={salvando} onClick={() => setMarcando(null)}>Cancelar</button>
                        <button type="button" className="aef-rh__btn aef-rh__btn--primary" disabled={salvando} onClick={() => confirmar(item)}>{salvando ? "Salvando…" : "Confirmar"}</button>
                      </div>
                    </div>
                  ) : (
                    <div className="aef-rec__actions">
                      {link && (
                        <a className="aef-rh__btn aef-rh__btn--outline" href={link} target="_blank" rel="noopener noreferrer">Mandar mensagem</a>
                      )}
                      <button type="button" className="aef-rh__btn aef-rh__btn--primary" onClick={() => { setErro(""); setMarcando({ key, entrega: "mensagem", observacao: "" }); }}>
                        Marcar como feito
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className="aef-rh__hint">Para registrar um apoio fora das ações (doação, carona, arte...), abra a ficha do voluntário em Rede.</p>
      </section>

      {feitos.length > 0 && (
        <section>
          <h2 className="aef-rh__h2" style={{ marginBottom: "var(--space-sm)" }}>Feitos recentemente</h2>
          <ul className="aef-rh__panel aef-rh__records">
            {feitos.slice(0, 15).map(r => (
              <li key={r.id} className="aef-rh__record">
                <div className="aef-rh__record-head">
                  <div>
                    <div className="aef-rh__record-name">{nomeVol(r.voluntarioId)}</div>
                    <div className="aef-rh__meta">
                      <span>{marcoInfo(r.marco).label}</span>
                      <span>{new Date(r.feitoEm).toLocaleDateString("pt-BR")}</span>
                      {nomeMembro(r.feitoPor) && <span>por {nomeMembro(r.feitoPor)}</span>}
                    </div>
                    {r.observacao && <p className="aef-rh__record-text">{r.observacao}</p>}
                  </div>
                  <span className="aef-vol__tag" data-tone="green">{entregaLabel(r.entrega)}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export default RHReconhecimento;
