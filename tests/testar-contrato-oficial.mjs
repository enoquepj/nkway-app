#!/usr/bin/env node
/**
 * NKway app · prova de alinhamento com o contrato OFICIAL do site (docs/CONTRATO_API_MOBILE.md).
 *
 * Executa os MONTADORES DE CORPO do app (src/contrato.ts, código real) contra o site oficial:
 *   node --experimental-strip-types tests/testar-contrato-oficial.mjs [BASE]
 * Variáveis: NKWAY_API_BASE (padrão http://127.0.0.1:3000) · DATABASE_URL (opcional: só para
 * criar um produto de teste na empresa criada e apagá-la no fim; sem ele, a parte de venda é pulada
 * e a empresa de teste fica no banco local).
 * Só roda contra localhost. Nunca imprime token. Cria uma empresa pelo próprio cadastro do app.
 */
import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  UFS,
  cnpjValido,
  cpfValido,
  documentoValido,
  corpoAbrirCaixa,
  corpoCadastro,
  corpoContratar,
  corpoFecharCaixa,
  corpoVenda,
  estimarCiclo,
  FUNDO_TROCO_PADRAO,
  lerAssinatura,
  lerCadastro,
  lerDinheiro,
  lerEstadoCaixa,
  lerPixEstaticoConfig,
  lerResumo,
  textoDinheiro,
  validarCadastro,
} from "../src/contrato.ts";

const BASE = process.env.NKWAY_API_BASE || process.argv[2] || "http://127.0.0.1:3000";
if (!["localhost", "127.0.0.1"].includes(new URL(BASE).hostname)) throw new Error("Este teste só roda contra localhost.");

let passou = 0;
async function caso(nome, fn) {
  await fn();
  passou++;
  console.log(`  ok ${nome}`);
}

