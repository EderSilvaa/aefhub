// Chapéu de festa que aparece ao lado do nome de quem faz aniversário hoje.
export function ChapeuAniversario({ size = 18, title = "Hoje é aniversário!" }) {
  return (
    <span className="aef-chapeu" role="img" aria-label={title} title={title}>
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M12 2 L19.5 20.5 H4.5 Z" fill="#F2C94C" />
        <path d="M9.6 8 L14.4 8.6 L15.3 10.8 L8.7 10.1 Z M7.9 12.6 L16.2 13.4 L17.1 15.6 L7 14.8 Z" fill="#D70D16" />
        <circle cx="12" cy="2.2" r="2" fill="#D70D16" />
        <path d="M3.5 21.5 Q6 19.6 8.5 21.5 T13.5 21.5 T18.5 21.5 T21 21" stroke="#851811" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      </svg>
    </span>
  );
}
