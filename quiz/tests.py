from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from django.urls import reverse

from .analise import ids_para_revisar
from .models import Answer, Category, Question, QuizAttempt, Subject


class FluxoQuizTest(TestCase):
    def setUp(self):
        call_command("seed_quiz", verbosity=0)
        self.user = get_user_model().objects.create_user("ana", password="senha12345")
        self.client.login(username="ana", password="senha12345")

    def jogar(self, categoria, acertar):
        r = self.client.post(reverse("iniciar", args=[categoria.pk]), {"quantidade": 5}, follow=False)
        tentativa = QuizAttempt.objects.latest("id")
        self.assertRedirects(r, reverse("responder", args=[tentativa.pk]))
        while True:
            r = self.client.get(reverse("responder", args=[tentativa.pk]))
            if r.status_code == 302:
                break
            item = tentativa.respostas.filter(resposta__isnull=True).first()
            alts = Answer.objects.filter(pergunta=item.pergunta, correta=acertar)
            self.client.post(reverse("responder", args=[tentativa.pk]), {"alternativa": alts.first().pk})
        tentativa.refresh_from_db()
        return tentativa

    def test_rodada_completa_e_historico(self):
        cat = Category.objects.get(nome="Programação")
        t1 = self.jogar(cat, acertar=False)
        self.assertEqual((t1.acertos, t1.erros, t1.percentual), (0, 5, 0.0))
        self.assertIn("Dificuldades", t1.analise.diagnostico)
        self.assertIsNone(t1.analise.variacao)
        t2 = self.jogar(cat, acertar=True)
        self.assertEqual(t2.percentual, 100.0)
        self.assertEqual(t2.analise.variacao, 100.0)
        # nova tentativa não sobrescreve a anterior
        t1.refresh_from_db()
        self.assertEqual(t1.percentual, 0.0)
        for nome in ("resultado", ):
            self.assertEqual(self.client.get(reverse(nome, args=[t2.pk])).status_code, 200)
        for nome in ("dashboard", "categorias", "historico"):
            self.assertEqual(self.client.get(reverse(nome)).status_code, 200)

    def test_feedback_imediato(self):
        cat = Category.objects.get(nome="Programação")
        self.client.post(reverse("iniciar", args=[cat.pk]))
        t = QuizAttempt.objects.latest("id")
        item = t.respostas.first()
        errada = Answer.objects.filter(pergunta=item.pergunta, correta=False).first()
        r = self.client.post(reverse("responder", args=[t.pk]), {"alternativa": errada.pk})
        self.assertRedirects(r, reverse("feedback", args=[t.pk, item.pk]))
        r = self.client.get(reverse("feedback", args=[t.pk, item.pk]))
        self.assertContains(r, "Você errou")
        self.assertContains(r, "Próxima pergunta")

    def test_acesso_exige_login_e_isolamento(self):
        cat = Category.objects.first()
        t = self.jogar(cat, True)
        self.client.logout()
        self.assertEqual(self.client.get(reverse("dashboard")).status_code, 302)
        get_user_model().objects.create_user("bia", password="senha12345")
        self.client.login(username="bia", password="senha12345")
        self.assertEqual(self.client.get(reverse("resultado", args=[t.pk])).status_code, 404)

    def test_registro(self):
        self.client.logout()
        r = self.client.post(reverse("registro"), {"username": "novo", "password1": "Xk93!mzqPw", "password2": "Xk93!mzqPw"})
        self.assertRedirects(r, reverse("dashboard"))


