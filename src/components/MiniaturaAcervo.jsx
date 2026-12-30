import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { urlDaImagem } from "@/data/acervo";

// A thumbnail that is only downloaded when it comes near the screen.
export function MiniaturaAcervo({ id, tamanho = 400, alt = "", className }) {
  const ref = useRef(null);
  const [url, setUrl] = useState("");
  const [falhou, setFalhou] = useState(false);
  useEffect(() => {
    setUrl(""); setFalhou(false);
    if (!id) return undefined;
    let vivo = true;
    const carregar = () => urlDaImagem(id, tamanho).then(u => { if (vivo) setUrl(u); }).catch(() => { if (vivo) setFalhou(true); });
    const alvo = ref.current;
    if (!alvo || typeof IntersectionObserver === "undefined") { carregar(); return () => { vivo = false; }; }
    const observador = new IntersectionObserver(entradas => {
      if (entradas.some(e => e.isIntersecting)) { observador.disconnect(); carregar(); }
    }, { rootMargin: "400px" });
    observador.observe(alvo);
    return () => { vivo = false; observador.disconnect(); };
  }, [id, tamanho]);
  return (
    <span ref={ref} className={className} data-state={url ? "ok" : !id ? "vazio" : falhou ? "erro" : "carregando"}>
      {url ? <img src={url} alt={alt} loading="lazy" decoding="async" /> : <span aria-hidden="true"><Icon name="camera" size={18} /></span>}
    </span>
  );
}
