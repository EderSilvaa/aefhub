import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { buscarNoAcervo, listarAlbuns, listarArquivos, urlDaImagem } from "@/data/acervo";

// Pick one photo from Marketing's Acervo (the AEF Google Drive): albums, folders inside, or search.
// onEscolher receives the file ({ id, nome, mime, demoUrl? }).

function Miniatura({ id, alt }) {
  const [url, setUrl] = useState("");
  const [falhou, setFalhou] = useState(false);
  useEffect(() => {
    let vivo = true;
    if (!id) return undefined;
    urlDaImagem(id, 320).then(u => { if (vivo) setUrl(u); }).catch(() => { if (vivo) setFalhou(true); });
    return () => { vivo = false; };
  }, [id]);
  return (
    <span className="aef-escacv__img" data-state={url ? "ok" : falhou ? "erro" : "carregando"}>
      {url ? <img src={url} alt={alt} loading="lazy" /> : <Icon name="camera" size={18} />}
    </span>
  );
}

export function EscolherDoAcervo({ onEscolher, onFechar, busy }) {
  const [albuns, setAlbuns] = useState(null);
  const [pasta, setPasta] = useState(null); // { id, nome }
  const [conteudo, setConteudo] = useState(null); // { arquivos, subpastas, caminho }
  const [busca, setBusca] = useState("");
  const [achados, setAchados] = useState(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    listarAlbuns().then(setAlbuns).catch(e => setErro(e.message || "Não foi possível abrir o acervo."));
  }, []);

  useEffect(() => {
    if (!pasta) { setConteudo(null); return undefined; }
    let vivo = true;
    setConteudo(null);
    listarArquivos(pasta.id).then(r => { if (vivo) setConteudo(r); }).catch(e => { if (vivo) setErro(e.message || "Não foi possível abrir a pasta."); });
    return () => { vivo = false; };
  }, [pasta]);

  useEffect(() => {
    const termo = busca.trim();
    if (termo.length < 2) { setAchados(null); return undefined; }
    let vivo = true;
    const t = setTimeout(() => {
      buscarNoAcervo(termo).then(r => { if (vivo) setAchados(r.arquivos || []); }).catch(e => { if (vivo) setErro(e.message || "Não foi possível buscar."); });
    }, 300);
    return () => { vivo = false; clearTimeout(t); };
  }, [busca]);

  const fotos = lista => (lista || []).filter(a => a.tipo === "foto" || (a.mime || "").startsWith("image/"));
  const grade = lista => (
    fotos(lista).length === 0 ? <p className="aef-escacv__vazio">Nenhuma foto aqui.</p> : (
      <ul className="aef-escacv__grade">
        {fotos(lista).map(a => (
          <li key={a.id}>
            <button type="button" className="aef-escacv__foto" disabled={busy} onClick={() => onEscolher(a)} aria-label={`Usar ${a.nome}`}>
              <Miniatura id={a.id} alt="" />
              <span>{a.nome}</span>
            </button>
          </li>
        ))}
      </ul>
    )
  );
  const pastas = lista => (lista || []).length > 0 && (
    <ul className="aef-escacv__pastas">
      {lista.map(p => (
        <li key={p.id}>
          <button type="button" className="aef-escacv__pasta" onClick={() => { setBusca(""); setPasta({ id: p.id, nome: p.nome }); }}>
            <Miniatura id={p.capaId} alt="" />
            <span>{p.nome}</span>
          </button>
        </li>
      ))}
    </ul>
  );
  const caminho = conteudo?.caminho || [];

  return (
    <div className="aef-ops__scrim aef-ops__scrim--top" onClick={busy ? undefined : onFechar}>
      <div className="aef-ops__dialog aef-ops__dialog--wide" role="dialog" aria-modal="true" aria-labelledby="escacv-title" onClick={e => e.stopPropagation()}>
        <div className="aef-ops__dialog-head">
          <div>
            <h2 id="escacv-title" className="aef-ops__dialog-title">Acervo do Marketing</h2>
            <p className="aef-ops__hint" style={{ marginTop: 0 }}>{busy ? "Preparando a foto…" : "Toque na foto para usar como capa."}</p>
          </div>
          <button type="button" className="aef-ops__btn aef-ops__btn--outline" onClick={onFechar} disabled={busy}>Fechar</button>
        </div>
        <div className="aef-ops__dialog-body aef-escacv">
          <input className="aef-ops__input" type="search" placeholder="Buscar foto pelo nome" aria-label="Buscar no acervo" value={busca} onChange={e => setBusca(e.target.value)} />
          {erro && <p className="aef-ops__error" role="alert">{erro}</p>}

          {achados ? grade(achados) : pasta ? (
            <>
              <nav className="aef-escacv__trilha" aria-label="Pasta atual">
                <button type="button" onClick={() => setPasta(null)}>Álbuns</button>
                {caminho.filter(c => c.id !== "demo-raiz").map((c, i, arr) => (
                  <span key={c.id}> › {i === arr.length - 1 ? <strong>{c.nome}</strong> : <button type="button" onClick={() => setPasta(c)}>{c.nome}</button>}</span>
                ))}
                {!caminho.length && <span> › <strong>{pasta.nome}</strong></span>}
              </nav>
              {!conteudo ? <p className="aef-escacv__vazio">Abrindo…</p> : <>{pastas(conteudo.subpastas)}{grade(conteudo.arquivos)}</>}
            </>
          ) : albuns == null ? <p className="aef-escacv__vazio">Abrindo o acervo…</p> : albuns.length === 0 ? (
            <p className="aef-escacv__vazio">O acervo ainda não tem álbuns.</p>
          ) : pastas(albuns)}
        </div>
      </div>
    </div>
  );
}