/* ------------------------------------------------------------ 1. parte pura */
console.log("→ montadores e leitores do contrato (sem rede)");
await caso("dinheiro: lê o que a pessoa digita e formata como o site espera", () => {
  assert.equal(lerDinheiro("100"), 100);
  assert.equal(lerDinheiro("100,5"), 100.5);
  assert.equal(lerDinheiro("1.500,50"), 1500.5);
  assert.equal(lerDinheiro("1,500.50"), 1500.5);
  assert.equal(lerDinheiro("1500.50"), 1500.5);
  assert.equal(lerDinheiro("1.500"), 1500);
  assert.equal(lerDinheiro("R$ 13,58"), 13.58);
  for (const ruim of ["", "abc", "-5", "1..2", "1,2,3"]) assert.equal(lerDinheiro(ruim), null, ruim);
  assert.equal(textoDinheiro(1500.5), "1.500,50");
  assert.equal(textoDinheiro(0), "0,00");
  assert.equal(textoDinheiro(13.58), "13,58");
  assert.equal(textoDinheiro(113.58), "113,58");
  assert.equal(lerDinheiro(textoDinheiro(1234.56)), 1234.56);
});
await caso("venda: corpo no formato do site (tipo sem_nota, qtd/preco, pagamento com valor)", () => {
  const r = corpoVenda("fila-1", [{ produtoId: "p1", quantidade: 2, precoEstimado: 6.79 }, { produtoId: "p2", quantidade: 1, precoEstimado: 10 }], "dinheiro");
  assert.equal(r.ok, true);
  assert.deepEqual(r.corpo, { idFila: "fila-1", tipo: "sem_nota", itens: [{ produtoId: "p1", qtd: 2, preco: 6.79 }, { produtoId: "p2", qtd: 1, preco: 10 }], pagamentos: [{ forma: "dinheiro", valor: 23.58 }] });
  assert.equal(r.total, 23.58);
  assert.deepEqual(corpoVenda("f", [{ produtoId: "p", quantidade: 1, precoEstimado: 10 }], "cartao").corpo.pagamentos, [{ forma: "credito", valor: 10 }]);
  assert.deepEqual(corpoVenda("f", [{ produtoId: "p", quantidade: 1, precoEstimado: 10 }], "pix").corpo.pagamentos, [{ forma: "pix", valor: 10 }]);
  assert.deepEqual(corpoVenda("f", [{ produtoId: "p", quantidade: 1, precoEstimado: 10 }], "debito").corpo.pagamentos, [{ forma: "debito", valor: 10 }], "cartão de débito vai como debito");
});
await caso("venda em dinheiro: valor recebido vai no pagamento e o troco é a diferença", () => {
  const itens = [{ produtoId: "p", quantidade: 2, precoEstimado: 6.79 }];
  const exato = corpoVenda("f", itens, "dinheiro", 13.58);
  assert.equal(exato.ok, true);
  assert.equal(exato.corpo.pagamentos[0].valor, 13.58);
  assert.equal(exato.troco, 0);
  const comTroco = corpoVenda("f", itens, "dinheiro", 20);
  assert.equal(comTroco.corpo.pagamentos[0].valor, 20);
  assert.equal(comTroco.troco, 6.42);
  assert.equal(comTroco.total, 13.58);
  assert.match(corpoVenda("f", itens, "dinheiro", 10).erro, /menor que o total/);
  const pix = corpoVenda("f", itens, "pix", 20); // valor recebido só vale para dinheiro
  assert.equal(pix.corpo.pagamentos[0].valor, 13.58);
  assert.equal(pix.troco, 0);
  assert.equal(FUNDO_TROCO_PADRAO, 100);
});
await caso("venda: recusa carrinho vazio, item sem preço e total zerado antes de gastar internet", () => {
  assert.equal(corpoVenda("f", [], "pix").ok, false);
  assert.match(corpoVenda("f", [{ produtoId: "p", quantidade: 1, precoEstimado: null }], "pix").erro, /sem preço/);
  assert.equal(corpoVenda("f", [{ produtoId: "p", quantidade: 0, precoEstimado: 5 }], "pix").ok, false);
  assert.equal(corpoVenda("f", [{ produtoId: "p", quantidade: 1, precoEstimado: 0 }], "pix").ok, false);
});
await caso("caixa: abrir com saldoInicial em texto; fechar cego só com o que foi contado", () => {
  assert.deepEqual(corpoAbrirCaixa(100), { saldoInicial: "100,00" });
  assert.deepEqual(corpoAbrirCaixa(50.5), { saldoInicial: "50,50" });
  const f = corpoFecharCaixa({ dinheiro: "113,58", pix: "", credito: "0" }, "");
  assert.equal(f.ok, true);
  assert.deepEqual(f.corpo, { valoresInformados: { dinheiro: "113,58", credito: "0,00" } });
  assert.equal(f.total, 113.58);
  assert.deepEqual(corpoFecharCaixa({ dinheiro: "100" }, "Faltou troco, conferir com o gerente").corpo, { valoresInformados: { dinheiro: "100,00" }, justificativa: "Faltou troco, conferir com o gerente" });
  assert.equal(corpoFecharCaixa({ dinheiro: "abc" }, "").ok, false);
  assert.equal(corpoFecharCaixa({ dinheiro: "1" }, "curta").ok, false);
});
await caso("caixa: estado do site (sessao null = fechado) vira aberto/fechado, número e formas", () => {
  assert.deepEqual(lerEstadoCaixa({ ok: true, sessao: null, formas: [] }), { aberto: false, sessaoId: null, numero: null, bloquearVendaDinheiro: false, formas: [{ id: "dinheiro", rotulo: "Dinheiro" }, { id: "pix", rotulo: "Pix" }, { id: "credito", rotulo: "Crédito" }, { id: "debito", rotulo: "Débito" }] });
  const aberto = lerEstadoCaixa({ ok: true, sessao: { sessaoId: "s1", numero: 3, bloquearVendaDinheiro: true }, formas: [{ id: "dinheiro", rotulo: "Dinheiro" }, { id: "pix", rotulo: "PIX" }] });
  assert.equal(aberto.aberto, true);
  assert.equal(aberto.sessaoId, "s1");
  assert.equal(aberto.numero, 3);
  assert.equal(aberto.bloquearVendaDinheiro, true);
  assert.deepEqual(aberto.formas, [{ id: "dinheiro", rotulo: "Dinheiro" }, { id: "pix", rotulo: "PIX" }]);
  assert.equal(lerEstadoCaixa({ ok: true, aberto: false, sessao: { sessaoId: "s1" } }).aberto, false);
});
await caso("criar conta: valida como o site (empresa, CPF ou CNPJ com DV, telefone, UF, senha)", () => {
  const vazio = { empresa: "", cnpj: "", nome: "", email: "", telefone: "", uf: "", municipio: "", porte: "MEI", regime: "mei", senha: "" };
  const erros = validarCadastro(vazio);
  for (const campo of ["empresa", "nome", "cnpj", "email", "telefone", "uf", "senha"]) assert.ok(erros[campo], campo);
  assert.equal(cnpjValido("11111111111111"), false);
  assert.equal(cnpjValido("12345678000195"), true, "CNPJ de exemplo com DV válido");
  assert.equal(cnpjValido("12345678000196"), false);
  assert.equal(cnpjValido("1234567800019"), false);
  assert.equal(cpfValido("11111111111"), false, "CPF com dígitos repetidos");
  assert.equal(cpfValido("12345678909"), true, "CPF de exemplo com DV válido");
  assert.equal(cpfValido("12345678908"), false);
  assert.equal(cpfValido("1234567890"), false);
  assert.equal(documentoValido("12345678909"), true);
  assert.equal(documentoValido("12345678000195"), true);
  assert.equal(documentoValido("1234567890"), false);
  assert.deepEqual(
    validarCadastro({ ...vazio, empresa: "Bar do Zé", nome: "Zé", email: "ze@teste.com.br", telefone: "69999991234", uf: "RO", senha: "123456", cnpj: "12345678909" }),
    {},
    "formulário de pessoa física passa na validação do app",
  );
  assert.equal(UFS.length, 27);
  assert.ok(UFS.includes("SP"));
});
await caso("config do sync: lê o Pix estático da empresa (vazio quando não há)", () => {
  assert.equal(lerPixEstaticoConfig(null), "");
  assert.equal(lerPixEstaticoConfig({}), "");
  assert.equal(lerPixEstaticoConfig({ pixEstatico: 123 }), "");
  assert.equal(lerPixEstaticoConfig({ pixEstatico: "  000201abc  " }), "000201abc");
});
await caso("resumo da loja: lê hoje, mês, ticket médio e caixa; null quando não vem", () => {
  assert.equal(lerResumo(null), null);
  assert.equal(lerResumo({ ok: false }), null);
  const r = lerResumo({ ok: true, hoje: { vendas: 2, total: 30 }, mes: { vendas: 5, total: 120.5 }, ticketMedio: 24.1, caixa: { aberto: true, numero: 7, terminal: "CAIXA 1", operador: "Maria" } });
  assert.deepEqual(r, { hoje: { vendas: 2, total: 30 }, mes: { vendas: 5, total: 120.5 }, ticketMedio: 24.1, caixa: { aberto: true, numero: 7, terminal: "CAIXA 1", operador: "Maria" } });
  const vazio = lerResumo({ ok: true });
  assert.deepEqual(vazio, { hoje: { vendas: 0, total: 0 }, mes: { vendas: 0, total: 0 }, ticketMedio: 0, caixa: { aberto: false } });
});
await caso("assinatura: corpo com precoId; estimativa do anual", () => {
  assert.deepEqual(corpoContratar({ planoId: "app", precoId: "preco-1", ciclo: "anual", forma: "boleto" }), { planoId: "app", precoId: "preco-1", ciclo: "anual", formaPagamento: "boleto" });
  assert.equal(estimarCiclo(59.9, "mensal", 20), 59.9);
  assert.equal(estimarCiclo(59.9, "anual", 20), 575.04);
});

