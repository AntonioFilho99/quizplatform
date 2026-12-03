# Diagrama do banco de dados

Gerado automaticamente a partir dos models Django (`python manage.py gerar_diagrama`), então reflete o banco real.
A versão em imagem está em [`diagrama-banco.png`](diagrama-banco.png); o diagrama abaixo é renderizado pelo próprio GitHub.

![Diagrama do banco](diagrama-banco.png)

```mermaid
erDiagram
    quiz_category ||--o{ quiz_subject : "categoria_id"
    quiz_subject ||--o{ quiz_question : "assunto_id"
    quiz_question ||--o{ quiz_answer : "pergunta_id"
    quiz_category ||--o{ quiz_quiz : "categoria_id"
    auth_user ||--o{ quiz_quizattempt : "usuario_id"
    quiz_quiz ||--o{ quiz_quizattempt : "quiz_id"
    quiz_subject ||--o{ quiz_quizattempt : "assunto_id"
    quiz_quizattempt ||--o{ quiz_userresponse : "tentativa_id"
    quiz_question ||--o{ quiz_userresponse : "pergunta_id"
    quiz_answer ||--o{ quiz_userresponse : "resposta_id"
    quiz_quizattempt ||--|| quiz_performanceanalysis : "tentativa_id"
    auth_user {
        integer id PK
        varchar username UK
    }
    quiz_category {
        bigint id PK
        varchar nome UK
        text descricao
    }
    quiz_subject {
        bigint id PK
        bigint categoria_id FK
        varchar nome
    }
    quiz_question {
        bigint id PK
        bigint assunto_id FK
        text texto
        text explicacao
        boolean ativa
    }
    quiz_answer {
        bigint id PK
        bigint pergunta_id FK
        varchar texto
        boolean correta
    }
    quiz_quiz {
        bigint id PK
        varchar titulo
        bigint categoria_id FK
        smallint num_perguntas
    }
    quiz_quizattempt {
        bigint id PK
        bigint usuario_id FK
        bigint quiz_id FK
        timestamptz iniciado_em
        timestamptz finalizado_em
        smallint total
        smallint acertos
        smallint erros
        double percentual
        bigint assunto_id FK
        varchar modo
    }
    quiz_userresponse {
        bigint id PK
        bigint tentativa_id FK
        bigint pergunta_id FK
        bigint resposta_id FK
        boolean correta
        smallint ordem
        text explicacao_ia
    }
    quiz_performanceanalysis {
        bigint id PK
        bigint tentativa_id FK,UK
        jsonb por_assunto
        text diagnostico
        text recomendacoes
        double variacao
        timestamptz criado_em
    }

```

## Tabelas e relacionamentos (11 chaves estrangeiras)

| Tabela | Papel | Relações (FK) |
|---|---|---|
| `auth_user` | usuários (tabela padrão do Django) | — |
| `quiz_category` | categorias (ex.: Matemática) | — |
| `quiz_subject` | assuntos dentro de uma categoria | `categoria_id` → category |
| `quiz_question` | perguntas | `assunto_id` → subject |
| `quiz_answer` | alternativas de cada pergunta | `pergunta_id` → question |
| `quiz_quiz` | configuração de quiz de uma categoria | `categoria_id` → category |
| `quiz_quizattempt` | uma rodada de um usuário | `usuario_id` → user, `quiz_id` → quiz, `assunto_id` → subject (opcional) |
| `quiz_userresponse` | resposta dada a cada pergunta da rodada | `tentativa_id` → attempt, `pergunta_id` → question, `resposta_id` → answer (nula até responder) |
| `quiz_performanceanalysis` | análise (diagnóstico) da rodada, 1 para 1 | `tentativa_id` → attempt (único) |

## Regras de integridade no banco (não dependem do Django)

| Restrição | Tipo | Garante |
|---|---|---|
| `chk_tentativa_percentual` | CHECK | percentual entre 0 e 100 |
| `chk_tentativa_modo` | CHECK | modo só pode ser `normal` ou `revisao` |
| `chk_tentativa_acertos_total` | CHECK | acertos nunca maiores que o total de perguntas |
| `uniq_uma_correta_por_pergunta` | UNIQUE parcial (`WHERE correta`) | no máximo uma alternativa correta por pergunta |
| `uniq_pergunta_por_tentativa` | UNIQUE | a mesma pergunta não se repete na mesma rodada |
| `quiz_category.nome`, `(categoria, nome)` do assunto, `auth_user.username` | UNIQUE | sem duplicatas |
| colunas obrigatórias | NOT NULL | só `finalizado_em`, `assunto_id` e `resposta_id` aceitam nulo (rodada em andamento / sem assunto) |

Índice próprio: `idx_tent_usuario_inicio` em `quiz_quizattempt (usuario_id, iniciado_em DESC) WHERE finalizado_em IS NOT NULL`
(ver [`evidencias/`](evidencias/README.md)). As demais chaves estrangeiras já ganham índice automático.
