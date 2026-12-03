from django.contrib.auth import get_user_model
from django.db.models import Avg
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import generics, mixins, status, viewsets
from rest_framework.authtoken.models import Token
from rest_framework.authtoken.serializers import AuthTokenSerializer
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from quiz import ia
from quiz.analise import dificuldades_recorrentes, finalizar_tentativa, ids_para_revisar
from quiz.models import Category, Question, QuizAttempt, UserResponse
from quiz.servicos import (RodadaVazia, contagem_revisao_por_categoria, iniciar_rodada, pergunta_atual,
                           registrar_resposta)

from .dados import contagens, estado_rodada, pergunta_dict, resultado_rodada
from .serializers import (CategoriaSerializer, DashboardSerializer, ErroSerializer, EstadoRodadaSerializer,
                          ExplicacaoIASerializer, ExplicarSerializer, FeedbackRespostaSerializer,
                          IniciarRodadaSerializer, RegistroSerializer, ResponderSerializer,
                          ResultadoRodadaSerializer, RodadaResumoSerializer, SessaoSerializer,
                          UsuarioSerializer)

User = get_user_model()


def sessao(user):
    token, _ = Token.objects.get_or_create(user=user)
    return SessaoSerializer({"token": token.key, "usuario": user}).data


# ---------- autenticação ----------
@extend_schema(tags=["auth"], summary="Cria uma conta e já devolve o token",
               responses={201: SessaoSerializer})
class RegistroView(generics.CreateAPIView):
    serializer_class = RegistroSerializer
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(sessao(serializer.save()), status=status.HTTP_201_CREATED)


@extend_schema(tags=["auth"], summary="Login: devolve o token", request=AuthTokenSerializer,
               responses={200: SessaoSerializer})
class LoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        serializer = AuthTokenSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        return Response(sessao(serializer.validated_data["user"]))


@extend_schema(tags=["auth"], summary="Apaga o token do usuário", request=None, responses={204: None})
class LogoutView(APIView):
    def post(self, request):
        Token.objects.filter(user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


@extend_schema(tags=["auth"], summary="Usuário logado", responses=UsuarioSerializer)
class MeView(APIView):
    def get(self, request):
        return Response(UsuarioSerializer(request.user).data)


# ---------- categorias ----------
@extend_schema(tags=["quiz"], summary="Categorias, assuntos e perguntas para revisar")
class CategoriaListView(generics.ListAPIView):
    serializer_class = CategoriaSerializer
    pagination_class = None

    def get_queryset(self):
        return Category.objects.prefetch_related("assuntos")

    def get_serializer_context(self):
        contexto = super().get_serializer_context()
        contexto["revisar"] = contagem_revisao_por_categoria(self.request.user)
        return contexto


# ---------- rodadas ----------
@extend_schema(tags=["rodadas"])
class RodadaViewSet(mixins.CreateModelMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin,
                    mixins.DestroyModelMixin, viewsets.GenericViewSet):
    """
    list      GET    /api/rodadas/               histórico (rodadas concluídas, paginado; ?categoria=ID)
    create    POST   /api/rodadas/               inicia rodada {categoria, assunto?, modo?, quantidade?}
    retrieve  GET    /api/rodadas/{id}/          estado da rodada e pergunta atual
    destroy   DELETE /api/rodadas/{id}/          apaga (abandona) uma rodada sua
    responder POST   /api/rodadas/{id}/responder/   {alternativa}
    resultado GET    /api/rodadas/{id}/resultado/
    """
    serializer_class = RodadaResumoSerializer

    def get_serializer_class(self):
        return {
            "create": IniciarRodadaSerializer,
            "retrieve": EstadoRodadaSerializer,
            "responder": ResponderSerializer,
            "resultado": ResultadoRodadaSerializer,
        }.get(self.action, RodadaResumoSerializer)

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):  # geração do esquema OpenAPI não tem usuário
            return QuizAttempt.objects.none()
        qs = QuizAttempt.objects.filter(usuario=self.request.user).select_related("quiz__categoria", "assunto")
        if self.action == "list":
            qs = qs.filter(finalizado_em__isnull=False)
            categoria = self.request.query_params.get("categoria", "")
            if categoria.isdigit():
                qs = qs.filter(quiz__categoria_id=categoria)
        return qs

    @extend_schema(summary="Inicia uma rodada (por categoria, assunto ou revisão de erros)",
                   request=IniciarRodadaSerializer,
                   responses={201: EstadoRodadaSerializer, 409: ErroSerializer})
    def create(self, request, *args, **kwargs):
        serializer = IniciarRodadaSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        dados = serializer.validated_data
        try:
            tentativa = iniciar_rodada(
                request.user, dados["categoria"], dados.get("assunto"), dados["modo"], dados.get("quantidade")
            )
        except RodadaVazia as exc:
            motivo = "Você não tem erros pendentes para revisar aqui." if exc.args[0] == "revisao" \
                else "Não há perguntas cadastradas para essa seleção."
            return Response({"detail": motivo, "codigo": "sem_perguntas"}, status=status.HTTP_409_CONFLICT)
        return Response(EstadoRodadaSerializer(estado_rodada(tentativa)).data, status=status.HTTP_201_CREATED)

    @extend_schema(summary="Estado da rodada e pergunta atual (sem o gabarito)", responses=EstadoRodadaSerializer)
    def retrieve(self, request, *args, **kwargs):
        return Response(EstadoRodadaSerializer(estado_rodada(self.get_object())).data)

    @extend_schema(summary="Histórico: rodadas concluídas, paginado", responses=RodadaResumoSerializer(many=True))
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    @extend_schema(summary="Apaga uma rodada do próprio usuário", responses={204: None})
    def destroy(self, request, *args, **kwargs):
        return super().destroy(request, *args, **kwargs)

    @extend_schema(summary="Responde a pergunta atual: devolve acerto/erro na hora e a próxima pergunta",
                   request=ResponderSerializer,
                   responses={200: FeedbackRespostaSerializer, 400: ErroSerializer, 409: ErroSerializer})
    @action(detail=True, methods=["post"])
    def responder(self, request, pk=None):
        tentativa = self.get_object()
        if tentativa.finalizada:
            return Response({"detail": "Esta rodada já foi finalizada."}, status=status.HTTP_409_CONFLICT)
        item = pergunta_atual(tentativa)
        if item is None:
            finalizar_tentativa(tentativa)
            return Response({"detail": "Todas as perguntas já foram respondidas."}, status=status.HTTP_409_CONFLICT)

        serializer = ResponderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        alternativa = item.pergunta.alternativas.filter(pk=serializer.validated_data["alternativa"]).first()
        if alternativa is None:
            return Response({"alternativa": ["Alternativa inválida para esta pergunta."]},
                            status=status.HTTP_400_BAD_REQUEST)

        registrar_resposta(item, alternativa)
        correta = item.pergunta.alternativas.filter(correta=True).first()
        proxima = pergunta_atual(tentativa)
        if proxima is None:
            finalizar_tentativa(tentativa)
        return Response(FeedbackRespostaSerializer({
            "correta": item.correta,
            "alternativa_correta": correta.pk if correta else None,
            "explicacao": item.pergunta.explicacao,
            "item_id": item.pk,
            "total": tentativa.total,
            **contagens(tentativa),
            "finalizada": proxima is None,
            "proxima": pergunta_dict(proxima) if proxima else None,
        }).data)

    @extend_schema(summary="Resultado, análise por assunto e revisão das respostas",
                   responses={200: ResultadoRodadaSerializer, 409: ErroSerializer})
    @action(detail=True, methods=["get"])
    def resultado(self, request, pk=None):
        tentativa = self.get_object()
        if not tentativa.finalizada:
            if pergunta_atual(tentativa) is not None:
                return Response({"detail": "Esta rodada ainda está em andamento."}, status=status.HTTP_409_CONFLICT)
            finalizar_tentativa(tentativa)
        return Response(ResultadoRodadaSerializer(resultado_rodada(tentativa)).data)


