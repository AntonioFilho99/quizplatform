# QuizTI — front-end (React + Vite)

Interface do QuizTI. Consome a API Django REST do projeto (`../api/`); o banco e a IA ficam no servidor.

**Telas:** login e cadastro · dashboard (média, evolução, dificuldades, continuar rodada) · escolha de quiz (por assunto, quantidade,
revisão de erros) · rodada com feedback imediato e "Explicar com IA" · resultado com análise por assunto · histórico (filtro, paginação, apagar).

**Qualidade:** estados de carregamento, vazio, sucesso e erro em todas as telas · responsivo (testado em 390 px) · tema claro/escuro ·
navegação por teclado (atalhos A–D), foco gerenciado, leitores de tela (`role`, `aria-*`) · contraste WCAG AA (0 violações no axe-core).

## Rodando em desenvolvimento
Com o back-end no ar (`python manage.py runserver` na raiz do projeto):
```bash
cd frontend
npm install
cp .env.example .env        # Windows: Copy-Item .env.example .env   (VITE_API_URL = endereço da API)
npm run dev                 # http://localhost:5173
```
O back-end já libera `http://localhost:5173` em `CORS_ALLOWED_ORIGINS`.

## Scripts
| Comando | O que faz |
|---|---|
| `npm run dev` | servidor de desenvolvimento |
| `npm run build` | build de produção em `dist/` (rode antes de entregar) |
| `npm test` | 27 testes (Vitest + Testing Library): cliente da API, login, cadastro, categorias, rodada, IA, resultado, histórico, dashboard |
| `npm run smoke` | teste de integração: o mesmo cliente do React percorre o fluxo inteiro contra uma API real (`API_URL=... npm run smoke`) |
| `python scripts/e2e_navegador.py` | teste no navegador + acessibilidade (veja o cabeçalho do arquivo) |

## Publicação no Vercel
1. Importe o repositório no Vercel e, em **Root Directory**, escolha `frontend` (framework: Vite).
2. Em **Environment Variables** (Production), defina `VITE_API_URL` = `https://SEU-BACKEND/api` e faça um novo deploy
   (variáveis `VITE_*` entram no build, então mudar exige novo deploy).
3. No back-end, inclua o endereço do front em `CORS_ALLOWED_ORIGINS` (e `CSRF_TRUSTED_ORIGINS`).
4. O `vercel.json` já redireciona qualquer rota para `index.html` (necessário para o React Router).

## Estrutura
```
src/api.js          cliente da API (token, erros amigáveis, 401)
src/auth.jsx        sessão: entrar, cadastrar, sair, RotaPrivada
src/components.jsx  Carregando, Erro, Barra, Anel, LinhaEvolucao (gráfico em SVG)
src/ExplicacaoIA.jsx botão e resultado da IA (loading, erro, aviso de que pode errar)
src/paginas/        Login, Registro, Dashboard, Categorias, Rodada, Resultado, Historico
src/testes/         testes automatizados
```

## Decisões
- O token fica no `localStorage` (simples para o projeto). Em um produto real, prefira cookie `HttpOnly`.
- O estado da rodada sempre vem do servidor: recarregar a página retoma de onde parou.
- O gabarito nunca chega ao navegador antes de a pergunta ser respondida (garantido pela API).