class ImportarCSVTest(TestCase):
    def _rodar(self, conteudo, encoding="utf-8", **kw):
        import tempfile, os
        from io import StringIO
        with tempfile.NamedTemporaryFile("wb", suffix=".csv", delete=False) as f:
            f.write(conteudo.encode(encoding))
        try:
            out, err = StringIO(), StringIO()
            call_command("importar_perguntas", f.name, stdout=out, stderr=err, **kw)
            return out.getvalue(), err.getvalue()
        finally:
            os.unlink(f.name)

    def test_virgula_cp1252_e_duplicatas(self):
        csv_txt = (
            "categoria,assunto,pergunta,alt_a,alt_b,alt_c,correta,explicacao\n"
            'Algoritmos,Lógica,"Quanto é 2+2, em decimal?",3,4,5,B,"Soma simples, sem pegadinha"\n'
        )
        self._rodar(csv_txt, encoding="cp1252")
        q = Question.objects.get(texto="Quanto é 2+2, em decimal?")
        self.assertEqual(q.alternativas.count(), 3)
        self.assertEqual(q.alternativas.get(correta=True).texto, "4")
        out, _ = self._rodar(csv_txt)
        self.assertIn("0 perguntas criadas, 1 já existiam", out)

    def test_erros_e_dry_run(self):
        csv_txt = (
            "categoria;assunto;pergunta;alt_a;alt_b;correta\n"
            "X;Y;Pergunta boa?;sim;não;1\n"
            "X;Y;Sem correta valida?;sim;não;D\n"
        )
        out, err = self._rodar(csv_txt, dry_run=True)
        self.assertIn("[simulação] 1 perguntas criadas", out)
        self.assertIn("linha 3", err)
        self.assertEqual(Question.objects.count(), 0)
        self._rodar(csv_txt)
        self.assertEqual(Question.objects.count(), 1)
        self.assertTrue(Question.objects.get().alternativas.get(correta=True).texto == "sim")

    def test_arquivo_de_exemplo(self):
        from pathlib import Path
        from django.conf import settings
        out, err = self._rodar(Path(settings.BASE_DIR, "dados", "perguntas_exemplo.csv").read_text(encoding="utf-8-sig"))
        self.assertIn("25 perguntas criadas", out)
        self.assertEqual(err, "")


def jogar_tentativa(client, tentativa, acertar):
    while True:
        r = client.get(reverse("responder", args=[tentativa.pk]))
        if r.status_code == 302:
            break
        item = tentativa.respostas.filter(resposta__isnull=True).first()
        alt = Answer.objects.filter(pergunta=item.pergunta, correta=acertar).first()
        client.post(reverse("responder", args=[tentativa.pk]), {"alternativa": alt.pk})
    tentativa.refresh_from_db()
    return tentativa


class AssuntoERevisaoTest(TestCase):
    def setUp(self):
        call_command("seed_quiz", verbosity=0)
        self.user = get_user_model().objects.create_user("lia", password="senha12345")
        self.client.login(username="lia", password="senha12345")
        self.cat = Category.objects.get(nome="Programação")
        self.python = Subject.objects.get(categoria=self.cat, nome="Python")

    def iniciar(self, **dados):
        return self.client.post(reverse("iniciar", args=[self.cat.pk]), dados)

    def test_quiz_por_assunto_e_quantidade(self):
        self.iniciar(assunto=self.python.pk, quantidade=3)
        t = QuizAttempt.objects.latest("id")
        self.assertEqual(t.respostas.count(), 3)
        self.assertTrue(all(r.pergunta.assunto_id == self.python.pk for r in t.respostas.all()))
        self.assertEqual(t.assunto, self.python)
        self.assertIn("Python", t.rotulo)
        # pede mais do que existe: usa só as disponíveis (Python tem 4)
        self.iniciar(assunto=self.python.pk, quantidade=20)
        self.assertEqual(QuizAttempt.objects.latest("id").respostas.count(), 4)

    def test_valores_invalidos_nao_quebram(self):
        r = self.iniciar(assunto="abc", quantidade="xyz")
        self.assertEqual(r.status_code, 302)
        outra = Subject.objects.exclude(categoria=self.cat).first()
        self.assertEqual(self.iniciar(assunto=outra.pk).status_code, 404)

    def test_revisao_de_erros(self):
        self.iniciar(quantidade=8)
        t1 = jogar_tentativa(self.client, QuizAttempt.objects.latest("id"), acertar=False)
        self.assertEqual(len(ids_para_revisar(self.user)), 8)
        self.assertContains(self.client.get(reverse("categorias")), "Revisar erros (8)")
        self.assertContains(self.client.get(reverse("resultado", args=[t1.pk])), "Revisar meus erros")

        self.iniciar(modo="revisao", quantidade=5)
        rev = QuizAttempt.objects.latest("id")
        self.assertEqual(rev.modo, "revisao")
        self.assertEqual(rev.respostas.count(), 5)
        erradas = set(t1.respostas.values_list("pergunta_id", flat=True))
        self.assertTrue(set(rev.respostas.values_list("pergunta_id", flat=True)) <= erradas)
        jogar_tentativa(self.client, rev, acertar=True)
        self.assertIsNone(rev.analise.variacao)  # sem revisão anterior para comparar
        self.assertEqual(len(ids_para_revisar(self.user)), 3)  # acertou 5, restam 3

        self.iniciar(modo="revisao", quantidade=10)
        rev2 = QuizAttempt.objects.latest("id")
        self.assertEqual(rev2.respostas.count(), 3)
        jogar_tentativa(self.client, rev2, acertar=True)
        self.assertEqual(ids_para_revisar(self.user), [])

        antes = QuizAttempt.objects.count()
        r = self.iniciar(modo="revisao")
        self.assertRedirects(r, reverse("categorias"))
        self.assertEqual(QuizAttempt.objects.count(), antes)  # nada para revisar: não cria rodada

    def test_pergunta_acertada_depois_sai_da_revisao(self):
        self.iniciar(assunto=self.python.pk, quantidade=1)
        t = jogar_tentativa(self.client, QuizAttempt.objects.latest("id"), acertar=False)
        pid = t.respostas.first().pergunta_id
        self.assertIn(pid, ids_para_revisar(self.user))
        # nova rodada normal em que ele acerta a mesma pergunta
        self.client.post(reverse("iniciar", args=[self.cat.pk]), {"assunto": self.python.pk, "quantidade": 4})
        t2 = jogar_tentativa(self.client, QuizAttempt.objects.latest("id"), acertar=True)
        self.assertNotIn(pid, ids_para_revisar(self.user))


