from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import connection

CONSULTA_1 = """
SELECT t.id, c.nome AS categoria, a.nome AS assunto, t.modo, t.iniciado_em,
       t.acertos, t.erros, t.percentual
FROM quiz_quizattempt t
JOIN quiz_quiz q      ON q.id = t.quiz_id
JOIN quiz_category c  ON c.id = q.categoria_id
LEFT JOIN quiz_subject a ON a.id = t.assunto_id
WHERE t.usuario_id = %s AND t.finalizado_em IS NOT NULL
ORDER BY t.iniciado_em DESC
LIMIT 10"""

CONSULTA_2 = """
SELECT s.nome AS assunto,
       COUNT(*) AS respondidas,
       SUM(CASE WHEN r.correta THEN 1 ELSE 0 END) AS acertos,
       ROUND(100.0 * SUM(CASE WHEN r.correta THEN 1 ELSE 0 END) / COUNT(*), 1) AS aproveitamento
FROM quiz_userresponse r
JOIN quiz_quizattempt t ON t.id = r.tentativa_id
JOIN quiz_question p    ON p.id = r.pergunta_id
JOIN quiz_subject s     ON s.id = p.assunto_id
WHERE t.usuario_id = %s AND r.resposta_id IS NOT NULL
GROUP BY s.nome
ORDER BY aproveitamento ASC"""

TABELAS = ["quiz_quizattempt", "quiz_userresponse", "quiz_question", "quiz_subject", "quiz_quiz", "quiz_category"]


class Command(BaseCommand):
    help = "Executa as 2 consultas SQL do projeto (JOIN e agregação) mostrando o resultado e o plano (EXPLAIN)."

    def add_arguments(self, parser):
        parser.add_argument("--usuario", default="demo_0007", help="username a consultar")
        parser.add_argument("--sem-analyze", action="store_true", help="não atualiza as estatísticas do PostgreSQL")

    def handle(self, *args, **o):
        user = get_user_model().objects.filter(username=o["usuario"]).first()
        if not user:
            raise CommandError(f"Usuário '{o['usuario']}' não existe (gere dados com gerar_dados_demo).")
        pg = connection.vendor == "postgresql"
        with connection.cursor() as cur:
            if pg and not o["sem_analyze"]:
                cur.execute("ANALYZE " + ", ".join(TABELAS))
            self.stdout.write(f"-- SGBD: {connection.vendor}")
            if pg:
                cur.execute("SELECT version()")
                self.stdout.write("-- " + cur.fetchone()[0].split(",")[0])
            for t in ("quiz_quizattempt", "quiz_userresponse"):
                cur.execute(f"SELECT COUNT(*) FROM {t}")
                self.stdout.write(f"-- {t}: {cur.fetchone()[0]} linhas")
            cur.execute("SELECT COUNT(*) FROM quiz_quizattempt WHERE usuario_id = %s", [user.pk])
            self.stdout.write(f"-- usuário '{user.username}' (id={user.pk}): {cur.fetchone()[0]} rodadas\n")

            for titulo, sql in (("CONSULTA 1 — JOIN (histórico paginado: GET /api/rodadas/)", CONSULTA_1),
                                ("CONSULTA 2 — JOIN + agregação (desempenho por assunto)", CONSULTA_2)):
                self.stdout.write("=" * 78 + f"\n{titulo}\n" + "=" * 78 + sql.replace("%s", str(user.pk)) + ";\n")
                cur.execute(sql, [user.pk])
                self.stdout.write("-- resultado (até 5 linhas):")
                for linha in cur.fetchmany(5):
                    self.stdout.write("   " + " | ".join(str(v) for v in linha))
                prefixo = "EXPLAIN (ANALYZE, BUFFERS) " if pg else "EXPLAIN QUERY PLAN "
                if pg:  # a 1ª execução aquece o cache; mede-se a 2ª
                    cur.execute(prefixo + sql, [user.pk])
                cur.execute(prefixo + sql, [user.pk])
                self.stdout.write("\n-- plano de execução:")
                for linha in cur.fetchall():
                    self.stdout.write("   " + " ".join(str(v) for v in linha if v is not None and not isinstance(v, int)) if not pg else "   " + linha[0])
                self.stdout.write("")
