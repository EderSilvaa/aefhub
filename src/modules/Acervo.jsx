import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { MiniaturaAcervo } from "@/components/MiniaturaAcervo";
import {
  MENSAGEM_RETORNO, abrirAcervo, acervoDemo, arrumarPasta, atualizarAcervo, baixarOriginal, buscarNoAcervo, conectarDrive,
  definirPastaPrincipal, desconectarDrive, esquecerAcervo, importarPasta, listarArquivos, retornoDoGoogle, statusAcervo, urlDaImagem,
} from "@/data/acervo";
import { MATERIAL, TIPOS_ACERVO, porDia, semAcento, semNumero } from "@/lib/acervoPastas";

const dataCurta = valor => {
  if (!valor) return "";
  const data = new Date(String(valor).replace(/^(\d{4}):(\d{2}):(\d{2}) /, "$1-$2-$3T"));
  return Number.isNaN(data.getTime()) ? "" : data.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
};

// "20 de dez. de 2026", "dez. de 2026" ou só "2026", conforme o que se sabe
const dataDoAlbum = p => {
  if (!p.data) return p.ano ? String(p.ano) : "";
  const [ano, mes, dia] = p.data.split("-").map(Number);
  return new Date(ano, mes - 1, dia || 1).toLocaleDateString("pt-BR", dia ? { day: "numeric", month: "short", year: "numeric" } : { month: "short", year: "numeric" });
};
const tituloDoDia = dia => {
  if (!dia) return "Sem data na foto";
  const [ano, mes, d] = dia.split("-").map(Number);
  const texto = new Date(ano, mes - 1, d || 1).toLocaleDateString("pt-BR", d ? { weekday: "long", day: "numeric", month: "long", year: "numeric" } : { month: "long", year: "numeric" });
  return texto[0].toUpperCase() + texto.slice(1);
};

const Miniatura = props => <MiniaturaAcervo {...props} className="aef-acv__img" />;
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const quantos = p => [p.fotos ? plural(p.fotos, "foto", "fotos") : "", p.videos ? plural(p.videos, "vídeo", "vídeos") : ""].filter(Boolean).join(", ");

function CartaoPasta({ pasta, onAbrir, comLugar }) {
  return (
    <button type="button" id={`acv-p-${pasta.id}`} className="aef-acv__album" data-material={pasta.tipo === MATERIAL || undefined} data-oculta={pasta.oculta || undefined} onClick={() => onAbrir(pasta)}>
      <Miniatura id={pasta.capaId} alt="" />
      <span className="aef-acv__album-txt">
        <span className="aef-acv__album-titulo">{pasta.nome}</span>
        <span className="aef-acv__album-data">{[dataDoAlbum(pasta), quantos(pasta)].filter(Boolean).join(" · ")}</span>
        {comLugar && pasta.dentroDe && <span className="aef-acv__album-data">em {pasta.dentroDe}</span>}
        {pasta.oculta && <span className="aef-acv__album-data">Escondida</span>}
      </span>
    </button>
  );
}

const GradePastas = ({ lista, onAbrir, comLugar }) => (
  <ul className="aef-acv__albuns">{lista.map(p => <li key={p.id}><CartaoPasta pasta={p} onAbrir={onAbrir} comLugar={comLugar} /></li>)}</ul>
);

