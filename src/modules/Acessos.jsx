import { ChapeuAniversario } from "@/components/ChapeuAniversario";
import { estaOnline, useOnline } from "@/lib/online";
import { ehAniversario } from "@/lib/aniversario";
import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { ACCESS_PROFILES, NAV_ITEMS, normalizeEmail, sanitizeAllowedModules } from "@/lib/access";
import { desdeLabel, tempoDeCasa } from "@/data/membros";

export function createAccessDraft(user) {
  return {
    id: user?.id || null,
    name: user?.name || "",
    email: user?.email || "",
    password: user?.password || "amor123",
    profileId: user?.profileId || "marketing",
    position: user?.position || "",
    department: user?.department || ACCESS_PROFILES[user?.profileId || "marketing"]?.department || "",
    phone: user?.phone || "",
    city: user?.city || "",
    active: user?.active !== false,
    allowedModules: user?.allowedModules ? [...user.allowedModules] : [...(ACCESS_PROFILES[user?.profileId || "marketing"]?.modules || ["dashboard"])],
    aprovaOrcamento: !!user?.aprovaOrcamento,
  };
}

export function Acessos({ currentUser, users, onSaveUser, onToggleUserStatus, onResetUsers }) {
  const online = useOnline();
  // without a reset there is no local demo directory: the list is the database's members table
  const remote = !onResetUsers;
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(users[0]?.id || null);
  const [draft, setDraft] = useState(() => createAccessDraft(users[0]));
  const [creating, setCreating] = useState(false);
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    if (!users.length) {
      setSelectedId(null);
      setDraft(createAccessDraft());
      return;
    }
    // a new user form has no selection on purpose: don't snap back to the first user
    if (creating) return;
    const selected = users.find(item => item.id === selectedId);
    if (!selected) {
      setSelectedId(users[0].id);
      setDraft(createAccessDraft(users[0]));
      setCreating(false);
      return;
    }
    if (!creating) setDraft(createAccessDraft(selected));
  }, [users, selectedId, creating]);

  useEffect(() => {
    if (!feedback) return;
    const timeout = setTimeout(() => setFeedback(""), 2500);
    return () => clearTimeout(timeout);
  }, [feedback]);

  const filteredUsers = users.filter(item => {
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return [item.name, item.email, item.position, ACCESS_PROFILES[item.profileId]?.label]
      .filter(Boolean)
      .some(value => value.toLowerCase().includes(term));
  });

  const selectedUser = users.find(item => item.id === selectedId) || null;
  const activeUsers = users.filter(item => item.active).length;
  const customAccessCount = users.filter(item => {
    const base = ACCESS_PROFILES[item.profileId]?.modules || [];
    return JSON.stringify([...item.allowedModules].sort()) !== JSON.stringify([...base].sort());
  }).length;

  const startCreate = () => {
    setCreating(true);
    setSelectedId(null);
    setDraft(createAccessDraft());
    setFeedback("");
  };

  const startEdit = user => {
    setCreating(false);
    setSelectedId(user.id);
    setDraft(createAccessDraft(user));
    setFeedback("");
  };

  const handleProfileChange = profileId => {
    const profile = ACCESS_PROFILES[profileId] || ACCESS_PROFILES.marketing;
    setDraft(prev => ({
      ...prev,
      profileId,
      department: prev.department || profile.department,
      allowedModules: [...profile.modules],
      position: prev.position || profile.label,
    }));
  };

  const toggleModule = moduleId => {
    setDraft(prev => {
      const hasModule = prev.allowedModules.includes(moduleId);
      const nextModules = hasModule
        ? prev.allowedModules.filter(item => item !== moduleId)
        : [...prev.allowedModules, moduleId];
      return {
        ...prev,
        allowedModules: sanitizeAllowedModules(nextModules, ["dashboard"]),
      };
    });
  };

  const handleSave = async () => {
    if (!draft.name.trim() || !draft.email.trim()) {
      setFeedback("Preencha nome e e-mail antes de salvar.");
      return false;
    }
    if (!draft.allowedModules.length) {
      setFeedback("Selecione pelo menos um módulo liberado.");
      return false;
    }
    const duplicate = users.find(item => normalizeEmail(item.email) === normalizeEmail(draft.email) && item.id !== draft.id);
    if (duplicate) {
      setFeedback("Já existe um usuário com este e-mail.");
      return false;
    }
    const wasCreating = creating;
    setSaving(true);
    const result = await onSaveUser(draft);
    setSaving(false);
    if (result && !result.ok) {
      setFeedback(result.message);
      return false;
    }
    setCreating(false);
    if (result?.id) setSelectedId(result.id);
    setFeedback(remote && wasCreating
      ? "Acesso liberado. A pessoa já pode entrar com a conta Google deste e-mail."
      : "Acesso salvo com sucesso.");
    return true;
  };

  const handleToggle = async () => {
    if (selectedUser.id === currentUser.id) {
      setFeedback("Desative esta conta por outro administrador para evitar perder o acesso atual.");
      return;
    }
    setSaving(true);
    const result = await onToggleUserStatus(selectedUser.id);
    setSaving(false);
    if (result && !result.ok) setFeedback(result.message);
    else setFeedback(selectedUser.active ? "Acesso desativado." : "Acesso reativado.");
  };

  // the editor opens as a sheet over the list (bottom sheet on phones)
  const [aberto, setAberto] = useState(false);
  const abrir = user => { if (user) startEdit(user); else startCreate(); setAberto(true); };
  const fechar = () => { setAberto(false); setCreating(false); };
  useEffect(() => {
    if (!aberto) return undefined;
    const esc = e => { if (e.key === "Escape") fechar(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [aberto]); // eslint-disable-line react-hooks/exhaustive-deps
  // close only on success; on a problem the message shows inside the sheet
  const salvar = async () => { if (await handleSave()) setAberto(false); };
  const padrao = ACCESS_PROFILES[draft.profileId]?.modules || ["dashboard"];
  const personalizado = JSON.stringify([...draft.allowedModules].sort()) !== JSON.stringify([...padrao].sort());
  const iniciais = nome => nome.split(/\s+/).filter(Boolean).map(x => x[0]).slice(0, 2).join("").toUpperCase();
  const campo = (label, key, props = {}) => (
    <label className="aef-acc__campo">
      <span>{label}</span>
      <input className="aef-rh__input" value={draft[key]} onChange={e => setDraft(prev => ({ ...prev, [key]: e.target.value }))} {...props} />
    </label>
  );

  return (
    <div className="aef-acc">
      <div className="aef-rh__busca">
        <div className="aef-rh__search">
          <span className="aef-rh__search-icon" aria-hidden="true"><Icon name="search" size={15} /></span>
          <input className="aef-rh__input" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por nome, e-mail ou perfil…" aria-label="Buscar acesso" />
        </div>
        <button type="button" className="aef-rh__btn aef-rh__btn--primary aef-acc__novo" onClick={() => abrir(null)}>
          <Icon name="plus" size={15} /> Novo acesso
        </button>
      </div>
      <p className="aef-acc__nota">
        {remote
          ? "Quem está ativo aqui entra no Hub com a conta Google do e-mail cadastrado e vê só os módulos liberados."
          : <>Modo de demonstração: as mudanças ficam só neste navegador. <button type="button" className="aef-rh__btn aef-rh__btn--link" onClick={() => { onResetUsers(); setFeedback("Lista restaurada para o padrão."); }}>Restaurar padrão</button></>}
      </p>

      {feedback && !aberto && <p className="aef-acc__aviso" role="status">{feedback}</p>}

      <div className="aef-rh__results"><span>{activeUsers} de {users.length} com acesso ativo</span></div>
      <ul className="aef-rh__panel aef-acc__lista">
        {filteredUsers.map(item => (
          <li key={item.id}>
            <button type="button" className="aef-acc__item" onClick={() => abrir(item)} aria-label={`Editar acesso de ${item.name}`}>
              <span className="aef-acc__avatar-wrap" aria-hidden="true">
                <span className="aef-acc__avatar">{item.fotoUrl ? <img src={item.fotoUrl} alt="" /> : iniciais(item.name)}</span>
                {estaOnline(online, item.id) && <span className="aef-online-dot" />}
              </span>
              <span className="aef-acc__quem">
                <span className="aef-acc__nome">{item.name}{ehAniversario(item.aniversario) && <> <ChapeuAniversario size={14} title={`Hoje é aniversário de ${item.name}!`} /></>}</span>
                <span className="aef-acc__email">{item.email}</span>
              </span>
              <span className="aef-acc__perfil">{ACCESS_PROFILES[item.profileId]?.label || item.profileId}</span>
              <span className="aef-acc__status" data-ativo={item.active ? "sim" : "nao"}>{item.active ? "Ativo" : "Inativo"}</span>
              <Icon name="chevronRight" size={16} />
            </button>
          </li>
        ))}
        {!filteredUsers.length && <li className="aef-acc__vazio">Ninguém encontrado com essa busca.</li>}
      </ul>

      {aberto && (
        <div className="aef-rh__sheet-scrim" onClick={fechar}>
          <div className="aef-rh__sheet" role="dialog" aria-modal="true" aria-labelledby="acc-titulo" onClick={e => e.stopPropagation()}>
            <div className="aef-rh__sheet-head">
              <div>
                <h2 id="acc-titulo" className="aef-rh__h2">{creating ? "Novo acesso" : selectedUser?.name}</h2>
                {!creating && selectedUser?.noAmorDesde && <p className="aef-acc__sub">{tempoDeCasa(selectedUser.noAmorDesde)} de casa · desde {desdeLabel(selectedUser.noAmorDesde)}</p>}
              </div>
              <button type="button" className="aef-rh__btn aef-rh__btn--link" onClick={fechar}>Fechar</button>
            </div>
            <div className="aef-rh__sheet-body">
              {feedback && <p className="aef-acc__aviso" role="alert">{feedback}</p>}
              <section className="aef-acc__grupo">
                <h3>Dados</h3>
                <div className="aef-acc__campos">
                  {campo("Nome completo", "name", { placeholder: "Ex.: Júlia Souza" })}
                  {campo("E-mail (conta Google)", "email", { type: "email", placeholder: "julia@amoremfoco.org" })}
                  {campo("Cargo", "position", { placeholder: "Ex.: Coordenadora Financeira" })}
                  {campo("Área", "department", { placeholder: "Ex.: Financeiro" })}
                  {!remote && campo("Senha (só no modo demonstração)", "password")}
                </div>
              </section>
              <section className="aef-acc__grupo">
                <h3>Perfil de acesso</h3>
                <select className="aef-rh__input aef-acc__select" value={draft.profileId} onChange={e => handleProfileChange(e.target.value)} aria-label="Perfil de acesso">
                  {Object.entries(ACCESS_PROFILES).map(([id, profile]) => <option key={id} value={id}>{id === "membro" ? "Membro (sem setor)" : profile.label}</option>)}
                </select>
                <button type="button" className="aef-acc__modulo aef-acc__extra" aria-pressed={!!draft.aprovaOrcamento}
                  onClick={() => setDraft(prev => ({ ...prev, aprovaOrcamento: !prev.aprovaOrcamento }))}>
                  <Icon name="dollar" size={15} /> Aprova o orçamento das ações
                </button>
              </section>
              <section className="aef-acc__grupo">
                <div className="aef-acc__grupo-head">
                  <h3>Módulos que vê</h3>
                  {personalizado && <button type="button" className="aef-rh__btn aef-rh__btn--link" onClick={() => setDraft(prev => ({ ...prev, allowedModules: [...padrao] }))}>Voltar ao padrão do perfil</button>}
                </div>
                <div className="aef-acc__modulos">
                  {NAV_ITEMS.map(item => {
                    const on = draft.allowedModules.includes(item.id);
                    return (
                      <button key={item.id} type="button" className="aef-acc__modulo" aria-pressed={on} onClick={() => toggleModule(item.id)}>
                        <Icon name={item.icon} size={15} /> {item.label}
                      </button>
                    );
                  })}
                </div>
              </section>
              {!creating && selectedUser && (
                <section className="aef-acc__grupo aef-acc__perigo">
                  <button type="button" className="aef-rh__btn aef-rh__btn--link" disabled={saving} onClick={handleToggle}>
                    {selectedUser.active ? "Desativar este acesso" : "Reativar este acesso"}
                  </button>
                  <span>{selectedUser.active ? "A pessoa deixa de entrar no Hub. Dá para reativar depois." : "A pessoa volta a entrar no Hub."}</span>
                </section>
              )}
            </div>
            <div className="aef-rh__sheet-foot">
              <button type="button" className="aef-rh__btn aef-rh__btn--outline" onClick={fechar}>Cancelar</button>
              <button type="button" className="aef-rh__btn aef-rh__btn--primary" disabled={saving} aria-busy={saving} onClick={salvar}>
                {saving ? "Salvando…" : creating ? "Liberar acesso" : "Salvar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
