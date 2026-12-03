import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Categorias from "../paginas/Categorias";
import { erroApi, renderizar } from "./ajudas";

vi.mock("../api", async (original) => {
  const real = await original();
  return { ...real, api: { categorias: vi.fn(), iniciarRodada: vi.fn() } };
});
import { api } from "../api";

const CATEGORIAS = [
  { id: 1, nome: "Matemática", icone: "📐", total_perguntas: 66, revisar: 4, assuntos: [{ id: 5, nome: "Medidas de Dispersão" }, { id: 6, nome: "Média, Moda e Mediana" }] },
  { id: 2, nome: "Algoritmos", icone: "🧮", total_perguntas: 1, revisar: 0, assuntos: [{ id: 9, nome: "Recursão" }] },
];

beforeEach(() => {
  vi.clearAllMocks();
  api.categorias.mockResolvedValue(CATEGORIAS);
});

describe("Categorias", () => {
  it("lista as categorias e só oferece revisão quando há erros pendentes", async () => {
    renderizar(<Categorias />, { caminho: "/quizzes", rota: "/quizzes" });
    expect(await screen.findByRole("heading", { name: "Matemática" })).toBeInTheDocument();
    expect(screen.getByText("66 perguntas")).toBeInTheDocument();
    expect(screen.getByText("1 pergunta")).toBeInTheDocument(); // singular
    expect(screen.getAllByRole("button", { name: /Revisar erros/ })).toHaveLength(1);
    expect(screen.getByRole("button", { name: "🔁 Revisar erros (4)" })).toBeInTheDocument();
  });

  it("inicia a rodada com o assunto e a quantidade escolhidos e abre a rodada", async () => {
    const u = userEvent.setup();
    api.iniciarRodada.mockResolvedValue({ id: 77 });
    renderizar(<Categorias />, { caminho: "/quizzes", rota: "/quizzes", extras: { "/rodada/77": "Tela da rodada 77" } });
    const cartao = (await screen.findByRole("heading", { name: "Matemática" })).closest("article");
    await u.selectOptions(within(cartao).getByLabelText("Assunto"), "5");
    await u.selectOptions(within(cartao).getByLabelText("Quantidade de perguntas"), "15");
    await u.click(within(cartao).getByRole("button", { name: "Iniciar quiz" }));
    expect(api.iniciarRodada).toHaveBeenCalledWith({ categoria: 1, modo: "normal", quantidade: 15, assunto: 5 });
    expect(await screen.findByText("Tela da rodada 77")).toBeInTheDocument();
  });

  it("inicia a revisão de erros e mostra a mensagem do servidor quando não há perguntas", async () => {
    const u = userEvent.setup();
    api.iniciarRodada.mockRejectedValue(erroApi(409, { detail: "Você não tem erros pendentes para revisar aqui." }));
    renderizar(<Categorias />, { caminho: "/quizzes", rota: "/quizzes" });
    await u.click(await screen.findByRole("button", { name: /Revisar erros/ }));
    expect(api.iniciarRodada).toHaveBeenCalledWith({ categoria: 1, modo: "revisao", quantidade: 10 });
    expect(await screen.findByRole("alert")).toHaveTextContent("Você não tem erros pendentes");
  });

  it("mostra erro de carregamento com botão para tentar de novo", async () => {
    const u = userEvent.setup();
    api.categorias.mockRejectedValueOnce(erroApi(0, null)).mockResolvedValueOnce(CATEGORIAS);
    renderizar(<Categorias />, { caminho: "/quizzes", rota: "/quizzes" });
    expect(await screen.findByRole("alert")).toHaveTextContent("conectar ao servidor");
    await u.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(await screen.findByRole("heading", { name: "Matemática" })).toBeInTheDocument();
  });
});