class IntegridadeBancoTest(TestCase):
    """As regras de integridade valem no próprio banco, não só nas telas."""

    def setUp(self):
        call_command("seed_quiz", verbosity=0)
        self.user = get_user_model().objects.create_user("ivo", password="senha12345")
        self.cat = Category.objects.get(nome="Programação")

    def tentativa(self, **kw):
        from .models import Quiz
        quiz = Quiz.objects.create(categoria=self.cat, titulo="q", num_perguntas=5)
        return QuizAttempt(usuario=self.user, quiz=quiz, total=10, **kw)

    def test_percentual_fora_de_0_a_100(self):
        from django.db import IntegrityError, transaction
        for valor in (-1, 100.5, 150):
            with self.assertRaises(IntegrityError), transaction.atomic():
                self.tentativa(percentual=valor).save()
        self.tentativa(percentual=100).save()  # limite válido

    def test_modo_invalido_e_acertos_maiores_que_total(self):
        from django.db import IntegrityError, transaction
        with self.assertRaises(IntegrityError), transaction.atomic():
            self.tentativa(modo="xyz").save()
        with self.assertRaises(IntegrityError), transaction.atomic():
            self.tentativa(acertos=11).save()

    def test_uma_unica_alternativa_correta_por_pergunta(self):
        from django.db import IntegrityError, transaction
        pergunta = Question.objects.first()
        with self.assertRaises(IntegrityError), transaction.atomic():
            Answer.objects.create(pergunta=pergunta, texto="outra correta", correta=True)
        Answer.objects.create(pergunta=pergunta, texto="mais uma errada", correta=False)  # errada pode

    def test_mesma_pergunta_nao_repete_na_rodada(self):
        from django.db import IntegrityError, transaction
        from .models import UserResponse
        t = self.tentativa()
        t.save()
        UserResponse.objects.create(tentativa=t, pergunta=Question.objects.first(), ordem=0)
        with self.assertRaises(IntegrityError), transaction.atomic():
            UserResponse.objects.create(tentativa=t, pergunta=Question.objects.first(), ordem=1)


class AdminPerguntaTest(TestCase):
    def setUp(self):
        call_command("seed_quiz", verbosity=0)
        get_user_model().objects.create_superuser("admin", password="senha12345")
        self.client.login(username="admin", password="senha12345")
        self.assunto = Subject.objects.first()

    def enviar(self, alternativas):
        dados = {"assunto": self.assunto.pk, "texto": "Pergunta nova?", "explicacao": "", "ativa": "on",
                 "alternativas-TOTAL_FORMS": 4, "alternativas-INITIAL_FORMS": 0,
                 "alternativas-MIN_NUM_FORMS": 0, "alternativas-MAX_NUM_FORMS": 1000}
        for i, (texto, correta) in enumerate(alternativas):
            dados[f"alternativas-{i}-texto"] = texto
            if correta:
                dados[f"alternativas-{i}-correta"] = "on"
        return self.client.post(reverse("admin:quiz_question_add"), dados)

    def test_exige_exatamente_uma_correta_e_duas_alternativas(self):
        r = self.enviar([("a", False), ("b", False), ("", False), ("", False)])
        self.assertContains(r, "exatamente 1 alternativa")
        r = self.enviar([("a", True), ("b", True), ("", False), ("", False)])
        self.assertContains(r, "exatamente 1 alternativa")
        r = self.enviar([("só uma", True), ("", False), ("", False), ("", False)])
        self.assertContains(r, "pelo menos 2 alternativas")
        self.assertFalse(Question.objects.filter(texto="Pergunta nova?").exists())
        r = self.enviar([("a", True), ("b", False), ("", False), ("", False)])
        self.assertEqual(r.status_code, 302)
        self.assertTrue(Question.objects.filter(texto="Pergunta nova?").exists())


