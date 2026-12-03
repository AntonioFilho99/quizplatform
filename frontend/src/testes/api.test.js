import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, ApiError, definirAoNaoAutorizado, mensagemDe, token } from "../api";

const resposta = (status, corpo) => ({ ok: status >= 200 && status < 300, status, json: async () => corpo });

beforeEach(() => {
  vi.restoreAllMocks();
  definirAoNaoAutorizado(null);
});

describe("cliente da API", () => {
  it("envia o token nas rotas autenticadas e não nas de login", async () => {
    token.salvar("abc123");
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(resposta(200, []));
    await api.categorias();
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Token abc123");
    await api.login("ana", "x").catch(() => {});
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBeUndefined();
    expect(fetchMock.mock.calls[1][1].body).toBe(JSON.stringify({ username: "ana", password: "x" }));
  });

  it("monta a URL do histórico com página e categoria", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(resposta(200, { results: [] }));
    await api.historico({ page: 3, categoria: 7 });
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/rodadas\/\?page=3&categoria=7$/);
  });

  it("devolve null em respostas 204", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({ ok: true, status: 204, json: async () => { throw new Error("sem corpo"); } });
    expect(await api.apagarRodada(5)).toBeNull();
  });

  it("transforma erros do DRF em mensagens amigáveis", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(resposta(400, { non_field_errors: ["Credenciais inválidas."] }));
    await expect(api.login("a", "b")).rejects.toMatchObject({ status: 400, message: "Credenciais inválidas." });
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(resposta(400, { username: ["Este nome de usuário já está em uso."] }));
    await expect(api.registro("a", "b")).rejects.toThrow("Usuário: Este nome de usuário já está em uso.");
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(resposta(503, { detail: "A IA não está configurada neste servidor." }));
    await expect(api.explicarIA(1)).rejects.toThrow("A IA não está configurada neste servidor.");
  });

  it("trata falha de rede, limite de requisições e erro de servidor", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const erro = await api.categorias().catch((e) => e);
    expect(erro).toBeInstanceOf(ApiError);
    expect(erro.status).toBe(0);
    expect(erro.message).toMatch(/conectar ao servidor/);
    expect(mensagemDe(429, null)).toMatch(/Muitas tentativas/);
    expect(mensagemDe(500, null)).toMatch(/erro/);
  });

  it("avisa quando o servidor responde 401 em rota autenticada", async () => {
    const aviso = vi.fn();
    definirAoNaoAutorizado(aviso);
    vi.spyOn(globalThis, "fetch").mockResolvedValue(resposta(401, { detail: "Token inválido." }));
    await expect(api.dashboard()).rejects.toThrow("Token inválido.");
    expect(aviso).toHaveBeenCalledTimes(1);
    await api.login("a", "b").catch(() => {}); // login não dispara o aviso
    expect(aviso).toHaveBeenCalledTimes(1);
  });
});