/* ------------------------------------------------------------ 2. site oficial */
console.log(`→ contrato real do site em ${BASE}`);
const saude = await fetch(`${BASE}/api/health`, { signal: AbortSignal.timeout(5000) }).then((r) => r.ok).catch(() => false);
if (!saude) {
  console.error("FALHA: o site não respondeu. Suba a prévia (build_and_start) antes de rodar.");
  process.exit(1);
}

const post = async (rota, corpo, token) => {
  const r = await fetch(`${BASE}${rota}`, { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(corpo) });
  return { status: r.status, json: await r.json().catch(() => ({})) };
};
const get = async (rota, token) => {
  const r = await fetch(`${BASE}${rota}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: r.status, json: await r.json().catch(() => ({})) };
};
function cnpjNovo() {
  const b = Array.from({ length: 8 }, () => Math.floor(Math.random() * 10)).concat([0, 0, 0, 1]);
  if (b.slice(0, 8).every((d) => d === b[0])) b[0] = (b[0] + 1) % 10;
  const dv = (d) => { let p = d.length - 7, s = 0; for (const x of d) { s += x * p--; if (p < 2) p = 9; } const r = s % 11; return r < 2 ? 0 : 11 - r; };
  const d1 = dv(b);
  return [...b, d1, dv([...b, d1])].join("");
}

/** "Pix copia e cola" (BR Code EMV) com CRC-16 válido, para conferir o que o sync entrega. */
function pixValido() {
  const tlv = (id, v) => `${id}${String(v.length).padStart(2, "0")}${v}`;
  const corpo = `000201${tlv("26", tlv("00", "br.gov.bcb.pix") + tlv("01", "teste@nkway.com.br"))}${tlv("52", "0000")}${tlv("53", "986")}${tlv("54", "10.00")}${tlv("58", "BR")}${tlv("59", "NKWAY TESTE")}${tlv("60", "SAO PAULO")}${tlv("62", tlv("05", "APPTESTE"))}6304`;
  let crc = 0xffff;
  for (let i = 0; i < corpo.length; i++) { crc ^= corpo.charCodeAt(i) << 8; for (let b = 0; b < 8; b++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff; }
  return `${corpo}${crc.toString(16).toUpperCase().padStart(4, "0")}`;
}
function cpfNovo() {
  const b = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  if (b.every((d) => d === b[0])) b[0] = (b[0] + 1) % 10;
  const dv = (d) => { let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * (d.length + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  const d1 = dv(b);
  return [...b, d1, dv([...b, d1])].join("");
}

const form = { empresa: `LOJA TESTE APP ${randomUUID().slice(0, 6)}`, cnpj: cnpjNovo(), nome: "Teste App", email: `app-${randomUUID()}@teste.nkway.invalid`, telefone: "69999991234", uf: "RO", municipio: "Ji-Paraná", porte: "ME", regime: "simples", senha: "TesteApp!123" };
let empresaId = "";
let empresaPfId = "";
let token = "";
let precoId = "";
let assinaturaId = "";
let totalVenda = 0;
let totalDebito = 0;
const temBanco = Boolean(process.env.DATABASE_URL) && ["localhost", "127.0.0.1"].includes(new URL(process.env.DATABASE_URL).hostname);

try {
  await caso("cadastro inválido → 400 em JSON com o campo do erro", async () => {
    const r = await post("/api/mobile/cadastro", { ...corpoCadastro(form), empresa: "" });
    assert.equal(r.status, 400);
    assert.equal(r.json.ok, false);
    assert.equal(r.json.campo, "empresa");
  });
  await caso("cadastro válido (corpo do app) → 201 com token, usuário, empresa e acesso", async () => {
    assert.deepEqual(validarCadastro(form), {});
    const r = await post("/api/mobile/cadastro", corpoCadastro(form));
    assert.equal(r.status, 201, JSON.stringify(r.json));
    const c = lerCadastro(r.json, form.email);
    assert.ok(!("erro" in c), c.erro);
    assert.ok(c.token.split(".").length === 2);
    assert.equal(c.email, form.email);
    assert.equal(c.acesso?.nivel, "trial");
    empresaId = r.json.empresa.id;
    token = c.token;
  });
  await caso("cadastro com CPF (corpo do app) → 201 de pessoa física, documento mascarado e sessão em trial", async () => {
    const cpf = cpfNovo();
    const formPf = { ...form, empresa: `BAR TESTE APP ${randomUUID().slice(0, 6)}`, cnpj: cpf, nome: "Teste PF", email: `app-pf-${randomUUID()}@teste.nkway.invalid` };
    assert.deepEqual(validarCadastro(formPf), {});
    const r = await post("/api/mobile/cadastro", corpoCadastro(formPf));
    assert.equal(r.status, 201, JSON.stringify(r.json));
    empresaPfId = r.json.empresa.id;
    assert.equal(r.json.empresa.cnpj, `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}`);
    const s = await get("/api/mobile/sessao", r.json.token);
    assert.equal(s.status, 200);
    assert.equal(s.json.acesso.nivel, "trial");
    const invalido = await post("/api/mobile/cadastro", corpoCadastro({ ...formPf, email: `app-pf-x-${randomUUID()}@teste.nkway.invalid`, cnpj: "11111111111" }));
    assert.equal(invalido.status, 400);
    assert.equal(invalido.json.campo, "cnpj");
  });
  await caso("ponte de sessão: página do site abre logada com o cookie criado a partir do token do app", async () => {
    const get = await fetch(`${BASE}/api/mobile/entrar-web`);
    assert.equal(get.status, 405);
    const fd = new FormData(); fd.set("token", token); fd.set("para", "/produtos");
    const r = await fetch(`${BASE}/api/mobile/entrar-web`, { method: "POST", body: fd, redirect: "manual" });
    assert.equal(r.status, 303);
    assert.equal(r.headers.get("location"), "/produtos");
    const cookie = (r.headers.get("set-cookie") ?? "").split(";")[0];
    assert.match(cookie, /nkway\.sessao=/);
    const pagina = await fetch(`${BASE}/produtos`, { headers: { cookie }, redirect: "manual" });
    assert.equal(pagina.status, 200, "abre logada, sem tela de login");
    const ruim = new FormData(); ruim.set("token", "token.mentira"); ruim.set("para", "/produtos");
    assert.equal((await fetch(`${BASE}/api/mobile/entrar-web`, { method: "POST", body: ruim, redirect: "manual" })).status, 401);
  });
  await caso("a conta criada pelo app entra pela sessão e pelo login", async () => {
    const s = await get("/api/mobile/sessao", token);
    assert.equal(s.status, 200);
    assert.equal(s.json.usuario.email, form.email);
    assert.equal(s.json.acesso.nivel, "trial");
    const login = await post("/api/mobile/entrar", { email: form.email, senha: form.senha });
    assert.equal(login.status, 200);
  });
  await caso("sync: produtos com gtin/sku e cursor", async () => {
    const y = await get("/api/mobile/sync?full=1", token);
    assert.equal(y.status, 200);
    assert.ok(Array.isArray(y.json.produtos) && Array.isArray(y.json.clientes));
    assert.equal(typeof y.json.cursor, "string");
    for (const p of y.json.produtos) assert.ok("gtin" in p && "sku" in p, "o produto do site traz gtin e sku");
    assert.equal(lerPixEstaticoConfig(y.json.config), "", "sem Pix cadastrado, o config vem sem código");
  });
  await caso("resumo da loja (Home): o servidor devolve os totais e a situação do caixa", async () => {
    const r = await get("/api/mobile/resumo", token);
    assert.equal(r.status, 200, JSON.stringify(r.json));
    const resumo = lerResumo(r.json);
    assert.ok(resumo, "resumo legível");
    assert.equal(typeof resumo.hoje.vendas, "number");
    assert.equal(typeof resumo.mes.total, "number");
    assert.equal(typeof resumo.ticketMedio, "number");
    assert.equal(typeof resumo.caixa.aberto, "boolean");
    assert.equal(JSON.stringify(r.json).toLowerCase().includes("esperado"), false, "o resumo nunca traz valor esperado de caixa");
  });
  await caso("assinatura GET: plano vigente do app com precoId", async () => {
    const r = await get("/api/mobile/assinatura", token);
    assert.equal(r.status, 200);
    const s = lerAssinatura(r.json);
    assert.equal(s.plano?.id, "app");
    assert.equal(s.plano?.valor, 59.9);
    assert.ok(s.plano?.precoId);
    assert.ok(s.acesso);
    precoId = s.plano.precoId;
  });
  await caso("assinatura POST (Pix mensal, corpo do app) → cobrança criada com preço travado", async () => {
    const r = await post("/api/mobile/assinatura", corpoContratar({ planoId: "app", precoId, ciclo: "mensal", forma: "pix" }), token);
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.ok, true);
    assert.equal(r.json.valor, 59.9);
    assert.ok(r.json.assinaturaId);
    assinaturaId = r.json.assinaturaId;
    const depois = lerAssinatura((await get("/api/mobile/assinatura", token)).json);
    assert.equal(depois.assinatura?.id, assinaturaId);
  });
  await caso("caixa: fechado → abrir com fundo de troco → aberto", async () => {
    const antes = lerEstadoCaixa((await get("/api/mobile/caixa/estado", token)).json);
    assert.equal(antes.aberto, false);
    const r = await post("/api/mobile/caixa/abrir", corpoAbrirCaixa(100), token);
    assert.equal(r.status, 200, JSON.stringify(r.json));
    const depois = lerEstadoCaixa((await get("/api/mobile/caixa/estado", token)).json);
    assert.equal(depois.aberto, true);
    assert.ok(depois.numero >= 1);
    assert.ok(depois.formas.some((f) => f.id === "dinheiro"));
  });
  if (temBanco) {
    const { default: pg } = await import("pg");
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
    try {
      const gtin = `789${String(Date.now()).slice(-10)}`;
      await pool.query("insert into nk_produto (id, empresa_id, nome, preco, estoque, gtin, sku, ativo) values ($1,$2,'PRODUTO TESTE APP',6.79,50,$3,'SKU-APP',true)", [randomUUID(), empresaId, gtin]);
      await caso("venda sem nota (corpo do app) → 200; reenvio com o mesmo idFila → duplicada", async () => {
        const y = await get("/api/mobile/sync?full=1", token);
        const produto = y.json.produtos.find((p) => p.gtin === gtin);
        assert.ok(produto, "produto de teste no sync");
        const v = corpoVenda(`app-${randomUUID()}`, [{ produtoId: produto.id, quantidade: 2, precoEstimado: produto.preco }], "dinheiro");
        assert.equal(v.ok, true);
        totalVenda = v.total;
        const r = await post("/api/mobile/vendas", v.corpo, token);
        assert.equal(r.status, 200, JSON.stringify(r.json));
        assert.equal(r.json.ok, true);
        assert.notEqual(r.json.duplicada, true); // o site só manda `duplicada` quando é reenvio
        const deNovo = await post("/api/mobile/vendas", v.corpo, token);
        assert.equal(deNovo.status, 200);
        assert.equal(deNovo.json.duplicada, true);
      });
      await caso("venda no cartão de débito (corpo do app) → 200 e o site grava a forma debito", async () => {
        const y = await get("/api/mobile/sync?full=1", token);
        const produto = y.json.produtos.find((p) => p.gtin === gtin);
        assert.ok(produto, "produto de teste no sync");
        totalDebito = Number(produto.preco);
        const v = corpoVenda(`app-${randomUUID()}`, [{ produtoId: produto.id, quantidade: 1, precoEstimado: produto.preco }], "debito");
        assert.equal(v.ok, true);
        assert.equal(v.corpo.pagamentos[0].forma, "debito");
        const r = await post("/api/mobile/vendas", v.corpo, token);
        assert.equal(r.status, 200, JSON.stringify(r.json));
        const linha = await pool.query("select forma_pagamento, pagamentos from nk_venda where id = $1", [r.json.id]);
        assert.equal(linha.rows[0].forma_pagamento, "debito");
        assert.equal(linha.rows[0].pagamentos[0].forma, "debito");
      });
      await caso("fechamento cego (corpo do app: dinheiro = fundo + vendas, débito = venda no cartão) → 200 sem divergência", async () => {
        const f = corpoFecharCaixa({ dinheiro: String((100 + totalVenda).toFixed(2)).replace(".", ","), debito: totalDebito.toFixed(2).replace(".", ",") }, "");
        assert.equal(f.ok, true);
        const r = await post("/api/mobile/caixa/fechar", f.corpo, token);
        assert.equal(r.status, 200, JSON.stringify(r.json));
        // O site só manda `diverge`/`pendenteHomologacao` quando há divergência; ausente = sem divergência.
        assert.notEqual(r.json.diverge, true, JSON.stringify(r.json));
        assert.notEqual(r.json.pendenteHomologacao, true, JSON.stringify(r.json));
        const estado = lerEstadoCaixa((await get("/api/mobile/caixa/estado", token)).json);
        assert.equal(estado.aberto, false);
      });
      await caso("sync entrega o Pix estático cadastrado no site (config.pixEstatico)", async () => {
        const payload = pixValido();
        await pool.query("insert into nk_pdv_config (empresa_id, dados) values ($1, $2::jsonb) on conflict (empresa_id) do update set dados = excluded.dados", [empresaId, JSON.stringify({ pixEstatico: payload })]);
        const y = await get("/api/mobile/sync?full=1", token);
        assert.equal(y.status, 200);
        assert.equal(lerPixEstaticoConfig(y.json.config), payload);
      });
    } finally {
      await pool.end();
    }
  } else {
    await caso("fechamento cego (corpo do app: só o fundo de troco) → 200 sem divergência", async () => {
      const f = corpoFecharCaixa({ dinheiro: "100,00" }, "");
      const r = await post("/api/mobile/caixa/fechar", f.corpo, token);
      assert.equal(r.status, 200, JSON.stringify(r.json));
      assert.notEqual(r.json.diverge, true);
    });
    console.log("  -- parte de venda pulada: informe DATABASE_URL (local) para criar o produto de teste");
  }
  await caso("fechar de novo → 400 (fechamento duplicado impedido pelo site)", async () => {
    const r = await post("/api/mobile/caixa/fechar", corpoFecharCaixa({ dinheiro: "0,00" }, "").corpo, token);
    assert.equal(r.status, 400);
    assert.equal(r.json.ok, false);
  });
} finally {
  if (temBanco && empresaId) {
    const { default: pg } = await import("pg");
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
    for (const id of [empresaId, empresaPfId].filter(Boolean)) {
      await pool.query("delete from nk_empresa where id = $1", [id]).catch((e) => console.error("limpeza falhou:", e.message));
    }
    await pool.end();
  } else if (empresaId) {
    console.log(`  -- empresa de teste ficou no banco (sem DATABASE_URL para apagar): ${empresaId}`);
  }
}
console.log(`\nalinhamento ao contrato oficial: ${passou} cenários ok`);
