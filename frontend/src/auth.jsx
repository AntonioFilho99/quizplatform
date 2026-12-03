import { createContext, useContext, useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { api, definirAoNaoAutorizado, token } from "./api";
import { Carregando } from "./components";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [carregando, setCarregando] = useState(Boolean(token.ler()));

  useEffect(() => {
    definirAoNaoAutorizado(() => {
      token.limpar();
      setUsuario(null);
    });
    if (!token.ler()) return undefined;
    let ativo = true;
    api.me()
      .then((u) => ativo && setUsuario(u))
      .catch(() => token.limpar())
      .finally(() => ativo && setCarregando(false));
    return () => {
      ativo = false;
    };
  }, []);

  const iniciarSessao = (sessao) => {
    token.salvar(sessao.token);
    setUsuario(sessao.usuario);
  };

  const valor = {
    usuario,
    carregando,
    entrar: async (username, password) => iniciarSessao(await api.login(username, password)),
    cadastrar: async (username, password) => iniciarSessao(await api.registro(username, password)),
    sair: async () => {
      try { await api.logout(); } catch { /* o token local é apagado de qualquer jeito */ }
      token.limpar();
      setUsuario(null);
    },
  };
  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

/** Só deixa entrar quem está logado; senão manda para /login. */
export function RotaPrivada({ children }) {
  const { usuario, carregando } = useAuth();
  const local = useLocation();
  if (carregando) return <Carregando texto="Verificando sua sessão…" />;
  if (!usuario) return <Navigate to="/login" replace state={{ from: local }} />;
  return children;
}
