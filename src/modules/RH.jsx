import { useEffect, useState } from "react";
import { estaOnline, useOnline, vistoLabel } from "@/lib/online";
import { Icon } from "@/components/Icon";
import { marketingDateLabel } from "@/data/marketing";
import { listParceiros, PARCEIRO_STATUS, parceiroErrorMessage, salvarParceiro } from "@/data/parceiros";
import { contatoSiteErrorMessage, listContatosSite, veContatosSite } from "@/data/contatosSite";
import { ContatosSite } from "@/modules/ContatosSite";
import { useAdicionarVoluntario, useRefreshResumo, useVoluntarios, useVoluntariosActions } from "@/data/VoluntariosContext";
import {
  acaoErrorMessage, addOcorrencias, CRITERIOS_AVALIACAO, FEEDBACK_DIAS, feedbackAberto, listAcoes, listAvaliacoes, listEquipe, listFeedbacks, listOcorrencias,
  mediaDasNotas, TIPOS_DA_ACAO, TIPOS_REGISTRO, tipoRegistro, updateOcorrencia, volId,
} from "@/data/acoes";
import { createVoluntario, SEM_AREA, voluntarioErrorMessage } from "@/data/voluntarios";
import { motivoAviso, sugerePenalidade, VolAvatar, VoluntarioFicha } from "@/modules/VoluntarioFicha";
import { TagChips } from "@/components/TagsVoluntario";
import { mesmaTag, todasAsTags } from "@/lib/tagsVoluntario";
import { RHPerfil } from "@/modules/RHPerfil";
import { RHReconhecimento } from "@/modules/RHReconhecimento";
import { ACCESS_PROFILES } from "@/lib/access";
import { formatarTelefone, soDigitos } from "@/lib/format";
import { Acessos } from "@/modules/Acessos";
import { RHFormularios } from "@/modules/RHFormularios";
import { listFormularios, listRespostas, veTodosOsSetores } from "@/data/formularios";
import "../rh.css";

export const RH_AREA_TONE = { "Saúde": "red", "Jurídico": "blue", "Operações": "green", "Logística": "orange", "Alimentação": "purple" };
export const rhTone = area => RH_AREA_TONE[area] || "red";

export function RHPersonRow({ person, fotoUrl, onOpen }) {
  const status = person.penalizado
    ? { label: "Penalizado", tone: "red" }
    : person.novato
      ? { label: person.origem === "site" ? "Novo pelo site" : "Novo cadastro", tone: "blue" }
      : person.verified
        ? { label: "Verificado", tone: "green" }
        : { label: "Cadastro pendente", tone: "neutral" };
  return (
    <li className="aef-rh__row aef-rh__row--open" role="button" tabIndex={0} aria-label={"Abrir ficha de " + person.name}
      onClick={() => onOpen?.(person)}
      onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onOpen?.(person); } }}>
      <div className="aef-rh__person">
        <VolAvatar person={person} url={fotoUrl} />
        <div className="min-w-0">
        <div className="aef-rh__row-name">{person.name}</div>
        <TagChips person={person} />
        <div className="aef-rh__row-sub">{person.formation || (person.interesseSite ? `Quer ajudar em: ${person.interesseSite}` : "") || (person.cadastradoEm ? `Cadastro em ${new Date(person.cadastradoEm).toLocaleDateString("pt-BR", { month: "2-digit", year: "numeric" })}` : "")}</div>
        </div>
      </div>
      <span className="aef-rh__status" data-tone={status.tone}>{status.label}</span>
      <span className="aef-rh__sector" data-tone={rhTone(person.area)}>{person.area}</span>
      <span className="aef-rh__row-cell">{person.telefone || (person.whatsapp ? formatarTelefone(person.whatsapp) : "")}</span>
      <span className="aef-rh__row-count"><strong>{person.actions}</strong><span>ações</span></span>
      {person.penalizado && person.motivoPenalidade && <p className="aef-rh__row-alert">{person.motivoPenalidade}</p>}
      {sugerePenalidade(person) && <p className="aef-rh__row-alert aef-rh__row-alert--amber">{motivoAviso(person)} no último ano: sugerir penalidade?</p>}
    </li>
  );
}

export function RHPartnerRow({ partner, onOpen }) {
  const status = PARCEIRO_STATUS[partner.status] || PARCEIRO_STATUS.ativa;
  const abrir = onOpen ? { role: "button", tabIndex: 0, "aria-label": "Editar " + partner.nome, onClick: () => onOpen(partner), onKeyDown: event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onOpen(partner); } } } : {};
  return (
    <li className={onOpen ? "aef-rh__row aef-rh__row--open" : "aef-rh__row"} {...abrir}>
      <div className="min-w-0">
        <div className="aef-rh__row-name">{partner.nome}</div>
        <div className="aef-rh__row-sub">{partner.contribuicao || (partner.status === "historico" ? "Já apoiou a AEF" : "")}</div>
      </div>
      <div className="min-w-0">
        <div className="aef-rh__status" data-tone={status.tone}>{status.label}</div>
        {partner.desde && <div className="aef-rh__row-sub">desde {partner.desde}</div>}
      </div>
      {partner.segmento ? <span className="aef-rh__sector" data-tone={rhTone(partner.segmento)}>{partner.segmento}</span> : <span className="aef-rh__row-sub">Sem segmento</span>}
      <div className="min-w-0">
        <div className="aef-rh__row-cell">{partner.contato || "Sem contato"}</div>
        {partner.telefone && <div className="aef-rh__row-sub">{partner.telefone}</div>}
      </div>
      {partner.link
        ? <a className="aef-rh__btn aef-rh__btn--link" href={partner.link} target="_blank" rel="noopener noreferrer" onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>Ver perfil</a>
        : <span />}
    </li>
  );
}

const PARCEIRO_VAZIO = { nome: "", segmento: "", status: "ativa", contribuicao: "", desde: String(new Date().getFullYear()), contato: "", telefone: "", email: "", link: "", observacoes: "" };

