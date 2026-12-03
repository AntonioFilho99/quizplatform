import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "../auth";
import { ApiError } from "../api";

/** Renderiza uma página numa rota, com roteador e contexto de autenticação reais. */
export function renderizar(elemento, { caminho = "/", rota = "/", extras = {} } = {}) {
  return render(
    <MemoryRouter initialEntries={[caminho]}>
      <AuthProvider>
        <Routes>
          <Route path={rota} element={elemento} />
          {Object.entries(extras).map(([path, texto]) => (
            <Route key={path} path={path} element={<p>{texto}</p>} />
          ))}
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

export const erroApi = (status, dados) => new ApiError(status, dados);
