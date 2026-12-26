import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { listEquipe } from "@/data/acoes";
import {
  atualizarDocumento, definirUsuarioDemo, ehDoPlano, enviarDocumento, JURIDICO_CATEGORIAS, juridicoErrorMessage, linkDocumento,
  fixarDocumento, listDocumentos, listLeituras, MAX_BYTES, novaVersao, ordemDosDocumentos, podeApagar, podeEditar, podeFixar, registrarLeitura, removerDocumento, veRestritos,
} from "@/data/juridico";
import { ehPublicavel, listPublicacoes, podePublicarNoSite } from "@/data/transparencia";
import { getInitials } from "@/lib/access";
import { PublicarNoSite } from "@/modules/PublicarNoSite";
import { RelatorioAnual } from "@/modules/RelatorioAnual";
import "../juridico.css";

function statusValidade(iso) {
  if (!iso) return null;
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const venc = new Date(iso + "T00:00:00");
  const dias = Math.round((venc - hoje) / (1000 * 60 * 60 * 24));
  if (dias < 0) return { tipo: "vencido", dias, label: `Vencido há ${Math.abs(dias)}d` };
  if (dias <= 30) return { tipo: "vencendo", dias, label: `Vence em ${dias}d` };
  return { tipo: "ok", dias, label: `Vence em ${dias}d` };
}