class ComandosDeDocumentacaoTest(TestCase):
    def setUp(self):
        call_command("seed_quiz", verbosity=0)

    def rodar(self, *args):
        from io import StringIO
        out = StringIO()
        call_command(*args, stdout=out)
        return out.getvalue()

    def test_gerar_dados_demo_e_limpar(self):
        from .models import UserResponse
        saida = self.rodar("gerar_dados_demo", "--usuarios", "3", "--rodadas", "4")
        self.assertIn("3 usuários fictícios, 12 rodadas", saida)
        self.assertEqual(QuizAttempt.objects.count(), 12)
        self.assertGreater(UserResponse.objects.count(), 12)
        demo = get_user_model().objects.get(username="demo_0000")
        self.assertFalse(demo.has_usable_password())  # ninguém consegue logar com usuários fictícios
        # datas passadas são aceitas (o campo iniciado_em não é forçado para "agora")
        self.assertTrue(QuizAttempt.objects.filter(iniciado_em__lt=QuizAttempt.objects.latest("finalizado_em").finalizado_em).exists())
        from django.core.management.base import CommandError
        with self.assertRaises(CommandError):
            self.rodar("gerar_dados_demo", "--usuarios", "1")  # já existem dados demo
        self.rodar("gerar_dados_demo", "--limpar")
        self.assertEqual(QuizAttempt.objects.count(), 0)

    def test_explicar_consultas_roda_as_duas_consultas(self):
        self.rodar("gerar_dados_demo", "--usuarios", "2", "--rodadas", "6")
        saida = self.rodar("explicar_consultas", "--usuario", "demo_0000")
        self.assertIn("CONSULTA 1", saida)
        self.assertIn("CONSULTA 2", saida)
        self.assertIn("plano de execução", saida)
        self.assertIn("quiz_quizattempt", saida)

    def test_diagrama_lista_todas_as_tabelas_e_relacoes(self):
        mermaid = self.rodar("gerar_diagrama")
        for tabela in ("auth_user", "quiz_category", "quiz_subject", "quiz_question", "quiz_answer", "quiz_quiz",
                       "quiz_quizattempt", "quiz_userresponse", "quiz_performanceanalysis"):
            self.assertIn(tabela, mermaid)
        self.assertIn("quiz_quizattempt ||--o{ quiz_userresponse", mermaid)
        self.assertIn("digraph banco", self.rodar("gerar_diagrama", "--formato", "dot"))


class SeedSqlTest(TestCase):
    def setUp(self):
        call_command("seed_quiz", verbosity=0)

    def gerar(self):
        from io import StringIO
        out = StringIO()
        call_command("gerar_seed_sql", stdout=out)
        return out.getvalue()

    def test_seed_tem_todas_as_tabelas_numa_transacao_e_ajusta_os_contadores(self):
        sql = self.gerar()
        self.assertIn("23 perguntas", sql)
        self.assertTrue(sql.index("BEGIN;") < sql.index("INSERT INTO quiz_category") < sql.index("COMMIT;"))
        for tabela in ("quiz_category", "quiz_subject", "quiz_question", "quiz_answer"):
            self.assertIn(f"INSERT INTO {tabela}", sql)
            self.assertIn(f"pg_get_serial_sequence('{tabela}', 'id')", sql)
        # um único INSERT por tabela, com uma linha de valores para cada registro
        self.assertEqual(sql.count("INSERT INTO quiz_question"), 1)
        self.assertEqual(sql.count("INSERT INTO quiz_answer"), 1)
        linhas_alternativas = [l for l in sql.splitlines() if l.startswith("  (") and l.rstrip(",;").endswith(("TRUE)", "FALSE)"))]
        self.assertEqual(len(linhas_alternativas), Answer.objects.count() + Question.objects.filter(ativa=True).count())

    def test_aspas_simples_sao_escapadas(self):
        pergunta = Question.objects.create(assunto=Subject.objects.first(), texto="O que é o operador 'in'? É d'água?")
        Answer.objects.create(pergunta=pergunta, texto="It's a test", correta=True)
        sql = self.gerar()
        self.assertIn("''in''", sql)
        self.assertIn("d''água", sql)
        self.assertIn("It''s a test", sql)
