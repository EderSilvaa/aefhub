import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { volunteers as demoVolunteers } from "@/data/rh";
import { listVoluntarios, signedFotoUrls, updateVoluntario } from "@/data/voluntarios";
import { listAvaliacoes, listOcorrencias, listResumoVoluntarios, registroNegativo, volId } from "@/data/acoes";

const VoluntariosContext = createContext(demoVolunteers);
const VoluntariosActionsContext = createContext(null);
const ResumoRefreshContext = createContext(() => {});
const FaltandoContext = createContext(() => {});
const AdicionarContext = createContext(() => {});
const TagsContext = createContext(null);

// Demo mode: people who signed up on the public page (localStorage) join the sample list,
// so the team, attendance and the final report show their names.
const DEMO_INSCRICOES = "aef_demo_inscricoes";
function demoInscritos() {
  let lista = [];
  try { lista = JSON.parse(localStorage.getItem(DEMO_INSCRICOES) || "[]"); } catch { lista = []; }
  const vistos = new Set(demoVolunteers.map(volId));
  const extras = [];
  for (const i of lista) {
    if (!i?.voluntario_id || vistos.has(i.voluntario_id)) continue;
    vistos.add(i.voluntario_id);
    const v = i.voluntarios || {};
    extras.push({ id: i.voluntario_id, name: v.nome || "Inscrito", area: "Sem área", actions: 0, initials: (v.nome || "?").split(/\s+/).map(x => x[0]).slice(0, 2).join("").toUpperCase(), verified: false, novato: true, penalizado: false, telefone: v.contato_emergencia || "", whatsapp: v.whatsapp || "", origem: "inscricao", cadastradoEm: i.inscrito_em || "" });
  }
  return extras;
}

// Action history on top of each volunteer: done, absences and the last action.
function comResumo(person, resumo, registros, notas, demoTags) {
  const id = volId(person);
  const extra = { notas12m: notas[id] || {}, ...(demoTags[id] ? { tags: demoTags[id] } : {}) };
  return comResumoBase({ ...person, ...extra }, resumo, registros);
}
function comResumoBase(person, resumo, registros) {
  const reg = registros[volId(person)] || { negativos12m: 0, destaques: 0, destaques12m: 0, atrasos12m: 0 };
  const r = resumo[volId(person)];
  if (!r) return person.id || reg.negativos12m || reg.destaques ? { ...person, faltas: 0, faltas12m: 0, ultimaAcao: "", ultimaAcaoData: "", ...reg } : person;
  return { ...person, actions: r.acoesFeitas, faltas: r.faltas, faltas12m: r.faltas12m, ultimaAcao: r.ultimaAcao, ultimaAcaoData: r.ultimaAcaoData, ...reg };
}

// Notes about volunteers (RH sees all; others only what they wrote): negatives in the last 12 months and highlights.
function contarRegistros(lista) {
  const limite = Date.now() - 365 * 86400000;
  return lista.reduce((acc, o) => {
    if (!o.voluntarioId) return acc; // a note about the whole action
    const r = acc[o.voluntarioId] || (acc[o.voluntarioId] = { negativos12m: 0, destaques: 0, destaques12m: 0, atrasos12m: 0 });
    const recente = new Date(o.criadoEm).getTime() >= limite;
    if (o.tipo === "destaque") { r.destaques += 1; if (recente) r.destaques12m += 1; }
    else if (registroNegativo(o.tipo) && recente) { r.negativos12m += 1; if (o.tipo === "atraso") r.atrasos12m += 1; }
    return acc;
  }, {});
}

// Ratings from the post-action (last 12 months): { voluntarioId: { criterio: [notas] } }, for the automatic tags.
function juntarNotas(lista) {
  const limite = Date.now() - 365 * 86400000;
  return lista.reduce((acc, a) => {
    if (!a.voluntarioId || new Date(a.criadoEm).getTime() < limite) return acc;
    const v = acc[a.voluntarioId] || (acc[a.voluntarioId] = {});
    for (const [k, n] of Object.entries(a.notas || {})) if (n != null) (v[k] || (v[k] = [])).push(n);
    return acc;
  }, {});
}