// RH adds or edits a company of the Rede.
function ParceiroForm({ inicial, segmentos, onSaved, onCancel }) {
  const [draft, setDraft] = useState(() => ({ ...PARCEIRO_VAZIO, ...inicial, desde: inicial?.id ? String(inicial.desde || "") : PARCEIRO_VAZIO.desde }));
  const [erro, setErro] = useState("");
  const [busy, setBusy] = useState(false);
  const campo = key => event => setDraft(prev => ({ ...prev, [key]: event.target.value }));
  const submit = async event => {
    event.preventDefault();
    if (draft.nome.trim().length < 2) { setErro("Escreva o nome da empresa."); return; }
    if (draft.link.trim() && !/^https?:\/\//i.test(draft.link.trim())) { setErro("O link precisa começar com https://"); return; }
    setBusy(true); setErro("");
    try { onSaved(await salvarParceiro(draft)); }
    catch (error) { setErro(parceiroErrorMessage(error)); setBusy(false); }
  };
  const id = key => `rh-parc-${key}`;
  return (
    <form onSubmit={submit} className="aef-rh__panel aef-rh__panel--pad aef-rh__form" aria-labelledby="rh-parc-titulo">
      <h2 id="rh-parc-titulo" className="aef-rh__h2" style={{ marginBottom: "var(--space-sm)" }}>{draft.id ? `Editar ${inicial.nome}` : "Nova empresa"}</h2>
      <datalist id="rh-parc-segmentos">{segmentos.map(item => <option key={item} value={item} />)}</datalist>
      <div className="aef-rh__form-grid aef-rh__form-grid--3">
        <div className="aef-rh__field"><label className="aef-rh__label" htmlFor={id("nome")}>Nome da empresa</label><input id={id("nome")} className="aef-rh__input" value={draft.nome} onChange={campo("nome")} required /></div>
        <div className="aef-rh__field"><label className="aef-rh__label" htmlFor={id("segmento")}>Segmento</label><input id={id("segmento")} className="aef-rh__input" list="rh-parc-segmentos" autoComplete="off" placeholder="Ex.: Alimentação" value={draft.segmento} onChange={campo("segmento")} /></div>
        <div className="aef-rh__field"><label className="aef-rh__label" htmlFor={id("status")}>Vínculo</label><select id={id("status")} className="aef-rh__select" value={draft.status} onChange={campo("status")}>{Object.entries(PARCEIRO_STATUS).map(([value, cfg]) => <option key={value} value={value}>{cfg.label}</option>)}</select></div>
        <div className="aef-rh__field"><label className="aef-rh__label" htmlFor={id("contato")}>Pessoa de contato</label><input id={id("contato")} className="aef-rh__input" value={draft.contato} onChange={campo("contato")} /></div>
        <div className="aef-rh__field"><label className="aef-rh__label" htmlFor={id("telefone")}>Telefone</label><input id={id("telefone")} className="aef-rh__input" inputMode="tel" placeholder="(91) 98123-4567" value={draft.telefone} onChange={campo("telefone")} /></div>
        <div className="aef-rh__field"><label className="aef-rh__label" htmlFor={id("email")}>E-mail</label><input id={id("email")} className="aef-rh__input" type="email" value={draft.email} onChange={campo("email")} /></div>
        <div className="aef-rh__field"><label className="aef-rh__label" htmlFor={id("link")}>Site ou Instagram</label><input id={id("link")} className="aef-rh__input" type="url" placeholder="https://www.instagram.com/…" value={draft.link} onChange={campo("link")} /></div>
        <div className="aef-rh__field"><label className="aef-rh__label" htmlFor={id("desde")}>Desde (ano)</label><input id={id("desde")} className="aef-rh__input" inputMode="numeric" maxLength={4} value={draft.desde} onChange={campo("desde")} /></div>
      </div>
      <div className="aef-rh__field aef-rh__form-section"><label className="aef-rh__label" htmlFor={id("contribuicao")}>O que fez pela AEF</label><input id={id("contribuicao")} className="aef-rh__input" placeholder="Ex.: Doou toda a água da Corrida em Foco" value={draft.contribuicao} onChange={campo("contribuicao")} /></div>
      <div className="aef-rh__field aef-rh__form-section"><label className="aef-rh__label" htmlFor={id("obs")}>Observações internas</label><textarea id={id("obs")} className="aef-rh__textarea" value={draft.observacoes} onChange={campo("observacoes")} /></div>
      {erro && <p className="aef-rh__row-alert" role="alert" style={{ marginTop: "var(--space-sm)" }}>{erro}</p>}
      <div className="aef-rh__form-actions">
        <button type="button" className="aef-rh__btn aef-rh__btn--outline" onClick={onCancel} disabled={busy}>Cancelar</button>
        <button type="submit" className="aef-rh__btn aef-rh__btn--primary" disabled={busy}>{busy ? "Salvando…" : draft.id ? "Salvar" : "Cadastrar"}</button>
      </div>
    </form>
  );
}

export function RHMemberRow({ member }) {
  const profile = ACCESS_PROFILES[member.profileId] || ACCESS_PROFILES.marketing;
  const moduleCount = member.allowedModules?.length || 0;
  const ligado = estaOnline(useOnline(), member.id);
  const visto = ligado ? "Online agora" : vistoLabel(member.vistoEm);
  return (
    <li className="aef-rh__row">
      <div className="min-w-0">
        <div className="aef-rh__row-name">{ligado && <span className="aef-online-ponto" aria-hidden="true" />}{member.name}</div>
        <div className="aef-rh__row-sub">{member.position || profile.label}{visto && <span className="aef-online-visto" data-ligado={ligado ? "sim" : undefined}> · {visto}</span>}</div>
      </div>
      <div className="min-w-0">
        <div className="aef-rh__status" data-tone="red">{profile.label}</div>
        <div className="aef-rh__status" data-tone={member.active ? "green" : "neutral"}>{member.active ? "Acesso ativo" : "Acesso inativo"}</div>
      </div>
      <span className="aef-rh__row-cell">{member.department || profile.department}</span>
      <span className="aef-rh__row-cell">{member.email}</span>
      <span className="aef-rh__row-count"><strong>{moduleCount}</strong><span>{moduleCount === 1 ? "área liberada" : "áreas liberadas"}</span></span>
    </li>
  );
}

const REDE_PAGE = 30;
const REDE_TIPOS = {
  voluntarios: { label: "Voluntários", busca: "Buscar voluntário por nome, área ou formação…", vazio: "Nenhum voluntário encontrado" },
  membros: { label: "Membros", busca: "Buscar membro por nome, e-mail ou cargo…", vazio: "Nenhum membro encontrado" },
  parceiros: { label: "Empresas e parceiros", curto: "Empresas", busca: "Buscar empresa, segmento ou contato…", vazio: "Nenhuma empresa encontrada" },
};
const VOLUNTARIO_STATUS = [["todos", "Todos"], ["site", "Novos do site"], ["novo", "Novos"], ["ativo", "Ativos"], ["inativo", "Inativos"], ["penalizado", "Penalizados"]];
const novoDoSite = person => person.origem === "site" && statusDoVoluntario(person) === "novo";
const statusDoVoluntario = person => person.status || (person.penalizado ? "penalizado" : person.novato ? "novo" : person.verified ? "ativo" : "inativo");

const AREAS_PADRAO = ["Operações", "Logística", "Alimentação", "Saúde", "Jurídico", "Marketing"];
// for search: no accents, no case, no punctuation ("estrela dalva" finds "Estrela D'Alva")
const semAcento = value => String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9@ ]+/g, "").replace(/ +/g, " ").trim();

