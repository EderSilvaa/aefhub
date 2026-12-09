import { useEffect, useRef, useState } from "react";

// Ajustar a foto de perfil antes de enviar: arrastar para posicionar e zoom.
// Devolve o pedaço escolhido em pixels da imagem original: { x, y, tamanho }.
const V = 260; // lado da área de ajuste na tela

export function AjustarFoto({ file, onCancel, onConfirm, enviando }) {
  const [src, setSrc] = useState(null);
  const [nat, setNat] = useState(null); // tamanho real da imagem
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 }); // canto superior esquerdo da imagem, na tela
  const arrasto = useRef(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  useEffect(() => {
    const fechar = e => { if (e.key === "Escape" && !enviando) onCancel(); };
    window.addEventListener("keydown", fechar);
    return () => window.removeEventListener("keydown", fechar);
  }, [onCancel, enviando]);

  const escala = nat ? (V / Math.min(nat.w, nat.h)) * zoom : 1;
  const limitar = (p, esc = escala) => nat ? {
    x: Math.min(0, Math.max(V - nat.w * esc, p.x)),
    y: Math.min(0, Math.max(V - nat.h * esc, p.y)),
  } : p;

  const aoCarregar = e => {
    const w = e.currentTarget.naturalWidth, h = e.currentTarget.naturalHeight;
    const esc = V / Math.min(w, h);
    setNat({ w, h });
    setPos({ x: (V - w * esc) / 2, y: (V - h * esc) / 2 });
  };

  // zoom keeps the middle of the circle in place
  const mudarZoom = novo => {
    if (!nat) return;
    const base = V / Math.min(nat.w, nat.h);
    const antes = base * zoom, depois = base * novo;
    const cx = (V / 2 - pos.x) / antes, cy = (V / 2 - pos.y) / antes;
    setZoom(novo);
    setPos(limitar({ x: V / 2 - cx * depois, y: V / 2 - cy * depois }, depois));
  };

  const down = e => {
    e.currentTarget.setPointerCapture(e.pointerId);
    arrasto.current = { px: e.clientX, py: e.clientY, x: pos.x, y: pos.y };
  };
  const move = e => {
    const a = arrasto.current;
    if (!a) return;
    setPos(limitar({ x: a.x + e.clientX - a.px, y: a.y + e.clientY - a.py }));
  };
  const up = () => { arrasto.current = null; };
  const tecla = e => {
    const passo = e.shiftKey ? 20 : 6;
    const d = { ArrowLeft: [passo, 0], ArrowRight: [-passo, 0], ArrowUp: [0, passo], ArrowDown: [0, -passo] }[e.key];
    if (!d) return;
    e.preventDefault();
    setPos(p => limitar({ x: p.x + d[0], y: p.y + d[1] }));
  };

  const confirmar = () => {
    if (!nat) return;
    onConfirm({ x: -pos.x / escala, y: -pos.y / escala, tamanho: V / escala });
  };

  return (
    <div className="aef-foto__scrim" onClick={() => { if (!enviando) onCancel(); }}>
      <div className="aef-foto" role="dialog" aria-modal="true" aria-labelledby="foto-title" onClick={e => e.stopPropagation()}>
        <h2 id="foto-title" className="aef-foto__title">Ajustar foto</h2>
        <p className="aef-foto__hint">Arraste a foto para enquadrar e use o zoom.</p>
        <div className="aef-foto__area" style={{ width: V, height: V }} tabIndex={0}
          aria-label="Área da foto. Arraste ou use as setas do teclado para mover."
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={tecla}>
          {src && (
            <img src={src} alt="" draggable={false} onLoad={aoCarregar}
              style={nat ? { width: nat.w * escala, height: nat.h * escala, transform: `translate(${pos.x}px, ${pos.y}px)` } : { opacity: 0 }} />
          )}
          <span className="aef-foto__mask" aria-hidden="true" />
        </div>
        <label className="aef-foto__zoom">
          <span aria-hidden="true">−</span>
          <input type="range" min="1" max="4" step="0.01" value={zoom} aria-label="Zoom" onChange={e => mudarZoom(Number(e.target.value))} />
          <span aria-hidden="true">+</span>
        </label>
        <div className="aef-foto__acoes">
          <button type="button" className="aef-prof__btn aef-prof__btn--outline" onClick={onCancel} disabled={enviando}>Cancelar</button>
          <button type="button" className="aef-prof__btn aef-prof__btn--primary" onClick={confirmar} disabled={!nat || enviando}>{enviando ? "Salvando…" : "Usar esta foto"}</button>
        </div>
      </div>
    </div>
  );
}
