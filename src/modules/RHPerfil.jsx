import { useVoluntarios } from "@/data/VoluntariosContext";
import { GENERO_OPCOES, idadeDe } from "@/data/inscricoes";

const ANO_MS = 365.25 * 24 * 60 * 60 * 1000;
const FAIXAS = [["Até 17", 0, 17], ["18 a 24", 18, 24], ["25 a 34", 25, 34], ["35 a 44", 35, 44], ["45 a 59", 45, 59], ["60 ou mais", 60, 200]];

// Exact age from the birth date (asked when signing up for an action). Without it, the site form's
// age at sign-up plus the years since then (can be off by one: no birthday).
export function idadeAtual(person, hoje = Date.now()) {
  if (person.nascimento) return idadeDe(person.nascimento);
  if (!person.idadeCadastro || !person.cadastradoEm) return null;
  return person.idadeCadastro + Math.floor((hoje - new Date(person.cadastradoEm).getTime()) / ANO_MS);
}

const sem = s => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
function origemDe(texto) {
  const t = sem(texto);
  if (!t.trim()) return "Não informou";
  if (t.includes("insta")) return "Instagram";
  if (/amig|indica|conhec|famil|irm|prim|colega|namorad|mae|pai/.test(t)) return "Amigos e indicação";
  if (/igrej|celula|pastor|culto/.test(t)) return "Igreja";
  if (/faculdade|universidade|escola|curso|unama|ufpa|uepa|cesupa/.test(t)) return "Faculdade ou escola";
  if (/tiktok|facebook|whats|google|site|internet|rede/.test(t)) return "Outras redes e internet";
  return "Outros";
}

const trimestre = iso => {
  const d = new Date(iso);
  return { key: `${d.getFullYear()}-${Math.floor(d.getMonth() / 3)}`, label: `${Math.floor(d.getMonth() / 3) + 1}º tri ${String(d.getFullYear()).slice(2)}` };
};

const pct = (n, total) => (total ? Math.round((n / total) * 100) : 0);

// Horizontal bars: label, count and share; the bar is a single hue (magnitude), text stays in ink.
function Barras({ itens, total, rotulo }) {
  const max = Math.max(...itens.map(([, n]) => n), 1);
  return (
    <ul className="aef-rhp__bars" aria-label={rotulo}>
      {itens.map(([nome, n]) => (
        <li key={nome} className="aef-rhp__bar" title={`${nome}: ${n} (${pct(n, total)}%)`}>
          <span className="aef-rhp__bar-name">{nome}</span>
          <span className="aef-rhp__track" aria-hidden="true"><span style={{ width: `${(n / max) * 100}%` }} /></span>
          <span className="aef-rhp__bar-value">{n}<span>{pct(n, total)}%</span></span>
        </li>
      ))}
    </ul>
  );
}

// Who the volunteers are: age, gender, how they found AEF and sign-ups over time.
// Lives on top of Rede, folded: the summary line gives the main numbers and opens the charts.
export function RHPerfil() {
  const volunteers = useVoluntarios();
  const comCadastro = volunteers.filter(person => person.cadastradoEm);
  if (!comCadastro.length) return null; // the demo sample has no sign-up data

  const hoje = Date.now();
  const idades = comCadastro.map(person => idadeAtual(person, hoje)).filter(n => n !== null).sort((a, b) => a - b);
  const media = idades.length ? Math.round(idades.reduce((s, n) => s + n, 0) / idades.length) : null;
  const ultimos12 = comCadastro.filter(person => hoje - new Date(person.cadastradoEm).getTime() <= ANO_MS).length;

  const faixas = FAIXAS.map(([nome, min, max]) => [nome, idades.filter(n => n >= min && n <= max).length]);

  const comGenero = comCadastro.filter(person => person.genero);
  const generos = GENERO_OPCOES.map(([id, nome]) => [nome, comGenero.filter(person => person.genero === id).length]).filter(([, n]) => n > 0);
  const semGenero = comCadastro.length - comGenero.length;
  const maior = [...generos].sort((a, b) => b[1] - a[1])[0];

  const porTri = new Map();
  comCadastro.forEach(person => {
    const { key, label } = trimestre(person.cadastradoEm);
    porTri.set(key, { label, n: (porTri.get(key)?.n || 0) + 1 });
  });
  const tris = [...porTri.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, v]) => v).slice(-8);
  const maxTri = Math.max(...tris.map(t => t.n), 1);

  const origens = new Map();
  comCadastro.forEach(person => { const o = origemDe(person.comoConheceu); origens.set(o, (origens.get(o) || 0) + 1); });
  const origemItens = [...origens.entries()].sort((a, b) => b[1] - a[1]);

  const resumo = [
    `${comCadastro.length} na base`,
    media != null && `idade média ${media} anos`,
    maior && `${pct(maior[1], comGenero.length)}% ${maior[0].toLowerCase()}`,
    `${ultimos12} ${ultimos12 === 1 ? "novo" : "novos"} em 12 meses`,
  ].filter(Boolean).join(" · ");

  return (
    <details className="aef-rh__panel aef-rhp">
      <summary className="aef-rhp__summary">
        <span>
          <span className="aef-rh__h2">Perfil da rede</span>
          <span className="aef-rhp__resumo">{resumo}</span>
        </span>
        <span className="aef-rhp__toggle" aria-hidden="true" />
      </summary>
      <div className="aef-rhp__body">
        <div className="aef-rh__grid aef-rh__grid--half" style={{ marginTop: 0 }}>
          <section>
            <h3 className="aef-rhp__h3">Faixa etária hoje</h3>
            {idades.length ? <Barras itens={faixas} total={idades.length} rotulo="Voluntários por faixa etária" /> : <p className="aef-rh__hint">Ninguém informou a idade ainda.</p>}
          </section>
          <section>
            <h3 className="aef-rhp__h3">Gênero</h3>
            {generos.length ? <Barras itens={generos} total={comGenero.length} rotulo="Voluntários por gênero" /> : <p className="aef-rh__hint">Ninguém informou ainda.</p>}
            {semGenero > 0 && <p className="aef-rhp__note" style={{ marginTop: "var(--space-xs)" }}>{semGenero} sem gênero informado. Ele é preenchido quando a pessoa se inscreve numa ação.</p>}
          </section>
          <section>
            <h3 className="aef-rhp__h3">Como conheceram a AEF</h3>
            <Barras itens={origemItens} total={comCadastro.length} rotulo="Voluntários por origem" />
          </section>
          <section>
            <h3 className="aef-rhp__h3">Cadastros por trimestre</h3>
            <ol className="aef-rhp__cols" aria-label="Novos cadastros por trimestre">
              {tris.map(t => (
                <li key={t.label} className="aef-rhp__col" title={`${t.label}: ${t.n} cadastros`}>
                  <span className="aef-rhp__col-value">{t.n}</span>
                  <span className="aef-rhp__col-bar" style={{ height: `${(t.n / maxTri) * 100}%` }} aria-hidden="true" />
                  <span className="aef-rhp__col-label">{t.label}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
        <p className="aef-rhp__note">Idade pela data de nascimento quando a pessoa já se inscreveu numa ação; senão, estimada pela idade informada no cadastro do site.</p>
      </div>
    </details>
  );
}

export default RHPerfil;