// RH registers someone by hand (who came by WhatsApp, an event, a referral).
function NovoVoluntario({ areas, volunteers, onCreated, onCancel }) {
  const adicionar = useAdicionarVoluntario();
  const real = !!useVoluntariosActions();
  const [draft, setDraft] = useState({ nome: "", whatsapp: "", email: "", area: "", formacao: "" });
  const [erro, setErro] = useState("");
  const [busy, setBusy] = useState(false);
  const campo = key => event => setDraft(prev => ({ ...prev, [key]: event.target.value }));
  const submit = async event => {
    event.preventDefault();
    const nome = draft.nome.trim().replace(/\s+/g, " ");
    let whatsapp = soDigitos(draft.whatsapp);
    if (whatsapp.length > 11 && whatsapp.startsWith("55")) whatsapp = whatsapp.slice(2);
    if (nome.length < 3) { setErro("Escreva o nome completo."); return; }
    if (whatsapp.length < 10 || whatsapp.length > 11) { setErro("WhatsApp com DDD, ex.: (91) 98123-4567."); return; }
    const repetido = volunteers.find(person => soDigitos(person.whatsapp || person.telefone).endsWith(whatsapp));
    if (repetido) { setErro(`Esse WhatsApp já é de ${repetido.name}.`); return; }
    setBusy(true); setErro("");
    try {
      const fields = { nome, whatsapp, email: draft.email, area: draft.area, formacao: draft.formacao };
      const novo = real
        ? await createVoluntario(fields)
        : { id: `demo-${Date.now()}`, name: nome, area: draft.area || SEM_AREA, rawArea: draft.area, formation: draft.formacao.trim(), actions: 0, initials: nome.split(" ").map(p => p[0]).slice(0, 2).join("").toUpperCase(), verified: false, novato: true, penalizado: false, status: "novo", origem: "hub", whatsapp, email: draft.email.trim(), telefone: "", cadastradoEm: new Date().toISOString() };
      adicionar(novo);
      onCreated(novo);
    } catch (error) {
      setErro(voluntarioErrorMessage(error));
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="aef-rh__panel aef-rh__panel--pad aef-rh__form" aria-labelledby="rh-novo-titulo">
      <h2 id="rh-novo-titulo" className="aef-rh__h2">Novo voluntário</h2>
      <p className="aef-rh__hint" style={{ marginBottom: "var(--space-sm)" }}>Para quem chegou fora do site. Entra como Novo; depois de conversar, mude para Ativo na ficha.</p>
      <div className="aef-rh__form-grid aef-rh__form-grid--3">
        <div className="aef-rh__field"><label className="aef-rh__label" htmlFor="rh-novo-nome">Nome completo</label><input id="rh-novo-nome" className="aef-rh__input" autoComplete="off" value={draft.nome} onChange={campo("nome")} required /></div>
        <div className="aef-rh__field"><label className="aef-rh__label" htmlFor="rh-novo-whats">WhatsApp</label><input id="rh-novo-whats" className="aef-rh__input" inputMode="tel" placeholder="(91) 98123-4567" value={draft.whatsapp} onChange={campo("whatsapp")} required /></div>
        <div className="aef-rh__field"><label className="aef-rh__label" htmlFor="rh-novo-email">E-mail (opcional)</label><input id="rh-novo-email" className="aef-rh__input" type="email" value={draft.email} onChange={campo("email")} /></div>
        <div className="aef-rh__field"><label className="aef-rh__label" htmlFor="rh-novo-area">Área</label><select id="rh-novo-area" className="aef-rh__select" value={draft.area} onChange={campo("area")}><option value="">Definir depois</option>{areas.map(area => <option key={area}>{area}</option>)}</select></div>
        <div className="aef-rh__field"><label className="aef-rh__label" htmlFor="rh-novo-formacao">Formação ou profissão (opcional)</label><input id="rh-novo-formacao" className="aef-rh__input" value={draft.formacao} onChange={campo("formacao")} /></div>
      </div>
      {erro && <p className="aef-rh__row-alert" role="alert" style={{ marginTop: "var(--space-sm)" }}>{erro}</p>}
      <div className="aef-rh__form-actions">
        <button type="button" className="aef-rh__btn aef-rh__btn--outline" onClick={onCancel} disabled={busy}>Cancelar</button>
        <button type="submit" className="aef-rh__btn aef-rh__btn--primary" disabled={busy}>{busy ? "Salvando…" : "Cadastrar"}</button>
      </div>
    </form>
  );
}

export function RHNetwork({ mobile, members = [], user, acessos = null }) {
  const volunteers = useVoluntarios();
  const voluntariosActions = useVoluntariosActions();
  const [openId, setOpenId] = useState(null);
  const canEditVolunteers = ["rh", "super_admin"].includes(user?.profileId);
  const [entityType, setEntityType] = useState("voluntarios");
  const [filter, setFilter] = useState("Todos");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [search, setSearch] = useState("");
  const [tagsFiltro, setTagsFiltro] = useState([]); // all chosen tags must be present
  const [limit, setLimit] = useState(REDE_PAGE);
  const [criando, setCriando] = useState(false);
  const [parceiros, setParceiros] = useState([]);
  const [parceirosErro, setParceirosErro] = useState("");
  const [parceiroAberto, setParceiroAberto] = useState(null); // {} for a new company
  useEffect(() => {
    let alive = true;
    listParceiros().then(rows => { if (alive) setParceiros(rows); }).catch(error => { if (alive) setParceirosErro(parceiroErrorMessage(error)); });
    return () => { alive = false; };
  }, []);
  const veContatos = veContatosSite(user);
  const [contatos, setContatos] = useState([]);
  const [contatosErro, setContatosErro] = useState("");
  useEffect(() => {
    if (!veContatos) return undefined;
    let alive = true;
    listContatosSite().then(rows => { if (alive) setContatos(rows); }).catch(error => { if (alive) setContatosErro(contatoSiteErrorMessage(error)); });
    return () => { alive = false; };
  }, [veContatos]);
  const contatosNovos = contatos.filter(c => c.situacao === "novo").length;
  const normalizedSearch = semAcento(search.trim());
  const matches = values => !normalizedSearch || values.filter(Boolean).some(value => semAcento(value).includes(normalizedSearch));

  const lists = {
    voluntarios: {
      all: volunteers,
      groupOf: person => person.area,
      rows: volunteers.filter(person =>
        (filter === "Todos" || person.area === filter) &&
        (statusFilter === "todos" || (statusFilter === "site" ? novoDoSite(person) : statusDoVoluntario(person) === statusFilter)) &&
        (!tagsFiltro.length || tagsFiltro.every(t => todasAsTags(person).some(x => mesmaTag(x, t)))) &&
        matches([person.name, person.area, person.formation, person.telefone, person.whatsapp, person.email])),
    },
    membros: {
      all: members,
      groupOf: member => member.department,
      rows: members.filter(member =>
        (filter === "Todos" || member.department === filter) &&
        matches([member.name, member.email, member.position, member.department, ACCESS_PROFILES[member.profileId]?.label])),
    },
    parceiros: {
      all: parceiros,
      groupOf: partner => partner.segmento,
      rows: parceiros.filter(partner =>
        (filter === "Todos" || partner.segmento === filter) &&
        (statusFilter === "todos" || partner.status === statusFilter) &&
        matches([partner.nome, partner.segmento, partner.contribuicao, partner.contato, PARCEIRO_STATUS[partner.status]?.label])),
    },
  };
  const current = lists[entityType] || lists.voluntarios; // "acessos" has no list of its own
  const filters = ["Todos", ...new Set(current.all.map(current.groupOf).filter(Boolean))];
  const shown = current.rows.slice(0, limit);
  const fotoPaths = entityType === "voluntarios" ? shown.map(person => person.fotoPath).filter(Boolean).join("|") : "";
  useEffect(() => {
    if (fotoPaths) voluntariosActions?.requestFotos(fotoPaths.split("|"));
  }, [fotoPaths, voluntariosActions]);
  const openPerson = openId ? volunteers.find(person => (person.id || person.telefone) === openId) : null;
  const knownAreas = [...new Set([...AREAS_PADRAO, ...volunteers.map(person => person.area).filter(area => area && area !== SEM_AREA)])].sort();
  const referencias = parceiros.filter(partner => partner.status === "referencia").length;
  const salvouParceiro = salvo => {
    setParceiros(prev => [...prev.filter(item => item.id !== salvo.id), salvo].sort((a, b) => a.nome.localeCompare(b.nome)));
    setParceiroAberto(null);
  };
  const novosDoSite = volunteers.filter(novoDoSite).length;
  const filtered = filter !== "Todos" || statusFilter !== "todos" || normalizedSearch || tagsFiltro.length > 0;
  // tags in use on someone, automatic ones first
  const tagsEmUso = (() => {
    if (entityType !== "voluntarios") return [];
    const lista = [];
    for (const v of volunteers) for (const t of todasAsTags(v)) if (!lista.some(x => mesmaTag(x, t))) lista.push(t);
    const auto = ["Destaque", "Proativo", "Pontual", "Costuma atrasar", "Faltas"];
    return [...auto.filter(a => lista.includes(a)), ...lista.filter(t => !auto.includes(t)).sort((a, b) => a.localeCompare(b))];
  })();
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  useEffect(() => {
    if (!filtrosAbertos) return undefined;
    const esc = e => { if (e.key === "Escape") setFiltrosAbertos(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [filtrosAbertos]);
  const escolherStatus = value => { setStatusFilter(prev => (prev === value ? "todos" : value)); setLimit(REDE_PAGE); };
  const escolherGrupo = value => { setFilter(prev => (prev === value ? "Todos" : value)); setLimit(REDE_PAGE); };
  const tituloGrupo = entityType === "parceiros" ? "Segmento" : entityType === "membros" ? "Departamento" : "Área";
  const statusOpcoes = entityType === "voluntarios" ? VOLUNTARIO_STATUS.filter(([v]) => v !== "todos")
    : entityType === "parceiros" ? Object.entries(PARCEIRO_STATUS).map(([v, cfg]) => [v, cfg.label]) : [];
  const gruposFiltro = [
    statusOpcoes.length && { titulo: entityType === "parceiros" ? "Vínculo" : "Status", opcoes: statusOpcoes, ativo: v => statusFilter === v, escolher: escolherStatus },
    filters.length > 2 && { titulo: tituloGrupo, opcoes: filters.filter(f => f !== "Todos").map(f => [f, f]), ativo: v => filter === v, escolher: escolherGrupo },
    tagsEmUso.length > 0 && { titulo: "Tags", varios: true, opcoes: tagsEmUso.map(t => [t, t]), ativo: t => tagsFiltro.includes(t), escolher: t => alternarTag(t) },
  ].filter(Boolean);
  const ativos = [
    statusFilter !== "todos" && { key: "s", label: statusOpcoes.find(([v]) => v === statusFilter)?.[1] || statusFilter, tirar: () => setStatusFilter("todos") },
    filter !== "Todos" && { key: "g", label: filter, tirar: () => setFilter("Todos") },
    ...tagsFiltro.map(t => ({ key: `t-${t}`, label: t, tirar: () => alternarTag(t) })),
  ].filter(Boolean);
  const clearFiltersOnly = () => { setFilter("Todos"); setStatusFilter("todos"); setTagsFiltro([]); setLimit(REDE_PAGE); };
  const alternarTag = t => { setTagsFiltro(prev => (prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t])); setLimit(REDE_PAGE); };

  const changeType = value => { setCriando(false); setParceiroAberto(null); setEntityType(value); setFilter("Todos"); setStatusFilter("todos"); setSearch(""); setTagsFiltro([]); setLimit(REDE_PAGE); };
  const changeFilter = value => { setFilter(value); setLimit(REDE_PAGE); };
  const clearFilters = () => { setFilter("Todos"); setStatusFilter("todos"); setSearch(""); setTagsFiltro([]); setLimit(REDE_PAGE); };

  const segmentos = (
    <nav className="aef-rh__segments aef-rh__segments--wide aef-rh__segments--pessoas" aria-label="Pessoas">
      {Object.entries(REDE_TIPOS).map(([value, cfg]) => (
        <button key={value} type="button" className="aef-rh__segment" aria-pressed={entityType === value} onClick={() => changeType(value)}>
          {cfg.curto || cfg.label}<span className="aef-rh__segment-count">{lists[value].all.length}</span>
          {value === "parceiros" && contatosNovos > 0 && <span className="aef-contatos__novos" aria-label={contatosNovos === 1 ? "1 contato novo do site" : `${contatosNovos} contatos novos do site`}>{contatosNovos}</span>}
        </button>
      ))}
      {acessos && (
        <button type="button" className="aef-rh__segment" aria-pressed={entityType === "acessos"} onClick={() => changeType("acessos")}>Acessos</button>
      )}
    </nav>
  );
  const botaoCriar = canEditVolunteers && (entityType === "voluntarios" || entityType === "parceiros") && (
    entityType === "voluntarios"
      ? <button type="button" aria-expanded={criando} className="aef-rh__btn aef-rh__btn--primary" onClick={() => setCriando(value => !value)}><span aria-hidden="true"><Icon name="plus" size={15} /></span>{mobile ? "Novo" : "Novo voluntário"}</button>
      : <button type="button" aria-expanded={!!parceiroAberto && !parceiroAberto.id} className="aef-rh__btn aef-rh__btn--primary" onClick={() => setParceiroAberto(prev => (prev && !prev.id ? null : {}))}><span aria-hidden="true"><Icon name="plus" size={15} /></span>{mobile ? "Nova" : "Nova empresa"}</button>
  );
  const cabecalho = (
    <div className="aef-rh__head aef-rh__head--pessoas">
      <div>
        <h1 className="aef-rh__title">Rede AEF</h1>
        <p className="aef-rh__desc">Voluntários, membros e empresas que caminham com a AEF.</p>
      </div>
      {botaoCriar}
    </div>
  );
  if (entityType === "acessos" && acessos) return <div>{cabecalho}{segmentos}{acessos}</div>;

  return (
    <div>
      {cabecalho}
      {segmentos}

      {parceiroAberto && entityType === "parceiros" && (
        <ParceiroForm key={parceiroAberto.id || "nova"} inicial={parceiroAberto} segmentos={[...new Set(parceiros.map(item => item.segmento).filter(Boolean))].sort()}
          onSaved={salvouParceiro} onCancel={() => setParceiroAberto(null)} />
      )}
      {entityType === "parceiros" && parceirosErro && <p className="aef-rh__row-alert" role="alert" style={{ marginBottom: "var(--space-sm)" }}>{parceirosErro}</p>}

      {entityType === "parceiros" && contatosErro && <p className="aef-rh__row-alert" role="alert" style={{ marginBottom: "var(--space-sm)" }}>{contatosErro}</p>}
      {entityType === "parceiros" && veContatos && <ContatosSite contatos={contatos} onChange={setContatos} />}

      {criando && entityType === "voluntarios" && (
        <NovoVoluntario areas={knownAreas} volunteers={volunteers} onCancel={() => setCriando(false)}
          onCreated={novo => { setCriando(false); clearFilters(); setOpenId(novo.id); }} />
      )}

      {entityType === "voluntarios" && <RHPerfil />}

      {entityType === "voluntarios" && novosDoSite > 0 && statusFilter !== "site" && (
        <div className="aef-rh__panel aef-rh__site-alert" role="status">
          <span><strong>{novosDoSite}</strong> {novosDoSite === 1 ? "inscrição nova chegou pelo site" : "inscrições novas chegaram pelo site"}. Entre em contato e mude o status para Ativo ou Inativo.</span>
          <button type="button" className="aef-rh__btn aef-rh__btn--outline" onClick={() => { setStatusFilter("site"); setFilter("Todos"); setLimit(REDE_PAGE); }}>Ver inscrições</button>
        </div>
      )}

      <div className="aef-rh__busca">
        <div className="aef-rh__search">
          <span className="aef-rh__search-icon" aria-hidden="true"><Icon name="search" size={15} /></span>
          <input className="aef-rh__input" type="search" aria-label={REDE_TIPOS[entityType].busca} value={search} onChange={event => { setSearch(event.target.value); setLimit(REDE_PAGE); }} placeholder={REDE_TIPOS[entityType].busca} />
        </div>
        {gruposFiltro.length > 0 && (
          <button type="button" className="aef-rh__btn aef-rh__btn--outline aef-rh__filtros-btn" aria-expanded={filtrosAbertos} onClick={() => setFiltrosAbertos(true)}>
            <Icon name="filter" size={15} /> Filtros{ativos.length > 0 && <span className="aef-rh__filtros-conta">{ativos.length}</span>}
          </button>
        )}
      </div>
      {ativos.length > 0 && (
        <div className="aef-rh__ativos" aria-label="Filtros ativos">
          {ativos.map(a => (
            <button key={a.key} type="button" className="aef-rh__ativo" aria-label={`Tirar filtro ${a.label}`} onClick={a.tirar}>{a.label} <span aria-hidden="true">×</span></button>
          ))}
        </div>
      )}
      {filtrosAbertos && (
        <div className="aef-rh__sheet-scrim" onClick={() => setFiltrosAbertos(false)}>
          <div className="aef-rh__sheet" role="dialog" aria-modal="true" aria-labelledby="rh-filtros-t" onClick={e => e.stopPropagation()}>
            <div className="aef-rh__sheet-head">
              <h2 id="rh-filtros-t" className="aef-rh__h2">Filtros</h2>
              <button type="button" className="aef-rh__btn aef-rh__btn--link" onClick={() => setFiltrosAbertos(false)}>Fechar</button>
            </div>
            <div className="aef-rh__sheet-body">
              {gruposFiltro.map(g => (
                <fieldset key={g.titulo} className="aef-rh__filtro-grupo">
                  <legend>{g.titulo}{g.varios && <span> · pode escolher várias</span>}</legend>
                  <div className="aef-rh__filtro-opcoes">
                    {g.opcoes.map(([value, label]) => <button key={value} type="button" className="aef-rh__chip" aria-pressed={g.ativo(value)} onClick={() => g.escolher(value)}>{label}</button>)}
                  </div>
                </fieldset>
              ))}
            </div>
            <div className="aef-rh__sheet-foot">
              <button type="button" className="aef-rh__btn aef-rh__btn--outline" disabled={!ativos.length} onClick={clearFiltersOnly}>Limpar</button>
              <button type="button" className="aef-rh__btn aef-rh__btn--primary" onClick={() => setFiltrosAbertos(false)}>Mostrar {current.rows.length}</button>
            </div>
          </div>
        </div>
      )}

      <div className="aef-rh__results" aria-live="polite">
        <span>
          {current.rows.length === current.all.length ? `${current.all.length} ${REDE_TIPOS[entityType].label.toLowerCase()}` : `${current.rows.length} de ${current.all.length} ${REDE_TIPOS[entityType].label.toLowerCase()}`}
          {entityType === "parceiros" && referencias > 0 && `, ${referencias} ${referencias === 1 ? "Empresa Referência" : "Empresas Referência"}`}
        </span>
        {filtered && <button type="button" className="aef-rh__btn aef-rh__btn--link" onClick={clearFilters}>Limpar filtros</button>}
      </div>

      {current.rows.length === 0 ? (
        <div className="aef-rh__panel aef-rh__empty">
          <span className="aef-rh__empty-icon" aria-hidden="true"><Icon name="search" size={22} /></span>
          <h2 className="aef-rh__h2">{REDE_TIPOS[entityType].vazio}</h2>
          <p className="aef-rh__desc">Tente outro nome ou limpe os filtros.</p>
        </div>
      ) : (
        <div className="aef-rh__panel">
          <div className="aef-rh__cols" aria-hidden="true">
            {entityType === "voluntarios" && <><span>Nome</span><span>Status</span><span>Área</span><span>Contato</span><span>Ações</span></>}
            {entityType === "membros" && <><span>Nome</span><span>Perfil e acesso</span><span>Departamento</span><span>E-mail</span><span>Áreas</span></>}
            {entityType === "parceiros" && <><span>Empresa</span><span>Vínculo</span><span>Segmento</span><span>Contato</span><span>Perfil</span></>}
          </div>
          <ul className="aef-rh__rows">
            {entityType === "voluntarios" && shown.map(person => <RHPersonRow key={person.id || person.telefone} person={person} fotoUrl={voluntariosActions?.fotoUrls[person.fotoPath]} onOpen={p => setOpenId(p.id || p.telefone)} />)}
            {entityType === "membros" && shown.map(member => <RHMemberRow key={member.id} member={member} />)}
            {entityType === "parceiros" && shown.map(partner => <RHPartnerRow key={partner.id} partner={partner} onOpen={canEditVolunteers ? p => { setParceiroAberto(p); window.scrollTo({ top: 0, behavior: "smooth" }); } : undefined} />)}
          </ul>
        </div>
      )}

      {current.rows.length > shown.length && (
        <div className="aef-rh__more">
          <span>Mostrando {shown.length} de {current.rows.length}</span>
          <button type="button" className="aef-rh__btn aef-rh__btn--outline" onClick={() => setLimit(value => value + REDE_PAGE)}>
            Mostrar mais {Math.min(REDE_PAGE, current.rows.length - shown.length)}
          </button>
        </div>
      )}

      {openPerson && <VoluntarioFicha key={openId} person={openPerson} canEdit={canEditVolunteers} areas={knownAreas} userId={user?.id} onClose={() => setOpenId(null)} />}
    </div>
  );
}

export function RHSectionTitle({ title, description, action, flag }) {
  return (
    <div className="aef-rh__head">
      <div>
        <div className="aef-rh__title-row">
          <h1 className="aef-rh__title">{title}</h1>
          {flag && <span className="aef-rh__flag"><span aria-hidden="true"><Icon name="lock" size={12} /></span>{flag}</span>}
        </div>
        <p className="aef-rh__desc">{description}</p>
      </div>
      {action}
    </div>
  );
}

export function RHFigures({ items }) {
  return (
    <ul className={`aef-rh__figures aef-rh__figures--${items.length}`}>
      {items.map(item => (
        <li key={item.label} className="aef-rh__figure" data-tone={item.tone}>
          <span className="aef-rh__figure-label">{item.label}</span>
          <span className="aef-rh__figure-value">{item.value}</span>
          {item.detail && <span className="aef-rh__figure-detail">{item.detail}</span>}
        </li>
      ))}
    </ul>
  );
}

export function RHOverview({ attendance, acoes = [], equipe = [], feedbackPending, openOccurrences, avaliacoesAbertas = null, onNavigate }) {
  const volunteers = useVoluntarios();
  const active = volunteers.filter(person => person.actions > 0).length;
  const inactive = volunteers.length - active;
  const mesAtual = new Date().toLocaleDateString("sv-SE").slice(0, 7);
  // records created this month, not people who joined: someone who already helped before the Hub also counts
  const fichasNovas = volunteers.filter(person => person.cadastradoEm && new Date(person.cadastradoEm).toLocaleDateString("sv-SE").slice(0, 7) === mesAtual);
  const porInscricao = fichasNovas.filter(person => person.origem === "inscricao").length;
  const peloSite = fichasNovas.filter(person => person.origem === "site").length;
  const peloRH = fichasNovas.length - porInscricao - peloSite;
  const origemDasFichas = [porInscricao && `${porInscricao} por inscrição em ação`, peloSite && `${peloSite} pelo site`, peloRH && `${peloRH} pelo RH`].filter(Boolean).join(" · ");
  const present = attendance.reduce((sum, item) => sum + item.present, 0);
  const confirmed = attendance.reduce((sum, item) => sum + item.confirmed, 0);
  const absences = attendance.reduce((sum, item) => sum + item.absent, 0);
  const attendanceRate = confirmed ? Math.round((present / confirmed) * 100) : 0;
  // the team (organizers) in finished actions: presences per sector and who missed
  const equipeStats = organizadoresNasAcoes(acoes, equipe);
  const sectorData = Object.entries(equipeStats.reduce((acc, m) => ({ ...acc, [m.area]: (acc[m.area] || 0) + m.presentes }), {}))
    .filter(([, value]) => value > 0).sort((a, b) => b[1] - a[1]);
  const equipePresentes = equipeStats.reduce((sum, m) => sum + m.presentes, 0);
  const faltasEquipe = equipeStats.reduce((sum, m) => sum + m.faltas, 0);
  const equipeMarcadas = equipePresentes + faltasEquipe + equipeStats.reduce((sum, m) => sum + m.justificadas, 0);
  const comFaltas = equipeStats.filter(m => m.faltas > 0).sort((a, b) => b.faltas - a.faltas);
  const maxSector = Math.max(...sectorData.map(([, value]) => value), 1);
  const topPeople = [...volunteers].filter(person => person.actions > 0).sort((a, b) => b.actions - a.actions).slice(0, 5);

  // what RH has to act on, first; each item takes to where it gets solved
  const atencao = [
    { key: "feedbacks", label: "Feedbacks pendentes", value: feedbackPending, detail: "Organizadores que ainda não deram o feedback das últimas ações", acao: "Ver feedbacks", ir: "feedbacks" },
    openOccurrences !== null && { key: "ocorrencias", label: "Ocorrências abertas", value: openOccurrences, detail: "Registros sem providência encerrada", acao: "Acompanhar", ir: "ocorrencias", tone: "red" },
    { key: "faltas", label: "Faltas da equipe", value: faltasEquipe, tone: "red", acao: "Ver participação", ir: "participacao",
      detail: comFaltas.length ? comFaltas.slice(0, 3).map(m => `${m.nome} (${m.faltas})`).join(", ") + (comFaltas.length > 3 ? ` e mais ${comFaltas.length - 3}` : "") : "Organizadores escalados que faltaram" },
    avaliacoesAbertas && { key: "avaliacoes", label: "Avaliações recebendo respostas", value: avaliacoesAbertas.abertas, acao: "Ver avaliações", ir: "avaliacoes", info: true,
      detail: avaliacoesAbertas.abertas ? `${avaliacoesAbertas.respostas} ${avaliacoesAbertas.respostas === 1 ? "resposta" : "respostas"} até agora` : "Nenhuma página de avaliação aberta" },
  ].filter(Boolean);
  const pendentes = atencao.filter(item => item.value > 0 && !item.info).length;

  return (
    <div>
      <RHSectionTitle title="Painel do RH" description="O que precisa de atenção agora e como estão a presença e a participação nas ações." />

      <section className="aef-rh__panel aef-rh__attention" aria-labelledby="rh-atencao">
        <div className="aef-rh__attention-head">
          <h2 id="rh-atencao" className="aef-rh__h2">Precisa de atenção</h2>
          <span className="aef-rh__hint">{pendentes ? `${pendentes} ${pendentes === 1 ? "ponto" : "pontos"} para resolver` : "Tudo em dia"}</span>
        </div>
        <ul className="aef-rh__followups aef-rh__followups--grid">
          {atencao.map(item => (
            <li key={item.key} data-tone={item.value > 0 && !item.info ? item.tone || "amber" : undefined}>
              <button type="button" className="aef-rh__attention-item" onClick={() => onNavigate(item.ir)} aria-label={`${item.label}: ${item.value}. ${item.acao}`}>
                <span className="aef-rh__followup-value" data-zero={item.value === 0 || undefined}>{item.value}</span>
                <span className="min-w-0">
                  <span className="aef-rh__attention-label">{item.label}</span>
                  <span className="aef-rh__followup-detail">{item.detail}</span>
                </span>
                <span className="aef-rh__attention-go" aria-hidden="true"><span className="aef-rh__attention-go-text">{item.acao}</span><Icon name="chevronRight" size={16} /></span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <RHFigures items={[
        { label: "Voluntários", value: volunteers.length, detail: `${active} já participaram · ${inactive} ainda não` },
        { label: "Fichas novas no mês", value: fichasNovas.length, detail: origemDasFichas || "Nenhum cadastro neste mês" },
        { label: "Frequência dos voluntários", value: confirmed ? `${attendanceRate}%` : "—", detail: confirmed ? `${absences} ${absences === 1 ? "falta" : "faltas"} nas ações finalizadas` : "Nenhuma ação finalizada ainda" },
        { label: "Presença da equipe", value: equipeMarcadas ? `${Math.round((equipePresentes / equipeMarcadas) * 100)}%` : "—", detail: equipeMarcadas ? "Organizadores escalados que foram" : "Nenhuma presença da equipe marcada ainda" },
      ]} />

      <div className="aef-rh__grid aef-rh__grid--wide">
        <section className="aef-rh__panel aef-rh__panel--pad">
          <div className="aef-rh__panel-head">
            <div><h2 className="aef-rh__h2">Frequência por ação</h2><p className="aef-rh__hint">Presenças sobre confirmações</p></div>
            <button type="button" className="aef-rh__btn aef-rh__btn--link" onClick={() => onNavigate("participacao")}>Ver participação</button>
          </div>
          {attendance.length === 0 && <p className="aef-rh__hint">Aparece aqui quando a primeira ação for finalizada em Operações.</p>}
          <ul className="aef-rh__bars">
            {attendance.slice(0, 5).map(item => {
              const rate = item.confirmed ? Math.round((item.present / item.confirmed) * 100) : 0;
              return (
                <li key={item.id} className="aef-rh__bar-row">
                  <span className="aef-rh__bar-label">{item.action}</span>
                  <span className="aef-rh__bar-value">{rate}%</span>
                  <span className="aef-rh__track" role="presentation"><span style={{ width: `${rate}%` }} /></span>
                </li>
              );
            })}
          </ul>
        </section>
        <section className="aef-rh__panel aef-rh__panel--pad">
          <h2 className="aef-rh__h2" style={{ marginBottom: "var(--space-xs)" }}>Maior participação</h2>
          {topPeople.length === 0 && <p className="aef-rh__hint">Aparece quando os voluntários começarem a participar das ações.</p>}
          <ol className="aef-rh__rank">
            {topPeople.map((person, index) => (
              <li key={person.id || person.telefone}>
                <span className="aef-rh__rank-pos">{index + 1}</span>
                <div className="min-w-0"><div className="aef-rh__rank-name">{person.name}</div><div className="aef-rh__sector" data-tone={rhTone(person.area)}>{person.area}</div></div>
                <span className="aef-rh__rank-count">{person.actions} {person.actions === 1 ? "ação" : "ações"}</span>
              </li>
            ))}
          </ol>
          <p className="aef-rh__note">Indicador usado para reconhecimento, nunca para punição ou comparação isolada.</p>
        </section>
      </div>

      <section className="aef-rh__panel aef-rh__panel--pad" style={{ marginTop: "var(--space-md)" }}>
        <h2 className="aef-rh__h2">Participação por setor</h2>
        <p className="aef-rh__hint" style={{ marginBottom: "var(--space-md)" }}>Presenças dos organizadores nas ações finalizadas, pela área de cada um.</p>
        {sectorData.length === 0 && <p className="aef-rh__hint">Aparece quando uma ação for finalizada com a presença da equipe marcada.</p>}
        <ul className="aef-rh__bars">
          {sectorData.slice(0, 8).map(([sector, value]) => (
            <li key={sector} className="aef-rh__bar-row aef-rh__bar-row--sector" data-tone={rhTone(sector)}>
              <span className="aef-rh__bar-label">{sector}</span>
              <span className="aef-rh__track" role="presentation"><span style={{ width: `${(value / maxSector) * 100}%` }} /></span>
              <span className="aef-rh__bar-value">{value}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function RHParticipation({ attendance }) {
  const totalPresent = attendance.reduce((sum, item) => sum + item.present, 0);
  const totalAbsent = attendance.reduce((sum, item) => sum + item.absent, 0);
  return (
    <div>
      <RHSectionTitle title="Participação" description="Presença dos voluntários em cada ação finalizada e se a organização estava lá." />
      <RHFigures items={[
        { label: "Presenças", value: totalPresent, tone: "green" },
        { label: "Faltas", value: totalAbsent, tone: "red" },
        { label: "Justificadas", value: attendance.reduce((s, i) => s + i.justified, 0), tone: "amber" },
      ]} />
      {attendance.length === 0 ? (
        <div className="aef-rh__panel aef-rh__empty">
          <p className="aef-rh__desc">Nenhuma ação finalizada ainda. Ao finalizar uma ação em Operações, a presença de cada pessoa aparece aqui.</p>
        </div>
      ) : (
      <>
      {/* phones: one card per action instead of a wide table */}
      <ul className="aef-part__cards">
        {attendance.map(item => {
          const rate = item.confirmed ? Math.round((item.present / item.confirmed) * 100) : 0;
          return (
            <li key={item.id} className="aef-rh__panel aef-part__card">
              <div className="aef-part__top">
                <div className="min-w-0">
                  <div className="aef-part__nome">{item.action}</div>
                  <div className="aef-rh__table-sub">{marketingDateLabel(item.date)}</div>
                </div>
                <span className="aef-rh__sector" data-tone={rhTone(item.sector)}>{item.sector}</span>
              </div>
              <div className="aef-part__freq">
                <span className="aef-rh__track" role="presentation"><span style={{ width: `${rate}%` }} /></span>
                <strong>{rate}%</strong>
              </div>
              <dl className="aef-part__nums">
                <div data-tone="green"><dt>Presentes</dt><dd>{item.present}</dd></div>
                <div data-tone="red"><dt>Faltas</dt><dd>{item.absent}</dd></div>
                <div data-tone="amber"><dt>Justificadas</dt><dd>{item.justified}</dd></div>
              </dl>
              <p className="aef-part__org">
                <span>Coordenação: <strong>{item.organizer || "não definida"}</strong></span>
                <span className="aef-rh__status" data-tone={item.organizerPresent ? "green" : "red"}>{item.organizerPresent ? "Organização presente" : "Organização ausente"}</span>
              </p>
            </li>
          );
        })}
      </ul>
      <div className="aef-rh__panel aef-rh__table-wrap aef-part__tabela">
        <table className="aef-rh__table">
          <thead>
            <tr><th scope="col">Ação</th><th scope="col">Setor</th><th scope="col">Coordenação</th><th scope="col" className="num">Presentes</th><th scope="col" className="num">Faltas</th><th scope="col" className="num">Justificadas</th><th scope="col">Frequência</th><th scope="col">Organizador presente</th></tr>
          </thead>
          <tbody>
            {attendance.map(item => {
              const rate = item.confirmed ? Math.round((item.present / item.confirmed) * 100) : 0;
              return (
                <tr key={item.id}>
                  <td><div className="aef-rh__table-action">{item.action}</div><div className="aef-rh__table-sub">{marketingDateLabel(item.date)}</div></td>
                  <td><span className="aef-rh__sector" data-tone={rhTone(item.sector)}>{item.sector}</span></td>
                  <td>{item.organizer}</td>
                  <td className="num" data-tone="green"><span className="aef-rh__status">{item.present}</span></td>
                  <td className="num" data-tone="red"><span className="aef-rh__status">{item.absent}</span></td>
                  <td className="num">{item.justified}</td>
                  <td><div className="aef-rh__rate"><span className="aef-rh__track" role="presentation"><span style={{ width: `${rate}%` }} /></span><span className="aef-rh__bar-value">{rate}%</span></div></td>
                  <td><span className="aef-rh__status" data-tone={item.organizerPresent ? "green" : "red"}>{item.organizerPresent ? "Sim" : "Não"}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      </>
      )}
    </div>
  );
}

// Feedback is given by organizers inside the action, up to 7 days after; highlights come from the notes.
const fmtNota = n => n.toFixed(1).replace(".", ",");

// Organizers' ratings of each volunteer: the average per criterion and per person.
// Ratings of the volunteers, folded per person (lowest first) and per criterion.
function resumoDasNotas(avaliacoes, nomeVol) {
  const porCriterio = CRITERIOS_AVALIACAO.map(([key, label]) => {
    const notas = avaliacoes.map(a => a.notas[key]).filter(n => typeof n === "number");
    return { key, label, media: notas.length ? notas.reduce((x, y) => x + y, 0) / notas.length : null };
  });
  const porPessoa = Object.values(avaliacoes.reduce((acc, a) => {
    const k = String(a.voluntarioId);
    const atual = acc[k] || { id: k, nome: nomeVol(a.voluntarioId), avaliacoes: [] };
    atual.avaliacoes.push(a);
    acc[k] = atual;
    return acc;
  }, {})).map(p => {
    const criterios = CRITERIOS_AVALIACAO.map(([key, label]) => {
      const notas = p.avaliacoes.map(a => a.notas[key]).filter(n => typeof n === "number");
      return { label, media: notas.length ? notas.reduce((x, y) => x + y, 0) / notas.length : null };
    }).filter(c => c.media !== null);
    const medias = p.avaliacoes.map(a => mediaDasNotas(a.notas)).filter(n => n !== null);
    const fraco = [...criterios].sort((x, y) => x.media - y.media)[0];
    return { ...p, media: medias.length ? medias.reduce((x, y) => x + y, 0) / medias.length : 0, fraco: fraco && fraco.media < 3 ? fraco : null };
  }).sort((x, y) => x.media - y.media);
  return { porCriterio, porPessoa };
}

const tomDaNota = n => (n < 3 ? "red" : n >= 4 ? "green" : "amber");

// a list that shows a few items and a "ver mais"
function Limitada({ itens, n = 4, render, className }) {
  const [todos, setTodos] = useState(false);
  const lista = todos ? itens : itens.slice(0, n);
  return (
    <>
      <ul className={className}>{lista.map(render)}</ul>
      {itens.length > n && (
        <button type="button" className="aef-rh__btn aef-rh__btn--link aef-fb__mais" onClick={() => setTodos(v => !v)}>
          {todos ? "Mostrar menos" : `Ver todos (${itens.length})`}
        </button>
      )}
    </>
  );
}

export function RHFeedbacks({ feedbacks, acoes, ocorrencias, pendentes, avaliacoes = [] }) {
  const volunteers = useVoluntarios();
  const nomeVol = id => volunteers.find(v => String(volId(v)) === String(id))?.name || "Voluntário";
  const nomeAcao = id => acoes.find(a => a.id === id)?.nome || "Ação";
  const destaques = ocorrencias.filter(o => o.tipo === "destaque");
  const { porCriterio, porPessoa } = resumoDasNotas(avaliacoes, nomeVol);
  const atencao = porPessoa.filter(p => p.media < 3);
  const observacoes = avaliacoes.filter(a => a.observacao);
  const mediaGeral = porPessoa.length ? porPessoa.reduce((x, p) => x + p.media, 0) / porPessoa.length : null;
  const vazio = !feedbacks.length && !destaques.length && !avaliacoes.length;

  return (
    <div className="aef-fb">
      <RHSectionTitle title="Feedbacks" description={`O que a equipe contou depois de cada ação (até ${FEEDBACK_DIAS} dias depois) e as notas que deu aos voluntários.`} />

      {pendentes > 0 && (
        <p className="aef-fb__pendente" role="status">
          <Icon name="clock" size={15} /> <span><strong>{pendentes}</strong> {pendentes === 1 ? "organizador ainda não deu" : "organizadores ainda não deram"} o feedback das últimas ações.</span>
        </p>
      )}

      <dl className="aef-rh__panel aef-fb__nums">
        <div><dt>Feedbacks</dt><dd>{feedbacks.length}</dd></div>
        <div><dt>Destaques</dt><dd data-tone="green">{destaques.length}</dd></div>
        <div><dt>Nota média</dt><dd data-tone={mediaGeral === null ? undefined : tomDaNota(mediaGeral)}>{mediaGeral === null ? "—" : fmtNota(mediaGeral)}</dd></div>
      </dl>

      {vazio && (
        <div className="aef-rh__panel aef-rh__empty">
          <h2 className="aef-rh__h2">Nenhum feedback ainda</h2>
          <p className="aef-rh__desc">Quando uma ação for finalizada, os organizadores contam como foi, dão notas aos voluntários e marcam destaques. Tudo aparece aqui.</p>
        </div>
      )}

      {atencao.length > 0 && (
        <section className="aef-fb__secao">
          <h2 className="aef-fb__h2">Precisa de atenção <span>nota abaixo de 3</span></h2>
          <ul className="aef-rh__panel aef-fb__lista">
            {atencao.map(p => (
              <li key={p.id} className="aef-fb__pessoa">
                <div className="min-w-0">
                  <div className="aef-fb__nome">{p.nome}</div>
                  <div className="aef-fb__sub">{p.fraco ? `Mais fraco em ${p.fraco.label.toLowerCase()}` : `${p.avaliacoes.length} ${p.avaliacoes.length === 1 ? "avaliação" : "avaliações"}`}</div>
                </div>
                <span className="aef-fb__nota" data-tone="red">{fmtNota(p.media)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {destaques.length > 0 && (
        <section className="aef-fb__secao">
          <h2 className="aef-fb__h2">Destaques</h2>
          <Limitada className="aef-fb__cards" itens={destaques} render={item => (
            <li key={item.id} className="aef-rh__panel aef-fb__card aef-fb__card--destaque">
              <div className="aef-fb__card-head">
                <span className="aef-fb__nome"><Icon name="star" size={14} /> {nomeVol(item.voluntarioId)}</span>
                <span className="aef-fb__sub">{item.acaoNome || "Sem ação"}</span>
              </div>
              {item.descricao && <p className="aef-fb__texto">{item.descricao}</p>}
              <span className="aef-fb__autor">por {item.autor || "Organizador"}</span>
            </li>
          )} />
        </section>
      )}

      {feedbacks.length > 0 && (
        <section className="aef-fb__secao">
          <h2 className="aef-fb__h2">O que a equipe contou</h2>
          <Limitada className="aef-fb__cards" itens={feedbacks} render={item => (
            <li key={item.id} className="aef-rh__panel aef-fb__card">
              <div className="aef-fb__card-head">
                <span className="aef-fb__nome">{nomeAcao(item.acaoId)}</span>
                <span className="aef-fb__sub">{new Date(item.criadoEm).toLocaleDateString("pt-BR")}</span>
              </div>
              <p className="aef-fb__texto">{item.texto}</p>
              <span className="aef-fb__autor">{item.autor || "Organizador"}</span>
            </li>
          )} />
        </section>
      )}

      {avaliacoes.length > 0 && (
        <section className="aef-fb__secao">
          <h2 className="aef-fb__h2">Notas dos voluntários <span>{avaliacoes.length} {avaliacoes.length === 1 ? "avaliação" : "avaliações"}, de 1 a 5</span></h2>
          <div className="aef-fb__notas">
            <div className="aef-rh__panel aef-fb__bloco">
              <h3 className="aef-fb__h3">Por pessoa</h3>
              <Limitada className="aef-fb__lista" n={6} itens={porPessoa} render={p => (
                <li key={p.id} className="aef-fb__pessoa">
                  <div className="min-w-0">
                    <div className="aef-fb__nome">{p.nome}</div>
                    <div className="aef-fb__sub">{p.avaliacoes.length} {p.avaliacoes.length === 1 ? "avaliação" : "avaliações"}</div>
                  </div>
                  <span className="aef-fb__nota" data-tone={tomDaNota(p.media)}>{fmtNota(p.media)}</span>
                </li>
              )} />
            </div>
            <div className="aef-rh__panel aef-fb__bloco">
              <h3 className="aef-fb__h3">Por critério</h3>
              <ul className="aef-fb__barras">
                {porCriterio.map(c => (
                  <li key={c.key} data-tone={c.media === null ? undefined : tomDaNota(c.media)}>
                    <span>{c.label}</span>
                    <strong>{c.media === null ? "—" : fmtNota(c.media)}</strong>
                    <span className="aef-rh__track" role="presentation"><span style={{ width: `${((c.media || 0) / 5) * 100}%` }} /></span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          {observacoes.length > 0 && (
            <>
              <h3 className="aef-fb__h3 aef-fb__h3--fora">Observações nas notas</h3>
              <Limitada className="aef-fb__cards" n={3} itens={observacoes} render={a => (
                <li key={a.id} className="aef-rh__panel aef-fb__card">
                  <div className="aef-fb__card-head">
                    <span className="aef-fb__nome">{nomeVol(a.voluntarioId)}</span>
                    <span className="aef-fb__nota aef-fb__nota--mini" data-tone={tomDaNota(mediaDasNotas(a.notas))}>{fmtNota(mediaDasNotas(a.notas))}</span>
                  </div>
                  <p className="aef-fb__texto">{a.observacao}</p>
                  <span className="aef-fb__autor">{nomeAcao(a.acaoId)} · por {a.autor || "Organizador"}</span>
                </li>
              )} />
            </>
          )}
        </section>
      )}
    </div>
  );
}

const OC_STATUS = [["aberta", "Aberta", "red"], ["acompanhamento", "Acompanhamento", "amber"], ["encerrada", "Encerrada", "green"]];

function RHOccurrenceRecord({ item, nome, reincidencia, onSave }) {
  const [draft, setDraft] = useState({ status: item.status, providencia: item.providencia });
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");
  const [, label, tone] = tipoRegistro(item.tipo);
  const mudou = draft.status !== item.status || draft.providencia.trim() !== item.providencia;
  const salvar = async () => {
    setBusy(true); setErro("");
    try { await onSave(item.id, { status: draft.status, providencia: draft.providencia.trim() || null }); }
    catch (error) { setErro(acaoErrorMessage(error)); }
    setBusy(false);
  };
  return (
    <li className="aef-rh__record">
      <div className="aef-rh__record-head">
        <div>
          <div className="aef-rh__record-name">{nome}</div>
          <div className="aef-rh__meta">
            <span className="aef-rh__status" data-tone={tone}>{label}</span>
            <span>{item.acaoNome || "Fora de ação"}</span>
            <span>{new Date(item.criadoEm).toLocaleDateString("pt-BR")}</span>
          </div>
        </div>
        <span className="aef-rh__status" data-tone={OC_STATUS.find(([id]) => id === item.status)?.[2]}>{OC_STATUS.find(([id]) => id === item.status)?.[1]}</span>
      </div>
      {item.descricao && <p className="aef-rh__record-text">{item.descricao}</p>}
      <dl className="aef-rh__details">
        <div><dt>Registrado por:</dt><dd>{item.autor || "Organizador"}</dd></div>
        {item.voluntarioId && <div><dt>Reincidência:</dt><dd>{reincidencia} {reincidencia === 1 ? "registro" : "registros"} desta pessoa</dd></div>}
      </dl>
      <div className="aef-rh__form-grid aef-rh__form-grid--oc aef-rh__form-section">
        <div className="aef-rh__field">
          <label className="aef-rh__label" htmlFor={`rh-oc-st-${item.id}`}>Situação</label>
          <select id={`rh-oc-st-${item.id}`} className="aef-rh__select" value={draft.status} onChange={e => setDraft(d => ({ ...d, status: e.target.value }))}>
            {OC_STATUS.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
          </select>
        </div>
        <div className="aef-rh__field">
          <label className="aef-rh__label" htmlFor={`rh-oc-pv-${item.id}`}>Providência</label>
          <input id={`rh-oc-pv-${item.id}`} className="aef-rh__input" value={draft.providencia} placeholder="Conversa, advertência, penalidade…" onChange={e => setDraft(d => ({ ...d, providencia: e.target.value }))} />
        </div>
        {mudou && <button type="button" className="aef-rh__btn aef-rh__btn--primary aef-rh__oc-save" disabled={busy} onClick={salvar}>{busy ? "Salvando…" : "Salvar"}</button>}
      </div>
      {erro && <p className="aef-rh__row-alert">{erro}</p>}
    </li>
  );
}

export function RHOccurrences({ ocorrencias, acoes, canAccess, onAdd, onUpdate }) {
  const volunteers = useVoluntarios();
  const [showForm, setShowForm] = useState(false);
  const [filtro, setFiltro] = useState("abertas");
  const [draft, setDraft] = useState({ voluntarioId: "", acaoId: "", tipo: "atraso", descricao: "" });
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");
  if (!canAccess) return (
    <div className="aef-rh__panel aef-rh__empty">
      <span className="aef-rh__empty-icon" aria-hidden="true"><Icon name="lock" size={22} /></span>
      <h2 className="aef-rh__h2">Acesso restrito ao RH</h2>
      <p className="aef-rh__desc">Ocorrências contêm informações confidenciais e só podem ser consultadas por perfis de RH e Super Admin.</p>
    </div>
  );
  const nomeVol = id => volunteers.find(v => volId(v) === id)?.name || "Voluntário";
  const negativas = ocorrencias.filter(o => o.tipo !== "destaque");
  const porPessoa = negativas.reduce((acc, o) => (o.voluntarioId ? { ...acc, [o.voluntarioId]: (acc[o.voluntarioId] || 0) + 1 } : acc), {});
  const sobreQuem = item => (item.voluntarioId ? nomeVol(item.voluntarioId) : `Ação: ${item.acaoNome || "sem nome"}`);
  const daAcao = draft.voluntarioId === "acao";
  const tiposForm = daAcao ? TIPOS_REGISTRO.filter(([id]) => TIPOS_DA_ACAO.includes(id)) : TIPOS_REGISTRO;
  const visiveis = negativas.filter(o => (filtro === "abertas" ? o.status !== "encerrada" : filtro === "encerradas" ? o.status === "encerrada" : true));
  const ordenados = [...volunteers].sort((a, b) => a.name.localeCompare(b.name));
  const submit = async event => {
    event.preventDefault();
    if (!draft.voluntarioId) { setErro("Escolha sobre quem é: um voluntário ou a ação em geral."); return; }
    if (daAcao && !draft.acaoId) { setErro("Escolha a ação."); return; }
    if (["outro", "problema"].includes(draft.tipo) && !draft.descricao.trim()) { setErro("Conte o que aconteceu."); return; }
    setBusy(true); setErro("");
    try {
      await onAdd({ ...draft, voluntarioId: daAcao ? null : draft.voluntarioId, acaoId: draft.acaoId || null });
      setDraft({ voluntarioId: "", acaoId: "", tipo: "atraso", descricao: "" });
      setShowForm(false);
    } catch (error) { setErro(acaoErrorMessage(error)); }
    setBusy(false);
  };
  return (
    <div>
      <RHSectionTitle flag="Confidencial" title="Registro de ocorrências" description="O que a coordenação registrou ao finalizar as ações, o que veio nos feedbacks e o que o RH registrou direto. Só o RH vê." action={<button type="button" aria-expanded={showForm} onClick={() => setShowForm(value => !value)} className="aef-rh__btn aef-rh__btn--primary"><span aria-hidden="true"><Icon name="plus" size={14} /></span>Registrar</button>} />
      <RHFigures items={[
        { label: "Em aberto", value: negativas.filter(item => item.status === "aberta").length, tone: "red" },
        { label: "Acompanhamento", value: negativas.filter(item => item.status === "acompanhamento").length, tone: "amber" },
        { label: "Encerradas", value: negativas.filter(item => item.status === "encerrada").length, tone: "green" },
      ]} />
      {showForm && (
        <form onSubmit={submit} className="aef-rh__panel aef-rh__panel--pad aef-rh__form">
          <div className="aef-rh__form-grid aef-rh__form-grid--3">
            <div className="aef-rh__field"><label className="aef-rh__label" htmlFor="rh-oc-voluntario">Sobre quem</label><select id="rh-oc-voluntario" value={draft.voluntarioId} onChange={event => { const value = event.target.value; setDraft(prev => ({ ...prev, voluntarioId: value, tipo: value === "acao" && !TIPOS_DA_ACAO.includes(prev.tipo) ? "problema" : prev.tipo })); }} className="aef-rh__select"><option value="">Escolha</option><option value="acao">A ação em geral</option><optgroup label="Voluntários">{ordenados.map(item => <option key={volId(item)} value={volId(item)}>{item.name}</option>)}</optgroup></select></div>
            <div className="aef-rh__field"><label className="aef-rh__label" htmlFor="rh-oc-acao">Ação</label><select id="rh-oc-acao" value={draft.acaoId} onChange={event => setDraft(prev => ({ ...prev, acaoId: event.target.value }))} className="aef-rh__select"><option value="">{daAcao ? "Escolha a ação" : "Fora de ação"}</option>{acoes.map(item => <option key={item.id} value={item.id}>{item.nome}</option>)}</select></div>
            <div className="aef-rh__field"><label className="aef-rh__label" htmlFor="rh-oc-tipo">Tipo</label><select id="rh-oc-tipo" value={draft.tipo} onChange={event => setDraft(prev => ({ ...prev, tipo: event.target.value }))} className="aef-rh__select">{tiposForm.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></div>
          </div>
          <div className="aef-rh__field aef-rh__form-section"><label className="aef-rh__label" htmlFor="rh-oc-descricao">O que aconteceu</label><textarea id="rh-oc-descricao" value={draft.descricao} onChange={event => setDraft(prev => ({ ...prev, descricao: event.target.value }))} className="aef-rh__textarea" /></div>
          {erro && <p className="aef-rh__row-alert">{erro}</p>}
          <div className="aef-rh__form-actions"><button type="button" onClick={() => setShowForm(false)} className="aef-rh__btn aef-rh__btn--outline">Cancelar</button><button type="submit" disabled={busy} className="aef-rh__btn aef-rh__btn--primary">{busy ? "Salvando…" : "Salvar ocorrência"}</button></div>
        </form>
      )}
      <div className="aef-rh__chips" role="group" aria-label="Filtrar ocorrências" style={{ marginBottom: "var(--space-sm)" }}>
        {[["abertas", "Em aberto"], ["encerradas", "Encerradas"], ["todas", "Todas"]].map(([id, label]) => (
          <button key={id} type="button" className="aef-rh__chip" aria-pressed={filtro === id} onClick={() => setFiltro(id)}>{label}</button>
        ))}
      </div>
      {visiveis.length === 0 ? (
        <div className="aef-rh__panel aef-rh__empty">
          <p className="aef-rh__desc">{negativas.length === 0 ? "Nenhuma ocorrência registrada. Organizadores registram atrasos e comportamento ao finalizar ou no feedback da ação." : "Nada neste filtro."}</p>
        </div>
      ) : (
        <ul className="aef-rh__panel aef-rh__records">
          {visiveis.map(item => (
            <RHOccurrenceRecord key={item.id} item={item} nome={sobreQuem(item)} reincidencia={porPessoa[item.voluntarioId]} onSave={onUpdate} />
          ))}
        </ul>
      )}
    </div>
  );
}

// Each team member's presences and absences as an organizer in finished actions.
const organizadoresNasAcoes = (acoes, equipe) => {
  const porMembro = new Map();
  acoes.filter(a => a.status === "concluída" && a.relatorio).forEach(a => (a.presencaOrganizadores || []).forEach(p => {
    const m = equipe.find(x => x.id === p.membroId);
    if (!m) return;
    const atual = porMembro.get(m.id) || { id: m.id, nome: m.nome, area: m.area || SEM_AREA, presentes: 0, faltas: 0, justificadas: 0 };
    if (p.presenca === "presente") atual.presentes++;
    else if (p.presenca === "falta") atual.faltas++;
    else if (p.presenca === "justificada") atual.justificadas++;
    porMembro.set(m.id, atual);
  }));
  return [...porMembro.values()];
};

// Attendance per finished action, from Operações.
const frequenciaDasAcoes = (acoes, equipe) => acoes.filter(a => a.status === "concluída" && a.relatorio).map(a => {
  const f = a.frequencia;
  const coord = a.coordenacao.map(id => equipe.find(m => m.id === id)?.nome).filter(Boolean);
  return {
    id: a.id, action: a.nome, date: a.dataISO, sector: a.tipo,
    organizer: coord.join(", ") || a.responsavel || "Não definido",
    present: f.presentes, absent: f.faltas, justified: f.justificadas, confirmed: f.presentes + f.faltas + f.justificadas,
    organizerPresent: f.organizadorPresente,
  };
});

export function RH({ mobile, user, users, onSaveUser, onToggleUserStatus, onResetUsers }) {
  const refreshResumo = useRefreshResumo();
  const [section, setSection] = useState("visao");
  const [sub, setSub] = useState({ feedbacks: "feedbacks", acompanhamento: "reconhecimento" });
  // old shortcuts (Visão geral) still land in the right place inside the merged tabs
  const irPara = alvo => {
    if (alvo === "avaliacoes") { setSection("feedbacks"); setSub(v => ({ ...v, feedbacks: "avaliacoes" })); return; }
    if (alvo === "ocorrencias" || alvo === "reconhecimento") { setSection("acompanhamento"); setSub(v => ({ ...v, acompanhamento: alvo })); return; }
    if (alvo === "feedbacks") setSub(v => ({ ...v, feedbacks: "feedbacks" }));
    setSection(alvo);
  };
  const subAbas = (aba, itens) => (
    <nav className="aef-rh__segments aef-rh__segments--wide aef-rh__segments--sub" aria-label="Partes desta aba">
      {itens.map(([id, label, conta]) => (
        <button key={id} type="button" className="aef-rh__segment" aria-pressed={sub[aba] === id} onClick={() => setSub(v => ({ ...v, [aba]: id }))}>
          {label}{conta ? <span className="aef-rh__segment-count">{conta}</span> : null}
        </button>
      ))}
    </nav>
  );
  const [acoes, setAcoes] = useState([]);
  const [equipe, setEquipe] = useState([]);
  const [feedbacks, setFeedbacks] = useState([]);
  const [ocorrencias, setOcorrencias] = useState([]);
  const [avaliacoes, setAvaliacoes] = useState([]);
  const canAccessOccurrences = ["rh", "super_admin"].includes(user?.profileId);
  const canManageAccess = ["rh", "super_admin"].includes(user?.profileId);
  const canManageForms = veTodosOsSetores(user);
  const [avaliacoesAbertas, setAvaliacoesAbertas] = useState(null);

  useEffect(() => {
    let alive = true;
    Promise.all([listEquipe(), listAcoes(), listFeedbacks(), canAccessOccurrences ? listOcorrencias() : Promise.resolve([])])
      .then(([membros, lista, fbs, ocs]) => { if (alive) { setEquipe(membros); setAcoes(lista); setFeedbacks(fbs); setOcorrencias(ocs); } })
      .catch(() => {});
    // ratings come apart: before SQL 017 runs the table does not exist and the rest must still load
    listAvaliacoes().then(rows => { if (alive) setAvaliacoes(rows); }).catch(() => {});
    // evaluation pages still taking answers, for the attention list (before SQL 018 there are none)
    if (canManageForms) {
      listFormularios()
        .then(async forms => {
          const abertas = forms.filter(f => f.aberta);
          const respostas = await listRespostas(abertas.map(f => f.id));
          if (alive) setAvaliacoesAbertas({ abertas: abertas.length, respostas: respostas.length });
        })
        .catch(() => {});
    }
    return () => { alive = false; };
  }, [canAccessOccurrences, canManageForms]);

  const attendance = frequenciaDasAcoes(acoes, equipe);
  const feedbackPending = acoes.filter(feedbackAberto)
    .reduce((sum, a) => sum + Math.max(0, a.organizadores - feedbacks.filter(f => f.acaoId === a.id).length), 0);
  const openOccurrences = ocorrencias.filter(o => o.tipo !== "destaque" && o.status !== "encerrada").length;

  const addOccurrence = async draft => {
    const [nova] = await addOcorrencias([draft], user?.id);
    setOcorrencias(prev => [nova, ...prev]);
    refreshResumo();
  };
  const updateOccurrence = async (id, fields) => {
    const updated = await updateOcorrencia(id, fields);
    setOcorrencias(prev => prev.map(o => (o.id === id ? updated : o)));
  };

  // Ocorrências and Reconhecimentos are confidential: only RH and Super Admin see Acompanhamento (the database enforces it too)
  const sections = [["visao", "Visão geral"], ["pessoas", "Pessoas"], ["participacao", "Participação"], ["feedbacks", "Feedbacks"], ...(canAccessOccurrences ? [["acompanhamento", "Acompanhamento"]] : [])];
  const subFeedback = canManageForms ? sub.feedbacks : "feedbacks";
  return (
    <div className="aef-rh">
      <nav className="aef-rh__tabs" aria-label="Seções do RH">
        {sections.map(([id, label]) => (
          <button key={id} type="button" onClick={() => setSection(id)} aria-current={section === id ? "page" : undefined} className="aef-rh__tab">
            {label}
          </button>
        ))}
      </nav>
      {section === "visao" && <RHOverview attendance={attendance} acoes={acoes} equipe={equipe} feedbackPending={feedbackPending} openOccurrences={canAccessOccurrences ? openOccurrences : null} avaliacoesAbertas={avaliacoesAbertas} onNavigate={irPara} />}
      {section === "pessoas" && <RHNetwork mobile={mobile} members={users} user={user}
        acessos={canManageAccess ? <Acessos currentUser={user} users={users} onSaveUser={onSaveUser} onToggleUserStatus={onToggleUserStatus} onResetUsers={onResetUsers} /> : null} />}
      {section === "participacao" && <RHParticipation attendance={attendance} />}
      {section === "feedbacks" && canManageForms && subAbas("feedbacks", [["feedbacks", "Feedbacks", feedbackPending], ["avaliacoes", "Avaliações", avaliacoesAbertas?.abertas]])}
      {section === "feedbacks" && subFeedback === "feedbacks" && <RHFeedbacks feedbacks={feedbacks} acoes={acoes} ocorrencias={ocorrencias} pendentes={feedbackPending} avaliacoes={avaliacoes} />}
      {section === "feedbacks" && subFeedback === "avaliacoes" && <RHFormularios acoes={acoes} equipe={equipe} />}
      {section === "acompanhamento" && canAccessOccurrences && subAbas("acompanhamento", [["reconhecimento", "Reconhecimentos"], ["ocorrencias", "Ocorrências", openOccurrences]])}
      {section === "acompanhamento" && canAccessOccurrences && sub.acompanhamento === "reconhecimento" && <RHReconhecimento user={user} equipe={equipe} />}
      {section === "acompanhamento" && canAccessOccurrences && sub.acompanhamento === "ocorrencias" && <RHOccurrences ocorrencias={ocorrencias} acoes={acoes} canAccess={canAccessOccurrences} onAdd={addOccurrence} onUpdate={updateOccurrence} />}
    </div>
  );
}
