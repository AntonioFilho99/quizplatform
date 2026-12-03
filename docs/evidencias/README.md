# Evidências de banco de dados (E3 e E4 do edital)

Cada evidência traz **o que foi feito**, **como** e **o que comprova**. As saídas desta pasta foram geradas em um
PostgreSQL 16.2 local com dados 100% fictícios. **Repita no seu banco (Neon) e tire os prints da tela do SQL Editor**
para a entrega (veja "Como reproduzir").

## Ambiente e dados
- `python manage.py importar_perguntas dados/perguntas_matematica_ti.csv` → 107 perguntas, 428 alternativas.
- `python manage.py gerar_dados_demo` (semente 42) → 50 usuários `demo_*`, **15.000 rodadas** e **100.683 respostas**,
  com datas espalhadas em 180 dias. Os usuários fictícios têm senha inutilizada (não dá para logar com eles).
- Estatísticas atualizadas com `ANALYZE` antes de cada medição; cada plano foi executado 2 vezes e registrou-se a 2ª (cache aquecido).

## E3 — Integridade e SQL
**Legenda:** diagrama do banco e consultas com JOIN e agregação.
- Diagrama: [`../diagrama-banco.md`](../diagrama-banco.md) e [`../diagrama-banco.png`](../diagrama-banco.png).
- Consultas: [`../../sql/consultas.sql`](../../sql/consultas.sql) — resultados em [`explain-antes.txt`](explain-antes.txt).
- **Consulta 1 (JOIN):** histórico paginado do usuário (`quiz_quizattempt` ⨝ `quiz_quiz` ⨝ `quiz_category`, `LEFT JOIN quiz_subject`).
  É a consulta por trás de `GET /api/rodadas/`.
- **Consulta 2 (JOIN + agregação):** desempenho por assunto (`COUNT`, `SUM`, `GROUP BY`, `ORDER BY`) — mostra onde o usuário mais erra.
- **Integridade:** [`integridade.txt`](integridade.txt) mostra o PostgreSQL **rejeitando** 4 violações (percentual 150, segunda
  alternativa correta, pergunta repetida na rodada, modo inválido). Isso comprova que as regras valem no banco, não só no código.

## E4 — Índice e plano de execução
**Índice criado:** `idx_tent_usuario_inicio` — `quiz_quizattempt (usuario_id, iniciado_em DESC) WHERE finalizado_em IS NOT NULL`
(migração `0005_indice_historico`). **Motivo:** histórico e dashboard pedem sempre "as últimas rodadas concluídas de um usuário,
da mais recente para a mais antiga". Antes só existia o índice automático da chave estrangeira `usuario_id`.

### Consulta 1, antes e depois (15.000 rodadas, 300 por usuário) — [`explain-antes.txt`](explain-antes.txt) × [`explain-depois.txt`](explain-depois.txt)
| | Antes | Depois |
|---|---|---|
| Como acha as linhas | Index Scan no índice da FK `usuario_id`: lê as **300** rodadas do usuário | Index Scan no índice novo: lê só **10** linhas |
| Ordenação | nó `Sort` (top-N heapsort) sobre as 300 linhas | **sem Sort** (o índice já entrega na ordem) |
| Junções | 3 Hash Joins sobre as 300 linhas | Nested Loops sobre 10 linhas (com Memoize) |
| Execution Time | 0,236 ms | 0,056 ms |
| Buffers (shared hit) | 10 | 33 |

**Leitura honesta:** o tempo caiu (~4×), mas em valores absolutos ambos são desprezíveis, e os *buffers* **aumentaram**
(33 vs 10), porque os Nested Loops consultam as páginas das tabelas pequenas a cada linha. A vantagem do índice não está
nesta escala; está em **o custo deixar de depender de quantas rodadas o usuário tem**: ele passa a depender só do `LIMIT 10`.

### Consulta 2 — o índice não ajuda (e está certo)
O plano é o mesmo antes e depois (Hash Joins + HashAggregate, usando os índices automáticos das FKs). O tempo ficou em
1,55 ms → 1,93 ms, diferença que é variação de medição. Esse índice foi criado para a consulta 1, não para esta.

### Teste de escala — [`explain-escala.txt`](explain-escala.txt)
Para ver como cada plano cresce, inseriu-se (numa transação com `ROLLBACK`, sem alterar o banco) **30.000 rodadas para um único usuário**:
- **Com o índice:** 0,060–0,083 ms (Index Scan lendo 10 linhas).
- **Sem o índice:** 22,5–25,2 ms (Seq Scan nas 30.300 linhas + Sort top-N).

Ressalvas: é um cenário **extremo e artificial** (um usuário com dois terços da tabela, o que também leva o PostgreSQL a preferir
leitura sequencial). Serve para mostrar o comportamento do plano, não o desempenho real do sistema. Em tabelas pequenas,
o PostgreSQL pode continuar escolhendo leitura sequencial, e isso não invalida o exercício.

## Como reproduzir (no seu banco)
1. Aponte o `DATABASE_URL` do `.env` para o Neon e rode `python manage.py migrate` (o índice nasce na migração 0005).
2. `python manage.py importar_perguntas dados/perguntas_matematica_ti.csv` (ou, só com SQL, `psql "$DATABASE_URL" -f sql/seed.sql`) e depois `python manage.py gerar_dados_demo`.
3. `python manage.py explicar_consultas --usuario demo_0007` imprime as duas consultas, o resultado e o `EXPLAIN (ANALYZE, BUFFERS)`.
4. Para o "antes/depois" no **SQL Editor do Neon**, siga os comentários de [`sql/consultas.sql`](../../sql/consultas.sql)
   (`DROP INDEX` → EXPLAIN → `CREATE INDEX` → EXPLAIN) e **tire os prints** com legenda.
5. Para limpar os dados fictícios: `python manage.py gerar_dados_demo --limpar`.

## E6 — Front-end funcionando (execução local) — [`front/`](front/)
**Legenda:** capturas de tela do React em execução (Chromium, tela de 1100 px e de celular de 390 px), geradas pelo teste
`frontend/scripts/e2e_navegador.py`: `01-login`, `02-categorias`, `03-pergunta`, `04-feedback` (com o aviso da IA indisponível),
`05-resultado`, `06-dashboard`, `07-historico`, `08-dashboard-escuro`, `09-mobile-dashboard`, `10-mobile-pergunta`.

**O que comprovam:** o fluxo interface React → API Django → banco (cadastro, rodada, resposta, resultado, histórico) funciona
e persiste (a rodada é retomada ao recarregar a página); a interface é responsiva e tem tema escuro; e o axe-core não
encontrou violações de acessibilidade (WCAG 2.1 A/AA) em nenhuma das telas testadas.

**Limites:** foram tiradas em ambiente local e sem chave de IA. Para a entrega, **tire os prints da versão publicada no Vercel**
(E6) e uma explicação real da IA (E5), com legenda e explicação técnica.
