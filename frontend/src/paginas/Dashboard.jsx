import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { Barra, Carregando, Erro, LinhaEvolucao } from "../components";
import { useCarregar } from "../hooks";
import { classeBadge, classePct, fmtData, fmtPct } from "../utils";
import { useAuth } from "../auth";

export default function Dashboard() {
  const { usuario } = useAuth();
  const { dados: d, erro, carregando, recarregar } = useCarregar(() => api.dashboard());
  const [erroAcao, setErroAcao] = useState(null);

  async function abandonar() {
    if (!window.confirm("Abandonar a rodada em andamento? As respostas dela serão apagadas.")) return;
    setErroAcao(null);
    try {
      await api.apagarRodada(d.rodada_em_andamento);
      recarregar();
    } catch (e) {
      setErroAcao(e);
    }
  }

  if (carregando) return <Carregando />;
  if (erro) return <Erro erro={erro} aoTentarNovamente={recarregar} />;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Olá, {usuario?.username}! 👋</h1>
          <p className="mut">Veja como está a sua evolução nos estudos.</p>
        </div>
        <Link className="btn" to="/quizzes">▶ Novo quiz</Link>
      </div>

      {erroAcao && <Erro erro={erroAcao} />}

      {d.rodada_em_andamento && (
        <div className="card row-between" role="region" aria-label="Rodada em andamento">
          <div><strong>⏳ Você tem uma rodada em andamento.</strong><br /><span className="mut">Continue de onde parou.</span></div>
          <div className="actions" style={{ marginTop: 0 }}>
            <Link className="btn" to={`/rodada/${d.rodada_em_andamento}`}>Continuar rodada</Link>
            <button type="button" className="btn danger" onClick={abandonar}>Abandonar</button>
          </div>
        </div>
      )}

      <div className="grid">
        <div className="card stat-card"><div className="stat-icon" aria-hidden="true">🎯</div><div><div className="stat-label">Rodadas concluídas</div><div className="stat">{d.total_rodadas}</div></div></div>
        <div className="card stat-card"><div className={`stat-icon ${d.total_rodadas ? classeBadge(d.media) : "warn"}`} aria-hidden="true">📈</div><div><div className="stat-label">Aproveitamento médio</div><div className="stat">{fmtPct(d.media)}</div></div></div>
        <div className="card stat-card"><div className="stat-icon warn" aria-hidden="true">🔁</div><div><div className="stat-label">Perguntas para revisar</div><div className="stat">{d.revisar_total}</div>{d.revisar_total > 0 && <Link to="/quizzes">Revisar agora →</Link>}</div></div>
      </div>

      {d.evolucao.length > 0 && (
        <div className="card"><h2 style={{ fontSize: "1.05rem" }}>Evolução do aproveitamento</h2><LinhaEvolucao pontos={d.evolucao} /></div>
      )}

      <div className="grid two">
        <div className="card">
          <h2 style={{ fontSize: "1.05rem" }}>🕘 Últimas rodadas</h2>
          {d.ultimas.length === 0 && <p className="mut">Nenhuma rodada ainda. Comece um quiz!</p>}
          {d.ultimas.map((t) => (
            <div className="row" key={t.id}>
              <Link to={`/resultado/${t.id}`}><strong>{t.rotulo}</strong> <span className="mut">· {fmtData(t.finalizado_em)}</span></Link>
              <span className={`badge ${classeBadge(t.percentual)}`}>{fmtPct(t.percentual)}</span>
            </div>
          ))}
        </div>
        <div className="card">
          <h2 style={{ fontSize: "1.05rem" }}>⚠️ Dificuldades recorrentes</h2>
          {d.dificuldades.length === 0 && <p className="mut">Sem dados suficientes ainda.</p>}
          {d.dificuldades.map((x) => (
            <div key={x.assunto}>
              <div className="row"><span>{x.assunto}</span><span className="mut">{x.acertos}/{x.total} · {fmtPct(x.percentual)}</span></div>
              <Barra valor={x.percentual} classe={classePct(x.percentual)} rotulo={`Aproveitamento em ${x.assunto}`} />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
