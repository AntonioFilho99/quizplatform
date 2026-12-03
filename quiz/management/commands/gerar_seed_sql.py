from django.core.management.base import BaseCommand

from quiz.models import Answer, Category, Question, Subject

CABECALHO = """\
-- =====================================================================
-- seed.sql — conteúdo inicial do QuizTI (PostgreSQL)
-- {resumo}
-- Dados 100% fictícios/didáticos. Não inclui usuários nem rodadas.
--
-- Como usar (depois de criar as tabelas com `python manage.py migrate`
-- ou com sql/schema.sql), em um banco VAZIO:
--     psql "$DATABASE_URL" -f sql/seed.sql        (ou cole no SQL Editor do Neon)
-- Rodar de novo é seguro: o PostgreSQL recusa (chaves duplicadas) e nada muda.
-- Para regenerar depois de cadastrar perguntas:
--     python manage.py gerar_seed_sql > sql/seed.sql
-- Alternativa sem SQL: python manage.py importar_perguntas dados/perguntas_matematica_ti.csv
-- =====================================================================
"""


def literal(v):
    if v is None:
        return "NULL"
    if isinstance(v, bool):
        return "TRUE" if v else "FALSE"
    if isinstance(v, int):
        return str(v)
    return "'" + str(v).replace("'", "''") + "'"


def valores(linhas):
    return ",\n".join("  (" + ", ".join(literal(x) for x in l) + ")" for l in linhas)


class Command(BaseCommand):
    help = "Imprime um seed.sql (INSERTs) com categorias, assuntos, perguntas e alternativas do banco atual."

    def handle(self, *args, **o):
        cats = list(Category.objects.order_by("id").values_list("id", "nome", "descricao"))
        subs = list(Subject.objects.order_by("id").values_list("id", "categoria_id", "nome"))
        perguntas = list(Question.objects.order_by("id").values_list("id", "assunto_id", "texto", "explicacao", "ativa"))
        alts = list(Answer.objects.order_by("id").values_list("id", "pergunta_id", "texto", "correta"))
        resumo = (f"{len(cats)} categorias, {len(subs)} assuntos, {len(perguntas)} perguntas e {len(alts)} alternativas "
                  f"(uma correta por pergunta).")
        partes = [CABECALHO.format(resumo=resumo), "BEGIN;\n"]
        partes.append("INSERT INTO quiz_category (id, nome, descricao) VALUES\n" + valores(cats) + ";\n")
        partes.append("INSERT INTO quiz_subject (id, categoria_id, nome) VALUES\n" + valores(subs) + ";\n")
        partes.append("INSERT INTO quiz_question (id, assunto_id, texto, explicacao, ativa) VALUES\n" + valores(perguntas) + ";\n")
        partes.append("INSERT INTO quiz_answer (id, pergunta_id, texto, correta) VALUES\n" + valores(alts) + ";\n")
        partes.append("-- Ajusta os contadores de id para os próximos cadastros não colidirem com os ids acima.")
        for tabela in ("quiz_category", "quiz_subject", "quiz_question", "quiz_answer"):
            partes.append(f"SELECT setval(pg_get_serial_sequence('{tabela}', 'id'), (SELECT MAX(id) FROM {tabela}));")
        partes.append("\nCOMMIT;")
        self.stdout.write("\n".join(partes))
