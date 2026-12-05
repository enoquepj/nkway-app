/**
 * NKway · Contrato OFICIAL do site (https://nkway.vercel.app/api/mobile/*)
 *
 * Monta os corpos que o site espera e lê as respostas que ele devolve. Nenhuma regra de
 * negócio mora aqui: total final, troco, estoque, esperados de caixa, numeração, permissões,
 * bloqueio e duplicidade são SEMPRE decididos pelo servidor. O app só envia o que a pessoa
 * digitou e mostra o que o servidor respondeu.
 *
 * Este arquivo não importa react-native nem expo: roda também no Node (tests/testar-contrato-oficial.mjs).
 * Contrato completo: docs/CONTRATO_API_MOBILE.md.
 */

export type FormaPagamento = "dinheiro" | "cartao" | "pix" | "debito";
export type ItemCarrinho = { produtoId: string; quantidade: number; precoEstimado: number | null };

/** O site registra cartão como "credito" ou "debito". O app pergunta qual dos dois na hora de cobrar. */
export const FORMA_SITE: Record<FormaPagamento, string> = { dinheiro: "dinheiro", cartao: "credito", pix: "pix", debito: "debito" };

const duasCasas = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

/* ------------------------------------------------------------------ dinheiro */

/** "100", "100,5", "1.500,50", "1500.50" → número. Vazio ou inválido → null. */
export function lerDinheiro(texto: string): number | null {
  const limpo = String(texto ?? "").replace(/\s|R\$/g, "");
  if (!limpo) return null;
  if (!/^-?[\d.,]+$/.test(limpo) || /[.,]{2,}/.test(limpo)) return null;
  if (limpo.startsWith("-")) return null; // contagem e valor não podem ser negativos
  const corpo = limpo;
  const ultimaVirgula = corpo.lastIndexOf(",");
  const ultimoPonto = corpo.lastIndexOf(".");
  let numero: number;
  if (ultimaVirgula !== -1 && ultimoPonto !== -1) {
    // "1.500,50" ou "1,500.50": o último separador é o decimal.
    const sep = ultimaVirgula > ultimoPonto ? "," : ".";
    const milhar = sep === "," ? "." : ",";
    numero = Number(corpo.split(milhar).join("").replace(sep, "."));
  } else if (ultimaVirgula !== -1) {
    numero = Number(corpo.replace(/\./g, "").replace(",", "."));
  } else if (ultimoPonto !== -1) {
    const depois = corpo.length - ultimoPonto - 1;
    // "1500.50" → decimal; "1.500" → milhar.
    numero = depois === 2 && corpo.indexOf(".") === ultimoPonto ? Number(corpo) : Number(corpo.replace(/\./g, ""));
  } else {
    numero = Number(corpo);
  }
  if (!Number.isFinite(numero) || numero < 0) return null;
  return duasCasas(numero);
}

