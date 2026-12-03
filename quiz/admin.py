from django.contrib import admin
from django.core.exceptions import ValidationError
from django.forms.models import BaseInlineFormSet

from .models import (Answer, Category, PerformanceAnalysis, Question, Quiz,
                     QuizAttempt, Subject, UserResponse)


class AnswerInlineFormSet(BaseInlineFormSet):
    def clean(self):
        super().clean()
        preenchidas = [f for f in self.forms
                       if f.cleaned_data and not f.cleaned_data.get("DELETE") and f.cleaned_data.get("texto")]
        if len(preenchidas) < 2:
            raise ValidationError("Cadastre pelo menos 2 alternativas.")
        corretas = sum(1 for f in preenchidas if f.cleaned_data.get("correta"))
        if corretas != 1:
            raise ValidationError("Marque exatamente 1 alternativa como correta.")


class AnswerInline(admin.TabularInline):
    model = Answer
    formset = AnswerInlineFormSet
    extra = 4


@admin.register(Question)
class QuestionAdmin(admin.ModelAdmin):
    list_display = ("texto", "assunto", "ativa")
    list_filter = ("assunto__categoria", "assunto", "ativa")
    search_fields = ("texto",)
    inlines = [AnswerInline]


@admin.register(Subject)
class SubjectAdmin(admin.ModelAdmin):
    list_display = ("nome", "categoria")
    list_filter = ("categoria",)


class UserResponseInline(admin.TabularInline):
    model = UserResponse
    extra = 0
    can_delete = False


@admin.register(QuizAttempt)
class QuizAttemptAdmin(admin.ModelAdmin):
    list_display = ("usuario", "quiz", "assunto", "modo", "iniciado_em", "acertos", "erros", "percentual")
    inlines = [UserResponseInline]


admin.site.register(Category)
admin.site.register(Quiz)
admin.site.register(PerformanceAnalysis)