// Arrumar uma pasta: vale só no Hub, o Drive continua igual.
function Arrumar({ pasta, onSalvar, onFechar }) {
  const [nome, setNome] = useState(pasta.nome);
  const [data, setData] = useState(pasta.data?.length === 10 && pasta.dataCerta ? pasta.data : "");
  const [tipo, setTipo] = useState(pasta.tipo);
  const [oculta, setOculta] = useState(pasta.ocultaPropria);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const dataInicial = useRef(data);
  const salvar = async e => {
    e.preventDefault();
    const mudancas = {};
    if (nome.trim() !== pasta.nome) mudancas.nome = nome.trim();
    if (data !== dataInicial.current) mudancas.data = data;
    if (tipo !== pasta.tipo) mudancas.tipo = tipo;
    if (oculta !== pasta.ocultaPropria) mudancas.oculta = oculta;
    if (!Object.keys(mudancas).length) { onFechar(); return; }
    setSalvando(true); setErro("");
    try { await onSalvar(mudancas); } catch (e2) { setErro(e2.message); setSalvando(false); }
  };
  return (
    <form className="aef-mkt__panel aef-mkt__panel--pad aef-acv__importar" onSubmit={salvar}>
      <div>
        <h3 className="aef-mkt__h3">Arrumar este álbum</h3>
        <p className="aef-mkt__hint">Muda só aqui no Hub, para todo mundo. No Drive a pasta continua igual. Para trocar a capa, abra uma foto e toque em "Usar como capa".</p>
      </div>
      <div className="aef-mkt__field">
        <label htmlFor="acv-ed-nome" className="aef-mkt__label">Nome</label>
        <input id="acv-ed-nome" className="aef-mkt__input" value={nome} maxLength={120} onChange={e => setNome(e.target.value)} />
        {pasta.nomeDrive !== nome.trim() && <p className="aef-mkt__hint">No Drive: {pasta.nomeDrive}. Deixe vazio para voltar a esse nome.</p>}
      </div>
      <div className="aef-acv__filtros">
        <div className="aef-mkt__field">
          <label htmlFor="acv-ed-data" className="aef-mkt__label">Dia da ação</label>
          <input id="acv-ed-data" type="date" min="2014-01-01" className="aef-mkt__input" value={data} onChange={e => setData(e.target.value)} />
        </div>
        <div className="aef-mkt__field">
          <label htmlFor="acv-ed-tipo" className="aef-mkt__label">Tipo</label>
          <select id="acv-ed-tipo" className="aef-mkt__select" value={tipo} onChange={e => setTipo(e.target.value)}>{[...TIPOS_ACERVO, MATERIAL].map(t => <option key={t}>{t}</option>)}</select>
        </div>
      </div>
      <label className="aef-acv__marcar"><input type="checkbox" checked={oculta} onChange={e => setOculta(e.target.checked)} /> <span>Esconder do Acervo<small>Serve para arrumar a lista. Quem cuida do Marketing ainda vê.</small></span></label>
      {erro && <p className="aef-mkt__error" role="alert">{erro}</p>}
      <div className="aef-acv__linha">
        <button type="button" className="aef-mkt__btn aef-mkt__btn--outline" onClick={onFechar} disabled={salvando}>Cancelar</button>
        <button type="submit" className="aef-mkt__btn aef-mkt__btn--primary" disabled={salvando}>{salvando ? "Salvando…" : "Salvar"}</button>
      </div>
    </form>
  );
}

// Foto em tela cheia, com anterior/próxima, baixar, abrir no Drive e proteger.
function Visor({ lista, indice, onIndice, onFechar, onProteger, onCapa, albumNome }) {
  const arquivo = lista[indice];
  const [url, setUrl] = useState("");
  const [baixando, setBaixando] = useState("");
  const [erro, setErro] = useState("");
  const [previa, setPrevia] = useState("");
  const [capa, setCapa] = useState("");
  const toque = useRef(null);
  const fecharRef = useRef(null);

  useEffect(() => {
    if (!arquivo) return undefined;
    let vivo = true;
    setUrl("");
    setErro("");
    setCapa("");
    setPrevia("");
    urlDaImagem(arquivo.id, 400).then(u => { if (vivo) setPrevia(u); }).catch(() => {}); // já está no aparelho: aparece na hora
    urlDaImagem(arquivo.id, 1600).then(u => { if (vivo) setUrl(u); }).catch(e => { if (vivo) setErro(e.message); });
    // já deixa a próxima pronta
    if (lista[indice + 1]) urlDaImagem(lista[indice + 1].id, 1600).catch(() => {});
    return () => { vivo = false; };
  }, [arquivo?.id]);

  useEffect(() => {
    fecharRef.current?.focus();
    const tecla = e => {
      if (e.key === "Escape") onFechar();
      if (e.key === "ArrowRight" && indice < lista.length - 1) onIndice(indice + 1);
      if (e.key === "ArrowLeft" && indice > 0) onIndice(indice - 1);
    };
    window.addEventListener("keydown", tecla);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", tecla); document.body.style.overflow = overflow; };
  }, [indice, lista.length]);

  if (!arquivo) return null;
  const baixar = async () => {
    setBaixando("Baixando…");
    setErro("");
    try { await baixarOriginal(arquivo, pct => setBaixando(`Baixando ${pct}%`)); } catch (e) { setErro(e.message); }
    setBaixando("");
  };

  return (
    <div className="aef-acv__visor" role="dialog" aria-modal="true" aria-label={arquivo.nome}
      onTouchStart={e => { toque.current = e.touches[0].clientX; }}
      onTouchEnd={e => {
        if (toque.current == null) return;
        const dx = e.changedTouches[0].clientX - toque.current;
        toque.current = null;
        if (dx < -50 && indice < lista.length - 1) onIndice(indice + 1);
        if (dx > 50 && indice > 0) onIndice(indice - 1);
      }}>
      <div className="aef-acv__visor-top">
        <div className="aef-acv__visor-info">
          <span className="aef-acv__visor-nome">{arquivo.nome}</span>
          <span className="aef-acv__visor-meta">{indice + 1} de {lista.length}{(arquivo.album || albumNome) ? ` · ${arquivo.album || albumNome}` : ""}</span>
        </div>
        <button ref={fecharRef} type="button" className="aef-acv__visor-btn" onClick={onFechar} aria-label="Fechar"><Icon name="x" size={20} /></button>
      </div>

      <div className="aef-acv__visor-palco">
        {indice > 0 && <button type="button" className="aef-acv__visor-nav" data-lado="esq" onClick={() => onIndice(indice - 1)} aria-label="Foto anterior"><span className="aef-mkt__flip"><Icon name="chevronRight" size={22} /></span></button>}
        {url || previa ? <img src={url || previa} alt={arquivo.nome} data-previa={!url || undefined} /> : erro ? <p className="aef-acv__visor-erro">{erro}</p> : <span className="aef-mkt__spinner" aria-label="Carregando" />}
        {indice < lista.length - 1 && <button type="button" className="aef-acv__visor-nav" data-lado="dir" onClick={() => onIndice(indice + 1)} aria-label="Próxima foto"><Icon name="chevronRight" size={22} /></button>}
      </div>

      {erro && (url || previa) && <p className="aef-acv__visor-aviso" role="alert">{erro}</p>}
      {arquivo.tipo === "video" && <p className="aef-acv__visor-aviso">Vídeo: abra no Drive para assistir.</p>}
      <div className="aef-acv__visor-acoes">
        <button type="button" className="aef-acv__visor-acao" onClick={baixar} disabled={!!baixando}><Icon name="download" size={16} /> {baixando || "Baixar original"}</button>
        {arquivo.link && <a className="aef-acv__visor-acao" href={arquivo.link} target="_blank" rel="noopener noreferrer"><Icon name="link" size={16} /> Abrir no Drive</a>}
        {arquivo.tipo === "foto" && onCapa && (
          <button type="button" className="aef-acv__visor-acao" disabled={!!capa} onClick={async () => {
            setCapa("Salvando…"); setErro("");
            try { await onCapa(arquivo); setCapa("Capa trocada"); } catch (e) { setCapa(""); setErro(e.message); }
          }}><Icon name="star" size={16} /> {capa || "Usar como capa"}</button>
        )}
        {arquivo.tipo === "foto" && onProteger && (
          <button type="button" className="aef-acv__visor-acao" data-destaque="true" disabled={!url} onClick={() => onProteger(arquivo, url)}><Icon name="shield" size={16} /> Proteger</button>
        )}
      </div>
    </div>
  );
}

