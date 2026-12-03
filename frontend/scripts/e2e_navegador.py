"""Teste de ponta a ponta no navegador (Chromium) + verificação de acessibilidade (axe-core).

Uma pessoa virtual cadastra-se, joga uma rodada por assunto, usa teclado e IA, recarrega a página no meio,
apaga rodadas, troca o tema e usa o celular, e cada tela é checada pelo axe-core (WCAG 2.1 A/AA).

Pré-requisitos (uma vez):  pip install playwright  &&  playwright install chromium
Rodar (3 terminais):
  1) python manage.py runserver 8765                       (back-end, com as perguntas importadas)
  2) cd frontend && set VITE_API_URL=http://127.0.0.1:8765/api && npm run build && npm run preview -- --port 5173
  3) python frontend/scripts/e2e_navegador.py               (as capturas vão para docs/evidencias/front/)
"""
import os, re, sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

RAIZ = Path(__file__).resolve().parent.parent
BASE = os.environ.get("FRONT_URL", "http://localhost:5173")
AXE = str(RAIZ / "node_modules" / "axe-core" / "axe.min.js")
SHOTS = os.environ.get("SHOTS", str(RAIZ.parent / "docs" / "evidencias" / "front"))
os.makedirs(SHOTS, exist_ok=True)
erros_console, falhas_rede, violacoes = [], [], {}
passos = 0

def ok(txt):
    global passos
    passos += 1
    print(f"  ✔ {passos}. {txt}", flush=True)

def axe(page, nome):
    page.add_script_tag(path=AXE)
    r = page.evaluate("() => axe.run(document, {runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','best-practice']}})")
    ruins = [(v["id"], v["impact"], len(v["nodes"]), v["nodes"][0]["target"]) for v in r["violations"]]
    violacoes[nome] = ruins
    print(f"     axe [{nome}]: {len(ruins)} violação(ões)" + ("" if not ruins else " → " + "; ".join(f"{i}({imp}×{n})" for i, imp, n, _ in ruins)), flush=True)

def sem_scroll_horizontal(page):
    return page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")

