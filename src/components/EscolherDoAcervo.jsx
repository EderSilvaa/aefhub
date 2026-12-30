import { useEffect, useState } from "react";
import { MiniaturaAcervo } from "@/components/MiniaturaAcervo";
import { buscarNoAcervo, listarAlbuns, listarArquivos } from "@/data/acervo";
import { semAcento } from "@/lib/acervoPastas";

// Pick one photo from Marketing's Acervo (the AEF Google Drive): albums, folders inside, or search.
// onEscolher receives the file ({ id, nome, mime, demoUrl? }).

const Miniatura = props => <MiniaturaAcervo className="aef-escacv__img" {...props} />;

export function EscolherDoAcervo({ onEscolher, onFechar, busy }) {
  const [albuns, setAlbuns] = useState(null);
  const [pasta, setPasta] = useState(null); // { id, nome }
  const [conteudo, setConteudo] = useState(null); // { arquivos, subpastas, caminho }
  const [busca, setBusca] = useState("");
  const [achados, setAchados] = useState(null);
  const [erro, setErro] = useState("");
  const [quantos, setQuantos] = useState(24); // albums on screen; the newest come first
  const [maisFotos, setMaisFotos] = useState(false);
  const verMaisFotos = async () => {
    setMaisFotos(true);
    const de = conteudo;
    try {
      const r = await listarArquivos(pasta.id, de.proxima);
      setConteudo(atual => (atual === de ? { ...de, arquivos: [...de.arquivos, ...r.arquivos], proxima: r.proxima } : atual));
    } catch (e) { setErro(e.message || "Não foi possível abrir mais fotos."); }
    setMaisFotos(false);
  };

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
            {p.data && <small>{p.data.split("-").reverse().join("/")}</small>}
          </button>
        </li>
      ))}
    </ul>
  );
  // albums are already here, so their names answer at once; the photos come from the Drive
  const termo = semAcento(busca.trim());
  const albunsAchados = termo.length < 2 ? [] : (albuns || []).filter(a => semAcento(`${a.nome} ${a.nomeDrive || ""} ${a.tipo}`).includes(termo)).slice(0, 24);
  const caminho = conteudo?.caminho || [];

  return (
    <div className="aef-ops__scrim aef-ops__scrim--top" onClick={busy ? undefined : onFechar}>
      <div className="aef-ops__dialog aef-ops__dialog--wide" role="dialog" aria-modal="true" aria-labelledby="escacv-title" onClick={e => e.stopPropagation()}>
        <div className="aef-ops__dialog-head">
          <div>
            <h2 id="escacv-title" className="aef-ops__dialog-title">Acervo do Marketing</h2>
            <p className="aef-ops__hint" style={{ marginTop: 0 }}>Toque na foto para usar como capa.</p>
          </div>
          <button type="button" className="aef-ops__btn aef-ops__btn--outline" onClick={onFechar} disabled={busy}>Fechar</button>
        </div>
        <div className="aef-ops__dialog-body aef-escacv">
          <input className="aef-ops__input" type="search" placeholder="Buscar álbum ou foto" aria-label="Buscar no acervo" value={busca} onChange={e => setBusca(e.target.value)} />
          {erro && <p className="aef-ops__error" role="alert">{erro}</p>}

          {termo.length >= 2 ? (
            <>
              {pastas(albunsAchados)}
              {!achados ? <p className="aef-escacv__vazio">Buscando fotos…</p> : (achados.length > 0 || !albunsAchados.length) && grade(achados)}
            </>
          ) : pasta ? (
            <>
              <nav className="aef-escacv__trilha" aria-label="Pasta atual">
                <button type="button" onClick={() => setPasta(null)}>Álbuns</button>
                {caminho.filter(c => c.id !== "demo-raiz").map((c, i, arr) => (
                  <span key={c.id}> › {i === arr.length - 1 ? <strong>{c.nome}</strong> : <button type="button" onClick={() => setPasta(c)}>{c.nome}</button>}</span>
                ))}
                {!caminho.length && <span> › <strong>{pasta.nome}</strong></span>}
              </nav>
              {!conteudo ? <p className="aef-escacv__vazio">Abrindo…</p> : <>{pastas(conteudo.subpastas)}{(conteudo.arquivos.length > 0 || !conteudo.subpastas?.length) && grade(conteudo.arquivos)}{conteudo.proxima && <button type="button" className="aef-ops__btn aef-ops__btn--outline" disabled={maisFotos} onClick={verMaisFotos}>{maisFotos ? "Abrindo…" : "Ver mais fotos"}</button>}</>}
            </>
          ) : albuns == null ? <p className="aef-escacv__vazio">Abrindo o acervo…</p> : albuns.length === 0 ? (
            <p className="aef-escacv__vazio">O acervo ainda não tem álbuns.</p>
          ) : <>{pastas(albuns.slice(0, quantos))}{albuns.length > quantos && <button type="button" className="aef-ops__btn aef-ops__btn--outline" onClick={() => setQuantos(n => n + 48)}>Ver álbuns mais antigos</button>}</>}
        </div>
      </div>
    </div>
  );
}
