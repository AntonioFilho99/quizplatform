# Checklist do edital — situação do projeto

Legenda: ✅ atendido e com evidência · 🟡 parcial / falta validar · ❌ ainda não feito.
Atualize este arquivo a cada etapa; ele é o seu painel até 04/12/2026.

## Banco de dados
| Item do edital | Situação | Onde está a evidência |
|---|---|---|
| 3+ tabelas com chave primária | ✅ | 9 tabelas — `docs/diagrama-banco.md` |
| 2+ relacionamentos por FK | ✅ | 11 FKs — mesmo diagrama |
| Tipos adequados, NOT NULL / UNIQUE / CHECK | ✅ | 3 CHECK + 2 UNIQUE + NOT NULL — `docs/evidencias/integridade.txt` |
| Persistência real (sobrevive ao F5, sem mock) | ✅ local · 🟡 produção | PostgreSQL no Neon ainda por configurar |
| CRUD demonstrável | ✅ | criar/consultar/apagar rodadas pela API; admin para perguntas |
| 2 consultas SQL (JOIN e agregação) | ✅ | `sql/consultas.sql` |
| 1 índice justificado + EXPLAIN antes/depois | ✅ local · 🟡 prints no Neon | `docs/evidencias/` (repetir no Neon e tirar prints) |
| SQL de criação/migrações + dados fictícios | ✅ | `quiz/migrations/`, `sql/schema.sql`, **`sql/seed.sql`**, CSV, `gerar_dados_demo` |
| Paginação ou filtros na listagem | ✅ | histórico paginado com filtro por categoria |

## Backend e segurança
| Item | Situação | Onde |
|---|---|---|
| Front acessa API; nunca o banco | ✅ | `api/` (DRF) |
| Rotas de ler, cadastrar, atualizar/excluir | ✅ | `/api/docs/` (Swagger) |
| Validação no servidor e SQL parametrizado/ORM | ✅ | serializers + ORM |
| Tratamento de entrada inválida, inexistente e falha de infra | ✅ | 400 / 404 / 409 / 502 / 503 |
| Sem operações destrutivas públicas | ✅ | token obrigatório, dados isolados por usuário, limite de requisições |
| Documentação da API | ✅ | OpenAPI/Swagger em `/api/docs/` |

## IA
| Item | Situação | Observação |
|---|---|---|
| Funcionalidade de IA útil | ✅ código | explica cada resposta (`POST /api/ia/explicar/`) |
| Chamada real a um provedor | 🟡 | implementada; **ainda não testada com chave real** (testes usam mock) |
| Chave só no servidor | ✅ | `AI_API_KEY` em variável de ambiente |
| Aviso de que a IA pode errar | ✅ | aparece na tela junto de cada explicação |
| Loading e erro amigáveis | ✅ | botão "Consultando a IA…", mensagem clara (ex.: IA indisponível) e "Tentar de novo" |
| Entrada/saída reais como evidência (E5) | ❌ | precisa da chave de IA: tirar o print com a explicação real |

## Front-end React
| Item | Situação | Onde está a evidência |
|---|---|---|
| React (Vite) | ✅ | `frontend/` |
| 3+ áreas/telas | ✅ | login, cadastro, dashboard, quizzes, rodada, resultado, histórico |
| Formulário real que valida e envia à API | ✅ | cadastro, login, escolha de quiz, resposta |
| Listagem atualizada após mudanças | ✅ | histórico (apagar, filtrar, paginar) e dashboard |
| Estados de carregamento, vazio, sucesso e erro | ✅ | `npm test` (27 testes) |
| Usável em desktop e celular | ✅ | teste no navegador a 390 px, sem rolagem horizontal — `docs/evidencias/front/` |
| Acessibilidade (rótulos, teclado, foco, contraste) | ✅ | axe-core: 0 violações em 8 telas (claro e escuro); atalhos A–D; leitores de tela |
| Identidade visual coerente / componentes reutilizáveis | ✅ (extra) | tema claro/escuro |
| Testado contra a API real | ✅ | `npm run smoke` (17 verificações) e `scripts/e2e_navegador.py` (14 verificações) |

## GitHub, deploy e apresentação
| Item | Situação | Observação |
|---|---|---|
| Repositório único, acessível aos docentes | 🟡 | está **privado**: adicionar os docentes como colaboradores |
| Commits individuais, em dias diferentes | 🟡 | confirmar com o professor a regra de trios |
| `.env.example` e `.env` fora do Git | ✅ | |
| Link público no Vercel, testado em produção | ❌ | |
| README completo | 🟡 | falta o link de produção e os prints da versão publicada |
| Diagrama do banco, consultas e evidências | ✅ | `docs/` e `sql/` |
| Prints com legenda e explicação (E1–E6) | ❌ | tirar no Neon / Vercel |
| Testes antes da entrega | ✅ back (37 testes) · ✅ front (27 testes + `npm run build`) | |
| Defesa de 8–10 min | ❌ | |

## Pendências para confirmar com o professor
- Django/Django REST Framework é aceito no "Caminho B"? (o edital cita Flask/FastAPI)
- Como fica a regra de **trios** para quem trabalha sozinho?
- Há provedor de IA com chave disponível para a turma (o edital proíbe gasto obrigatório)?