// Loads the real volunteers once after sign-in; in demo mode the screens keep the sample list (read-only).
export function VoluntariosProvider({ enabled, children }) {
  const [list, setList] = useState([]);
  const [fotoUrls, setFotoUrls] = useState({});
  const requested = useRef(new Set());
  const [resumo, setResumo] = useState({});
  const [registros, setRegistros] = useState({});
  const [demoExtras, setDemoExtras] = useState(() => (enabled ? [] : demoInscritos()));
  const [demoNovos, setDemoNovos] = useState([]);
  const [notas, setNotas] = useState({});
  const [demoTags, setDemoTags] = useState({}); // demo mode: tags kept only until reload

  const refreshResumo = useCallback(() => {
    listResumoVoluntarios().then(setResumo).catch(() => {});
    listOcorrencias().then(lista => setRegistros(contarRegistros(lista))).catch(() => {});
    listAvaliacoes().then(lista => setNotas(juntarNotas(lista))).catch(() => {});
  }, []);
  useEffect(() => { refreshResumo(); }, [refreshResumo, enabled]);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    listVoluntarios()
      .then(rows => { if (alive) setList(rows); })
      .catch(() => { if (alive) setList([]); });
    return () => { alive = false; };
  }, [enabled]);

  // The list is loaded at sign-in; people who sign up on the public page afterwards are not in it.
  // A screen that meets an unknown volunteer id asks once per id, and the list is reloaded.
  const pedidos = useRef(new Set());
  const recarregando = useRef(false);
  const faltando = useCallback(ids => {
    const novos = ids.filter(id => id != null && !pedidos.current.has(id));
    if (!novos.length || recarregando.current) return;
    novos.forEach(id => pedidos.current.add(id));
    if (!enabled) { setDemoExtras(demoInscritos()); return; }
    recarregando.current = true;
    listVoluntarios()
      .then(setList)
      .catch(() => novos.forEach(id => pedidos.current.delete(id)))
      .finally(() => { recarregando.current = false; });
  }, [enabled]);

  // after a save, swap the volunteer in place so every screen sees the change
  const replace = useCallback(updated => {
    setList(prev => prev.map(item => (item.id === updated.id ? updated : item)));
  }, []);

  // a volunteer the RH just registered by hand (demo mode keeps it only until reload)
  const adicionar = useCallback(person => {
    if (enabled) setList(prev => [...prev, person].sort((a, b) => a.name.localeCompare(b.name)));
    else setDemoNovos(prev => [...prev, person]);
  }, [enabled]);

  // fetch signed links only for photos on screen, once each
  const requestFotos = useCallback(paths => {
    const missing = paths.filter(path => path && !requested.current.has(path));
    if (!missing.length) return;
    missing.forEach(path => requested.current.add(path));
    signedFotoUrls(missing)
      .then(urls => setFotoUrls(prev => ({ ...prev, ...urls })))
      .catch(() => missing.forEach(path => requested.current.delete(path)));
  }, []);

  const actions = useMemo(() => (enabled ? { replace, requestFotos, fotoUrls } : null), [enabled, replace, requestFotos, fotoUrls]);

  const base = useMemo(() => (enabled ? list : [...demoVolunteers, ...demoExtras, ...demoNovos]), [enabled, list, demoExtras, demoNovos]);
  const value = useMemo(() => base.map(person => comResumo(person, resumo, registros, notas, demoTags)), [base, resumo, registros, notas, demoTags]);

  // RH puts or takes a manual tag (the database lets only RH and Super Admin save)
  const salvarTags = useCallback(async (person, tags) => {
    if (!enabled) { setDemoTags(prev => ({ ...prev, [volId(person)]: tags })); return; }
    replace(await updateVoluntario(person.id, { tags }));
  }, [enabled, replace]);

  return (
    <VoluntariosContext.Provider value={value}>
      <VoluntariosActionsContext.Provider value={actions}>
        <ResumoRefreshContext.Provider value={refreshResumo}>
          <FaltandoContext.Provider value={faltando}>
            <AdicionarContext.Provider value={adicionar}>
              <TagsContext.Provider value={salvarTags}>
                {children}
              </TagsContext.Provider>
            </AdicionarContext.Provider>
          </FaltandoContext.Provider>
        </ResumoRefreshContext.Provider>
      </VoluntariosActionsContext.Provider>
    </VoluntariosContext.Provider>
  );
}

export function useVoluntarios() {
  return useContext(VoluntariosContext);
}

// null in demo mode: the screens show the volunteer but cannot save
export function useVoluntariosActions() {
  return useContext(VoluntariosActionsContext);
}

// call after finishing an action so lists and fichas show the new history
export function useRefreshResumo() {
  return useContext(ResumoRefreshContext);
}

// call with a volunteer just created so every screen lists it
export function useAdicionarVoluntario() {
  return useContext(AdicionarContext);
}

// call with volunteer ids a screen could not find: the list is reloaded once for them
export function useVoluntariosFaltando() {
  return useContext(FaltandoContext);
}

// (person, tags) => Promise: saves the manual tags of a volunteer
export function useSalvarTags() {
  return useContext(TagsContext);
}
