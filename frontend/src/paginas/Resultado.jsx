import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import { Anel, Barra, Carregando, Erro } from "../components";
import ExplicacaoIA from "../ExplicacaoIA";
import { useCarregar } from "../hooks";
import { classePct, fmtData, fmtPct, plural } from "../utils";

export default function Resultado() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { dados: r, erro, carregando, recarregar } = useCarregar(() => api.resultado(id), [id]);
  const [erroAcao, setErroAcao] = useState(null);
  const [iniciando, setIniciando] = useState(false);

  // Rodada ainda em andamento: volta para as perguntas.
  useEffect(() => {
    if (erro?.status === 409) navigate(`/rodada/${id}`, { replace: true });
  }, [erro, id, navigate]);

  async function revisar() {
    setIniciando(true);
    setErroAcao(null);
    try {
      const nova = await api.iniciarRodada({ categoria: r.categoria.id, modo: "revisao" });
      navigate(`/rodada/${nova.id}`);
    } catch (e) {
      setErroAcao(e);
      setIniciando(false);
    }
  }

  if (carregando) return <Carregando />;
  if (erro) return erro.status === 409 ? <Carregando /> : <Erro erro={erro} aoTentarNovamente={recarregar} />;

  const v = r.analise.variacao;
  return (
    <>
      <div className="page-head"><div><h1>Resultado</h1><p className="mut">{r.rotulo} · {fmtData(r.finalizado_em)}</p></div></div>

      <div className="card hero">
        <Anel valor={r.percentual} />
        <div className="nums">
          <div><div className="stat-label">Acertos</div><div className="stat ok">{r.acertos}</div></div>
          <div><div className="stat-label">Erros</div><div className="stat err">{r.erros}</div></div>
          <div><div className="stat-label">Perguntas</div><div className="stat">{r.total}</div></div>
          {v !== null && (
            <div>
              <div className="stat-label">vs. rodada anterior</div>
              <div className={`stat ${v >= 0 ? "ok" : "err"}`}>{v >= 0 ? "▲" : "▼"} {v.toLocaleString("pt-BR", { signDisplay: "always", maximumFractionDigits: 1 })} pts</div>
            </div>
          )}
        </div>
      </div>

      <div className="card diag">
        <h2 style={{ fontSize: "1.05rem" }}>🩺 Diagnóstico</h2>
        <p>{r.analise.diagnostico}</p>
        <p><strong>📚 Recomendação:</strong> {r.analise.recomendacoes}</p>
      </div>

      <div className="card">
        <h2 style={{ fontSize: "1.05rem" }}>Desempenho por assunto</h2>
        {r.analise.por_assunto.map((x) => (
          <div key={x.assunto}>
            <div className="row">
              <strong>{x.assunto}</strong>
              <span className="mut">{x.acertos} {plural(x.acertos, "acerto", "acertos")} · {x.erros} {plural(x.erros, "erro", "erros")} · <strong>{fmtPct(x.percentual)}</strong></span>
            </div>
            <Barra valor={x.percentual} classe={classePct(x.percentual)} rotulo={`Aproveitamento em ${x.assunto}`} />
          </div>
        ))}
      </div>

      <div className="card">
        <h2 style={{ fontSize: "1.05rem" }}>Revisão das respostas</h2>
        {r.respostas.map((x) => (
          <div key={x.item_id} className={`review ${x.acertou ? "ok" : "err"}`}>
            <p><strong>{x.numero}. {x.pergunta}</strong> <span className="chip">{x.assunto}</span></p>
            {x.acertou ? (
              <p className="ok"><span aria-hidden="true">✔</span> <span className="sr-only">Você acertou: </span>{x.escolhida}</p>
            ) : (
              <>
                <p className="err"><span aria-hidden="true">✘</span> <span className="sr-only">Sua resposta: </span>{x.escolhida}</p>
                <p className="ok">Correta: {x.correta}</p>
              </>
            )}
            {x.explicacao && <p className="mut">💡 {x.explicacao}</p>}
            <ExplicacaoIA respostaId={x.item_id} inicial={x.explicacao_ia} />
          </div>
        ))}
      </div>

      {erroAcao && <Erro erro={erroAcao} />}
      <div className="actions">
        {r.erros > 0 && <button type="button" className="btn" onClick={revisar} disabled={iniciando}>{iniciando ? "Iniciando…" : "🔁 Revisar meus erros"}</button>}
        <Link className="btn sec" to="/quizzes">▶ Novo quiz</Link>
        <Link className="btn sec" to="/historico">Ver histórico</Link>
      </div>
    </>
  );
}
