import { useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { mesmaTag, normalizarTag, TAGS_SUGERIDAS, tagsAutomaticas } from "@/lib/tagsVoluntario";
import { useSalvarTags, useVoluntarios } from "@/data/VoluntariosContext";

// Chips only (list rows): automatic first, then manual ones.
// extras: chips that come from the screen (like "1ª vez"), shown first
export function TagChips({ person, max = 3, extras = [] }) {
  const auto = person ? tagsAutomaticas(person) : [];
  const todas = [...extras, ...auto, ...(person?.tags || []).map(t => ({ id: t, label: t, tone: "neutral" }))];
  if (!todas.length) return null;
  const sobra = todas.length - max;
  return (
    <span className="aef-tags">
      {todas.slice(0, max).map(t => <span key={t.id} className="aef-tag" data-tone={t.tone} title={t.motivo}>{t.label}</span>)}
      {sobra > 0 && <span className="aef-tag aef-tag--mais">+{sobra}</span>}
    </span>
  );
}

// The ficha's Tags block: automatic tags (with why) and the manual ones RH puts and takes.
export function TagsDaFicha({ person, canEdit }) {
  const salvarTags = useSalvarTags();
  const voluntarios = useVoluntarios();
  const [aberto, setAberto] = useState(false);
  const [nova, setNova] = useState("");
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");
  const auto = tagsAutomaticas(person);
  const manuais = person.tags || [];
  const pode = canEdit && !!salvarTags;

  // suggestions: the standard ones plus any tag the RH already used on someone
  const sugestoes = useMemo(() => {
    const vistas = [...TAGS_SUGERIDAS];
    for (const v of voluntarios) for (const t of v.tags || []) if (!vistas.some(x => mesmaTag(x, t))) vistas.push(t);
    return vistas.filter(t => !manuais.some(m => mesmaTag(m, t)));
  }, [voluntarios, manuais]);

  const salvar = async tags => {
    setBusy(true); setErro("");
    try { await salvarTags(person, tags); }
    catch { setErro("Não foi possível salvar a tag. Se o SQL 026 ainda não rodou no Supabase, rode antes."); }
    finally { setBusy(false); }
  };
  const colocar = texto => {
    const t = normalizarTag(texto);
    if (!t || manuais.some(m => mesmaTag(m, t))) { setNova(""); return; }
    if (manuais.length >= 20) { setErro("Cada voluntário pode ter até 20 tags."); return; }
    setNova("");
    salvar([...manuais, t]);
  };
  const tirar = t => salvar(manuais.filter(m => m !== t));

  if (!auto.length && !manuais.length && !pode) return null;
  return (
    <section className="aef-vol__section" aria-labelledby="vol-tags">
      <h3 id="vol-tags" className="aef-vol__h3">Tags</h3>
      <div className="aef-tags aef-tags--ficha">
        {auto.map(t => (
          <span key={t.id} className="aef-tag" data-tone={t.tone} title={t.motivo}>
            <Icon name="star" size={11} /> {t.label}
          </span>
        ))}
        {manuais.map(t => (
          <span key={t} className="aef-tag" data-tone="neutral">
            {t}
            {pode && <button type="button" className="aef-tag__x" aria-label={`Tirar a tag ${t}`} disabled={busy} onClick={() => tirar(t)}>×</button>}
          </span>
        ))}
        {pode && !aberto && (
          <button type="button" className="aef-tag aef-tag--add" onClick={() => setAberto(true)}>
            <Icon name="plus" size={12} /> Tag
          </button>
        )}
      </div>
      {auto.length > 0 && <p className="aef-tags__nota">As tags com estrela vêm do pós-ação dos últimos 12 meses e mudam sozinhas.</p>}
      {pode && aberto && (
        <div className="aef-tags__picker">
          {sugestoes.length > 0 && (
            <div className="aef-tags aef-tags--ficha" role="group" aria-label="Tags sugeridas">
              {sugestoes.map(t => <button key={t} type="button" className="aef-tag aef-tag--sug" disabled={busy} onClick={() => colocar(t)}>+ {t}</button>)}
            </div>
          )}
          <form className="aef-tags__nova" onSubmit={e => { e.preventDefault(); colocar(nova); }}>
            <input className="aef-rh__input" value={nova} maxLength={30} placeholder="Criar outra tag" aria-label="Nova tag" onChange={e => setNova(e.target.value)} />
            <button type="submit" className="aef-rh__btn aef-rh__btn--primary" disabled={busy || !nova.trim()}>Criar</button>
            <button type="button" className="aef-rh__btn aef-rh__btn--outline" onClick={() => { setAberto(false); setNova(""); }}>Pronto</button>
          </form>
        </div>
      )}
      {erro && <p className="aef-rh__row-alert" role="alert">{erro}</p>}
    </section>
  );
}
