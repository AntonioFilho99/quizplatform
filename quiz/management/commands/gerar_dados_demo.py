import random
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import make_password
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from quiz.models import Answer, Category, Question, Quiz, QuizAttempt, UserResponse

PREFIXO = "demo_"


class Command(BaseCommand):
    help = (
        "Gera usuários, rodadas e respostas FICTÍCIOS em volume, para demonstrar consultas SQL e índices. "
        "Os usuários demo_* têm senha inutilizada (ninguém consegue logar). Use --limpar para apagar tudo."
    )

    def add_arguments(self, parser):
        parser.add_argument("--usuarios", type=int, default=50)
        parser.add_argument("--rodadas", type=int, default=300, help="rodadas por usuário")
        parser.add_argument("--semente", type=int, default=42, help="semente do sorteio (resultado reproduzível)")
        parser.add_argument("--limpar", action="store_true", help="apaga os usuários demo_* e seus dados")

    def handle(self, *args, **o):
        User = get_user_model()
        if o["limpar"]:
            apagados, _ = User.objects.filter(username__startswith=PREFIXO).delete()
            self.stdout.write(self.style.SUCCESS(f"{apagados} registros removidos."))
            return
        if User.objects.filter(username__startswith=PREFIXO).exists():
            raise CommandError("Já existem dados demo. Rode com --limpar antes de gerar de novo.")

        rng = random.Random(o["semente"])
        # banco de perguntas por categoria: (id da pergunta, id da correta, [ids das erradas])
        pool, quizzes = {}, []
        for cat in Category.objects.all():
            itens = []
            for q in Question.objects.filter(assunto__categoria=cat, ativa=True):
                alts = list(Answer.objects.filter(pergunta=q))
                certa = next((a.pk for a in alts if a.correta), None)
                if certa and len(alts) > 1:
                    itens.append((q.pk, certa, [a.pk for a in alts if a.pk != certa]))
            if itens:
                quiz = Quiz.objects.filter(categoria=cat).first() or Quiz.objects.create(
                    categoria=cat, titulo=f"Quiz de {cat.nome}", num_perguntas=10)
                pool[quiz.pk] = itens
                quizzes.append(quiz.pk)
        if not quizzes:
            raise CommandError("Importe as perguntas antes (python manage.py importar_perguntas ...).")

        senha = make_password(None)  # senha inutilizada
        User.objects.bulk_create([User(username=f"{PREFIXO}{i:04d}", password=senha) for i in range(o["usuarios"])])
        usuarios = list(User.objects.filter(username__startswith=PREFIXO))

        campo = QuizAttempt._meta.get_field("iniciado_em")
        auto_anterior, campo.auto_now_add = campo.auto_now_add, False  # permite datas passadas
        agora, total_resp = timezone.now(), 0
        try:
            for u in usuarios:
                habilidade = rng.uniform(0.35, 0.9)  # chance de acertar de cada usuário fictício
                tentativas, respostas_por_indice = [], []
                for _ in range(o["rodadas"]):
                    quiz_id = rng.choice(quizzes)
                    escolhidas = rng.sample(pool[quiz_id], min(rng.choice([5, 10, 10, 15]), len(pool[quiz_id])))
                    itens, acertos = [], 0
                    for ordem, (qid, certa, erradas) in enumerate(escolhidas):
                        ok = rng.random() < habilidade
                        acertos += ok
                        itens.append((qid, certa if ok else rng.choice(erradas), ok, ordem))
                    inicio = agora - timedelta(days=rng.randint(0, 180), minutes=rng.randint(0, 1440))
                    tentativas.append(QuizAttempt(
                        usuario=u, quiz_id=quiz_id, total=len(escolhidas), acertos=acertos,
                        erros=len(escolhidas) - acertos, percentual=round(100 * acertos / len(escolhidas), 1),
                        iniciado_em=inicio, finalizado_em=inicio + timedelta(seconds=20 * len(escolhidas)),
                    ))
                    respostas_por_indice.append(itens)
                criadas = QuizAttempt.objects.bulk_create(tentativas)
                lote = [
                    UserResponse(tentativa_id=t.pk, pergunta_id=qid, resposta_id=aid, correta=ok, ordem=ordem)
                    for t, itens in zip(criadas, respostas_por_indice) for qid, aid, ok, ordem in itens
                ]
                UserResponse.objects.bulk_create(lote, batch_size=5000)
                total_resp += len(lote)
        finally:
            campo.auto_now_add = auto_anterior
        self.stdout.write(self.style.SUCCESS(
            f"{len(usuarios)} usuários fictícios, {len(usuarios) * o['rodadas']} rodadas e {total_resp} respostas criados."))
