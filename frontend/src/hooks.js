import { useEffect, useState } from "react";

/** Carrega dados de uma função assíncrona e controla loading/erro. `recarregar()` busca de novo. */
export function useCarregar(funcao, dependencias = []) {
  const [estado, setEstado] = useState({ dados: null, erro: null, carregando: true });
  const [rodada, setRodada] = useState(0);

  useEffect(() => {
    let ativo = true;
    setEstado((e) => ({ ...e, carregando: true, erro: null }));
    funcao()
      .then((dados) => ativo && setEstado({ dados, erro: null, carregando: false }))
      .catch((erro) => ativo && setEstado({ dados: null, erro, carregando: false }));
    return () => {
      ativo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...dependencias, rodada]);

  return { ...estado, recarregar: () => setRodada((r) => r + 1) };
}

/** Tema claro/escuro, lembrado no navegador. */
export function useTema() {
  const [tema, setTema] = useState(() => document.documentElement.dataset.theme || "light");
  const alternar = () => {
    const novo = tema === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = novo;
    try { localStorage.setItem("theme", novo); } catch { /* sem armazenamento */ }
    setTema(novo);
  };
  return [tema, alternar];
}
