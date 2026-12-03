import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Rodada from "../paginas/Rodada";
import { erroApi, renderizar } from "./ajudas";

vi.mock("../api", async (original) => {
  const real = await original();
  return { ...real, api: { rodada: vi.fn(), responder: vi.fn(), explicarIA: vi.fn() } };
});
import { api } from "../api";

const pergunta = (itemId, numero, texto) => ({
  item_id: itemId, numero,
  pergunta: { id: itemId * 10, texto, assunto: "Python", alternativas: [{ id: 1, texto: "list" }, { id: 2, texto: "dict" }, { id: 3, texto: "tuple" }, { id: 4, texto: "set" }] },
});
const ESTADO = { id: 7, rotulo: "Programação", total: 2, respondidas: 0, acertos: 0, erros: 0, finalizada: false, pergunta: pergunta(100, 1, "Qual estrutura é imutável?") };

function abrir() {
  return renderizar(<Rodada />, { caminho: "/rodada/7", rota: "/rodada/:id", extras: { "/resultado/7": "Tela de resultado" } });
}

beforeEach(() => {
  vi.clearAllMocks();
  api.rodada.mockResolvedValue(ESTADO);
});

describe("Rodada", () => {
  it("mostra a pergunta, só permite responder após escolher e dá o feedback na hora", async () => {
    const u = userEvent.setup();
    api.responder.mockResolvedValue({ correta: true, alternativa_correta: 3, explicacao: "Tuplas não mudam.", item_id: 100, total: 2, respondidas: 1, acertos: 1, erros: 0, finalizada: false, proxima: pergunta(101, 2, "O que `len([1,2,3])` retorna?") });
    abrir();
    expect(await screen.findByRole("heading", { name: "Qual estrutura é imutável?" })).toBeInTheDocument();
    const enviar = screen.getByRole("button", { name: "Responder →" });
    expect(enviar).toBeDisabled();

    await u.click(screen.getByRole("radio", { name: /tuple/ }));
    await u.click(enviar);
    expect(api.responder).toHaveBeenCalledWith("7", 3);
    expect(await screen.findByRole("status")).toHaveTextContent("Você acertou!");
    expect(screen.getByText(/Tuplas não mudam/)).toBeInTheDocument();

    await u.click(screen.getByRole("button", { name: "Próxima pergunta →" }));
    expect(await screen.findByRole("heading", { name: /len\(\[1,2,3\]\)/ })).toBeInTheDocument();
    expect(screen.getByText(/Pergunta/)).toHaveTextContent("Pergunta 2 de 2");
    expect(screen.getByRole("button", { name: "Finalizar ✓" })).toBeDisabled(); // última pergunta, nada selecionado
  });

  it("mostra a resposta correta quando o aluno erra e vai ao resultado na última pergunta", async () => {
    const u = userEvent.setup();
    api.responder.mockResolvedValue({ correta: false, alternativa_correta: 3, explicacao: "", item_id: 100, total: 2, respondidas: 2, acertos: 0, erros: 2, finalizada: true, proxima: null });
    abrir();
    await u.click(await screen.findByRole("radio", { name: /list/ }));
    await u.click(screen.getByRole("button", { name: "Responder →" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Você errou");
    expect(screen.getByText(/\(alternativa correta\)/)).toBeInTheDocument();
    expect(screen.getByText(/\(sua resposta\)/)).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: /Ver resultado final/ }));
    expect(await screen.findByText("Tela de resultado")).toBeInTheDocument();
  });

  it("aceita atalhos de teclado A-D", async () => {
    const u = userEvent.setup();
    abrir();
    await screen.findByRole("heading", { name: "Qual estrutura é imutável?" });
    await u.keyboard("b");
    expect(screen.getByRole("radio", { name: /dict/ })).toBeChecked();
    await u.keyboard("D");
    expect(screen.getByRole("radio", { name: /set/ })).toBeChecked();
  });

  it("pede a explicação da IA, trata a falha e tenta de novo", async () => {
    const u = userEvent.setup();
    api.responder.mockResolvedValue({ correta: false, alternativa_correta: 3, explicacao: "", item_id: 100, total: 2, respondidas: 1, acertos: 0, erros: 1, finalizada: false, proxima: pergunta(101, 2, "Outra?") });
    api.explicarIA
      .mockRejectedValueOnce(erroApi(503, { detail: "A IA não está configurada neste servidor." }))
      .mockResolvedValueOnce({ explicacao: "Tuplas são imutáveis; listas podem ser alteradas.", em_cache: false, aviso: "Explicação gerada por IA, que pode errar. Confira em fontes confiáveis." });
    abrir();
    await u.click(await screen.findByRole("radio", { name: /list/ }));
    await u.click(screen.getByRole("button", { name: "Responder →" }));
    await u.click(await screen.findByRole("button", { name: "✨ Explicar com IA" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("A IA não está configurada");

    await u.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText(/Tuplas são imutáveis/)).toBeInTheDocument();
    expect(screen.getByText(/pode errar/)).toBeInTheDocument(); // aviso de transparência
    expect(api.explicarIA).toHaveBeenCalledWith(100);
    expect(screen.queryByRole("button", { name: "✨ Explicar com IA" })).not.toBeInTheDocument();
  });

  it("retoma uma rodada já finalizada indo direto ao resultado", async () => {
    api.rodada.mockResolvedValue({ ...ESTADO, finalizada: true, pergunta: null });
    abrir();
    expect(await screen.findByText("Tela de resultado")).toBeInTheDocument();
  });

  it("mostra erro de carregamento da rodada", async () => {
    api.rodada.mockRejectedValue(erroApi(404, { detail: "Não encontrado." }));
    abrir();
    expect(await screen.findByRole("alert")).toHaveTextContent("Não encontrado.");
  });
});
