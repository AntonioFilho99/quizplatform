import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Dashboard from "../paginas/Dashboard";
import Historico from "../paginas/Historico";
import Resultado from "../paginas/Resultado";
import { erroApi, renderizar } from "./ajudas";

vi.mock("../api", async (original) => {
  const real = await original();
  return { ...real, api: { dashboard: vi.fn(), apagarRodada: vi.fn(), resultado: vi.fn(), iniciarRodada: vi.fn(), historico: vi.fn(), categorias: vi.fn(), explicarIA: vi.fn() } };
});
import { api } from "../api";

beforeEach(() => vi.clearAllMocks());

const RESUMO = (id, pct) => ({ id, rotulo: "Matemática · Medidas de Dispersão", categoria: "Matemática", categoria_id: 1, assunto: "Medidas de Dispersão", modo: "normal", iniciado_em: "2026-11-20T10:00:00Z", finalizado_em: "2026-11-20T10:05:00Z", finalizada: true, total: 10, acertos: 7, erros: 3, percentual: pct });

describe("Dashboard", () => {
  const DASH = { total_rodadas: 2, media: 72.5, revisar_total: 3, rodada_em_andamento: 9, ultimas: [RESUMO(1, 80), RESUMO(2, 65)], dificuldades: [{ assunto: "Estatística", acertos: 1, total: 4, percentual: 25 }], evolucao: [{ data: "2026-11-19T10:00:00Z", percentual: 65 }, { data: "2026-11-20T10:00:00Z", percentual: 80 }] };

  it("mostra números, gráfico, dificuldades e a rodada em andamento", async () => {
    api.dashboard.mockResolvedValue(DASH);
    renderizar(<Dashboard />);
    expect(await screen.findByText("72,5%")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Continuar rodada" })).toHaveAttribute("href", "/rodada/9");
    expect(screen.getByRole("img", { name: /de 65% para 80%/ })).toBeInTheDocument();
    const barra = screen.getByRole("progressbar", { name: "Aproveitamento em Estatística" });
    expect(barra).toHaveAttribute("aria-valuenow", "25");
  });

  it("abandona a rodada em andamento só depois de confirmar", async () => {
    const u = userEvent.setup();
    api.dashboard.mockResolvedValue(DASH);
    api.apagarRodada.mockResolvedValue(null);
    const confirmar = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    renderizar(<Dashboard />);
    await u.click(await screen.findByRole("button", { name: "Abandonar" }));
    expect(api.apagarRodada).not.toHaveBeenCalled();
    await u.click(screen.getByRole("button", { name: "Abandonar" }));
    expect(api.apagarRodada).toHaveBeenCalledWith(9);
    expect(confirmar).toHaveBeenCalledTimes(2);
  });

  it("mostra mensagens de vazio para quem ainda não jogou", async () => {
    api.dashboard.mockResolvedValue({ total_rodadas: 0, media: 0, revisar_total: 0, rodada_em_andamento: null, ultimas: [], dificuldades: [], evolucao: [] });
    renderizar(<Dashboard />);
    expect(await screen.findByText("Nenhuma rodada ainda. Comece um quiz!")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Continuar rodada" })).not.toBeInTheDocument();
  });
});

describe("Resultado", () => {
  const RES = { id: 5, rotulo: "Matemática", categoria: { id: 1, nome: "Matemática" }, assunto: null, modo: "normal", iniciado_em: "2026-11-20T10:00:00Z", finalizado_em: "2026-11-20T10:05:00Z", total: 2, acertos: 1, erros: 1, percentual: 50,
    analise: { por_assunto: [{ assunto: "Média", acertos: 1, erros: 1, total: 2, percentual: 50 }], diagnostico: "Desempenho intermediário.", recomendacoes: "Continue praticando.", variacao: -12.5 },
    respostas: [{ item_id: 11, numero: 1, pergunta: "Média de 4 e 8?", assunto: "Média", escolhida: "6", correta: "6", acertou: true, explicacao: "", explicacao_ia: "" },
      { item_id: 12, numero: 2, pergunta: "Mediana de 1, 3, 9?", assunto: "Média", escolhida: "9", correta: "3", acertou: false, explicacao: "Valor central.", explicacao_ia: "A mediana é o valor do meio." }] };

  it("mostra o resumo, a análise, a revisão e uma explicação de IA já salva", async () => {
    api.resultado.mockResolvedValue(RES);
    renderizar(<Resultado />, { caminho: "/resultado/5", rota: "/resultado/:id" });
    expect(await screen.findByRole("img", { name: "Aproveitamento de 50%" })).toBeInTheDocument();
    expect(screen.getByText(/▼/)).toHaveTextContent("-12,5 pts");
    expect(screen.getByText("Desempenho intermediário.")).toBeInTheDocument();
    expect(screen.getByText("Correta: 3")).toBeInTheDocument();
    expect(screen.getByText("A mediana é o valor do meio.")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "✨ Explicar com IA" })).toHaveLength(1); // só no item sem explicação
  });

  it("inicia a revisão de erros da categoria", async () => {
    const u = userEvent.setup();
    api.resultado.mockResolvedValue(RES);
    api.iniciarRodada.mockResolvedValue({ id: 99 });
    renderizar(<Resultado />, { caminho: "/resultado/5", rota: "/resultado/:id", extras: { "/rodada/99": "Rodada de revisão" } });
    await u.click(await screen.findByRole("button", { name: "🔁 Revisar meus erros" }));
    expect(api.iniciarRodada).toHaveBeenCalledWith({ categoria: 1, modo: "revisao" });
    expect(await screen.findByText("Rodada de revisão")).toBeInTheDocument();
  });

  it("não oferece revisão quando não houve erros e volta à rodada se ela ainda está em andamento", async () => {
    api.resultado.mockResolvedValueOnce({ ...RES, erros: 0, acertos: 2, percentual: 100, analise: { ...RES.analise, variacao: null }, respostas: [] });
    const { unmount } = renderizar(<Resultado />, { caminho: "/resultado/5", rota: "/resultado/:id" });
    await screen.findByRole("img", { name: "Aproveitamento de 100%" });
    expect(screen.queryByRole("button", { name: /Revisar meus erros/ })).not.toBeInTheDocument();
    unmount();
    api.resultado.mockRejectedValueOnce(erroApi(409, { detail: "Esta rodada ainda está em andamento." }));
    renderizar(<Resultado />, { caminho: "/resultado/5", rota: "/resultado/:id", extras: { "/rodada/5": "Voltou para a rodada" } });
    expect(await screen.findByText("Voltou para a rodada")).toBeInTheDocument();
  });
});

