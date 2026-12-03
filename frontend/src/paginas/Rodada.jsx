import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import { Barra, Carregando, Erro } from "../components";
import ExplicacaoIA from "../ExplicacaoIA";
import { LETRAS } from "../utils";

export default function Rodada() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [estado, setEstado] = useState(null);
  const [erroCarga, setErroCarga] = useState(null);
  const [tentativa, setTentativa] = useState(0);
  const [selecionada, setSelecionada] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const tituloRef = useRef(null);
  const feedbackRef = useRef(null);

  // Sempre busca o estado no servidor: assim recarregar a página retoma a rodada de onde parou.
  useEffect(() => {
    let ativo = true;
    setErroCarga(null);
    api.rodada(id)
      .then((e) => {
        if (!ativo) return;
        if (e.finalizada || !e.pergunta) navigate(`/resultado/${id}`, { replace: true });
        else setEstado(e);
      })
      .catch((e) => ativo && setErroCarga(e));
    return () => {
      ativo = false;
    };
  }, [id, tentativa, navigate]);

  // Atalhos de teclado: A, B, C, D... escolhem a alternativa.
  const alternativas = estado?.pergunta?.pergunta.alternativas ?? [];
  useEffect(() => {
    if (feedback || alternativas.length === 0) return undefined;
    const aoTeclar = (ev) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.key.length !== 1) return;
      const i = LETRAS.toLowerCase().indexOf(ev.key.toLowerCase());
      if (i > -1 && alternativas[i]) setSelecionada(alternativas[i].id);
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [feedback, alternativas]);

  // Foco: leva o leitor de tela para o resultado da resposta ou para a nova pergunta.
  useEffect(() => {
    if (feedback) feedbackRef.current?.focus();
    else tituloRef.current?.focus();
  }, [feedback, estado?.pergunta?.item_id]);

  async function responder(e) {
    e.preventDefault();
    if (selecionada == null || enviando) return;
    setEnviando(true);
    setErroEnvio(null);
    try {
      setFeedback(await api.responder(id, selecionada));
    } catch (err) {
      if (err.status === 409) navigate(`/resultado/${id}`, { replace: true });
      else setErroEnvio(err);
    } finally {
      setEnviando(false);
    }
  }

  function proxima() {
    if (feedback.finalizada) {
      navigate(`/resultado/${id}`);
      return;
    }
    setEstado((e) => ({ ...e, respondidas: feedback.respondidas, acertos: feedback.acertos, erros: feedback.erros, pergunta: feedback.proxima }));
    setFeedback(null);
    setSelecionada(null);
  }

  if (erroCarga) return <Erro erro={erroCarga} aoTentarNovamente={() => setTentativa((t) => t + 1)} />;
  if (!estado) return <Carregando texto="Carregando a rodada…" />;

  const p = estado.pergunta.pergunta;
  const respondidas = feedback ? feedback.respondidas : estado.respondidas;
  const acertos = feedback ? feedback.acertos : estado.acertos;
  const erros = feedback ? feedback.erros : estado.erros;

  return (
    <div className="quiz">
      <div className="quiz-head">
        <span className="badge">{estado.rotulo}</span>
        <span className="mut">
          Pergunta <strong>{estado.pergunta.numero}</strong> de {estado.total} · <span className="ok">✔ {acertos}</span> · <span className="err">✘ {erros}</span>
        </span>
      </div>
      <Barra valor={(respondidas / estado.total) * 100} rotulo="Progresso da rodada" />

      <div className="card question">
        <span className="chip">{p.assunto}</span>
        <h1 ref={tituloRef} tabIndex={-1} className="titulo-pagina" style={{ fontSize: "1.4rem" }}>{p.texto}</h1>

        {feedback ? (
          <>
            <div ref={feedbackRef} tabIndex={-1} role="status" className={`banner ${feedback.correta ? "ok" : "err"}`}>
              <span className="banner-icon" aria-hidden="true">{feedback.correta ? "✔" : "✘"}</span>
              <div>
                <strong>{feedback.correta ? "Você acertou!" : "Você errou"}</strong>
                {feedback.correta ? "Muito bem, continue assim." : "Veja a resposta correta abaixo."}
              </div>
            </div>
            {alternativas.map((a, i) => {
              const certa = a.id === feedback.alternativa_correta;
              const escolhida = a.id === selecionada;
              return (
                <div key={a.id} className={`opt static ${certa ? "good" : escolhida ? "bad" : ""}`}>
                  <span className="letter" aria-hidden="true">{certa ? "✔" : escolhida ? "✘" : LETRAS[i]}</span>
                  <span>
                    {a.texto}
                    {escolhida && <span className="sr-only"> (sua resposta)</span>}
                    {certa && <span className="sr-only"> (alternativa correta)</span>}
                  </span>
                </div>
              );
            })}
            {feedback.explicacao && <div className="explain">💡 {feedback.explicacao}</div>}
            <ExplicacaoIA key={feedback.item_id} respostaId={feedback.item_id} />
            <button type="button" className="btn block" style={{ marginTop: "1.2rem" }} onClick={proxima}>
              {feedback.finalizada ? "Ver resultado final 🏁" : "Próxima pergunta →"}
            </button>
          </>
        ) : (
          <form onSubmit={responder}>
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="sr-only">Escolha uma alternativa</legend>
              {alternativas.map((a, i) => (
                <label className="opt" key={a.id}>
                  <input type="radio" name="alternativa" value={a.id} checked={selecionada === a.id} onChange={() => setSelecionada(a.id)} />
                  <span className="letter" aria-hidden="true">{LETRAS[i]}</span>
                  <span>{a.texto}</span>
                </label>
              ))}
            </fieldset>
            {erroEnvio && <Erro erro={erroEnvio} />}
            <button className="btn block" style={{ marginTop: "1rem" }} disabled={selecionada == null || enviando}>
              {enviando ? "Enviando…" : estado.respondidas + 1 === estado.total ? "Finalizar ✓" : "Responder →"}
            </button>
            <p className="hint">Dica: use as teclas A, B, C, D para selecionar. <Link to="/">Sair da rodada</Link> (você pode continuar depois).</p>
          </form>
        )}
      </div>
    </div>
  );
}
