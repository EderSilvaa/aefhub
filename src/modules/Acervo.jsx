import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import {
  MENSAGEM_RETORNO, acervoDemo, baixarOriginal, buscarNoAcervo, conectarDrive, definirPastaPrincipal,
  desconectarDrive, importarPasta, listarAlbuns, listarArquivos, retornoDoGoogle, statusAcervo, urlDaImagem,
} from "@/data/acervo";

const dataCurta = valor => {
  if (!valor) return "";
  const data = new Date(String(valor).replace(/^(\d{4}):(\d{2}):(\d{2}) /, "$1-$2-$3T"));
  return Number.isNaN(data.getTime()) ? "" : data.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
};

// Miniatura que só baixa quando aparece na tela.
function Miniatura({ id, tamanho = 480, alt = "", className }) {
  const ref = useRef(null);
  const [url, setUrl] = useState("");
  const [falhou, setFalhou] = useState(false);
  useEffect(() => {
    if (!id) return undefined;
    let vivo = true;
    const carregar = () => urlDaImagem(id, tamanho).then(u => { if (vivo) setUrl(u); }).catch(() => { if (vivo) setFalhou(true); });
    const alvo = ref.current;
    if (!alvo || typeof IntersectionObserver === "undefined") { carregar(); return () => { vivo = false; }; }
    const observador = new IntersectionObserver(entradas => {
      if (entradas.some(e => e.isIntersecting)) { observador.disconnect(); carregar(); }
    }, { rootMargin: "300px" });
    observador.observe(alvo);
    return () => { vivo = false; observador.disconnect(); };
  }, [id, tamanho]);
  return (
    <span ref={ref} className={`aef-acv__img ${className || ""}`} data-state={url ? "ok" : falhou ? "erro" : "carregando"}>
      {url ? <img src={url} alt={alt} loading="lazy" /> : <span aria-hidden="true"><Icon name={falhou ? "x" : "camera"} size={18} /></span>}
    </span>
  );
}

const ROTULO_CONTEUDO = { documentos: "Só documentos", vazia: "Pasta vazia" };
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

// Cartão de um álbum ou subpasta. Sem foto, mostra se tem documentos ou se está vazia.
function CartaoPasta({ pasta, onAbrir }) {
  const detalhes = [
    dataCurta(pasta.criadoEm),
    pasta.subpastas ? plural(pasta.subpastas, "pasta", "pastas") : "",
  ].filter(Boolean).join(" · ");
  return (
    <button type="button" className="aef-acv__album" onClick={() => onAbrir(pasta)}>
      {pasta.capaId ? <Miniatura id={pasta.capaId} tamanho={480} alt="" /> : (
        <span className="aef-acv__img" data-state="vazio" data-conteudo={pasta.conteudo || "vazia"}>
          <span className="aef-acv__sem-foto"><Icon name={pasta.conteudo === "documentos" ? "file" : "camera"} size={22} />{ROTULO_CONTEUDO[pasta.conteudo] || ""}</span>
        </span>
      )}
      <span className="aef-acv__album-txt">
        <span className="aef-acv__album-titulo">{pasta.nome}</span>
        {detalhes && <span className="aef-acv__album-data">{detalhes}</span>}
      </span>
    </button>
  );
}

const ROTULO_DOC = { planilha: "Planilha", apresentacao: "Apresentação", pdf: "PDF", formulario: "Formulário", documento: "Documento", arquivo: "Arquivo" };