describe("Histórico", () => {
  const pagina = (n, count) => ({ count, next: null, previous: null, results: Array.from({ length: n }, (_, i) => RESUMO(i + 1, 70)) });

  beforeEach(() => api.categorias.mockResolvedValue([{ id: 1, nome: "Matemática" }, { id: 2, nome: "Algoritmos" }]));

  it("lista, filtra por categoria e pagina", async () => {
    const u = userEvent.setup();
    api.historico.mockResolvedValue(pagina(10, 25));
    renderizar(<Historico />, { caminho: "/historico", rota: "/historico" });
    expect(await screen.findByText("Página 1 de 3")).toBeInTheDocument();
    expect(api.historico).toHaveBeenLastCalledWith({ page: 1, categoria: "" });

    await u.click(screen.getByRole("button", { name: "Próxima →" }));
    expect(await screen.findByText("Página 2 de 3")).toBeInTheDocument();
    expect(api.historico).toHaveBeenLastCalledWith({ page: 2, categoria: "" });

    await u.selectOptions(await screen.findByLabelText("Filtrar por categoria"), "2");
    expect(await screen.findByText("Página 1 de 3")).toBeInTheDocument(); // filtro volta à página 1
    expect(api.historico).toHaveBeenLastCalledWith({ page: 1, categoria: "2" });
  });

  it("apaga uma rodada somente após confirmação e recarrega a lista", async () => {
    const u = userEvent.setup();
    api.historico.mockResolvedValue(pagina(2, 2));
    api.apagarRodada.mockResolvedValue(null);
    vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    renderizar(<Historico />, { caminho: "/historico", rota: "/historico" });
    const linhas = await screen.findAllByRole("row");
    const apagar = within(linhas[1]).getByRole("button", { name: /Apagar a rodada/ });
    await u.click(apagar);
    expect(api.apagarRodada).not.toHaveBeenCalled();
    await u.click(apagar);
    expect(api.apagarRodada).toHaveBeenCalledWith(1);
    expect(api.historico.mock.calls.length).toBeGreaterThan(1); // recarregou
  });

  it("mostra a tabela vazia", async () => {
    api.historico.mockResolvedValue(pagina(0, 0));
    renderizar(<Historico />, { caminho: "/historico", rota: "/historico" });
    expect(await screen.findByText("Nenhuma rodada concluída.")).toBeInTheDocument();
  });
});
