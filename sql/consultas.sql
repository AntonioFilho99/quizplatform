-- =====================================================================
-- consultas.sql — consultas SQL do QuizTI (PostgreSQL), índice e EXPLAIN
-- Troque 8 pelo id do usuário:  SELECT id FROM auth_user WHERE username = 'demo_0007';
-- Dados fictícios em volume:     python manage.py gerar_dados_demo
-- Mesmas consultas com resultado e plano: python manage.py explicar_consultas
-- =====================================================================

-- ---------------------------------------------------------------------
-- CONSULTA 1 — JOIN
-- Histórico paginado do usuário (é a consulta por trás de GET /api/rodadas/).
-- Junta rodada → quiz → categoria (+ assunto, quando a rodada foi por assunto).
-- ---------------------------------------------------------------------
SELECT t.id, c.nome AS categoria, a.nome AS assunto, t.modo, t.iniciado_em,
       t.acertos, t.erros, t.percentual
FROM quiz_quizattempt t
JOIN quiz_quiz q         ON q.id = t.quiz_id
JOIN quiz_category c     ON c.id = q.categoria_id
LEFT JOIN quiz_subject a ON a.id = t.assunto_id
WHERE t.usuario_id = 8 AND t.finalizado_em IS NOT NULL
ORDER BY t.iniciado_em DESC
LIMIT 10;

-- ---------------------------------------------------------------------
-- CONSULTA 2 — JOIN + agregação (filtro, GROUP BY e ordenação)
-- Desempenho acumulado do usuário por assunto: onde ele mais erra.
-- ---------------------------------------------------------------------
SELECT s.nome AS assunto,
       COUNT(*) AS respondidas,
       SUM(CASE WHEN r.correta THEN 1 ELSE 0 END) AS acertos,
       ROUND(100.0 * SUM(CASE WHEN r.correta THEN 1 ELSE 0 END) / COUNT(*), 1) AS aproveitamento
FROM quiz_userresponse r
JOIN quiz_quizattempt t ON t.id = r.tentativa_id
JOIN quiz_question p    ON p.id = r.pergunta_id
JOIN quiz_subject s     ON s.id = p.assunto_id
WHERE t.usuario_id = 8 AND r.resposta_id IS NOT NULL
GROUP BY s.nome
ORDER BY aproveitamento ASC;

-- ---------------------------------------------------------------------
-- ÍNDICE — idx_tent_usuario_inicio (criado pela migração 0005_indice_historico)
-- Justificativa: histórico e dashboard sempre pedem "as últimas rodadas CONCLUÍDAS
-- de UM usuário, da mais recente para a mais antiga". O índice composto já entrega
-- as linhas nessa ordem (sem Sort), e por ser parcial (só finalizado_em NOT NULL)
-- ocupa menos espaço. Antes dele, só existia o índice automático da FK usuario_id.
-- ---------------------------------------------------------------------
-- Para refazer a comparação "antes/depois" no SQL Editor do Neon:
--   1) EXPLAIN com o índice (estado normal):
EXPLAIN (ANALYZE, BUFFERS)
SELECT t.id, c.nome AS categoria, a.nome AS assunto, t.modo, t.iniciado_em, t.acertos, t.erros, t.percentual
FROM quiz_quizattempt t
JOIN quiz_quiz q         ON q.id = t.quiz_id
JOIN quiz_category c     ON c.id = q.categoria_id
LEFT JOIN quiz_subject a ON a.id = t.assunto_id
WHERE t.usuario_id = 8 AND t.finalizado_em IS NOT NULL
ORDER BY t.iniciado_em DESC LIMIT 10;

--   2) remova o índice e repita o mesmo EXPLAIN (plano "antes"):
-- DROP INDEX idx_tent_usuario_inicio;
--   3) recrie o índice (mesma definição da migração) e repita o EXPLAIN (plano "depois"):
-- CREATE INDEX idx_tent_usuario_inicio
--     ON quiz_quizattempt (usuario_id, iniciado_em DESC)
--     WHERE finalizado_em IS NOT NULL;

-- ---------------------------------------------------------------------
-- INTEGRIDADE — tentativas de violar as restrições (todas devem FALHAR)
-- Rode cada bloco isolado; o ROLLBACK desfaz qualquer coisa que passe.
-- ---------------------------------------------------------------------
-- a) percentual fora de 0..100  → viola chk_tentativa_percentual
-- BEGIN;
-- UPDATE quiz_quizattempt SET percentual = 150 WHERE id = (SELECT MIN(id) FROM quiz_quizattempt);
-- ROLLBACK;
-- b) segunda alternativa correta na mesma pergunta → viola uniq_uma_correta_por_pergunta
-- BEGIN;
-- UPDATE quiz_answer SET correta = TRUE WHERE pergunta_id = (SELECT MIN(id) FROM quiz_question);
-- ROLLBACK;
-- c) a mesma pergunta duas vezes na mesma rodada → viola uniq_pergunta_por_tentativa
-- BEGIN;
-- INSERT INTO quiz_userresponse (tentativa_id, pergunta_id, correta, ordem, explicacao_ia)
--   SELECT tentativa_id, pergunta_id, FALSE, 99, '' FROM quiz_userresponse LIMIT 1;
-- ROLLBACK;