function Importar({ albuns, conta, onFeito, onCancelar }) {
  const [link, setLink] = useState("");
  const [destino, setDestino] = useState("novo");
  const [nome, setNome] = useState("");
  const [rodando, setRodando] = useState(false);
  const [progresso, setProgresso] = useState(null);
  const [erro, setErro] = useState("");
  const parar = useRef(false);

  useEffect(() => () => { parar.current = true; }, []);

  const comecar = async e => {
    e.preventDefault();
    setErro("");
    if (!link.trim()) { setErro("Cole o link da pasta."); return; }
    if (destino === "novo" && !nome.trim()) { setErro("Dê um nome ao álbum novo."); return; }
    setRodando(true);
    parar.current = false;
    let albumId = destino === "novo" ? undefined : destino;
    let ultimo = null;
    try {
      // cada chamada copia uma parte; repete até não faltar nada
      for (let volta = 0; volta < 200 && !parar.current; volta += 1) {
        const r = await importarPasta({ link, nomeAlbum: nome, albumId });
        albumId = r.album.id;
        setProgresso(r);
        if (r.faltam <= 0) break;
        if (ultimo && r.jaNoAcervo <= ultimo.jaNoAcervo) throw new Error(`Algumas fotos não puderam ser copiadas: ${r.falhas.slice(0, 3).join(", ")}.`);
        ultimo = r;
      }
      if (!parar.current) onFeito(albumId);
    } catch (e2) {
      setErro(e2.message);
    }
    setRodando(false);
  };

  const pct = progresso?.total ? Math.round((progresso.jaNoAcervo / progresso.total) * 100) : 0;

  return (
    <form className="aef-mkt__panel aef-mkt__panel--pad aef-acv__importar" onSubmit={comecar}>
      <div>
        <h3 className="aef-mkt__h3">Importar uma pasta do Drive</h3>
        <p className="aef-mkt__hint">
          As fotos são copiadas de Drive para Drive, sem passar pelo seu celular. Antes, compartilhe a sua pasta com <strong>{conta || "o e-mail do Drive da AEF"}</strong> (Compartilhar &gt; adicionar e-mail, como leitor).
        </p>
      </div>
      <div className="aef-mkt__field">
        <label htmlFor="acv-link" className="aef-mkt__label">Link da pasta</label>
        <input id="acv-link" className="aef-mkt__input" value={link} onChange={e => setLink(e.target.value)} placeholder="https://drive.google.com/drive/folders/…" disabled={rodando} inputMode="url" />
      </div>
      <div className="aef-mkt__field">
        <label htmlFor="acv-destino" className="aef-mkt__label">Para qual álbum</label>
        <select id="acv-destino" className="aef-mkt__select" value={destino} onChange={e => setDestino(e.target.value)} disabled={rodando}>
          <option value="novo">Criar álbum novo</option>
          {albuns.map(a => <option key={a.id} value={a.id}>{a.nome}</option>)}
        </select>
      </div>
      {destino === "novo" && (
        <div className="aef-mkt__field">
          <label htmlFor="acv-nome" className="aef-mkt__label">Nome do álbum</label>
          <input id="acv-nome" className="aef-mkt__input" value={nome} onChange={e => setNome(e.target.value)} placeholder="Ex.: Café de Rua, dezembro 2026" disabled={rodando} />
        </div>
      )}
      {progresso && (
        <div className="aef-acv__progresso" role="status">
          <div className="aef-acv__barra"><span style={{ width: `${pct}%` }} /></div>
          <span>{progresso.faltam > 0 ? `${progresso.jaNoAcervo} de ${progresso.total} fotos copiadas…` : `Pronto: ${progresso.total} ${progresso.total === 1 ? "foto" : "fotos"} no álbum ${progresso.album.nome}.`}</span>
        </div>
      )}
      {erro && <p className="aef-mkt__error" role="alert">{erro}</p>}
      <div className="aef-acv__linha">
        <button type="button" className="aef-mkt__btn aef-mkt__btn--outline" onClick={() => { parar.current = true; onCancelar(); }}>{rodando ? "Parar" : "Cancelar"}</button>
        <button type="submit" className="aef-mkt__btn aef-mkt__btn--primary" disabled={rodando}>{rodando ? "Copiando…" : "Importar"}</button>
      </div>
      <p className="aef-mkt__hint">Se importar a mesma pasta de novo, só as fotos novas são copiadas.</p>
    </form>
  );
}