function ListaDocumentos({ documentos }) {
  const [baixando, setBaixando] = useState("");
  const [erro, setErro] = useState("");
  const baixar = async doc => {
    setBaixando(doc.id);
    setErro("");
    try { await baixarOriginal(doc); } catch (e) { setErro(e.message); }
    setBaixando("");
  };
  return (
    <>
      {erro && <p className="aef-mkt__error" role="alert">{erro}</p>}
      <ul className="aef-acv__docs">
        {documentos.map(doc => (
          <li key={doc.id} className="aef-acv__doc">
            <span className="aef-acv__doc-icone" aria-hidden="true"><Icon name="file" size={18} /></span>
            <span className="aef-acv__doc-txt">
              <span className="aef-acv__doc-nome">{doc.nome}</span>
              <span className="aef-acv__album-data">{[ROTULO_DOC[doc.tipo] || "Arquivo", dataCurta(doc.modificadoEm)].filter(Boolean).join(" · ")}</span>
            </span>
            <span className="aef-acv__doc-acoes">
              {doc.baixavel && (
                <button type="button" className="aef-mkt__btn aef-mkt__btn--outline aef-mkt__btn--icon" onClick={() => baixar(doc)} disabled={baixando === doc.id} aria-label={`Baixar ${doc.nome}`} title="Baixar">
                  {baixando === doc.id ? <span className="aef-mkt__spinner" aria-hidden="true" /> : <Icon name="download" size={16} />}
                </button>
              )}
              {doc.link && (
                <a className="aef-mkt__btn aef-mkt__btn--outline aef-mkt__btn--icon" href={doc.link} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${doc.nome} no Drive`} title="Abrir no Drive"><Icon name="link" size={16} /></a>
              )}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

// Foto em tela cheia, com anterior/próxima, baixar, abrir no Drive e proteger.
function Visor({ lista, indice, onIndice, onFechar, onProteger, albumNome }) {
  const arquivo = lista[indice];
  const [url, setUrl] = useState("");
  const [baixando, setBaixando] = useState(false);
  const [erro, setErro] = useState("");
  const toque = useRef(null);
  const fecharRef = useRef(null);

  useEffect(() => {
    if (!arquivo) return undefined;
    let vivo = true;
    setUrl("");
    setErro("");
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
    setBaixando(true);
    setErro("");
    try { await baixarOriginal(arquivo); } catch (e) { setErro(e.message); }
    setBaixando(false);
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
        {url ? <img src={url} alt={arquivo.nome} /> : erro ? <p className="aef-acv__visor-erro">{erro}</p> : <span className="aef-mkt__spinner" aria-label="Carregando" />}
        {indice < lista.length - 1 && <button type="button" className="aef-acv__visor-nav" data-lado="dir" onClick={() => onIndice(indice + 1)} aria-label="Próxima foto"><Icon name="chevronRight" size={22} /></button>}
      </div>

      {arquivo.tipo === "video" && <p className="aef-acv__visor-aviso">Vídeo: abra no Drive para assistir.</p>}
      <div className="aef-acv__visor-acoes">
        <button type="button" className="aef-acv__visor-acao" onClick={baixar} disabled={baixando}><Icon name="download" size={16} /> {baixando ? "Baixando…" : "Baixar original"}</button>
        {arquivo.link && <a className="aef-acv__visor-acao" href={arquivo.link} target="_blank" rel="noopener noreferrer"><Icon name="link" size={16} /> Abrir no Drive</a>}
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
  const [albuns, setAlbuns] = useState(null);
  const [album, setAlbum] = useState(null);
  const [arquivos, setArquivos] = useState([]);
  const [subpastas, setSubpastas] = useState([]);
  const [documentos, setDocumentos] = useState([]);
  const [caminho, setCaminho] = useState([]);
  const [proxima, setProxima] = useState(null);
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

  const carregarAlbuns = useCallback(async () => {
    try { setAlbuns(await listarAlbuns()); } catch (e) { setErro(e.message); setAlbuns([]); }
  }, []);

  useEffect(() => { if (pronto) carregarAlbuns(); }, [pronto, status?.raiz?.id, carregarAlbuns]);

  const abrirAlbum = async alvo => {
    setAlbum(alvo);
    setArquivos([]);
    setSubpastas([]);
    setDocumentos([]);
    setCaminho(prev => {
      const ate = prev.findIndex(p => p.id === alvo.id);
      return ate >= 0 ? prev.slice(0, ate + 1) : [...prev, { id: alvo.id, nome: alvo.nome }];
    });
    setProxima(null);
    setResultados(null);
    setBusca("");
    setVisor(null);
    setErro("");
    setCarregando(true);
    try {
      const r = await listarArquivos(alvo.id);
      setArquivos(r.arquivos);
      setProxima(r.proxima);
      setSubpastas(r.subpastas || []);
      setDocumentos(r.documentos || []);
      if (r.caminho?.length) setCaminho(r.caminho);
    } catch (e) { setErro(e.message); }
    setCarregando(false);
    setTimeout(() => topoAlbumRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  const carregarMais = async () => {
    setCarregando(true);
    try {
      const r = await listarArquivos(album.id, proxima);
      setArquivos(prev => [...prev, ...r.arquivos]);
      setProxima(r.proxima);
    } catch (e) { setErro(e.message); }
    setCarregando(false);
  };

  // busca: com o álbum aberto filtra as fotos dele; fora dele, procura em todo o acervo
  useEffect(() => {
    if (album || busca.trim().length < 2) { setResultados(null); return undefined; }
    let vivo = true;
    const espera = setTimeout(async () => {
      try { const r = await buscarNoAcervo(busca); if (vivo) setResultados(r.arquivos); } catch (e) { if (vivo) setErro(e.message); }
    }, 400);
    return () => { vivo = false; clearTimeout(espera); };
  }, [busca, album]);

  const termo = busca.trim().toLowerCase();
  const albunsVisiveis = (albuns || []).filter(a => !termo || a.nome.toLowerCase().includes(termo));
  const filtrar = lista => (album && termo ? lista.filter(f => f.nome.toLowerCase().includes(termo)) : lista);
  const fotosDoAlbum = filtrar(arquivos);
  const subpastasVisiveis = filtrar(subpastas);
  const documentosVisiveis = filtrar(documentos);
  const pastaVazia = !fotosDoAlbum.length && !subpastasVisiveis.length && !documentosVisiveis.length;
  const voltarAlbuns = () => { setAlbum(null); setCaminho([]); setBusca(""); };
  const voltar = () => (caminho.length > 1 ? abrirAlbum(caminho[caminho.length - 2]) : voltarAlbuns());
  const comRotulos = [fotosDoAlbum, subpastasVisiveis, documentosVisiveis].filter(l => l.length).length > 1;
  const listaDoVisor = album ? fotosDoAlbum : resultados || [];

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
      setStatus(prev => ({ ...prev, raiz: r.raiz }));
      setLinkRaiz("");
      setConfigurando(false);
      setAlbum(null);
      setCaminho([]);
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
    try { await desconectarDrive(); setConfigurando(false); setAlbum(null); setCaminho([]); setAlbuns(null); await carregarStatus(); } catch (e) { setErro(e.message); }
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
          albuns={albuns || []}
          conta={status.conta}
          onCancelar={() => setImportando(false)}
          onFeito={async albumId => {
            setImportando(false);
            const lista = await listarAlbuns().catch(() => albuns || []);
            setAlbuns(lista);
            const alvo = lista.find(a => a.id === albumId);
            setAviso("Importação concluída.");
            if (alvo) { setCaminho([]); abrirAlbum(alvo); }
          }}
        />
      )}

      {album ? (
        <section aria-labelledby="acv-album-titulo" className="aef-acv__pasta">
          <div ref={topoAlbumRef} className="aef-acv__album-topo">
            <button type="button" className="aef-mkt__btn aef-mkt__btn--outline" onClick={voltar} aria-label={caminho.length > 1 ? `Voltar para ${caminho[caminho.length - 2].nome}` : "Voltar para os álbuns"}><span className="aef-mkt__flip"><Icon name="chevronRight" size={14} /></span> Voltar</button>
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
            </div>
          </div>

          {subpastasVisiveis.length > 0 && (
            <div className="aef-acv__bloco">
              {comRotulos && <h3 className="aef-acv__bloco-titulo">{plural(subpastasVisiveis.length, "pasta", "pastas")}</h3>}
              <ul className="aef-acv__albuns">
                {subpastasVisiveis.map(p => <li key={p.id}><CartaoPasta pasta={p} onAbrir={abrirAlbum} /></li>)}
              </ul>
            </div>
          )}

          {fotosDoAlbum.length > 0 && (
            <div className="aef-acv__bloco">
              {comRotulos && <h3 className="aef-acv__bloco-titulo">{proxima ? "Fotos" : plural(fotosDoAlbum.length, "foto", "fotos")}</h3>}
              <ul className="aef-acv__grade">
                {fotosDoAlbum.map((f, i) => (
                  <li key={f.id}>
                    <button type="button" className="aef-acv__foto" onClick={() => setVisor(i)} aria-label={`Abrir ${f.nome}`}>
                      <Miniatura id={f.id} tamanho={480} alt="" />
                      {f.tipo === "video" && <span className="aef-acv__selo">Vídeo</span>}
                    </button>
                  </li>
                ))}
              </ul>
              {proxima && !carregando && <button type="button" className="aef-mkt__btn aef-mkt__btn--outline aef-mkt__btn--block aef-acv__mais" onClick={carregarMais}>Carregar mais fotos</button>}
            </div>
          )}

          {documentosVisiveis.length > 0 && (
            <div className="aef-acv__bloco">
              {comRotulos && <h3 className="aef-acv__bloco-titulo">{plural(documentosVisiveis.length, "documento", "documentos")}</h3>}
              <ListaDocumentos documentos={documentosVisiveis} />
            </div>
          )}

          {pastaVazia && !carregando && (
            <div className="aef-acv__vazio"><p>{termo ? "Nada com esse nome nesta pasta." : "Esta pasta está vazia."}</p></div>
          )}
          {carregando && <div className="aef-acv__vazio"><span className="aef-mkt__spinner" aria-hidden="true" /><p>Carregando…</p></div>}
        </section>
      ) : (
        <>
          {resultados && (
            <section aria-label="Fotos encontradas" className="aef-acv__resultados">
              <h2 className="aef-mkt__h3">Fotos encontradas</h2>
              {resultados.length ? (
                <ul className="aef-acv__grade">
                  {resultados.map((f, i) => (
                    <li key={f.id}>
                      <button type="button" className="aef-acv__foto" onClick={() => setVisor(i)} aria-label={`Abrir ${f.nome}`}>
                        <Miniatura id={f.id} tamanho={480} alt="" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : <p className="aef-mkt__hint">Nenhuma foto com esse nome.</p>}
            </section>
          )}

          {albuns === null ? (
            <div className="aef-acv__vazio"><span className="aef-mkt__spinner" aria-hidden="true" /><p>Carregando álbuns…</p></div>
          ) : albunsVisiveis.length ? (
            <ul className="aef-acv__albuns">
              {albunsVisiveis.map(a => <li key={a.id}><CartaoPasta pasta={a} onAbrir={pasta => { setCaminho([]); abrirAlbum(pasta); }} /></li>)}
            </ul>
          ) : termo && resultados?.length ? null : (
            <div className="aef-acv__vazio">
              <p>{termo ? "Nenhum álbum com esse nome." : `A pasta ${status.raiz.nome} ainda não tem subpastas. Crie uma pasta por ação no Drive ou use "Importar pasta".`}</p>
            </div>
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
          albumNome={album?.nome}
        />
      )}
    </div>
  );
}
