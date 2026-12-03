from django.apps import apps
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand

TIPOS = {
    "BigAutoField": "bigint", "AutoField": "integer", "CharField": "varchar", "TextField": "text",
    "BooleanField": "boolean", "DateTimeField": "timestamptz", "FloatField": "double",
    "PositiveSmallIntegerField": "smallint", "IntegerField": "integer", "JSONField": "jsonb",
    "ForeignKey": "bigint", "OneToOneField": "bigint",
}


def entidades():
    """(model, colunas) das tabelas do projeto, lidas direto dos models Django."""
    User = get_user_model()
    modelos = [(User, {"id", "username"})] + [(m, None) for m in apps.get_app_config("quiz").get_models()]
    saida = []
    for m, so_estas in modelos:
        cols = []
        for f in m._meta.concrete_fields:
            if so_estas and f.name not in so_estas:
                continue
            marcas = []
            if f.primary_key:
                marcas.append("PK")
            elif f.is_relation:
                marcas.append("FK")
            if f.unique and not f.primary_key:
                marcas.append("UK")
            cols.append((f.column, TIPOS.get(f.get_internal_type(), "text"), marcas, f.null))
        saida.append((m, cols))
    return saida


def relacoes():
    """(tabela_filha, tabela_pai, coluna, um_para_um)"""
    rels = []
    for m, _ in entidades():
        for f in m._meta.concrete_fields:
            if f.is_relation and f.related_model:
                rels.append((m._meta.db_table, f.related_model._meta.db_table, f.column, f.one_to_one))
    return rels


class Command(BaseCommand):
    help = "Imprime o diagrama entidade-relacionamento do banco (Mermaid ou Graphviz/DOT), gerado dos models."

    def add_arguments(self, parser):
        parser.add_argument("--formato", choices=["mermaid", "dot"], default="mermaid")

    def handle(self, *args, **o):
        ents, rels = entidades(), relacoes()
        if o["formato"] == "mermaid":
            linhas = ["erDiagram"]
            for filha, pai, col, um in rels:
                linhas.append(f'    {pai} ||--{"||" if um else "o{"} {filha} : "{col}"')
            for m, cols in ents:
                linhas.append(f"    {m._meta.db_table} {{")
                for nome, tipo, marcas, nulo in cols:
                    linhas.append(f"        {tipo} {nome}" + (f" {','.join(marcas)}" if marcas else ""))
                linhas.append("    }")
            self.stdout.write("\n".join(linhas))
            return
        linhas = ['digraph banco {', '  graph [rankdir=LR, fontname="DejaVu Sans", nodesep=0.5, ranksep=1.1, pad=0.3];',
                  '  node [shape=plain, fontname="DejaVu Sans", fontsize=11];',
                  '  edge [fontname="DejaVu Sans", fontsize=9, color="#5b5bf0", dir=both, arrowhead=crow, arrowtail=tee];']
        for m, cols in ents:
            t = m._meta.db_table
            cor = "#8b8fa8" if t == "auth_user" else "#5b5bf0"
            linhas.append(f'  {t} [label=<<TABLE BORDER="0" CELLBORDER="1" CELLSPACING="0" CELLPADDING="4">'
                          f'<TR><TD COLSPAN="3" BGCOLOR="{cor}"><FONT COLOR="white"><B>{t}</B></FONT></TD></TR>')
            for nome, tipo, marcas, nulo in cols:
                linhas.append(f'<TR><TD ALIGN="LEFT">{nome}</TD><TD ALIGN="LEFT"><FONT COLOR="#6b7090">{tipo}'
                              f'{"" if not nulo else "?"}</FONT></TD><TD>{"<B>" + " ".join(marcas) + "</B>" if marcas else "&nbsp;"}</TD></TR>')
            linhas.append('</TABLE>>];')
        for filha, pai, col, um in rels:
            linhas.append(f'  {pai} -> {filha} [label="{col}"{", arrowhead=tee" if um else ""}];')
        linhas.append("}")
        self.stdout.write("\n".join(linhas))