/** 1234.5 → "1.234,50" (texto que o site aceita em lerValorDinheiro). */
export function textoDinheiro(valor: number): string {
  const n = Number.isFinite(valor) ? Math.max(0, valor) : 0;
  const centavos = Math.round(n * 100);
  const inteiro = Math.floor(centavos / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${inteiro},${String(centavos % 100).padStart(2, "0")}`;
}

/* ------------------------------------------------------------------ vendas */

export type CorpoVenda = {
  idFila: string;
  tipo: "sem_nota";
  itens: { produtoId: string; qtd: number; preco: number }[];
  pagamentos: { forma: string; valor: number }[];
};

/**
 * Corpo de POST /api/mobile/vendas no formato do site: itens com `qtd` e `preco`, pagamento com
 * `valor`, tipo `sem_nota` (venda do PDV sem nota). O preço vai do catálogo salvo como estimativa;
 * o servidor recalcula e valida tudo. Com dinheiro, se a pessoa informar o valor recebido, ele vai
 * no pagamento e o troco (recebido − total) é calculado pelo servidor; aqui só estimamos para mostrar.
 */
export function corpoVenda(
  idFila: string,
  itens: ItemCarrinho[],
  forma: FormaPagamento,
  recebido?: number | null,
): { ok: true; corpo: CorpoVenda; total: number; troco: number } | { ok: false; erro: string } {
  if (!idFila) return { ok: false, erro: "Venda sem identificador. Tente de novo." };
  if (!itens.length) return { ok: false, erro: "Carrinho vazio." };
  const linhas: CorpoVenda["itens"] = [];
  let total = 0;
  for (const i of itens) {
    if (!i.produtoId || !(i.quantidade > 0)) return { ok: false, erro: "Há item sem quantidade no carrinho." };
    if (i.precoEstimado === null || !Number.isFinite(i.precoEstimado)) {
      return { ok: false, erro: "Há produto sem preço no catálogo salvo. Puxe a lista para sincronizar e tente de novo." };
    }
    const qtd = duasCasas(i.quantidade);
    const preco = duasCasas(i.precoEstimado);
    linhas.push({ produtoId: i.produtoId, qtd, preco });
    total = duasCasas(total + qtd * preco);
  }
  if (total <= 0) return { ok: false, erro: "O total está zerado. Confira os preços dos itens." };
  let valor = total;
  if (forma === "dinheiro" && typeof recebido === "number" && Number.isFinite(recebido)) {
    if (recebido < total) return { ok: false, erro: "O valor recebido é menor que o total da venda." };
    valor = duasCasas(recebido);
  }
  return {
    ok: true,
    total,
    troco: duasCasas(valor - total),
    corpo: { idFila, tipo: "sem_nota", itens: linhas, pagamentos: [{ forma: FORMA_SITE[forma], valor }] },
  };
}

/* ------------------------------------------------------------------ caixa */

/** Fundo de troco usado ao abrir o caixa automaticamente no login (o usuário pode trocar em ⋯ → Abrir caixa). */
export const FUNDO_TROCO_PADRAO = 100;

export type FormaCaixa = { id: string; rotulo: string };
export type EstadoCaixaOficial = {
  aberto: boolean;
  sessaoId: string | null;
  numero: number | null;
  bloquearVendaDinheiro: boolean;
  formas: FormaCaixa[];
};

/** Usado só se o servidor não mandar a lista de formas. */
export const FORMAS_MINIMAS: FormaCaixa[] = [
  { id: "dinheiro", rotulo: "Dinheiro" },
  { id: "pix", rotulo: "Pix" },
  { id: "credito", rotulo: "Crédito" },
  { id: "debito", rotulo: "Débito" },
];

/**
 * GET /api/mobile/caixa/estado do site: `sessao` é null com o caixa fechado e um objeto com ele
 * aberto (nunca traz os valores esperados). `formas` é a lista de formas de pagamento do caixa.
 */
export function lerEstadoCaixa(dados: Record<string, unknown>): EstadoCaixaOficial {
  const sessao = dados.sessao && typeof dados.sessao === "object" ? (dados.sessao as Record<string, unknown>) : null;
  const aberto = dados.aberto === true || (dados.aberto === undefined && sessao !== null);
  const numero = Number(sessao?.numero);
  const formasBrutas = Array.isArray(dados.formas) ? (dados.formas as unknown[]) : [];
  const formas = formasBrutas
    .map((f) => {
      const o = f && typeof f === "object" ? (f as Record<string, unknown>) : {};
      const id = String(o.id ?? o.forma ?? (typeof f === "string" ? f : "") ?? "");
      const rotulo = String(o.rotulo ?? o.label ?? id);
      return id ? { id, rotulo } : null;
    })
    .filter((f): f is FormaCaixa => f !== null);
  return {
    aberto,
    sessaoId: aberto ? String(sessao?.sessaoId ?? sessao?.id ?? "") || null : null,
    numero: aberto && Number.isFinite(numero) ? numero : null,
    bloquearVendaDinheiro: sessao?.bloquearVendaDinheiro === true || dados.bloquearVendaDinheiro === true,
    formas: formas.length ? formas : FORMAS_MINIMAS,
  };
}

/** POST /api/mobile/caixa/abrir — o site espera o fundo de troco em `saldoInicial`, como texto. */
export function corpoAbrirCaixa(fundoDeTroco: number): Record<string, string> {
  if (!Number.isFinite(fundoDeTroco) || fundoDeTroco < 0) throw new Error("Fundo de troco inválido.");
  return { saldoInicial: textoDinheiro(fundoDeTroco) };
}

/**
 * POST /api/mobile/caixa/fechar — fechamento CEGO: só o que a pessoa contou, por forma, em texto.
 * Forma deixada em branco não vai no corpo (o site conta como 0,00). Justificativa só quando
 * o servidor pedir (divergência): mínimo de 10 caracteres, exigido lá.
 */
export function corpoFecharCaixa(
  contagem: Record<string, string>,
  justificativa: string,
): { ok: true; corpo: { valoresInformados: Record<string, string>; justificativa?: string }; total: number } | { ok: false; erro: string } {
  const valoresInformados: Record<string, string> = {};
  let total = 0;
  for (const [forma, texto] of Object.entries(contagem ?? {})) {
    if (!forma || !String(texto ?? "").trim()) continue;
    const v = lerDinheiro(String(texto));
    if (v === null) return { ok: false, erro: `Valor inválido em "${forma}". Use só números, por exemplo 1.500,50.` };
    valoresInformados[forma] = textoDinheiro(v);
    total = duasCasas(total + v);
  }
  const just = String(justificativa ?? "").trim();
  if (just.length > 0 && just.length < 10) return { ok: false, erro: "A justificativa precisa de pelo menos 10 caracteres (ou deixe em branco)." };
  return { ok: true, total, corpo: just ? { valoresInformados, justificativa: just } : { valoresInformados } };
}

/** Mensagem que o servidor manda em `aviso` (ou `mensagem`); nunca o esperado do caixa. */
export function lerMensagem(dados: Record<string, unknown>, padrao: string): string {
  if (typeof dados.aviso === "string" && dados.aviso) return dados.aviso;
  if (typeof dados.mensagem === "string" && dados.mensagem) return dados.mensagem;
  return padrao;
}

/** Lê o "Pix copia e cola" estático da empresa dentro do `config` do sync. Vazio = sem código cadastrado. */
export function lerPixEstaticoConfig(config: unknown): string {
  const c = config && typeof config === "object" && !Array.isArray(config) ? (config as Record<string, unknown>) : {};
  const valor = c.pixEstatico;
  return typeof valor === "string" ? valor.trim() : "";
}

/* ------------------------------------------------------------------ resumo da loja (Home) */

export type ResumoLoja = {
  hoje: { vendas: number; total: number };
  mes: { vendas: number; total: number };
  ticketMedio: number;
  caixa: { aberto: boolean; numero?: number; terminal?: string; operador?: string };
};

/** Lê GET /api/mobile/resumo. null quando o servidor não devolveu um resumo utilizável. */
export function lerResumo(dados: unknown): ResumoLoja | null {
  const d = dados && typeof dados === "object" ? (dados as Record<string, unknown>) : null;
  if (!d || d.ok === false) return null;
  const bloco = (v: unknown) => {
    const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
    const n = Number(o.vendas ?? 0);
    const t = Number(o.total ?? 0);
    return { vendas: Number.isFinite(n) ? n : 0, total: Number.isFinite(t) ? t : 0 };
  };
  const c = d.caixa && typeof d.caixa === "object" ? (d.caixa as Record<string, unknown>) : {};
  const numero = Number(c.numero);
  return {
    hoje: bloco(d.hoje),
    mes: bloco(d.mes),
    ticketMedio: Number.isFinite(Number(d.ticketMedio)) ? Number(d.ticketMedio) : 0,
    caixa: {
      aberto: c.aberto === true,
      ...(Number.isFinite(numero) ? { numero } : {}),
      ...(typeof c.terminal === "string" ? { terminal: c.terminal } : {}),
      ...(typeof c.operador === "string" ? { operador: c.operador } : {}),
    },
  };
}

export function lerFechamento(dados: Record<string, unknown>): { diverge: boolean; pendenteHomologacao: boolean } {
  return { diverge: dados.diverge === true, pendenteHomologacao: dados.pendenteHomologacao === true };
}

/* ------------------------------------------------------------------ criar conta (E7) */

export type FormCadastro = {
  empresa: string;
  cnpj: string;
  nome: string;
  email: string;
  telefone: string;
  uf: string;
  municipio: string;
  porte: string;
  regime: string;
  senha: string;
};

/** As mesmas opções do cadastro do site. */
export const OPCOES_PORTE_REGIME: { porte: string; regime: string; rotulo: string }[] = [
  { porte: "MEI", regime: "mei", rotulo: "MEI" },
  { porte: "ME", regime: "simples", rotulo: "ME · Simples Nacional" },
  { porte: "ME", regime: "presumido", rotulo: "ME · Lucro Presumido" },
  { porte: "EPP", regime: "presumido", rotulo: "EPP · Lucro Presumido" },
];

export const UFS = "AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO".split(" ");

export const soDigitos = (v: unknown) => String(v ?? "").replace(/\D/g, "");

/** Dígitos verificadores do CNPJ (o site faz a mesma conferência). */
export function cnpjValido(cnpj: string): boolean {
  const c = soDigitos(cnpj);
  if (c.length !== 14 || /^(\d)\1{13}$/.test(c)) return false;
  const dv = (digitos: string) => {
    let peso = digitos.length - 7;
    let soma = 0;
    for (const d of digitos) {
      soma += Number(d) * peso--;
      if (peso < 2) peso = 9;
    }
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const d1 = dv(c.slice(0, 12));
  return d1 === Number(c[12]) && dv(c.slice(0, 13)) === Number(c[13]);
}

/** Dígitos verificadores do CPF (11 dígitos, a mesma conferência do site). */
export function cpfValido(cpf: string): boolean {
  const c = soDigitos(cpf);
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
  const dv = (digitos: string) => {
    let soma = 0;
    for (let i = 0; i < digitos.length; i++) soma += Number(digitos[i]) * (digitos.length + 1 - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return dv(c.slice(0, 9)) === Number(c[9]) && dv(c.slice(0, 10)) === Number(c[10]);
}

/** Documento do cadastro: CPF (11 dígitos) ou CNPJ (14). O site aceita os dois no mesmo campo. */
export function documentoValido(documento: string): boolean {
  const d = soDigitos(documento);
  if (d.length === 11) return cpfValido(d);
  if (d.length === 14) return cnpjValido(d);
  return false;
}

/** "F" para CPF, "J" para CNPJ e "" enquanto o tamanho não decide. */
export function tipoDocumento(documento: string): "F" | "J" | "" {
  const n = soDigitos(documento).length;
  if (n === 11) return "F";
  if (n === 14) return "J";
  return "";
}

/** Confere o formulário antes de gastar internet. Vazio = tudo certo. Mesmas regras do site. */
export function validarCadastro(f: FormCadastro): Record<string, string> {
  const erros: Record<string, string> = {};
  if (f.empresa.trim().length < 3) erros.empresa = "Informe o nome da empresa (mínimo 3 caracteres).";
  if (f.nome.trim().length < 2) erros.nome = "Informe o nome do responsável.";
  if (!documentoValido(f.cnpj)) erros.cnpj = "CPF ou CNPJ inválido: confira os dígitos.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) erros.email = "Informe um e-mail válido.";
  const telefone = soDigitos(f.telefone);
  if (telefone.length !== 10 && telefone.length !== 11) erros.telefone = "Telefone com DDD: 10 ou 11 números.";
  if (!UFS.includes(f.uf.trim().toUpperCase())) erros.uf = "Escolha a UF.";
  if (f.senha.length < 6 || f.senha.length > 128) erros.senha = "A senha precisa ter entre 6 e 128 caracteres.";
  return erros;
}

/** Corpo de POST /api/mobile/cadastro no formato do site. */
export function corpoCadastro(f: FormCadastro): Record<string, string> {
  const opcao = OPCOES_PORTE_REGIME.find((o) => o.porte === f.porte && o.regime === f.regime) ?? OPCOES_PORTE_REGIME[0];
  return {
    empresa: f.empresa.trim(),
    cnpj: soDigitos(f.cnpj),
    nome: f.nome.trim(),
    email: f.email.trim().toLowerCase(),
    senha: f.senha,
    telefone: soDigitos(f.telefone),
    uf: f.uf.trim().toUpperCase(),
    municipio: f.municipio.trim(),
    porte: opcao.porte,
    regime: opcao.regime,
  };
}

export type Acesso = {
  nivel: string;
  diasRestantes: number;
  mensagem: string;
  bloqueada: boolean;
  somenteLeitura: boolean;
};

/** `acesso` vem no cadastro e na sessão: situação do teste/assinatura, decidida pelo servidor. */
export function lerAcesso(bruto: unknown): Acesso | null {
  const a = bruto && typeof bruto === "object" ? (bruto as Record<string, unknown>) : null;
  if (!a) return null;
  return {
    nivel: String(a.nivel ?? ""),
    diasRestantes: Number(a.diasRestantes ?? 0) || 0,
    mensagem: String(a.mensagem ?? ""),
    bloqueada: a.bloqueada === true,
    somenteLeitura: a.somenteLeitura === true,
  };
}

export type ContaCriada = { token: string; nome: string; email: string; empresa: string; acesso: Acesso | null };

/** Resposta 201 de POST /api/mobile/cadastro: mesmo formato do login + acesso. */
export function lerCadastro(dados: Record<string, unknown>, emailDigitado: string): ContaCriada | { erro: string } {
  const token = typeof dados.token === "string" ? dados.token : "";
  if (!token) return { erro: "O servidor não devolveu o acesso. Tente entrar com o e-mail e a senha cadastrados." };
  const usuario = (dados.usuario ?? {}) as Record<string, unknown>;
  const empresa = (dados.empresa ?? {}) as Record<string, unknown>;
  return {
    token,
    nome: String(usuario.nome ?? ""),
    email: String(usuario.email ?? emailDigitado).toLowerCase(),
    empresa: String(empresa.nomeFantasia ?? empresa.nome ?? ""),
    acesso: lerAcesso(dados.acesso),
  };
}

/* ------------------------------------------------------------------ assinatura (E7) */

export type Fatura = {
  id: string;
  status: string;
  valor: number | null;
  vencimento: string | null;
  checkoutUrl: string | null;
  pixPayload: string | null;
  linhaDigitavel: string | null;
};

export type SituacaoAssinatura = {
  plano: { id: string; precoId: string; valor: number; descontoAnualPct: number } | null;
  acesso: Acesso | null;
  assinatura: { id: string; status: string; ciclo: string; valorCiclo: number | null; proximoVencimento: string | null } | null;
  fatura: Fatura | null;
  propostas: number;
};

const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : null);
const txt = (v: unknown) => (typeof v === "string" && v ? v : null);

/** GET /api/mobile/assinatura: plano vigente, situação de acesso, assinatura, fatura e propostas. */
export function lerAssinatura(dados: Record<string, unknown>): SituacaoAssinatura {
  const plano = (dados.plano ?? null) as Record<string, unknown> | null;
  const assinatura = (dados.assinatura ?? null) as Record<string, unknown> | null;
  const fatura = (dados.fatura ?? null) as Record<string, unknown> | null;
  const propostas = Array.isArray(dados.propostas) ? (dados.propostas as unknown[]) : [];
  return {
    plano: plano
      ? { id: String(plano.id ?? ""), precoId: String(plano.precoId ?? ""), valor: num(plano.valor) ?? 0, descontoAnualPct: num(plano.descontoAnualPct) ?? 0 }
      : null,
    acesso: lerAcesso(dados.acesso),
    assinatura: assinatura
      ? {
          id: String(assinatura.id ?? ""),
          status: String(assinatura.status ?? ""),
          ciclo: String(assinatura.ciclo ?? "mensal"),
          valorCiclo: num(assinatura.valorCiclo ?? assinatura.valor),
          proximoVencimento: txt(assinatura.proximoVencimento),
        }
      : null,
    fatura: fatura
      ? {
          id: String(fatura.id ?? ""),
          status: String(fatura.status ?? ""),
          valor: num(fatura.valor),
          vencimento: txt(fatura.vencimento),
          checkoutUrl: txt(fatura.checkoutUrl),
          pixPayload: txt(fatura.pixPayload),
          linhaDigitavel: txt(fatura.linhaDigitavel),
        }
      : null,
    propostas: propostas.length,
  };
}

/** Corpo de POST /api/mobile/assinatura: o preço vigente (`precoId`) viaja junto; se mudou, o site recusa (409). */
export function corpoContratar(p: { planoId: string; precoId: string; ciclo: "mensal" | "anual"; forma: "pix" | "boleto" }): Record<string, string> {
  return { planoId: p.planoId, precoId: p.precoId, ciclo: p.ciclo, formaPagamento: p.forma };
}

export type Contratacao = { valor: number | null; checkoutUrl: string | null; statusFatura: string | null; aviso: string | null };

export function lerContratacao(dados: Record<string, unknown>): Contratacao {
  return {
    valor: num(dados.valor),
    checkoutUrl: txt(dados.checkoutUrl),
    statusFatura: txt(dados.statusFatura),
    aviso: txt(dados.aviso),
  };
}

/** Só para mostrar na tela. O valor cobrado é sempre o que o servidor gravar. */
export function estimarCiclo(valorMensal: number, ciclo: "mensal" | "anual", descontoAnualPct: number): number {
  if (ciclo === "anual") return duasCasas(valorMensal * 12 * (1 - Math.min(100, Math.max(0, descontoAnualPct)) / 100));
  return duasCasas(valorMensal);
}

/** Só abre endereço https (a página de pagamento do Asaas). Nunca abre link que não seja https. */
export function urlSegura(u: string | null | undefined): string | null {
  return typeof u === "string" && /^https:\/\/[^\s]+$/i.test(u) ? u : null;
}