const formatDataBR = iso => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "");
const quando = iso => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "");
const tomDoStatus = { vencido: "red", vencendo: "amber", ok: "green" };
const semAcento = t => (t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const catLabel = id => JURIDICO_CATEGORIAS.find(c => c.id === id)?.label || id;

// Small circles with the initials of who opened the document; a check for who confirmed.
function Leitores({ leituras, nomeDe, fotoDe = () => null, max = 6 }) {
  if (!leituras.length) return null;
  const extra = leituras.length - max;
  return (
    <span className="aef-doc__readers" aria-label={`Lido por ${leituras.map(l => nomeDe(l.membroId)).join(", ")}`}>
      {leituras.slice(0, max).map(l => (
        <span key={l.membroId} className="aef-doc__reader" data-ok={l.confirmadoEm ? "true" : undefined}
          title={`${nomeDe(l.membroId)}: ${l.confirmadoEm ? `confirmou em ${quando(l.confirmadoEm)}` : `abriu em ${quando(l.lidoEm)}`}`}>
          {fotoDe(l.membroId) ? <img src={fotoDe(l.membroId)} alt="" loading="lazy" /> : getInitials(nomeDe(l.membroId))}
        </span>
      ))}
      {extra > 0 && <span className="aef-doc__reader aef-doc__reader--more">+{extra}</span>}
    </span>
  );
}

function Juridico({ mobile, user }) {
  const [docs, setDocs] = useState([]);
  const [leituras, setLeituras] = useState([]);
  const [equipe, setEquipe] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [filtro, setFiltro] = useState("todos");
  const [busca, setBusca] = useState("");
  const [upload, setUpload] = useState(null); // { categoria, restrito, obrigatorio }
  const [viewing, setViewing] = useState(null);
  const [editing, setEditing] = useState(null);
  const [uploadError, setUploadError] = useState("");
  const [enviando, setEnviando] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [mostrarHistorico, setMostrarHistorico] = useState(false);
  const [situacao, setSituacao] = useState("todas"); // todas | vencidos | vencendo | ler
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const [soRelatorios, setSoRelatorios] = useState(false); // only the Relatórios Finais
  const [anual, setAnual] = useState(false);
  const [noSite, setNoSite] = useState(null); // reports on the public site, by action; null = not available
  const [publicar, setPublicar] = useState(null);
  const [maisDe, setMaisDe] = useState(null); // phone: the document whose extra actions are open
  const versaoInput = useRef(null);
  const [versaoDe, setVersaoDe] = useState(null);
  const [editErro, setEditErro] = useState("");

  definirUsuarioDemo(user);

  useEffect(() => {
    let alive = true;
    Promise.all([listDocumentos(), listLeituras(), listEquipe()])
      .then(([rows, lidas, membros]) => { if (alive) { setDocs(rows); setLeituras(lidas); setEquipe(membros); } })
      .catch(error => { if (alive) setErro(juridicoErrorMessage(error)); })
      .finally(() => { if (alive) setCarregando(false); });
    listPublicacoes().then(p => { if (alive) setNoSite(p); }).catch(e => console.error("[transparencia]", e));
    return () => { alive = false; };
  }, []);

  // Esc closes whichever window is open (not while a file is uploading)
  useEffect(() => {
    if (!upload && !editing && !viewing) return;
    const onKey = e => {
      if (e.key !== "Escape") return;
      if (viewing) setViewing(null);
      else if (editing) setEditing(null);
      else if (upload && !enviando) setUpload(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [upload, editing, viewing, enviando]);

  const nomeDe = id => equipe.find(m => m.id === id)?.nome || "Membro";
  const fotoDe = id => equipe.find(m => m.id === id)?.fotoUrl || null;
  const leiturasDe = useMemo(() => {
    const porDoc = {};
    leituras.forEach(l => { (porDoc[l.documentoId] ||= []).push(l); });
    Object.values(porDoc).forEach(lista => lista.sort((a, b) => a.lidoEm.localeCompare(b.lidoEm)));
    return id => porDoc[id] || [];
  }, [leituras]);
  const publicavel = d => !!noSite && podePublicarNoSite(user) && ehPublicavel(d);
  const estaNoSite = d => ehPublicavel(d) && !!noSite?.[d.acaoId];
  const minhaLeitura = id => leituras.find(l => l.documentoId === id && l.membroId === user?.id);
  const guardarLeitura = l => setLeituras(prev => [...prev.filter(x => !(x.documentoId === l.documentoId && x.membroId === l.membroId)), l]);

  const vigentes = docs.filter(d => d.vigente);
  const pendentesParaMim = vigentes.filter(d => d.obrigatorio && !minhaLeitura(d.id)?.confirmadoEm);

  const situacaoDe = d => (d.vigente ? statusValidade(d.validade)?.tipo : null);
  const filtrados = docs.filter(d => {
    if (!mostrarHistorico && !d.vigente) return false;
    if (filtro !== "todos" && d.categoria !== filtro) return false;
    if (soRelatorios && d.origem !== "relatorio_final") return false;
    if (situacao === "vencidos" && situacaoDe(d) !== "vencido") return false;
    if (situacao === "vencendo" && situacaoDe(d) !== "vencendo") return false;
    if (situacao === "ler" && !pendentesParaMim.includes(d)) return false;
    if (busca && !semAcento(d.nome).includes(semAcento(busca.trim()))) return false;
    return true;
  });

  const alertas = vigentes
    .filter(d => d.validade)
    .map(d => ({ doc: d, status: statusValidade(d.validade) }))
    .filter(x => x.status && x.status.tipo !== "ok");
  const vencidos = alertas.filter(a => a.status.tipo === "vencido").length;
  const vencendo = alertas.filter(a => a.status.tipo === "vencendo").length;

  // Same filter as RH: search + "Filtros" button opening a sheet, chosen filters shown as removable pills
  const SITUACOES = [["vencidos", "Vencidos"], ["vencendo", "Vencendo em 30 dias"], ["ler", "Para eu ler"]];
  const antigas = docs.filter(d => !d.vigente).length;
  const gruposFiltro = [
    { titulo: "Situação", opcoes: SITUACOES, ativo: v => situacao === v, escolher: v => setSituacao(prev => (prev === v ? "todas" : v)) },
    { titulo: "Categoria", opcoes: JURIDICO_CATEGORIAS.map(c => [c.id, c.label]), ativo: v => filtro === v, escolher: v => setFiltro(prev => (prev === v ? "todos" : v)) },
    { titulo: "Tipo", opcoes: [["relatorios", "Relatórios Finais"]], ativo: () => soRelatorios, escolher: () => setSoRelatorios(v => !v) },
    antigas > 0 && { titulo: "Versões", opcoes: [["antigas", `Incluir versões antigas (${antigas})`]], ativo: () => mostrarHistorico, escolher: () => setMostrarHistorico(v => !v) },
  ].filter(Boolean);
  const ativos = [
    situacao !== "todas" && { key: "s", label: SITUACOES.find(([v]) => v === situacao)?.[1], tirar: () => setSituacao("todas") },
    filtro !== "todos" && { key: "c", label: catLabel(filtro), tirar: () => setFiltro("todos") },
    soRelatorios && { key: "r", label: "Relatórios Finais", tirar: () => setSoRelatorios(false) },
    mostrarHistorico && { key: "h", label: "Com versões antigas", tirar: () => setMostrarHistorico(false) },
  ].filter(Boolean);
  const limparFiltros = () => { setSituacao("todas"); setFiltro("todos"); setSoRelatorios(false); setMostrarHistorico(false); };
  const filtrando = ativos.length > 0 || busca.trim();
  const verSituacao = v => { setSituacao(prev => (prev === v ? "todas" : v)); setMostrarHistorico(false); };
  useEffect(() => {
    if (!filtrosAbertos && !maisDe) return undefined;
    const esc = e => { if (e.key === "Escape") { setFiltrosAbertos(false); setMaisDe(null); } };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [filtrosAbertos, maisDe]);

  const handleFiles = async (files) => {
    setUploadError("");
    const arquivos = Array.from(files || []);
    const grande = arquivos.find(f => f.size > MAX_BYTES);
    if (grande) {
      setUploadError(`"${grande.name}" tem mais de 20 MB. Comprima o PDF ou divida em partes.`);
      return;
    }
    const enviados = [];
    try {
      for (const [n, f] of arquivos.entries()) {
        setEnviando(`Enviando ${n + 1} de ${arquivos.length}: ${f.name}`);
        enviados.push(await enviarDocumento(f, { ...upload, responsavel: user?.name || "" }));
      }
      setUpload(null);
    } catch (e) {
      setUploadError(juridicoErrorMessage(e));
    } finally {
      if (enviados.length) setDocs(prev => [...enviados, ...prev]);
      setEnviando("");
    }
  };

  const escolherNovaVersao = doc => { setVersaoDe(doc); setErro(""); versaoInput.current?.click(); };
  const enviarNovaVersao = async file => {
    const doc = versaoDe;
    setVersaoDe(null);
    if (!file || !doc) return;
    if (file.size > MAX_BYTES) { setErro(`"${file.name}" tem mais de 20 MB.`); return; }
    setEnviando(`Enviando nova versão de ${doc.nome}…`);
    try {
      const { nova, antiga } = await novaVersao(doc, file);
      setDocs(prev => [nova, ...prev.map(d => (d.id === antiga.id ? antiga : d))].sort(ordemDosDocumentos));
    } catch (e) {
      setErro(juridicoErrorMessage(e));
    }
    setEnviando("");
  };

  const abrirLink = (url, nome) => {
    const a = document.createElement("a");
    a.href = url;
    a.rel = "noopener noreferrer";
    if (url.startsWith("data:")) a.download = nome; else a.target = "_blank";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const marcarLido = async (doc, confirmar = false) => {
    if (!user?.id) return;
    try {
      guardarLeitura(await registrarLeitura(doc.id, user.id, { confirmar }));
    } catch (e) {
      if (confirmar) setErro(juridicoErrorMessage(e)); // a missed "opened" mark is not worth an error
    }
  };

  const baixarDoc = async (doc) => {
    setErro("");
    try {
      const url = await linkDocumento(doc, { baixar: true });
      if (!url) { setErro("Este documento de exemplo não tem arquivo anexado."); return; }
      abrirLink(url, doc.nome);
      marcarLido(doc);
    } catch (e) {
      setErro(juridicoErrorMessage(e));
    }
  };

  const visualizar = async (doc) => {
    setErro("");
    setViewing({ ...doc, url: undefined });
    marcarLido(doc);
    try {
      const url = await linkDocumento(doc);
      setViewing(v => (v && v.id === doc.id ? { ...v, url } : v));
    } catch (e) {
      setViewing(null);
      setErro(juridicoErrorMessage(e));
    }
  };

  // the file the organizer sent, from the plan document with the review
  const abrirPlanoEnviado = async (doc) => {
    try {
      const arq = doc.dados.plano.arquivo;
      const url = await linkDocumento(arq);
      if (!url) throw new Error("O arquivo do plano não foi encontrado.");
      abrirLink(url, arq.nome);
    } catch (e) {
      setViewing(null);
      setErro(juridicoErrorMessage(e));
    }
  };

  const alternarFixado = async (doc) => {
    setErro("");
    try {
      const fixadoEm = await fixarDocumento(doc.id, !doc.fixadoEm);
      setDocs(prev => prev.map(d => (d.id === doc.id ? { ...d, fixadoEm } : d)).sort(ordemDosDocumentos));
    } catch (e) {
      setErro(juridicoErrorMessage(e));
    }
  };

  const removerDoc = async (doc) => {
    if (!confirm(`Apagar "${doc.nome}" de vez? O arquivo é excluído e não dá para recuperar.\n\nSe for só uma versão antiga, use Editar > desmarcar "Documento vigente" para guardar no histórico.`)) return;
    setErro("");
    try {
      await removerDocumento(doc);
      setDocs(prev => prev.filter(d => d.id !== doc.id));
      if (ehDoPlano(doc)) setDocs(await listDocumentos()); // the earlier version of the plan is current again
    } catch (e) {
      setErro(juridicoErrorMessage(e));
    }
  };

  const salvarEdicao = async () => {
    setSalvando(true);
    setEditErro("");
    try {
      const salvo = await atualizarDocumento(editing.id, editing);
      setDocs(prev => prev.map(d => (d.id === salvo.id ? salvo : d)));
      setEditing(null);
    } catch (e) {
      setEditErro(juridicoErrorMessage(e)); // keep the window open so the changes are not lost
    }
    setSalvando(false);
  };

  const viewingLeituras = viewing ? leiturasDe(viewing.id) : [];
  const viewingFaltam = viewing?.obrigatorio ? equipe.filter(m => !viewingLeituras.some(l => l.membroId === m.id && l.confirmadoEm)) : [];

  return (
    <div className="aef-jur">
      <div className="aef-jur__head">
        <div>
          <h1 className="aef-jur__title">Documentos</h1>
          <p className="aef-jur__desc">Documentos oficiais da AEF. Todos os membros leem; quem enviou e o Jurídico editam.</p>
        </div>
        <div className="aef-jur__head-btns">
          <button type="button" onClick={() => setAnual(true)} className="aef-jur__btn aef-jur__btn--outline">
            <Icon name="file" size={16} /> Relatório Anual
          </button>
          <button type="button" onClick={() => { setUploadError(""); setUpload({ categoria: "outros", restrito: false, obrigatorio: false }); }} className="aef-jur__btn aef-jur__btn--primary">
            <span aria-hidden="true"><Icon name="upload" size={16} strokeWidth={2} /></span>
            Novo documento
          </button>
        </div>
      </div>

      {pendentesParaMim.length > 0 && (
        <div className="aef-doc__pending" role="note">
          <strong>Leitura obrigatória:</strong>{" "}
          {pendentesParaMim.length === 1 ? "1 documento espera" : `${pendentesParaMim.length} documentos esperam`} a sua confirmação.
          <span className="aef-doc__pending-list">
            {pendentesParaMim.map(d => (
              <button key={d.id} type="button" className="aef-jur__btn aef-jur__btn--outline" onClick={() => visualizar(d)}>{d.nome}</button>
            ))}
          </span>
        </div>
      )}

      <ul className="aef-jur__figures">
        {[
          ["todas", "Vigentes", vigentes.length, undefined],
          ["vencidos", "Vencidos", vencidos, vencidos ? "red" : undefined],
          ["vencendo", "Vencendo", vencendo, vencendo ? "amber" : undefined],
          ["ler", "Para eu ler", pendentesParaMim.length, pendentesParaMim.length ? "amber" : undefined],
        ].map(([id, label, n, tom]) => (
          <li key={id} className="aef-jur__figure" data-tone={tom}>
            <button type="button" className="aef-jur__figure-btn" aria-pressed={id !== "todas" ? situacao === id : undefined} onClick={() => (id === "todas" ? limparFiltros() : verSituacao(id))} title={id === "todas" ? "Mostrar todos" : `Mostrar só: ${label}`}>
              <span className="aef-jur__figure-label">{label}{id === "vencendo" && <span className="aef-jur__figure-extra"> (30d)</span>}</span>
              <span className="aef-jur__figure-value">{n}</span>
            </button>
          </li>
        ))}
      </ul>

      <div className="aef-jur__busca">
        <div className="aef-jur__search">
          <span className="aef-jur__search-icon" aria-hidden="true"><Icon name="search" size={16} /></span>
          <input className="aef-jur__input" type="search" aria-label="Buscar documento" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar documento…" />
        </div>
        <button type="button" className="aef-jur__btn aef-jur__btn--outline aef-jur__filtros-btn" aria-expanded={filtrosAbertos} onClick={() => setFiltrosAbertos(true)}>
          <Icon name="filter" size={15} /> Filtros{ativos.length > 0 && <span className="aef-jur__filtros-conta">{ativos.length}</span>}
        </button>
      </div>
      {ativos.length > 0 && (
        <div className="aef-jur__ativos" aria-label="Filtros ativos">
          {ativos.map(a => (
            <button key={a.key} type="button" className="aef-jur__ativo" aria-label={`Tirar filtro ${a.label}`} onClick={a.tirar}>{a.label} <span aria-hidden="true">×</span></button>
          ))}
        </div>
      )}
      {anual && (
        <RelatorioAnual docs={docs} onClose={() => setAnual(false)}
          onVerRelatorios={() => { limparFiltros(); setBusca(""); setSoRelatorios(true); setAnual(false); }} />
      )}
      {publicar && (
        <PublicarNoSite key={publicar.id} doc={publicar} publicado={noSite?.[publicar.acaoId]} onMudou={setNoSite} onClose={() => setPublicar(null)} />
      )}
      {filtrosAbertos && (
        <div className="aef-jur__sheet-scrim" onClick={() => setFiltrosAbertos(false)}>
          <div className="aef-jur__sheet" role="dialog" aria-modal="true" aria-labelledby="jur-filtros-t" onClick={e => e.stopPropagation()}>
            <div className="aef-jur__sheet-head">
              <h2 id="jur-filtros-t" className="aef-jur__h2">Filtros</h2>
              <button type="button" className="aef-jur__btn aef-jur__btn--ghost" onClick={() => setFiltrosAbertos(false)}>Fechar</button>
            </div>
            <div className="aef-jur__sheet-body">
              {gruposFiltro.map(g => (
                <fieldset key={g.titulo} className="aef-jur__filtro-grupo">
                  <legend>{g.titulo}</legend>
                  <div className="aef-jur__chips">
                    {g.opcoes.map(([value, label]) => <button key={value} type="button" className="aef-jur__chip" aria-pressed={g.ativo(value)} onClick={() => g.escolher(value)}>{label}</button>)}
                  </div>
                </fieldset>
              ))}
            </div>
            <div className="aef-jur__sheet-foot">
              <button type="button" className="aef-jur__btn aef-jur__btn--outline" disabled={!ativos.length} onClick={limparFiltros}>Limpar</button>
              <button type="button" className="aef-jur__btn aef-jur__btn--primary" onClick={() => setFiltrosAbertos(false)}>Mostrar {filtrados.length}</button>
            </div>
          </div>
        </div>
      )}
      {!carregando && (
        <div className="aef-jur__results" aria-live="polite">
          <span>{filtrando ? `${filtrados.length} de ${vigentes.length + (mostrarHistorico ? antigas : 0)} documentos` : `${filtrados.length} ${filtrados.length === 1 ? "documento" : "documentos"}`}</span>
          {filtrando && <button type="button" className="aef-jur__btn aef-jur__btn--ghost" onClick={() => { limparFiltros(); setBusca(""); }}>Limpar filtros</button>}
        </div>
      )}

      {maisDe && (
        <div className="aef-jur__sheet-scrim" onClick={() => setMaisDe(null)}>
          <div className="aef-jur__sheet" role="dialog" aria-modal="true" aria-labelledby="jur-mais-t" onClick={e => e.stopPropagation()}>
            <div className="aef-jur__sheet-head">
              <h2 id="jur-mais-t" className="aef-jur__h2 aef-jur__sheet-titulo">{maisDe.nome}</h2>
              <button type="button" className="aef-jur__btn aef-jur__btn--ghost" onClick={() => setMaisDe(null)}>Fechar</button>
            </div>
            <div className="aef-jur__sheet-body aef-jur__mais-lista">
              {publicavel(maisDe) && (
                <button type="button" className="aef-jur__mais-item" onClick={() => { const d = maisDe; setMaisDe(null); setPublicar(d); }}><Icon name="link" size={17} /> {estaNoSite(maisDe) ? "Relatório no site" : "Publicar na Transparência do site"}</button>
              )}
              {podeFixar(user) && maisDe.vigente && (
                <button type="button" className="aef-jur__mais-item" onClick={() => { const d = maisDe; setMaisDe(null); alternarFixado(d); }}><Icon name="pin" size={17} /> {maisDe.fixadoEm ? "Desafixar do topo" : "Fixar no topo"}</button>
              )}
              {podeEditar(maisDe, user) && (
                <button type="button" className="aef-jur__mais-item" onClick={() => { const d = maisDe; setMaisDe(null); setEditErro(""); setEditing(d); }}><Icon name="settings" size={17} /> Editar informações</button>
              )}
              {podeEditar(maisDe, user) && maisDe.vigente && (
                <button type="button" className="aef-jur__mais-item" disabled={!!enviando} onClick={() => { const d = maisDe; setMaisDe(null); escolherNovaVersao(d); }}><Icon name="upload" size={17} /> Enviar nova versão</button>
              )}
              {podeApagar(user) && (
                <button type="button" className="aef-jur__mais-item" data-perigo="true" onClick={() => { const d = maisDe; setMaisDe(null); removerDoc(d); }}><Icon name="trash" size={17} /> Apagar documento</button>
              )}
            </div>
          </div>
        </div>
      )}

      {erro && <p className="aef-jur__error" role="alert" style={{ marginBottom: "var(--space-md)" }}>{erro}</p>}
      {enviando && !upload && <p className="aef-jur__desc" role="status" style={{ marginBottom: "var(--space-md)" }}>{enviando}</p>}
      <input ref={versaoInput} type="file" hidden onChange={(e) => { enviarNovaVersao(e.target.files?.[0]); e.target.value = ""; }} />

      <div className="aef-jur__panel aef-jur__register">
        {carregando ? (
          <div className="aef-jur__empty"><p className="aef-jur__desc" role="status">Carregando documentos…</p></div>
        ) : filtrados.length === 0 ? (
          <div className="aef-jur__empty">
            <span className="aef-jur__empty-icon" aria-hidden="true"><Icon name="file" size={24} /></span>
            <h2 className="aef-jur__h2">Nenhum documento encontrado</h2>
            <p className="aef-jur__desc">{docs.length ? "Nenhum documento com esse filtro." : "Envie o primeiro documento para começar"}</p>
          </div>
        ) : (
          <>
            <div className="aef-jur__cols" aria-hidden="true">
              <span>Documento</span><span>Categoria</span><span>Validade</span><span>Enviado</span><span>Responsável</span><span />
            </div>
            <ul className="aef-jur__register">
              {filtrados.map((doc) => {
                const status = statusValidade(doc.validade);
                const historico = !doc.vigente;
                const validade = status && !historico ? <span className="aef-jur__validity" data-tone={tomDoStatus[status.tipo]}>{status.label}</span> : null;
                const lidas = leiturasDe(doc.id);
                const confirmaram = lidas.filter(l => l.confirmadoEm).length;
                const editavel = podeEditar(doc, user);
                return (
                  <li key={doc.id} className="aef-jur__doc" data-historic={historico ? "true" : undefined} data-fixado={doc.fixadoEm && !historico ? "true" : undefined}>
                    <div className="aef-jur__doc-main">
                      <div className="aef-jur__doc-name">
                        <button type="button" className="aef-jur__doc-open" onClick={() => visualizar(doc)}>{doc.nome}</button>
                        {doc.fixadoEm && !historico && <span className="aef-jur__tag aef-jur__tag--fixado" data-tone="red"><Icon name="pin" size={11} /> Fixado</span>}
                        {estaNoSite(doc) && <span className="aef-jur__tag" data-tone="green">No site</span>}
                        {historico && <span className="aef-jur__tag">Versão antiga</span>}
                        {doc.restrito && <span className="aef-jur__tag" data-tone="red">Restrito</span>}
                        {doc.obrigatorio && !historico && <span className="aef-jur__tag" data-tone="amber">Leitura obrigatória</span>}
                      </div>
                      <div className="aef-jur__doc-sub">
                        <span>{doc.tamanho}</span>
                        <span className="aef-jur__sub-meta">{catLabel(doc.categoria)}</span>
                        <span className="aef-jur__sub-meta">{doc.data}</span>
                        {!mobile && <span className="aef-jur__sub-meta">{doc.responsavel}</span>}
                        {validade && <span className="aef-jur__sub-validity">{validade}</span>}
                      </div>
                      {(lidas.length > 0 || (doc.obrigatorio && !historico)) && (
                        <div className="aef-doc__read-row">
                          <Leitores leituras={lidas} nomeDe={nomeDe} fotoDe={fotoDe} />
                          <span className="aef-doc__read-count">
                            {doc.obrigatorio && !historico
                              ? `${confirmaram} de ${equipe.length} confirmaram a leitura`
                              : `${lidas.length} ${lidas.length === 1 ? "leitura" : "leituras"}`}
                          </span>
                        </div>
                      )}
                    </div>
                    <span className="aef-jur__cell">{catLabel(doc.categoria)}</span>
                    <span className="aef-jur__cell">{validade}</span>
                    <span className="aef-jur__cell">{doc.data}</span>
                    <span className="aef-jur__cell">{doc.responsavel}</span>
                    <div className="aef-jur__acoes-cel">
                      <button type="button" className="aef-jur__btn aef-jur__btn--outline" onClick={() => visualizar(doc)}><Icon name="eye" size={15} /> Ver</button>
                      <button type="button" className="aef-jur__btn aef-jur__btn--outline" onClick={() => baixarDoc(doc)}><Icon name="download" size={15} /> Baixar</button>
                      {(editavel || publicavel(doc) || podeApagar(user) || (podeFixar(user) && !historico)) && (
                        <button type="button" className="aef-jur__btn aef-jur__btn--outline aef-jur__mais" aria-label={"Mais opções de " + doc.nome} onClick={() => setMaisDe(doc)}><span aria-hidden="true">•••</span></button>
                      )}
                    </div>
                    <div className="aef-jur__actions">
                      {publicavel(doc) && (
                        <button type="button" className="aef-jur__icon-btn" data-ativo={estaNoSite(doc) ? "true" : undefined} title={estaNoSite(doc) ? "Relatório no site" : "Publicar na Transparência do site"} aria-label={(estaNoSite(doc) ? "Ver no site: " : "Publicar no site: ") + doc.nome} onClick={() => setPublicar(doc)}>
                          <Icon name="link" size={15} />
                        </button>
                      )}
                      {editavel && (
                        <button type="button" className="aef-jur__icon-btn" title="Editar" aria-label={"Editar " + doc.nome} onClick={() => { setEditErro(""); setEditing(doc); }}>
                          <Icon name="settings" size={15} />
                        </button>
                      )}
                      {podeFixar(user) && !historico && (
                        <button type="button" className="aef-jur__icon-btn" data-ativo={doc.fixadoEm ? "true" : undefined} aria-pressed={!!doc.fixadoEm} title={doc.fixadoEm ? "Desafixar do topo" : "Fixar no topo"} aria-label={(doc.fixadoEm ? "Desafixar " : "Fixar ") + doc.nome} onClick={() => alternarFixado(doc)}>
                          <Icon name="pin" size={15} />
                        </button>
                      )}
                      <button type="button" className="aef-jur__icon-btn" title="Visualizar" aria-label={"Visualizar " + doc.nome} onClick={() => visualizar(doc)}>
                        <Icon name="eye" size={15} />
                      </button>
                      <button type="button" className="aef-jur__icon-btn" title="Baixar" aria-label={"Baixar " + doc.nome} onClick={() => baixarDoc(doc)}>
                        <Icon name="download" size={15} />
                      </button>
                      {editavel && !historico && (
                        <button type="button" className="aef-jur__icon-btn" title="Enviar nova versão" aria-label={"Enviar nova versão de " + doc.nome} disabled={!!enviando} onClick={() => escolherNovaVersao(doc)}>
                          <Icon name="upload" size={15} />
                        </button>
                      )}
                      {podeApagar(user) && (
                        <button type="button" className="aef-jur__icon-btn aef-jur__icon-btn--danger" title="Apagar" aria-label={"Apagar " + doc.nome} onClick={() => removerDoc(doc)}>
                          <Icon name="trash" size={15} />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>

      {/* Enviar */}
      {upload && (
        <div className="aef-jur__scrim" onClick={() => { if (!enviando) setUpload(null); }}>
          <div className="aef-jur__dialog" role="dialog" aria-modal="true" aria-labelledby="jur-upload-title" onClick={(e) => e.stopPropagation()}>
            <h2 id="jur-upload-title" className="aef-jur__dialog-title">Enviar documento</h2>
            <p className="aef-jur__dialog-sub">Escolha a categoria e depois os arquivos</p>
            <div className="aef-jur__fields">
              <div className="aef-jur__field">
                <label className="aef-jur__label" htmlFor="jur-up-cat">Categoria</label>
                <select id="jur-up-cat" className="aef-jur__select" value={upload.categoria} onChange={(e) => setUpload(u => ({ ...u, categoria: e.target.value }))}>
                  {JURIDICO_CATEGORIAS.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
              </div>
              <label className="aef-jur__toggle">
                <input type="checkbox" checked={upload.obrigatorio} onChange={(e) => setUpload(u => ({ ...u, obrigatorio: e.target.checked }))} />
                <span><span className="aef-jur__toggle-title">Leitura obrigatória</span><br /><span className="aef-jur__toggle-note">Cada membro confirma "Li e estou ciente". Ex.: Regimento, Manual do Voluntário.</span></span>
              </label>
              {veRestritos(user) && (
                <label className="aef-jur__toggle">
                  <input type="checkbox" checked={upload.restrito} onChange={(e) => setUpload(u => ({ ...u, restrito: e.target.checked }))} />
                  <span><span className="aef-jur__toggle-title">Restrito</span><br /><span className="aef-jur__toggle-note">Só Diretoria, Jurídico e Super Admin conseguem ver.</span></span>
                </label>
              )}
            </div>
            <label className="aef-jur__drop">
              <span className="aef-jur__drop-icon" aria-hidden="true"><Icon name="upload" size={28} /></span>
              <span className="aef-jur__drop-title">Clique para escolher arquivos</span>
              <span className="aef-jur__drop-note">PDF, DOC, JPG, PNG (até 20 MB). Os arquivos ficam numa pasta privada.</span>
              <input type="file" multiple disabled={!!enviando} onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }} />
            </label>
            {enviando && <p className="aef-jur__desc" role="status">{enviando}</p>}
            {uploadError && <p className="aef-jur__error" role="alert">{uploadError}</p>}
            <button type="button" className="aef-jur__btn aef-jur__btn--outline aef-jur__btn--block" disabled={!!enviando} onClick={() => setUpload(null)}>Cancelar</button>
          </div>
        </div>
      )}

      {/* Editar */}
      {editing && (
        <div className="aef-jur__scrim" onClick={() => setEditing(null)}>
          <div className="aef-jur__dialog" role="dialog" aria-modal="true" aria-labelledby="jur-edit-title" onClick={(e) => e.stopPropagation()}>
            <h2 id="jur-edit-title" className="aef-jur__dialog-title">Editar documento</h2>
            <p className="aef-jur__dialog-sub">{editing.nome}</p>
            <p className="aef-doc__audit">
              Enviado por {editing.enviadoPor ? nomeDe(editing.enviadoPor) : "—"} em {editing.data}
              {editing.atualizadoEm && <> · última edição por {editing.atualizadoPor ? nomeDe(editing.atualizadoPor) : "—"} em {quando(editing.atualizadoEm)}</>}
            </p>

            <div className="aef-jur__fields">
              <div className="aef-jur__field">
                <label className="aef-jur__label" htmlFor="jur-categoria">Categoria</label>
                <select id="jur-categoria" className="aef-jur__select" value={editing.categoria} onChange={(e) => setEditing({ ...editing, categoria: e.target.value })}>
                  {JURIDICO_CATEGORIAS.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
              </div>

              <div className="aef-jur__field">
                <label className="aef-jur__label" htmlFor="jur-validade">Validade (opcional)</label>
                <input id="jur-validade" className="aef-jur__input" type="date" value={editing.validade || ""} onChange={(e) => setEditing({ ...editing, validade: e.target.value || null })} />
                {editing.validade && (() => {
                  const s = statusValidade(editing.validade);
                  return s ? <p className="aef-jur__field-note" data-tone={tomDoStatus[s.tipo]}>{s.label} ({formatDataBR(editing.validade)})</p> : null;
                })()}
              </div>

              <div className="aef-jur__field">
                <label className="aef-jur__label" htmlFor="jur-responsavel">Responsável</label>
                <input id="jur-responsavel" className="aef-jur__input" type="text" value={editing.responsavel || ""} onChange={(e) => setEditing({ ...editing, responsavel: e.target.value })} />
              </div>

              <label className="aef-jur__toggle">
                <input type="checkbox" checked={editing.vigente !== false} onChange={(e) => setEditing({ ...editing, vigente: e.target.checked })} />
                <span><span className="aef-jur__toggle-title">Documento vigente</span><br /><span className="aef-jur__toggle-note">Desmarque se for uma versão antiga (Estatuto v1, ata revogada, etc.)</span></span>
              </label>
              <label className="aef-jur__toggle">
                <input type="checkbox" checked={!!editing.obrigatorio} onChange={(e) => setEditing({ ...editing, obrigatorio: e.target.checked })} />
                <span><span className="aef-jur__toggle-title">Leitura obrigatória</span><br /><span className="aef-jur__toggle-note">Cada membro confirma "Li e estou ciente".</span></span>
              </label>
              {veRestritos(user) && (
                <label className="aef-jur__toggle">
                  <input type="checkbox" checked={!!editing.restrito} onChange={(e) => setEditing({ ...editing, restrito: e.target.checked })} />
                  <span><span className="aef-jur__toggle-title">Restrito</span><br /><span className="aef-jur__toggle-note">Só Diretoria, Jurídico e Super Admin conseguem ver.</span></span>
                </label>
              )}
            </div>

            {editErro && <p className="aef-jur__error" role="alert">{editErro}</p>}
            <div className="aef-jur__dialog-actions">
              <button type="button" className="aef-jur__btn aef-jur__btn--outline" onClick={() => setEditing(null)}>Cancelar</button>
              <button type="button" className="aef-jur__btn aef-jur__btn--primary" disabled={salvando} onClick={salvarEdicao}>{salvando ? "Salvando…" : "Salvar"}</button>
            </div>
          </div>
        </div>
      )}

      {/* Visualizar */}
      {viewing && (
        <div className="aef-jur__scrim aef-jur__scrim--viewer" onClick={() => setViewing(null)}>
          <div className="aef-jur__viewer" role="dialog" aria-modal="true" aria-labelledby="jur-view-title" onClick={(e) => e.stopPropagation()}>
            <div className="aef-jur__viewer-bar">
              <div className="aef-jur__viewer-title">
                <h2 id="jur-view-title" className="aef-jur__viewer-name">{viewing.nome}</h2>
                <div className="aef-jur__doc-sub"><span>{catLabel(viewing.categoria)}</span><span>{viewing.tamanho}</span><span>{viewing.data}</span></div>
              </div>
              {viewing.obrigatorio && viewing.vigente && (
                minhaLeitura(viewing.id)?.confirmadoEm
                  ? <span className="aef-jur__tag" data-tone="green">Você confirmou a leitura</span>
                  : <button type="button" className="aef-jur__btn aef-jur__btn--primary" onClick={() => marcarLido(viewing, true)}>Li e estou ciente</button>
              )}
              {viewing.origem === "plano_acao" && viewing.dados?.plano?.arquivo && (
                <button type="button" title="Abrir o arquivo enviado por quem organizou" className="aef-jur__btn aef-jur__btn--outline" onClick={() => abrirPlanoEnviado(viewing)}>
                  <span aria-hidden="true"><Icon name="file" size={14} strokeWidth={2} /></span>
                  Plano enviado
                </button>
              )}
              {publicavel(viewing) && (
                <button type="button" className="aef-jur__btn aef-jur__btn--outline" onClick={() => { const d = viewing; setViewing(null); setPublicar(d); }}>
                  <span aria-hidden="true"><Icon name="link" size={14} strokeWidth={2} /></span>
                  {estaNoSite(viewing) ? "No site" : "Publicar no site"}
                </button>
              )}
              <button type="button" title="Baixar" className="aef-jur__btn aef-jur__btn--outline" onClick={() => baixarDoc(viewing)}>
                <span aria-hidden="true"><Icon name="download" size={14} strokeWidth={2} /></span>
                {!mobile && "Baixar"}
              </button>
              <button type="button" title="Fechar" className="aef-jur__btn aef-jur__btn--outline" onClick={() => setViewing(null)}>Fechar</button>
            </div>
            <div className="aef-jur__viewer-body">
              {viewing.url === undefined ? (
                <div className="aef-jur__viewer-empty"><p role="status">Abrindo…</p></div>
              ) : !viewing.url ? (
                <div className="aef-jur__viewer-empty">
                  <span className="aef-jur__empty-icon" aria-hidden="true"><Icon name="file" size={24} /></span>
                  <h3 className="aef-jur__h2">Sem visualização disponível</h3>
                  <p>Este é um documento de exemplo sem arquivo anexado.</p>
                </div>
              ) : viewing.tipo?.startsWith("image/") ? (
                <img src={viewing.url} alt={viewing.nome} />
              ) : viewing.tipo === "application/pdf" || viewing.tipo?.startsWith("text/") || viewing.tipo?.includes("json") ? (
                <iframe src={viewing.url} title={viewing.nome} />
              ) : (
                <div className="aef-jur__viewer-empty">
                  <span className="aef-jur__empty-icon" aria-hidden="true"><Icon name="file" size={24} /></span>
                  <h3 className="aef-jur__h2">Pré-visualização não suportada</h3>
                  <p>Tipo: {viewing.tipo || "desconhecido"}. Use o botão Baixar para abrir no seu computador.</p>
                </div>
              )}
            </div>
            <div className="aef-doc__who">
              <div>
                <span className="aef-doc__who-label">Quem leu ({viewingLeituras.length})</span>
                {viewingLeituras.length ? <Leitores leituras={viewingLeituras} nomeDe={nomeDe} fotoDe={fotoDe} max={12} /> : <span className="aef-doc__read-count">Ninguém ainda.</span>}
              </div>
              {viewing.obrigatorio && viewing.vigente && (
                <div>
                  <span className="aef-doc__who-label">Falta confirmar ({viewingFaltam.length})</span>
                  <span className="aef-doc__read-count">{viewingFaltam.length ? viewingFaltam.map(m => m.nome).join(", ") : "Todos confirmaram. 🎉"}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Juridico;