export function Acervo({ onProteger }) {
  const [status, setStatus] = useState(null);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [acervo, setAcervo] = useState(null);
  const [albumId, setAlbumId] = useState(null);
  const [trilha, setTrilha] = useState([]); // por onde a pessoa veio, para o Voltar
  const [arquivos, setArquivos] = useState([]);
  const [proxima, setProxima] = useState(null);
  const [visao, setVisao] = useState("acoes");
  const [filtroTipo, setFiltroTipo] = useState("");
  const [filtroAno, setFiltroAno] = useState("");
  const [anosAbertos, setAnosAbertos] = useState({});
  const [verOcultas, setVerOcultas] = useState(false);
  const [arrumando, setArrumando] = useState(false);
  const pedido = useRef(0);
  const [carregando, setCarregando] = useState(false);
  const [busca, setBusca] = useState("");
  const [resultados, setResultados] = useState(null);
  const [visor, setVisor] = useState(null);
  const [importando, setImportando] = useState(false);
  const [configurando, setConfigurando] = useState(false);
  const [linkRaiz, setLinkRaiz] = useState("");
  const topoAlbumRef = useRef(null);
  const [salvandoRaiz, setSalvandoRaiz] = useState(false);

  const carregarStatus = useCallback(async () => {
    setErro("");
    try { setStatus(await statusAcervo()); } catch (e) { setErro(e.message); setStatus(null); }
  }, []);

  useEffect(() => {
    const retorno = retornoDoGoogle();
    if (retorno) setAviso(MENSAGEM_RETORNO[retorno] || "");
    carregarStatus();
  }, [carregarStatus]);

  const pronto = status?.conectado && status?.raiz;

  useEffect(() => {
    if (!pronto) return undefined;
    let vivo = true;
    abrirAcervo(novo => { if (vivo) setAcervo(novo); }).then(a => { if (vivo) setAcervo(a); }).catch(e => { if (vivo) setErro(e.message); });
    return () => { vivo = false; };
  }, [pronto, status?.raiz?.id]);

  const album = albumId ? acervo?.pasta(albumId) : null;
  const caminho = album ? acervo.caminho(albumId) : [];
  const albuns = (acervo?.albuns || []).filter(a => !a.oculta);

  const abrirAlbum = async (alvo, voltando = false) => {
    if (!voltando && albumId) setTrilha(t => [...t, albumId]);
    setAlbumId(alvo.id);
    setArquivos([]);
    setProxima(null);
    setResultados(null);
    setBusca("");
    setVisor(null);
    setArrumando(false);
    setErro("");
    setCarregando(true);
    pedido.current += 1;
    const meu = pedido.current;
    setTimeout(() => topoAlbumRef.current?.scrollIntoView({ block: "start" }), 50);
    try {
      const r = await listarArquivos(alvo.id);
      if (meu !== pedido.current) return; // a pessoa já abriu outra pasta
      setArquivos(r.arquivos);
      setProxima(r.proxima);
    } catch (e) { if (meu === pedido.current) setErro(e.message); }
    if (meu === pedido.current) setCarregando(false);
  };

  const carregarMais = async () => {
    setCarregando(true);
    const meu = pedido.current;
    try {
      const r = await listarArquivos(albumId, proxima);
      if (meu !== pedido.current) return;
      setArquivos(prev => [...prev, ...r.arquivos]);
      setProxima(r.proxima);
    } catch (e) { if (meu === pedido.current) setErro(e.message); }
    if (meu === pedido.current) setCarregando(false);
  };

  const arrumar = async (id, mudancas) => { const novo = await arrumarPasta(id, mudancas); setAcervo(novo); };

  // busca: com o álbum aberto filtra as fotos dele; fora dele, procura em todo o acervo
  useEffect(() => {
    if (albumId || busca.trim().length < 2) { setResultados(null); return undefined; }
    let vivo = true;
    const espera = setTimeout(async () => {
      try { const r = await buscarNoAcervo(busca); if (vivo) setResultados(r.arquivos); } catch (e) { if (vivo) setErro(e.message); }
    }, 400);
    return () => { vivo = false; clearTimeout(espera); };
  }, [busca, albumId]);

  const termo = semAcento(busca.trim());
  const visiveis = lista => lista.filter(p => (verOcultas || !p.oculta) && (!termo || semAcento(`${p.nome} ${p.nomeDrive} ${p.dentroDe || ""}`).includes(termo)));
  const filtrados = visiveis(acervo?.albuns || []).filter(a => (!filtroTipo || a.tipo === filtroTipo) && (!filtroAno || String(a.ano) === filtroAno));
  const materiais = visiveis(acervo?.materiais || []);
  const logos = acervo?.logos && visiveis([acervo.logos])[0];
  const filtrando = !!(termo || filtroTipo || filtroAno);
  const recentes = !filtrando && filtrados.length > 6 ? filtrados.slice(0, 4) : [];
  const anos = [...filtrados.slice(recentes.length).reduce((m, a) => m.set(a.ano, [...(m.get(a.ano) || []), a]), new Map())];
  const tiposQueExistem = TIPOS_ACERVO.filter(t => albuns.some(a => a.tipo === t));
  const anosQueExistem = [...new Set(albuns.map(a => a.ano).filter(Boolean))];
  const ocultas = [...(acervo?.albuns || []), ...(acervo?.materiais || [])].filter(a => a.oculta).length;

  const fotosDoAlbum = album && termo ? arquivos.filter(f => semAcento(`${f.nome} ${album.junta ? f.album : ""}`).includes(termo)) : arquivos;
  const dias = album?.junta ? (fotosDoAlbum.length ? [{ dia: "", itens: fotosDoAlbum }] : []) : porDia(fotosDoAlbum);
  const emOrdem = dias.flatMap(d => d.itens);
  const subpastasVisiveis = album ? visiveis(album.subpastas) : [];
  const pastaVazia = !fotosDoAlbum.length && !subpastasVisiveis.length;
  const listaDoVisor = album ? emOrdem : resultados || [];
  const voltarAlbuns = () => {
    const vindoDe = trilha[0] || albumId;
    pedido.current += 1;
    setAlbumId(null); setTrilha([]); setBusca(""); setArrumando(false); setCarregando(false);
    setTimeout(() => document.getElementById(`acv-p-${vindoDe}`)?.scrollIntoView({ block: "center" }), 50);
  };
  const voltar = () => {
    if (!trilha.length) { voltarAlbuns(); return; }
    const anterior = trilha[trilha.length - 1];
    setTrilha(trilha.slice(0, -1));
    abrirAlbum({ id: anterior }, true);
  };

  const proteger = (arquivo, url) => {
    setVisor(null);
    onProteger?.({
      id: arquivo.id,
      nome: arquivo.nome,
      tipo: "foto",
      acao: arquivo.album || album?.nome || "Acervo",
      data: dataCurta(arquivo.criadoEm),
      url,
      tags: [],
      driveAlbumId: arquivo.albumId || album?.id || null,
      driveAlbumNome: arquivo.album || album?.nome || null,
    });
  };

  const salvarRaiz = async e => {
    e.preventDefault();
    setSalvandoRaiz(true);
    setErro("");
    try {
      const r = await definirPastaPrincipal(linkRaiz);
      await esquecerAcervo();
      setStatus(prev => ({ ...prev, raiz: r.raiz }));
      setLinkRaiz("");
      setConfigurando(false);
      setAlbumId(null); setTrilha([]); setAcervo(null);
      setAviso(`Pasta principal: ${r.raiz.nome}. Cada subpasta dela vira um álbum.`);
    } catch (e2) { setErro(e2.message); }
    setSalvandoRaiz(false);
  };

  const conectar = async () => {
    setErro("");
    try { await conectarDrive(); } catch (e) { setErro(e.message); }
  };

  const desconectar = async () => {
    if (!window.confirm("Desconectar o Drive? O acervo some do Hub até alguém conectar de novo. As fotos continuam no Drive.")) return;
    try { await desconectarDrive(); setConfigurando(false); setAlbumId(null); setTrilha([]); setAcervo(null); await esquecerAcervo(); await carregarStatus(); } catch (e) { setErro(e.message); }
  };

  const avisoBox = aviso && (
    <div role="status" className="aef-mkt__notice"><span className="aef-mkt__notice-text"><span aria-hidden="true"><Icon name="check" size={14} /></span>{aviso}</span><button type="button" className="aef-mkt__btn" onClick={() => setAviso("")} aria-label="Fechar aviso">Fechar</button></div>
  );
  const erroBox = erro && <p className="aef-mkt__error" role="alert">{erro}</p>;

  const formRaiz = (
    <form className="aef-acv__raiz" onSubmit={salvarRaiz}>
      <div className="aef-mkt__field">
        <label htmlFor="acv-raiz" className="aef-mkt__label">Link da pasta principal do acervo</label>
        <input id="acv-raiz" className="aef-mkt__input" value={linkRaiz} onChange={e => setLinkRaiz(e.target.value)} placeholder="https://drive.google.com/drive/folders/…" inputMode="url" required />
      </div>
      <button type="submit" className="aef-mkt__btn aef-mkt__btn--primary" disabled={salvandoRaiz}>{salvandoRaiz ? "Conferindo…" : "Usar esta pasta"}</button>
    </form>
  );

  // ── Antes de estar pronto: conexão e pasta principal ─────────────────────
  if (!status) {
    return (
      <div className="aef-acv">
        {erroBox}
        {!erro && <div className="aef-acv__vazio"><span className="aef-mkt__spinner" aria-hidden="true" /><p>Abrindo o acervo…</p></div>}
        {erro && <button type="button" className="aef-mkt__btn aef-mkt__btn--outline" onClick={carregarStatus}>Tentar de novo</button>}
      </div>
    );
  }

  if (!status.conectado || !status.raiz) {
    return (
      <div className="aef-acv">
        {avisoBox}
        {erroBox}
        <section className="aef-mkt__panel aef-mkt__panel--pad aef-acv__passo">
          <span className="aef-acv__passo-icone" aria-hidden="true"><Icon name="camera" size={20} /></span>
          {!status.conectado ? (
            status.podeConfigurar ? (
              <>
                <h3 className="aef-mkt__h3">Conectar o Drive da AEF</h3>
                <p className="aef-mkt__hint">As fotos continuam guardadas só no Google Drive. O Hub mostra o que está lá. Entre com a conta do Amor em Foco e toque em "Permitir". Se o Google avisar que o app não foi verificado, toque em "Avançado" e continue: é o app do próprio Hub.</p>
                {!status.configurado && <p className="aef-mkt__error">Antes, coloque os segredos do Google no Supabase (veja o passo a passo).</p>}
                <button type="button" className="aef-mkt__btn aef-mkt__btn--primary" onClick={conectar} disabled={!status.configurado}>Conectar o Drive</button>
              </>
            ) : (
              <>
                <h3 className="aef-mkt__h3">Acervo ainda não conectado</h3>
                <p className="aef-mkt__hint">O Super Admin precisa conectar o Drive da AEF. Depois disso, as fotos aparecem aqui.</p>
              </>
            )
          ) : status.podeConfigurar ? (
            <>
              <h3 className="aef-mkt__h3">Escolha a pasta principal</h3>
              <p className="aef-mkt__hint">Drive conectado{status.conta ? ` (${status.conta})` : ""}. Cole o link da pasta do acervo. Cada subpasta dela vira um álbum no Hub.</p>
              {formRaiz}
            </>
          ) : (
            <>
              <h3 className="aef-mkt__h3">Quase pronto</h3>
              <p className="aef-mkt__hint">O Drive está conectado, mas o Super Admin ainda não escolheu a pasta do acervo.</p>
            </>
          )}
        </section>
      </div>
    );
  }

  // ── Acervo pronto ─────────────────────────────────────────────────────────
  return (
    <div className="aef-acv">
      {avisoBox}
      {erroBox}
      {acervoDemo && <p className="aef-mkt__hint">Demonstração: fotos de exemplo. No Hub de verdade, aqui aparecem os álbuns do Drive da AEF.</p>}

      <div className="aef-acv__barra-topo">
        <label className="aef-acv__busca">
          <span aria-hidden="true"><Icon name="search" size={16} /></span>
          <input type="search" value={busca} onChange={e => setBusca(e.target.value)} placeholder={album ? `Buscar em ${album.nome}` : "Buscar álbum ou foto"} aria-label="Buscar no acervo" />
        </label>
        <div className="aef-acv__linha">
          {status.podeImportar && !importando && (
            <button type="button" className="aef-mkt__btn aef-mkt__btn--primary" onClick={() => setImportando(true)}><Icon name="upload" size={14} /> Importar pasta</button>
          )}
          {status.podeConfigurar && !acervoDemo && (
            <button type="button" className="aef-mkt__btn aef-mkt__btn--outline aef-mkt__btn--icon" onClick={() => setConfigurando(v => !v)} aria-expanded={configurando} aria-label="Configurar o acervo" title="Configurar o acervo"><Icon name="settings" size={16} /></button>
          )}
        </div>
      </div>

      {configurando && (
        <section className="aef-mkt__panel aef-mkt__panel--pad aef-acv__config">
          <p className="aef-mkt__hint">Conectado a <strong>{status.conta || "Drive da AEF"}</strong>. Pasta principal: <strong>{status.raiz.nome}</strong>.</p>
          {formRaiz}
          <button type="button" className="aef-mkt__btn aef-mkt__btn--outline" onClick={desconectar}>Desconectar o Drive</button>
        </section>
      )}

      {importando && (
        <Importar
          albuns={[...albuns, ...(acervo?.materiais || []).filter(a => !a.oculta)]}
          conta={status.conta}
          onCancelar={() => setImportando(false)}
          onFeito={async novoId => {
            setImportando(false);
            setAviso("Importação concluída.");
            const novo = await atualizarAcervo().catch(() => null);
            if (novo) setAcervo(novo);
            if (novo?.pasta(novoId)) { setTrilha([]); abrirAlbum({ id: novoId }, true); }
          }}
        />
      )}

      {album ? (
        <section aria-labelledby="acv-album-titulo" className="aef-acv__pasta">
          <div ref={topoAlbumRef} className="aef-acv__album-topo">
            <button type="button" className="aef-mkt__btn aef-mkt__btn--outline" onClick={voltar}><span className="aef-mkt__flip"><Icon name="chevronRight" size={14} /></span> Voltar</button>
            <div className="aef-acv__album-cab">
              {caminho.length > 1 && (
                <nav aria-label="Caminho da pasta" className="aef-acv__trilha">
                  <button type="button" onClick={voltarAlbuns}>Álbuns</button>
                  {caminho.slice(0, -1).map(p => (
                    <span key={p.id}><span aria-hidden="true">›</span><button type="button" onClick={() => abrirAlbum(p)}>{p.nome}</button></span>
                  ))}
                </nav>
              )}
              <h2 id="acv-album-titulo" className="aef-acv__album-nome">{album.nome}</h2>
              <p className="aef-acv__album-data">{[dataDoAlbum(album), quantos(album), album.oculta ? "escondida" : ""].filter(Boolean).join(" · ")}</p>
            </div>
            {acervo.podeArrumar && !arrumando && !album.junta && <button type="button" className="aef-mkt__btn aef-mkt__btn--outline aef-acv__arrumar" onClick={() => setArrumando(true)}><Icon name="settings" size={14} /> Arrumar</button>}
          </div>

          {arrumando && <Arrumar key={album.id} pasta={album} onFechar={() => setArrumando(false)} onSalvar={async m => { await arrumar(album.id, m); setArrumando(false); setAviso("Álbum arrumado."); }} />}

          {subpastasVisiveis.length > 0 && (
            <div className="aef-acv__bloco">
              {fotosDoAlbum.length > 0 && <h3 className="aef-acv__bloco-titulo">{plural(subpastasVisiveis.length, "pasta", "pastas")}</h3>}
              <GradePastas lista={subpastasVisiveis} onAbrir={p => abrirAlbum(p)} />
            </div>
          )}

          {dias.map(({ dia, itens }) => (
            <div key={dia || "sem"} className="aef-acv__bloco">
              {(dias.length > 1 || subpastasVisiveis.length > 0) && <h3 className="aef-acv__dia">{dias.length > 1 ? tituloDoDia(dia) : "Fotos"} <span>{itens.length}</span></h3>}
              <ul className="aef-acv__grade" data-logos={!!album.junta || undefined}>
                {itens.map(f => (
                  <li key={f.id}>
                    <button type="button" className="aef-acv__foto" onClick={() => setVisor(emOrdem.indexOf(f))} aria-label={`Abrir ${f.nome}`}>
                      <Miniatura id={f.id} alt="" />
                      {f.tipo === "video" && <span className="aef-acv__selo">Vídeo</span>}
                    </button>
                    {album.junta && <span className="aef-acv__legenda">{semNumero(f.album)}</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {proxima && !carregando && <button type="button" className="aef-mkt__btn aef-mkt__btn--outline aef-mkt__btn--block aef-acv__mais" onClick={carregarMais}>Carregar mais fotos</button>}

          {pastaVazia && !carregando && (
            <div className="aef-acv__vazio"><p>{termo ? "Nada com esse nome nesta pasta." : "Esta pasta ainda não tem fotos."}</p></div>
          )}
          {carregando && <div className="aef-acv__vazio"><span className="aef-mkt__spinner" aria-hidden="true" /><p>Carregando…</p></div>}
        </section>
      ) : (
        <>
          {acervo && (
            <div className="aef-acv__filtros">
              <div className="aef-acv__visao" role="group" aria-label="Como ver o acervo">
                <button type="button" aria-pressed={visao === "acoes"} onClick={() => setVisao("acoes")}>Ações</button>
                <button type="button" aria-pressed={visao === "materiais"} onClick={() => setVisao("materiais")}>Materiais</button>
                <button type="button" aria-pressed={visao === "drive"} onClick={() => setVisao("drive")}>Pastas</button>
              </div>
              {visao === "acoes" && (
                <>
                  <select className="aef-mkt__select" aria-label="Tipo de ação" value={filtroTipo} onChange={e => setFiltroTipo(e.target.value)}>
                    <option value="">Todas as ações</option>{tiposQueExistem.map(t => <option key={t}>{t}</option>)}
                  </select>
                  <select className="aef-mkt__select" aria-label="Ano" value={filtroAno} onChange={e => setFiltroAno(e.target.value)}>
                    <option value="">Todos os anos</option>{anosQueExistem.map(a => <option key={a} value={a}>{a}</option>)}
                  </select>
                </>
              )}
            </div>
          )}

          {!acervo ? (
            !erro && <div className="aef-acv__vazio"><span className="aef-mkt__spinner" aria-hidden="true" /><p>Abrindo os álbuns… Na primeira vez pode demorar um pouco.</p></div>
          ) : visao === "drive" ? (
            <GradePastas lista={visiveis(acervo.topo)} onAbrir={p => { setTrilha([]); abrirAlbum(p, true); }} />
          ) : visao === "materiais" ? (
            <section className="aef-acv__bloco" aria-labelledby="acv-materiais">
              <h2 id="acv-materiais" className="aef-acv__ano-titulo">Logos e materiais</h2>
              {logos || materiais.length ? <GradePastas lista={[logos, ...materiais].filter(Boolean)} onAbrir={p => abrirAlbum(p)} comLugar /> : <div className="aef-acv__vazio"><p>Nenhum material encontrado.</p></div>}
            </section>
          ) : (
            <>
              {termo && (logos || materiais.length > 0) && <p className="aef-mkt__hint">Também há resultados em <button type="button" className="aef-acv__atalho" onClick={() => setVisao("materiais")}>Materiais</button>.</p>}
              {recentes.length > 0 && (
                <section className="aef-acv__bloco aef-acv__recentes" aria-labelledby="acv-recentes">
                  <h2 id="acv-recentes" className="aef-acv__ano-titulo">Últimas ações</h2>
                  <GradePastas lista={recentes} onAbrir={p => abrirAlbum(p)} comLugar={false} />
                </section>
              )}
              {anos.map(([ano, lista], i) => {
                const aberto = filtrando || (anosAbertos[ano] ?? i === 0);
                return (
                  <section key={ano || "sem"} className="aef-acv__bloco">
                    <h2 className="aef-acv__ano-titulo">
                      <button type="button" aria-expanded={aberto} disabled={filtrando} onClick={() => setAnosAbertos(v => ({ ...v, [ano]: !aberto }))}>
                        <span>{recentes.some(r => r.ano === ano) ? `Mais de ${ano}` : ano || "Sem data"}</span>
                        <small>{plural(lista.length, "álbum", "álbuns")}</small>
                        {!filtrando && <span className="aef-acv__seta" data-aberto={aberto}><Icon name="chevronRight" size={16} /></span>}
                      </button>
                    </h2>
                    {aberto && <GradePastas lista={lista} onAbrir={p => abrirAlbum(p)} comLugar />}
                  </section>
                );
              })}
              {!filtrados.length && !resultados?.length && (
                <div className="aef-acv__vazio"><p>{filtrando ? "Nenhum álbum encontrado." : `A pasta ${status.raiz.nome} ainda não tem fotos. Crie uma pasta por ação no Drive ou use "Importar pasta".`}</p></div>
              )}
            </>
          )}

          {resultados && (
            <section aria-label="Fotos encontradas" className="aef-acv__resultados">
              <h2 className="aef-mkt__h3">Fotos encontradas</h2>
              {resultados.length ? (
                <ul className="aef-acv__grade">
                  {resultados.map((f, i) => (
                    <li key={f.id}>
                      <button type="button" className="aef-acv__foto" onClick={() => setVisor(i)} aria-label={`Abrir ${f.nome}`}><Miniatura id={f.id} alt="" /></button>
                    </li>
                  ))}
                </ul>
              ) : <p className="aef-mkt__hint">Nenhuma foto com esse nome.</p>}
            </section>
          )}
          {acervo?.podeArrumar && ocultas > 0 && (
            <button type="button" className="aef-mkt__btn aef-mkt__btn--outline aef-acv__mais" onClick={() => setVerOcultas(v => !v)}>{verOcultas ? "Não mostrar as escondidas" : `Mostrar ${plural(ocultas, "álbum escondido", "álbuns escondidos")}`}</button>
          )}
        </>
      )}

      {visor !== null && listaDoVisor[visor] && (
        <Visor
          lista={listaDoVisor}
          indice={visor}
          onIndice={setVisor}
          onFechar={() => setVisor(null)}
          onProteger={onProteger ? proteger : null}
          onCapa={album && !album.junta && acervo.podeArrumar ? arquivo => arrumar(album.id, { capaId: arquivo.id }) : null}
          albumNome={album?.nome}
        />
      )}
    </div>
  );
}
