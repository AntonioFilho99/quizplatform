import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { token } from "../api";
import Login from "../paginas/Login";
import Registro from "../paginas/Registro";
import { erroApi, renderizar } from "./ajudas";

vi.mock("../api", async (original) => {
  const real = await original();
  return { ...real, api: { login: vi.fn(), registro: vi.fn(), me: vi.fn(), logout: vi.fn() } };
});
import { api } from "../api";

beforeEach(() => vi.clearAllMocks());

describe("Login", () => {
  it("mostra o erro do servidor e depois entra com sucesso", async () => {
    const u = userEvent.setup();
    api.login
      .mockRejectedValueOnce(erroApi(400, { non_field_errors: ["Não foi possível fazer login com as credenciais fornecidas."] }))
      .mockResolvedValueOnce({ token: "tok-1", usuario: { id: 1, username: "ana" } });
    renderizar(<Login />, { caminho: "/login", rota: "/login", extras: { "/": "Página inicial" } });

    const botao = screen.getByRole("button", { name: "Entrar" });
    expect(botao).toBeDisabled(); // sem preencher, não envia
    await u.type(screen.getByLabelText("Usuário"), "ana");
    await u.type(screen.getByLabelText("Senha"), "errada");
    await u.click(botao);
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível fazer login");

    await u.clear(screen.getByLabelText("Senha"));
    await u.type(screen.getByLabelText("Senha"), "certa-123");
    await u.click(screen.getByRole("button", { name: "Entrar" }));
    expect(await screen.findByText("Página inicial")).toBeInTheDocument();
    expect(token.ler()).toBe("tok-1");
    expect(api.login).toHaveBeenLastCalledWith("ana", "certa-123");
  });
});

describe("Registro", () => {
  it("exige senhas iguais e mostra erros de validação do servidor", async () => {
    const u = userEvent.setup();
    api.registro.mockRejectedValueOnce(erroApi(400, { password: ["Esta senha é muito comum."] }));
    renderizar(<Registro />, { caminho: "/registro", rota: "/registro", extras: { "/": "Página inicial" } });

    await u.type(screen.getByLabelText("Usuário"), "bia");
    await u.type(screen.getByLabelText("Senha"), "12345678");
    await u.type(screen.getByLabelText("Repita a senha"), "1234");
    expect(screen.getByText("As senhas não conferem.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cadastrar" })).toBeDisabled();

    await u.clear(screen.getByLabelText("Repita a senha"));
    await u.type(screen.getByLabelText("Repita a senha"), "12345678");
    await u.click(screen.getByRole("button", { name: "Cadastrar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Senha: Esta senha é muito comum.");
    expect(screen.getByLabelText("Senha")).toHaveAttribute("aria-invalid", "true");
    await waitFor(() => expect(api.registro).toHaveBeenCalledWith("bia", "12345678"));
  });
});