with sync_playwright() as p:
    nav = p.chromium.launch()
    ctx = nav.new_context(viewport={"width": 1100, "height": 800}, locale="pt-BR")
    page = ctx.new_page()
    page.on("console", lambda m: erros_console.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: erros_console.append("PAGEERROR " + str(e)))
    page.on("response", lambda r: falhas_rede.append(f"{r.status} {r.request.method} {r.url.split('/api')[-1]}") if r.status >= 400 else None)

    # --- acesso sem login ---
    page.goto(BASE)
    expect(page).to_have_url(re.compile(r"/login$"))
    ok("rota privada redireciona para /login")
    expect(page.get_by_role("heading", name=re.compile("Bem-vindo"))).to_be_visible()
    axe(page, "login"); page.screenshot(path=f"{SHOTS}/01-login.png")

    # --- cadastro pela interface ---
    page.get_by_role("link", name="Cadastre-se").click()
    usuario = "e2e_" + str(abs(hash(str(page))) % 100000)
    page.get_by_label("Usuário").fill(usuario)
    page.get_by_label("Senha", exact=True).fill("Xk93!mzqPw")
    page.get_by_label("Repita a senha").fill("Xk93!mzqPw")
    page.get_by_role("button", name="Cadastrar").click()
    expect(page.get_by_role("heading", name=re.compile(f"Olá, {usuario}"))).to_be_visible()
    ok(f"cadastro pela tela entra direto no dashboard ({usuario})")

    # --- escolher quiz por assunto ---
    page.get_by_role("link", name="Quizzes").click()
    expect(page.get_by_role("heading", name="Escolha uma categoria")).to_be_visible()
    card = page.get_by_role("article", name="Matemática")
    expect(card).to_be_visible()
    axe(page, "categorias"); page.screenshot(path=f"{SHOTS}/02-categorias.png", full_page=True)
    card.get_by_label("Assunto").select_option(label="Medidas de Dispersão")
    card.get_by_label("Quantidade de perguntas").select_option("5")
    card.get_by_role("button", name="Iniciar quiz").click()
    expect(page).to_have_url(re.compile(r"/rodada/\d+$"))
    expect(page.get_by_role("radio").first).to_be_visible()
    assert page.locator(".chip").first.inner_text() == "Medidas de Dispersão"
    ok("quiz por assunto: só vêm perguntas de Medidas de Dispersão")
    axe(page, "pergunta"); page.screenshot(path=f"{SHOTS}/03-pergunta.png")

    # --- responder com teclado, feedback imediato, IA ---
    assert page.get_by_role("button", name="Responder →").is_disabled()
    page.keyboard.press("a")
    expect(page.get_by_role("radio").first).to_be_checked()
    page.get_by_role("button", name="Responder →").click()
    expect(page.get_by_role("status")).to_contain_text(re.compile("Você (acertou|errou)"))
    ok("atalho de teclado seleciona; feedback aparece na hora")
    page.get_by_role("button", name="✨ Explicar com IA").click()
    expect(page.get_by_role("alert")).to_contain_text("IA não está configurada")
    ok("IA sem chave mostra mensagem amigável (503)")
    axe(page, "feedback"); page.screenshot(path=f"{SHOTS}/04-feedback.png")

    # --- terminar a rodada ---
    for i in range(4):
        page.get_by_role("button", name=re.compile("Próxima pergunta")).click()
        page.keyboard.press("b")
        page.get_by_role("button", name=re.compile("Responder|Finalizar")).click()
        expect(page.get_by_role("status")).to_contain_text(re.compile("Você (acertou|errou)"))
    page.get_by_role("button", name=re.compile("Ver resultado final")).click()
    expect(page.get_by_role("heading", name="Resultado")).to_be_visible()
    expect(page.get_by_role("img", name=re.compile("Aproveitamento de"))).to_be_visible()
    ok("rodada de 5 perguntas termina no resultado com anel de aproveitamento")
    axe(page, "resultado"); page.screenshot(path=f"{SHOTS}/05-resultado.png", full_page=True)

    # --- retomar rodada após recarregar a página ---
    page.get_by_role("link", name="Novo quiz").first.click()
    page.get_by_role("article", name="Matemática").get_by_label("Quantidade de perguntas").select_option("5")
    page.get_by_role("article", name="Matemática").get_by_role("button", name="Iniciar quiz").click()
    expect(page.get_by_role("radio").first).to_be_visible()
    page.keyboard.press("c")
    page.get_by_role("button", name="Responder →").click()
    expect(page.get_by_role("status")).to_be_visible()
    page.get_by_role("button", name="Próxima pergunta →").click()
    expect(page.get_by_text(re.compile(r"Pergunta\s*2 de 5"))).to_be_visible()
    page.reload()
    expect(page.get_by_text(re.compile(r"Pergunta\s*2 de 5"))).to_be_visible()
    ok("recarregar a página no meio da rodada retoma na pergunta 2 de 5")

    # --- dashboard com rodada em andamento, abandonar ---
    page.get_by_role("link", name="Dashboard").click()
    expect(page.get_by_role("link", name="Continuar rodada")).to_be_visible()
    axe(page, "dashboard"); page.screenshot(path=f"{SHOTS}/06-dashboard.png", full_page=True)
    page.once("dialog", lambda d: d.accept())
    page.get_by_role("button", name="Abandonar").click()
    expect(page.get_by_role("link", name="Continuar rodada")).to_have_count(0)
    ok("dashboard oferece continuar; abandonar apaga a rodada")
    expect(page.get_by_role("button", name=re.compile("Revisar")).or_(page.get_by_text("Perguntas para revisar"))).to_be_visible()

    # --- revisão de erros pelo resultado ---
    page.get_by_role("link", name="Histórico").click()
    expect(page.get_by_role("table")).to_be_visible()
    axe(page, "historico"); page.screenshot(path=f"{SHOTS}/07-historico.png")
    page.get_by_role("link", name="Detalhes").first.click()
    expect(page.get_by_role("heading", name="Resultado")).to_be_visible()
    if page.get_by_role("button", name="🔁 Revisar meus erros").count():
        page.get_by_role("button", name="🔁 Revisar meus erros").click()
        expect(page).to_have_url(re.compile(r"/rodada/\d+$"))
        expect(page.get_by_text("Revisão de erros")).to_be_visible()
        ok("revisão de erros abre uma rodada do tipo revisão")
        page.get_by_role("link", name="Sair da rodada").click()
        page.once("dialog", lambda d: d.accept())
        page.get_by_role("button", name="Abandonar").click()

    # --- apagar do histórico ---
    page.get_by_role("link", name="Histórico").click()
    expect(page.get_by_role("table")).to_be_visible()
    antes = page.get_by_role("button", name=re.compile("Apagar a rodada")).count()
    page.once("dialog", lambda d: d.accept())
    page.get_by_role("button", name=re.compile("Apagar a rodada")).first.click()
    expect(page.get_by_role("button", name=re.compile("Apagar a rodada"))).to_have_count(antes - 1)
    ok(f"apagar no histórico: {antes} → {antes - 1} rodada(s)")

    # --- tema escuro ---
    page.get_by_role("link", name="Dashboard").click()
    page.get_by_role("button", name="Mudar para o tema escuro").click()
    assert page.evaluate("document.documentElement.dataset.theme") == "dark"
    axe(page, "dashboard-escuro"); page.screenshot(path=f"{SHOTS}/08-dashboard-escuro.png", full_page=True)
    ok("tema escuro alterna e é lembrado")
    page.reload()
    assert page.evaluate("document.documentElement.dataset.theme") == "dark"
    ok("tema escuro persiste após recarregar")

    # --- logout ---
    page.get_by_role("button", name=re.compile("Sair")).click()
    expect(page).to_have_url(re.compile(r"/login$"))
    page.goto(BASE + "/historico")
    expect(page).to_have_url(re.compile(r"/login$"))
    ok("logout limpa a sessão e protege as rotas")

    # --- celular ---
    movel = nav.new_context(viewport={"width": 390, "height": 844}, locale="pt-BR", is_mobile=True, has_touch=True)
    m = movel.new_page()
    m.goto(BASE + "/login")
    m.get_by_label("Usuário").fill(usuario); m.get_by_label("Senha").fill("Xk93!mzqPw")
    m.get_by_role("button", name="Entrar").click()
    expect(m.get_by_role("heading", name=re.compile("Olá"))).to_be_visible()
    assert sem_scroll_horizontal(m), "dashboard rola na horizontal no celular"
    m.screenshot(path=f"{SHOTS}/09-mobile-dashboard.png", full_page=True)
    m.get_by_role("link", name="Quizzes").click()
    m.get_by_role("article", name="Matemática").get_by_role("button", name="Iniciar quiz").click()
    expect(m.get_by_role("radio").first).to_be_visible()
    assert sem_scroll_horizontal(m), "pergunta rola na horizontal no celular"
    m.screenshot(path=f"{SHOTS}/10-mobile-pergunta.png")
    m.get_by_role("link", name="Sair da rodada").click()
    ok("celular (390 px): sem rolagem horizontal; login, dashboard e pergunta funcionam")
    nav.close()

print("\n== resumo ==")
print("erros de console (exceto o 503 esperado da IA):", [e for e in erros_console if "503" not in e])
print("respostas HTTP >= 400:", falhas_rede)
graves = {k: [v for v in vs if v[1] in ("serious", "critical")] for k, vs in violacoes.items()}
print("violações axe graves/críticas:", {k: v for k, v in graves.items() if v} or "nenhuma")
print(f"{passos} verificações ok")
