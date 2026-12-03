import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { Carregando, Erro } from "../components";
import { useCarregar } from "../hooks";
import { classeBadge, fmtData, fmtPct } from "../utils";

const POR_PAGINA = 10;

export default function Historico() {
  const [pagina, setPagina] = useState(1);
  const [categoria, setCategoria] = useState("");
  const [erroAcao, setErroAcao] = useState(null);
  const cats = useCarregar(() => api.categorias());
  const { dados, erro, carregando, recarregar } = useCarregar(() => api.historico({ page: pagina, categoria }), [pagina, categoria]);

  const totalPaginas = dados ? Math.max(1, Math.ceil(dados.count / POR_PAGINA)) : 1;

  async function apagar(rodada) {
    if (!window.confirm(`Apagar a rodada "${rodada.rotulo}" de ${fmtData(rodada.finalizado_em)}? Isso não pode ser desfeito.`)) return;
    setErroAcao(null);
    try {
      await api.apagarRodada(rodada.id);
      if (dados.results.length === 1 && pagina > 1) setPagina((p) => p - 1);
      else recarregar();
    } catch (e) {
      setErroAcao(e);
    }
  }

  return (
    <>
      <div className="page-head"><div><h1>Histórico</h1><p className="mut">Todas as suas rodadas concluídas.</p></div></div>

      <div className="card filter">
        <div>
          <label htmlFor="filtro-categoria">Filtrar por categoria</label>
          <select id="filtro-categoria" value={categoria} onChange={(e) => { setCategoria(e.target.value); setPagina(1); }}>
            <option value="">Todas</option>
            {(cats.dados ?? []).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </div>
      </div>

      {erroAcao && <Erro erro={erroAcao} />}
      {carregando && <Carregando />}
      {erro && <Erro erro={erro} aoTentarNovamente={recarregar} />}

      {dados && (
        <div className="card table-wrap">
          <table>
            <caption className="sr-only">Rodadas concluídas, da mais recente para a mais antiga</caption>
            <thead>
              <tr><th scope="col">Data</th><th scope="col">Quiz</th><th scope="col">Acertos</th><th scope="col">Erros</th><th scope="col">Aproveitamento</th><th scope="col">Ações</th></tr>
            </thead>
            <tbody>
              {dados.results.length === 0 && <tr><td colSpan="6" className="mut">Nenhuma rodada concluída.</td></tr>}
              {dados.results.map((t) => (
                <tr key={t.id}>
                  <td>{fmtData(t.finalizado_em)}</td>
                  <td>{t.rotulo}</td>
                  <td className="ok">{t.acertos}</td>
                  <td className="err">{t.erros}</td>
                  <td><span className={`badge ${classeBadge(t.percentual)}`}>{fmtPct(t.percentual)}</span></td>
                  <td>
                    <Link to={`/resultado/${t.id}`}>Detalhes</Link>{" "}
                    <button type="button" className="btn danger sm" onClick={() => apagar(t)} aria-label={`Apagar a rodada ${t.rotulo} de ${fmtData(t.finalizado_em)}`}>Apagar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {totalPaginas > 1 && (
            <nav className="pager" aria-label="Paginação">
              <button type="button" className="btn ghost sm" disabled={pagina <= 1} onClick={() => setPagina((p) => p - 1)}>← Anterior</button>
              <span aria-live="polite">Página {pagina} de {totalPaginas}</span>
              <button type="button" className="btn ghost sm" disabled={pagina >= totalPaginas} onClick={() => setPagina((p) => p + 1)}>Próxima →</button>
            </nav>
          )}
        </div>
      )}
    </>
  );
}
