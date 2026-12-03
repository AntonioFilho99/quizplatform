from django.contrib.auth import get_user_model, password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from quiz.models import MODOS_RODADA, Category, QuizAttempt, Subject

User = get_user_model()


class UsuarioSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "username"]


class RegistroSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True, style={"input_type": "password"})

    def validate_username(self, valor):
        if User.objects.filter(username__iexact=valor).exists():
            raise serializers.ValidationError("Este nome de usuário já está em uso.")
        return valor

    def validate(self, attrs):
        try:
            password_validation.validate_password(attrs["password"], User(username=attrs["username"]))
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": list(exc.messages)})
        return attrs

    def create(self, dados):
        return User.objects.create_user(**dados)


class AssuntoSerializer(serializers.ModelSerializer):
    class Meta:
        model = Subject
        fields = ["id", "nome"]


class CategoriaSerializer(serializers.ModelSerializer):
    assuntos = AssuntoSerializer(many=True, read_only=True)
    revisar = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = ["id", "nome", "descricao", "icone", "total_perguntas", "assuntos", "revisar"]

    def get_revisar(self, categoria) -> int:
        """Perguntas dessa categoria que o usuário ainda precisa revisar."""
        return self.context.get("revisar", {}).get(categoria.pk, 0)


class IniciarRodadaSerializer(serializers.Serializer):
    categoria = serializers.PrimaryKeyRelatedField(queryset=Category.objects.all())
    assunto = serializers.PrimaryKeyRelatedField(queryset=Subject.objects.all(), required=False, allow_null=True)
    modo = serializers.ChoiceField(choices=MODOS_RODADA, default="normal")
    quantidade = serializers.IntegerField(min_value=1, max_value=50, required=False)

    def validate(self, attrs):
        assunto = attrs.get("assunto")
        if assunto and assunto.categoria_id != attrs["categoria"].pk:
            raise serializers.ValidationError({"assunto": "Esse assunto não pertence à categoria escolhida."})
        return attrs


class ResponderSerializer(serializers.Serializer):
    alternativa = serializers.IntegerField()


class ExplicarSerializer(serializers.Serializer):
    resposta_id = serializers.IntegerField()


class RodadaResumoSerializer(serializers.ModelSerializer):
    """Linha do histórico."""
    categoria = serializers.CharField(source="quiz.categoria.nome", read_only=True)
    categoria_id = serializers.IntegerField(source="quiz.categoria_id", read_only=True)
    assunto = serializers.SerializerMethodField()
    finalizada = serializers.BooleanField(read_only=True)

    class Meta:
        model = QuizAttempt
        fields = ["id", "rotulo", "categoria", "categoria_id", "assunto", "modo", "iniciado_em",
                  "finalizado_em", "finalizada", "total", "acertos", "erros", "percentual"]

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_assunto(self, tentativa):
        return tentativa.assunto.nome if tentativa.assunto_id else None


# ---------- serializers de SAÍDA (definem o contrato da API e alimentam o Swagger) ----------
class CategoriaResumoSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    nome = serializers.CharField()


class OpcaoSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    texto = serializers.CharField()


class PerguntaDetalheSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    texto = serializers.CharField()
    assunto = serializers.CharField()
    alternativas = OpcaoSerializer(many=True)


class PerguntaAtualSerializer(serializers.Serializer):
    item_id = serializers.IntegerField(help_text="id da resposta dentro da rodada (usado em /ia/explicar/)")
    numero = serializers.IntegerField()
    pergunta = PerguntaDetalheSerializer()


class EstadoRodadaSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    rotulo = serializers.CharField()
    categoria = CategoriaResumoSerializer()
    assunto = serializers.CharField(allow_null=True)
    modo = serializers.ChoiceField(choices=MODOS_RODADA)
    total = serializers.IntegerField()
    respondidas = serializers.IntegerField()
    acertos = serializers.IntegerField()
    erros = serializers.IntegerField()
    finalizada = serializers.BooleanField()
    pergunta = PerguntaAtualSerializer(allow_null=True, help_text="pergunta atual; null se a rodada acabou")


class FeedbackRespostaSerializer(serializers.Serializer):
    correta = serializers.BooleanField()
    alternativa_correta = serializers.IntegerField(allow_null=True)
    explicacao = serializers.CharField(allow_blank=True)
    item_id = serializers.IntegerField()
    total = serializers.IntegerField()
    respondidas = serializers.IntegerField()
    acertos = serializers.IntegerField()
    erros = serializers.IntegerField()
    finalizada = serializers.BooleanField()
    proxima = PerguntaAtualSerializer(allow_null=True)


class AnaliseAssuntoSerializer(serializers.Serializer):
    assunto = serializers.CharField()
    acertos = serializers.IntegerField()
    erros = serializers.IntegerField()
    total = serializers.IntegerField()
    percentual = serializers.FloatField()


class AnaliseSerializer(serializers.Serializer):
    por_assunto = AnaliseAssuntoSerializer(many=True)
    diagnostico = serializers.CharField()
    recomendacoes = serializers.CharField(allow_blank=True)
    variacao = serializers.FloatField(allow_null=True, help_text="pontos percentuais vs. rodada anterior do mesmo tipo")


class ItemRevisaoSerializer(serializers.Serializer):
    item_id = serializers.IntegerField()
    numero = serializers.IntegerField()
    pergunta = serializers.CharField()
    assunto = serializers.CharField()
    escolhida = serializers.CharField(allow_null=True)
    correta = serializers.CharField(allow_blank=True)
    acertou = serializers.BooleanField()
    explicacao = serializers.CharField(allow_blank=True)
    explicacao_ia = serializers.CharField(allow_blank=True)


class ResultadoRodadaSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    rotulo = serializers.CharField()
    categoria = CategoriaResumoSerializer()
    assunto = serializers.CharField(allow_null=True)
    modo = serializers.ChoiceField(choices=MODOS_RODADA)
    iniciado_em = serializers.DateTimeField()
    finalizado_em = serializers.DateTimeField()
    total = serializers.IntegerField()
    acertos = serializers.IntegerField()
    erros = serializers.IntegerField()
    percentual = serializers.FloatField()
    analise = AnaliseSerializer()
    respostas = ItemRevisaoSerializer(many=True)


class DificuldadeSerializer(serializers.Serializer):
    assunto = serializers.CharField()
    acertos = serializers.IntegerField()
    total = serializers.IntegerField()
    percentual = serializers.FloatField()


class EvolucaoSerializer(serializers.Serializer):
    data = serializers.DateTimeField()
    percentual = serializers.FloatField()


class DashboardSerializer(serializers.Serializer):
    total_rodadas = serializers.IntegerField()
    media = serializers.FloatField()
    revisar_total = serializers.IntegerField()
    rodada_em_andamento = serializers.IntegerField(allow_null=True)
    ultimas = RodadaResumoSerializer(many=True)
    dificuldades = DificuldadeSerializer(many=True)
    evolucao = EvolucaoSerializer(many=True)


class SessaoSerializer(serializers.Serializer):
    token = serializers.CharField()
    usuario = UsuarioSerializer()


class ExplicacaoIASerializer(serializers.Serializer):
    explicacao = serializers.CharField()
    em_cache = serializers.BooleanField(help_text="true se a explicação já estava salva no banco")
    aviso = serializers.CharField()


class ErroSerializer(serializers.Serializer):
    detail = serializers.CharField()
    codigo = serializers.CharField(required=False)
