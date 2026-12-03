import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { Carregando, Erro } from "../components";
import { useCarregar } from "../hooks";
import { plural } from "../utils";

const QUANTIDADES = [5, 10, 15, 20];

function CartaoCategoria({ categoria, aoIniciar }) {
  const [assunto, setAssunto] = useState("");
  const [quantidade, setQuantidade] = useState(10);
  const [enviando, setEnviando] = useState("");
  const [erro, setErro] = useState(null);
  const idAssunto = `assunto-${categoria.id}`;
  const idQtd = `qtd-${categoria.id}`;

  async function iniciar(modo) {
    setErro(null);
    setEnviando(modo);
    try {
      await aoIniciar({ categoria: categoria.id, modo, quantidade, ...(assunto ? { assunto: Number(assunto) } : {}) });
    } catch (e) {
      setErro(e);
      setEnviando("");
    }
  }

  return (
    <article className="card hover cat-card" aria-labelledby={`cat-${categoria.id}`}>
      <div className="cat-icon" aria-hidden="true">{categoria.icone}</div>
      <h2 id={`cat-${categoria.id}`} style={{ fontSize: "1.1rem" }}>{categoria.nome}</h2>
      <div className="chips">{categoria.assuntos.map((a) => <span className="chip" key={a.id}>{a.nome}</span>)}</div>
      <div className="count">{categoria.total_perguntas} {plural(categoria.total_perguntas, "pergunta", "perguntas")}</div>
      <div className="cat-form">
        <label htmlFor={idAssunto}>Assunto
          <select id={idAssunto} value={assunto} onChange={(e) => setAssunto(e.target.value)}>
            <option value="">Todos os assuntos</option>
            {categoria.assuntos.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
          </select>
        </label>
        <label htmlFor={idQtd}>Quantidade de perguntas
          <select id={idQtd} value={quantidade} onChange={(e) => setQuantidade(Number(e.target.value))}>
            {QUANTIDADES.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        {erro && <div className="msg" role="alert"><p>{erro.message}</p></div>}
        <div className="cat-btns">
          <button type="button" className="btn block" disabled={Boolean(enviando)} onClick={() => iniciar("normal")}>
            {enviando === "normal" ? "Iniciando…" : "Iniciar quiz"}
          </button>
          {categoria.revisar > 0 && (
            <button type="button" className="btn sec block" disabled={Boolean(enviando)} onClick={() => iniciar("revisao")}>
              {enviando === "revisao" ? "Iniciando…" : `🔁 Revisar erros (${categoria.revisar})`}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export default function Categorias() {
  const navigate = useNavigate();
  const { dados, erro, carregando, recarregar } = useCarregar(() => api.categorias());

  async function iniciar(dadosRodada) {
    const rodada = await api.iniciarRodada(dadosRodada);
    navigate(`/rodada/${rodada.id}`);
  }

  if (carregando) return <Carregando />;
  if (erro) return <Erro erro={erro} aoTentarNovamente={recarregar} />;

  return (
    <>
      <div className="page-head"><div><h1>Escolha uma categoria</h1><p className="mut">Cada rodada sorteia perguntas da categoria selecionada.</p></div></div>
      {dados.length === 0 && <p className="mut">Nenhuma categoria cadastrada ainda.</p>}
      <div className="grid">
        {dados.map((c) => <CartaoCategoria key={c.id} categoria={c} aoIniciar={iniciar} />)}
      </div>
    </>
  );
}