# ---------- dashboard ----------
@extend_schema(tags=["quiz"], summary="Resumo do usuário: média, evolução e dificuldades", responses=DashboardSerializer)
class DashboardView(APIView):
    def get(self, request):
        usuario = request.user
        concluidas = QuizAttempt.objects.filter(usuario=usuario, finalizado_em__isnull=False) \
            .select_related("quiz__categoria", "assunto")
        media = concluidas.aggregate(m=Avg("percentual"))["m"]
        em_andamento = QuizAttempt.objects.filter(usuario=usuario, finalizado_em__isnull=True) \
            .order_by("-iniciado_em").first()
        return Response(DashboardSerializer({
            "total_rodadas": concluidas.count(),
            "media": round(media, 1) if media is not None else 0,
            "revisar_total": Question.objects.filter(pk__in=ids_para_revisar(usuario), ativa=True).count(),
            "rodada_em_andamento": em_andamento.pk if em_andamento else None,
            "ultimas": list(concluidas[:5]),
            "dificuldades": dificuldades_recorrentes(usuario),
            "evolucao": [
                {"data": t.finalizado_em, "percentual": t.percentual}
                for t in concluidas.order_by("finalizado_em")[:20]
            ],
        }).data)


# ---------- IA ----------
@extend_schema(tags=["ia"], summary="Explica, com IA, uma resposta que o usuário já deu", request=ExplicarSerializer,
               responses={200: ExplicacaoIASerializer, 400: ErroSerializer, 404: ErroSerializer,
                          502: ErroSerializer, 503: ErroSerializer})
class ExplicarIAView(APIView):
    """POST /api/ia/explicar/ {resposta_id}: a IA explica uma resposta que o próprio usuário já deu."""
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "ia"

    def post(self, request):
        serializer = ExplicarSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        item = get_object_or_404(
            UserResponse.objects.select_related("pergunta__assunto", "resposta"),
            pk=serializer.validated_data["resposta_id"], tentativa__usuario=request.user,
        )
        if not item.respondida:  # evita entregar o gabarito antes de responder
            return Response({"detail": "Responda a pergunta antes de pedir a explicação."},
                            status=status.HTTP_400_BAD_REQUEST)
        if item.explicacao_ia:
            return Response(ExplicacaoIASerializer({"explicacao": item.explicacao_ia, "em_cache": True, "aviso": ia.AVISO}).data)
        try:
            texto = ia.explicar_resposta(item)
        except ia.IANaoConfigurada:
            return Response({"detail": "A IA não está configurada neste servidor."},
                            status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except ia.IAErro:
            return Response({"detail": "Não foi possível obter a explicação agora. Tente novamente em instantes."},
                            status=status.HTTP_502_BAD_GATEWAY)
        item.explicacao_ia = texto
        item.save(update_fields=["explicacao_ia"])
        return Response(ExplicacaoIASerializer({"explicacao": texto, "em_cache": False, "aviso": ia.AVISO}).data)
