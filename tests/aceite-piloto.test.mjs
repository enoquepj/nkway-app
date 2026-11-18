import assert from "node:assert/strict";
import test from "node:test";
import { conferirPublicacao, lerMarcacoes, ORIGEM_NKWAY, ROTEIRO, SHA_PILOTO } from "../src/lib/aceite-piloto.ts";

function simular(respostas) {
  const chamadas = [];
  const fetcher = async (url, opcoes) => {
    chamadas.push({ url, opcoes });
    const resposta = respostas[chamadas.length - 1];
    if (resposta instanceof Error) throw resposta;
    if (!(resposta instanceof Response)) throw new Error("Consulta inesperada");
    return resposta;
  };
  return { chamadas, fetcher };
}

test("confere health antes do SHA da Fase 1 e só faz GETs sem credenciais", async () => {
  const { chamadas, fetcher } = simular([
    Response.json({ ok: true }),
    Response.json({ identificado: true, commit: SHA_PILOTO }),
  ]);
  const dados = await conferirPublicacao(fetcher);
  assert.equal(dados.saude, "ok");
  assert.equal(dados.versao, "confirmada");
  assert.equal(dados.commit, SHA_PILOTO);
  assert.ok(Number.isFinite(Date.parse(dados.consultadoEm)));
  assert.deepEqual(chamadas.map(({ url }) => url), [`${ORIGEM_NKWAY}/api/health`, `${ORIGEM_NKWAY}/api/versao`]);
  for (const { opcoes } of chamadas) {
    assert.equal(opcoes.method, "GET");
    assert.equal(opcoes.credentials, "omit");
    assert.equal(opcoes.cache, "no-store");
    assert.equal(opcoes.redirect, "error");
    assert.ok(opcoes.signal instanceof AbortSignal);
  }
});

for (const [caso, resposta] of [
  ["HTTP de erro", Response.json({ ok: true }, { status: 503 })],
  ["indicador falso", Response.json({ ok: false })],
  ["indicador não booleano", Response.json({ ok: "true" })],
  ["corpo não JSON", new Response("indisponível")],
  ["erro de rede", new Error("sem rede")],
]) {
  test(`não consulta a versão quando o health tem ${caso}`, async () => {
    const { chamadas, fetcher } = simular([resposta]);
    const dados = await conferirPublicacao(fetcher);
    assert.equal(dados.saude, "falha");
    assert.equal(dados.versao, "nao-consultada");
    assert.equal(dados.commit, null);
    assert.deepEqual(chamadas.map(({ url }) => url), [`${ORIGEM_NKWAY}/api/health`]);
  });
}

for (const [caso, commit, esperado] of [
  ["SHA anterior abreviado", "7e8c148", "anterior"],
  ["SHA anterior completo (simulado)", `7e8c148${"0".repeat(33)}`, "anterior"],
  ["outro SHA (simulado)", "a".repeat(40), "diferente"],
  ["SHA malformado", "resultado inválido", "indisponivel"],
]) {
  test(`não confirma o piloto com ${caso}`, async () => {
    const { fetcher } = simular([
      Response.json({ ok: true }),
      Response.json({ identificado: true, commit }),
    ]);
    const dados = await conferirPublicacao(fetcher);
    assert.equal(dados.saude, "ok");
    assert.equal(dados.versao, esperado);
    assert.equal(dados.commit, esperado === "indisponivel" ? null : commit);
  });
}

test("não confia no commit se a versão não estiver identificada", async () => {
  const { fetcher } = simular([
    Response.json({ ok: true }),
    Response.json({ identificado: false, commit: SHA_PILOTO }),
  ]);
  const dados = await conferirPublicacao(fetcher);
  assert.equal(dados.versao, "indisponivel");
  assert.equal(dados.commit, null);
});

test("recupera só passos válidos, sem repetições, na ordem do roteiro", () => {
  assert.equal(new Set(ROTEIRO.map(({ id }) => id)).size, 7);
  assert.deepEqual(lerMarcacoes('["fechar-caixa", "desconhecido", "instalar", "instalar"]'), ["instalar", "fechar-caixa"]);
  assert.deepEqual(lerMarcacoes('{"instalar": true}'), []);
  assert.deepEqual(lerMarcacoes("#"), []);
  assert.deepEqual(lerMarcacoes(null), []);
});
