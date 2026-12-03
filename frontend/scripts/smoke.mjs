// Teste de integração: percorre o fluxo do usuário usando o MESMO cliente (src/api.js) que o React usa,
// contra uma API Django rodando de verdade.   Uso:  npm run smoke   (API_URL=... para outro endereço)
import assert from "node:assert/strict";
import { api, ApiError, token } from "../src/api.js";

const memoria = new Map();
globalThis.localStorage = {
  getItem: (k) => memoria.get(k) ?? null,
  setItem: (k, v) => memoria.set(k, String(v)),
  removeItem: (k) => memoria.delete(k),
};

let passos = 0;
const ok = (texto) => console.log(`  ✔ ${++passos}. ${texto}`);
const usuario = `smoke_${Date.now().toString(36)}`;
const senha = "Xk93!mzqPw";

console.log(`Smoke test — ${globalThis.process?.env?.API_URL || "http://127.0.0.1:8000/api"}`);

// 1. Conta e sessão
const sessao = await api.registro(usuario, senha);
assert.ok(sessao.token && sessao.usuario.username === usuario);
token.salvar(sessao.token);
ok("cadastro devolve token e usuário");
assert.equal((await api.me()).username, usuario);
ok("rota protegida aceita o token");
await assert.rejects(api.registro(usuario, senha), (e) => e instanceof ApiError && e.status === 400 && /Usuário/.test(e.message));
ok("cadastro repetido é recusado com mensagem amigável");
await assert.rejects(api.registro("outro_" + usuario, "123"), (e) => e.status === 400 && /Senha/.test(e.message));
ok("senha fraca é recusada pelo servidor");

// 2. Categorias
const categorias = await api.categorias();
const cat = categorias.find((c) => c.nome === "Matemática") ?? categorias.find((c) => c.total_perguntas > 0);
assert.ok(cat && cat.assuntos.length > 0 && typeof cat.icone === "string");
ok(`categorias carregam (${categorias.length}); usando "${cat.nome}" com ${cat.total_perguntas} perguntas`);

// 3. Rodada completa
const rodada = await api.iniciarRodada({ categoria: cat.id, quantidade: 3 });
assert.equal(rodada.total, 3);
for (const alt of rodada.pergunta.pergunta.alternativas) assert.deepEqual(Object.keys(alt).sort(), ["id", "texto"]);
ok("rodada iniciada; as alternativas NÃO trazem o gabarito");
await assert.rejects(api.iniciarRodada({ categoria: cat.id, modo: "revisao" }), (e) => e.status === 409);
ok("revisão sem erros pendentes devolve 409");

let estado = rodada, ultimo, acertou = 0;
while (estado.pergunta) {
  const item = estado.pergunta;
  ultimo = await api.responder(rodada.id, item.pergunta.alternativas[0].id);
  assert.equal(typeof ultimo.correta, "boolean");
  assert.ok(item.pergunta.alternativas.some((a) => a.id === ultimo.alternativa_correta));
  acertou += ultimo.correta ? 1 : 0;
  estado = { pergunta: ultimo.proxima };
}
assert.equal(ultimo.finalizada, true);
ok(`3 respostas enviadas com feedback imediato (${acertou} acerto${acertou === 1 ? "" : "s"})`);

// 4. Resultado
const res = await api.resultado(rodada.id);
assert.equal(res.total, 3);
assert.equal(res.acertos, acertou);
assert.equal(res.respostas.length, 3);
assert.ok(res.respostas.every((r) => typeof r.correta === "string" && r.correta.length > 0));
assert.ok(res.analise.diagnostico.length > 0 && Array.isArray(res.analise.por_assunto));
ok(`resultado: ${res.percentual}% · diagnóstico: "${res.analise.diagnostico}"`);

// 5. IA (sem chave configurada o servidor deve responder 503; com chave, devolve a explicação)
try {
  const r = await api.explicarIA(res.respostas[0].item_id);
  assert.ok(r.explicacao && r.aviso);
  ok("IA respondeu e o aviso de transparência veio junto");
} catch (e) {
  assert.ok(e instanceof ApiError && [502, 503].includes(e.status), `erro inesperado da IA: ${e.message}`);
  ok(`IA sem chave/provedor: servidor respondeu ${e.status} — "${e.message}" (esperado sem AI_API_KEY)`);
}

// 6. Revisão de erros (quando errou algo)
if (res.erros > 0) {
  const revisao = await api.iniciarRodada({ categoria: cat.id, modo: "revisao" });
  assert.equal(revisao.modo, "revisao");
  assert.ok(revisao.total >= 1 && revisao.total <= res.erros);
  ok(`revisão de erros iniciada com ${revisao.total} pergunta(s)`);
  const d = await api.dashboard();
  assert.equal(d.rodada_em_andamento, revisao.id);
  ok("dashboard aponta a rodada em andamento");
  await api.apagarRodada(revisao.id);
  ok("rodada em andamento abandonada (DELETE)");
}

// 7. Histórico, dashboard e exclusão
const hist = await api.historico({ page: 1, categoria: cat.id });
assert.equal(hist.count, 1);
assert.equal(hist.results[0].id, rodada.id);
ok("histórico lista a rodada e aceita filtro por categoria");
const dash = await api.dashboard();
assert.equal(dash.total_rodadas, 1);
assert.equal(dash.evolucao.length, 1);
ok(`dashboard: ${dash.total_rodadas} rodada, média ${dash.media}%`);
await api.apagarRodada(rodada.id);
assert.equal((await api.historico()).count, 0);
await assert.rejects(api.rodada(rodada.id), (e) => e.status === 404);
ok("rodada apagada: sai do histórico e devolve 404");

// 8. Logout invalida o token
await api.logout();
await assert.rejects(api.me(), (e) => e.status === 401);
ok("logout invalida o token (401)");

console.log(`\nTudo certo: ${passos} verificações passaram.`);
