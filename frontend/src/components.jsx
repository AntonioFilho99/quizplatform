import { corAnel, fmtData, fmtPct } from "./utils";

export function Carregando({ texto = "Carregando…" }) {
  return (
    <div className="loading" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      {texto}
    </div>
  );
}

export function Erro({ erro, aoTentarNovamente }) {
  return (
    <div className="msg" role="alert">
      <p>{erro?.message || "Algo deu errado."}</p>
      {aoTentarNovamente && (
        <button type="button" className="btn sm" onClick={aoTentarNovamente}>
          Tentar novamente
        </button>
      )}
    </div>
  );
}

/** Barra de progresso acessível. `classe`: "", "good", "mid" ou "bad". */
export function Barra({ valor, classe = "", rotulo }) {
  const v = Math.max(0, Math.min(100, Number(valor) || 0));
  return (
    <div className={`bar ${classe}`} role="progressbar" aria-label={rotulo} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)}>
      <i style={{ width: `${v}%` }} />
    </div>
  );
}

/** Anel com o percentual de aproveitamento. */
export function Anel({ valor }) {
  return (
    <div className="ring" style={{ "--p": Number(valor) || 0, "--ring-color": corAnel(valor) }} role="img" aria-label={`Aproveitamento de ${fmtPct(valor)}`}>
      <div>
        <span>
          {fmtPct(valor)}
          <small>aproveitamento</small>
        </span>
      </div>
    </div>
  );
}

/** Gráfico de linha (SVG, sem bibliotecas) da evolução do aproveitamento. */
export function LinhaEvolucao({ pontos }) {
  const L = 640, A = 220, ml = 36, mr = 12, mt = 12, mb = 28;
  const n = pontos.length;
  const x = (i) => (n === 1 ? (ml + L - mr) / 2 : ml + (i * (L - ml - mr)) / (n - 1));
  const y = (v) => mt + (1 - Math.max(0, Math.min(100, v)) / 100) * (A - mt - mb);
  const coords = pontos.map((p, i) => [x(i), y(p.percentual)]);
  const linha = coords.map(([cx, cy]) => `${cx},${cy}`).join(" ");
  const area = `${ml},${y(0)} ${linha} ${coords[n - 1][0]},${y(0)}`;
  const primeiro = pontos[0], ultimo = pontos[n - 1];
  const descricao = `Evolução do aproveitamento em ${n} rodada${n > 1 ? "s" : ""}: de ${fmtPct(primeiro.percentual)} para ${fmtPct(ultimo.percentual)}.`;
  return (
    <svg className="chart" viewBox={`0 0 ${L} ${A}`} role="img" aria-label={descricao}>
      {[0, 50, 100].map((v) => (
        <g key={v}>
          <line className="grade" x1={ml} x2={L - mr} y1={y(v)} y2={y(v)} />
          <text x={ml - 6} y={y(v) + 4} textAnchor="end">{v}%</text>
        </g>
      ))}
      {n > 1 && <polygon className="area" points={area} />}
      <polyline className="linha" points={linha} />
      {coords.map(([cx, cy], i) => (
        <circle key={i} className="ponto" cx={cx} cy={cy} r="4">
          <title>{`${fmtData(pontos[i].data)}: ${fmtPct(pontos[i].percentual)}`}</title>
        </circle>
      ))}
      <text x={ml} y={A - 8}>{fmtData(primeiro.data).split(" ")[0]}</text>
      {n > 1 && <text x={L - mr} y={A - 8} textAnchor="end">{fmtData(ultimo.data).split(" ")[0]}</text>}
    </svg>
  );
}
