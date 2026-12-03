// Cliente da API Django REST. Toda comunicação com o servidor passa por aqui.
const BASE = (import.meta.env?.VITE_API_URL || globalThis.process?.env?.API_URL || "http://127.0.0.1:8000/api").replace(/\/$/, "");
const CHAVE_TOKEN = "quizti_token";

export class ApiError extends Error {
  constructor(status, dados) {
    super(mensagemDe(status, dados));
    this.name = "ApiError";
    this.status = status;
    this.dados = dados;
  }
}

/** Transforma a resposta de erro do DRF em um texto amigável. */
export function mensagemDe(status, dados) {
  if (status === 0) return "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.";
  if (status === 429) return "Muitas tentativas em pouco tempo. Aguarde um instante e tente de novo.";
  if (dados && typeof dados === "object") {
    if (typeof dados.detail === "string") return dados.detail;
    const partes = [];
    for (const [campo, valor] of Object.entries(dados)) {
      const textos = Array.isArray(valor) ? valor : [valor];
      for (const t of textos) if (typeof t === "string") partes.push(campo === "non_field_errors" ? t : `${rotuloCampo(campo)}: ${t}`);
    }
    if (partes.length) return partes.join(" ");
  }
  if (status >= 500) return "O servidor encontrou um erro. Tente novamente em instantes.";
  return "Algo deu errado. Tente novamente.";
}

const rotuloCampo = (c) => ({ username: "Usuário", password: "Senha" }[c] || c);

export const token = {
  ler() {
    try { return localStorage.getItem(CHAVE_TOKEN); } catch { return null; }
  },
  salvar(valor) {
    try { localStorage.setItem(CHAVE_TOKEN, valor); } catch { /* armazenamento indisponível */ }
  },
  limpar() {
    try { localStorage.removeItem(CHAVE_TOKEN); } catch { /* armazenamento indisponível */ }
  },
};

let aoNaoAutorizado = null;
/** Registra o que fazer quando o servidor responde 401 (token inválido ou expirado). */
export function definirAoNaoAutorizado(funcao) {
  aoNaoAutorizado = funcao;
}

async function requisitar(metodo, caminho, corpo, { autenticado = true } = {}) {
  const cabecalhos = { Accept: "application/json" };
  if (corpo !== undefined) cabecalhos["Content-Type"] = "application/json";
  const t = token.ler();
  if (autenticado && t) cabecalhos.Authorization = `Token ${t}`;

  let resposta;
  try {
    resposta = await fetch(`${BASE}${caminho}`, {
      method: metodo,
      headers: cabecalhos,
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
    });
  } catch {
    throw new ApiError(0, null);
  }
  if (resposta.status === 204) return null;
  let dados = null;
  try { dados = await resposta.json(); } catch { /* resposta sem corpo JSON */ }
  if (!resposta.ok) {
    if (resposta.status === 401 && autenticado && aoNaoAutorizado) aoNaoAutorizado();
    throw new ApiError(resposta.status, dados);
  }
  return dados;
}

export const api = {
  login: (username, password) => requisitar("POST", "/auth/login/", { username, password }, { autenticado: false }),
  registro: (username, password) => requisitar("POST", "/auth/registro/", { username, password }, { autenticado: false }),
  logout: () => requisitar("POST", "/auth/logout/"),
  me: () => requisitar("GET", "/auth/me/"),

  categorias: () => requisitar("GET", "/categorias/"),
  dashboard: () => requisitar("GET", "/dashboard/"),

  iniciarRodada: (dados) => requisitar("POST", "/rodadas/", dados),
  rodada: (id) => requisitar("GET", `/rodadas/${id}/`),
  responder: (id, alternativa) => requisitar("POST", `/rodadas/${id}/responder/`, { alternativa }),
  resultado: (id) => requisitar("GET", `/rodadas/${id}/resultado/`),
  historico: ({ page = 1, categoria = "" } = {}) => {
    const q = new URLSearchParams({ page: String(page) });
    if (categoria) q.set("categoria", String(categoria));
    return requisitar("GET", `/rodadas/?${q}`);
  },
  apagarRodada: (id) => requisitar("DELETE", `/rodadas/${id}/`),

  explicarIA: (respostaId) => requisitar("POST", "/ia/explicar/", { resposta_id: respostaId }),
};
