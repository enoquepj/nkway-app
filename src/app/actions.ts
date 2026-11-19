"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  nkAgendamentos,
  nkCaixas,
  nkClientes,
  nkCompras,
  nkFornecedores,
  nkMovimentos,
  nkPedidos,
  nkProdutos,
  nkUsuarios,
  PERMISSOES_DISPONIVEIS,
} from "@/db/schema";
import { eq } from "drizzle-orm";
import { hashSenha } from "@/lib/auth";
import {
  abrirCaixa,
  CoreError,
  criarVenda,
  dinheiro,
  fecharCaixa,
  registrarMovimento,
  setEmpresaNome,
} from "@/lib/core";

function formStr(fd: FormData, chave: string): string {
  return String(fd.get(chave) ?? "").trim();
}

function formNum(fd: FormData, chave: string): number {
  return Number(String(fd.get(chave) ?? "0").replace(",", "."));
}

// Ações de <form action> retornam void (exigência dos tipos do React 19).

export async function criarProduto(fd: FormData): Promise<void> {
  const nome = formStr(fd, "nome");
  const preco = formNum(fd, "preco");
  const estoque = Math.trunc(formNum(fd, "estoque"));
  const codigoBarras = formStr(fd, "codigoBarras") || null;
  if (!nome || !Number.isFinite(preco) || preco < 0) return;
  await db.insert(nkProdutos).values({
    nome,
    preco: dinheiro(preco).toFixed(2),
    estoque: Math.max(0, estoque),
    codigoBarras,
  });
  revalidatePath("/produtos");
  revalidatePath("/estoque");
  revalidatePath("/pdv");
}

export async function criarCliente(fd: FormData): Promise<void> {
  const nome = formStr(fd, "nome");
  if (!nome) return;
  await db.insert(nkClientes).values({
    nome,
    telefone: formStr(fd, "telefone") || null,
    email: formStr(fd, "email") || null,
  });
  revalidatePath("/clientes");
  revalidatePath("/pdv");
}

export async function criarUsuario(fd: FormData): Promise<void> {
  const nome = formStr(fd, "nome");
  const email = formStr(fd, "email").toLowerCase();
  const senha = String(fd.get("senha") ?? "");
  const permissoes = PERMISSOES_DISPONIVEIS.filter((p) => fd.get(`perm_${p}`) === "on");
  if (!nome || !email || senha.length < 6) return;
  const existe = await db.select().from(nkUsuarios).where(eq(nkUsuarios.email, email)).limit(1);
  if (existe[0]) return;
  await db.insert(nkUsuarios).values({
    nome,
    email,
    senhaHash: hashSenha(senha),
    permissoes,
    ativo: true,
    bloqueado: false,
  });
  revalidatePath("/usuarios");
}

export async function alternarBloqueio(fd: FormData): Promise<void> {
  const id = formStr(fd, "id");
  const bloquear = formStr(fd, "bloquear") === "1";
  await db
    .update(nkUsuarios)
    .set({ bloqueado: bloquear, atualizadoEm: new Date() })
    .where(eq(nkUsuarios.id, id));
  revalidatePath("/usuarios");
}

export async function ajustarEstoque(fd: FormData): Promise<void> {
  const id = formStr(fd, "id");
  const delta = Math.trunc(formNum(fd, "delta"));
  if (!id || !delta) return;
  const produto = await db.select().from(nkProdutos).where(eq(nkProdutos.id, id)).limit(1);
  if (!produto[0]) return;
  const novo = produto[0].estoque + delta;
  if (novo < 0) return;
  await db
    .update(nkProdutos)
    .set({ estoque: novo, atualizadoEm: new Date() })
    .where(eq(nkProdutos.id, id));
  revalidatePath("/estoque");
  revalidatePath("/pdv");
}

// Admin web: usa o primeiro administrador como responsável.
async function adminId(): Promise<string> {
  const admins = await db.select().from(nkUsuarios).limit(50);
  const admin = admins.find((u) => (u.permissoes as string[]).length === 0) ?? admins[0];
  if (!admin) throw new Error("Nenhum usuário cadastrado. Rode POST /api/seed primeiro.");
  return admin.id;
}

export async function abrirCaixaWeb(fd: FormData): Promise<void> {
  try {
    await abrirCaixa(await adminId(), formNum(fd, "fundoTroco"));
  } catch (e) {
    if (!(e instanceof CoreError)) console.error(e);
  }
  revalidatePath("/caixa");
  revalidatePath("/");
}

export async function fecharCaixaWeb(fd: FormData): Promise<void> {
  try {
    await fecharCaixa(await adminId(), formNum(fd, "valorContado"));
  } catch (e) {
    if (!(e instanceof CoreError)) console.error(e);
  }
  revalidatePath("/caixa");
  revalidatePath("/");
  revalidatePath("/financeiro");
}

export async function registrarMovimentoWeb(fd: FormData): Promise<void> {
  try {
    await registrarMovimento(
      await adminId(),
      formStr(fd, "tipo") === "sangria" ? "sangria" : "suprimento",
      formNum(fd, "valor"),
      formStr(fd, "descricao") || undefined
    );
  } catch (e) {
    if (!(e instanceof CoreError)) console.error(e);
  }
  revalidatePath("/caixa");
  revalidatePath("/financeiro");
}

export type VendaPdvInput = {
  idFila: string;
  vendedorId: string;
  clienteId?: string | null;
  itens: { produtoId: string; quantidade: number }[];
  metodo: "dinheiro" | "cartao" | "pix" | "misto";
  recebido?: number;
};

// Usada pelo PDV (componente cliente) — pode retornar valor.
export async function registrarVendaPdv(dados: VendaPdvInput) {
  try {
    const resultado = await criarVenda({
      idFila: dados.idFila,
      vendedorId: dados.vendedorId,
      clienteId: dados.clienteId ?? null,
      itens: dados.itens,
      pagamento: { metodo: dados.metodo, recebido: dados.recebido },
    });
    revalidatePath("/");
    revalidatePath("/pdv");
    revalidatePath("/estoque");
    revalidatePath("/caixa");
    revalidatePath("/financeiro");
    revalidatePath("/relatorios");
    return { ok: true as const, ...resultado };
  } catch (e) {
    if (e instanceof CoreError) return { ok: false as const, erro: e.codigo, ...e.extra };
    console.error(e);
    return { ok: false as const, erro: "erro_interno" };
  }
}

export async function salvarEmpresa(fd: FormData): Promise<void> {
  const nome = formStr(fd, "nome");
  if (!nome) return;
  await setEmpresaNome(nome);
  revalidatePath("/config");
}

export async function listarMovimentosCaixa(caixaId: string) {
  return db
    .select()
    .from(nkMovimentos)
    .where(eq(nkMovimentos.caixaId, caixaId))
    .orderBy(nkMovimentos.criadoEm);
}

export async function listarCaixasFechados(limite = 20) {
  return db
    .select()
    .from(nkCaixas)
    .where(eq(nkCaixas.status, "fechado"))
    .orderBy(nkCaixas.fechadoEm)
    .limit(limite);
}

// ---------------------------------------------------------------------------
// Etapa 6 — Agenda, Loja e Compras
// ---------------------------------------------------------------------------

import {
  criarAgendamento,
  criarCompra,
  criarPedidoLoja,
  mudarStatusAgendamento,
  mudarStatusPedido,
  receberCompra,
} from "@/lib/etapa6";

export async function criarAgendamentoWeb(fd: FormData): Promise<void> {
  try {
    await criarAgendamento({
      usuarioId: await adminId(),
      titulo: formStr(fd, "titulo"),
      clienteId: formStr(fd, "clienteId") || null,
      dataHora: formStr(fd, "dataHora"),
      observacao: formStr(fd, "observacao") || null,
    });
  } catch (e) {
    if (!(e instanceof CoreError)) console.error(e);
  }
  revalidatePath("/agenda");
}

export async function mudarStatusAgendamentoWeb(fd: FormData): Promise<void> {
  try {
    await mudarStatusAgendamento(formStr(fd, "id"), formStr(fd, "status"));
  } catch (e) {
    if (!(e instanceof CoreError)) console.error(e);
  }
  revalidatePath("/agenda");
}

export type PedidoLojaInput = {
  idFila: string;
  nome: string;
  telefone: string;
  email?: string;
  itens: { produtoId: string; quantidade: number }[];
};

// Vitrine da loja (público) — pode retornar valor para o componente cliente.
export async function criarPedidoLojaWeb(dados: PedidoLojaInput) {
  try {
    const resultado = await criarPedidoLoja({
      idFila: dados.idFila,
      nome: dados.nome,
      telefone: dados.telefone,
      email: dados.email || null,
      itens: dados.itens,
    });
    revalidatePath("/loja");
    revalidatePath("/loja/pedidos");
    revalidatePath("/estoque");
    return { ok: true as const, ...resultado };
  } catch (e) {
    if (e instanceof CoreError) return { ok: false as const, erro: e.codigo, ...e.extra };
    console.error(e);
    return { ok: false as const, erro: "erro_interno" };
  }
}

export async function mudarStatusPedidoWeb(fd: FormData): Promise<void> {
  try {
    await mudarStatusPedido(formStr(fd, "id"), formStr(fd, "status"));
  } catch (e) {
    if (!(e instanceof CoreError)) console.error(e);
  }
  revalidatePath("/loja/pedidos");
  revalidatePath("/estoque");
}

export async function criarFornecedorWeb(fd: FormData): Promise<void> {
  const nome = formStr(fd, "nome");
  if (!nome) return;
  await db.insert(nkFornecedores).values({
    nome,
    telefone: formStr(fd, "telefone") || null,
    email: formStr(fd, "email") || null,
    cnpj: formStr(fd, "cnpj") || null,
  });
  revalidatePath("/fornecedores");
  revalidatePath("/compras");
}

export type CompraInput = {
  fornecedorId: string;
  itens: { produtoId: string; quantidade: number; custoUnitario: number }[];
};

export async function criarCompraWeb(dados: CompraInput) {
  try {
    const compra = await criarCompra({
      usuarioId: await adminId(),
      fornecedorId: dados.fornecedorId,
      itens: dados.itens,
    });
    revalidatePath("/compras");
    return { ok: true as const, compra };
  } catch (e) {
    if (e instanceof CoreError) return { ok: false as const, erro: e.codigo, ...e.extra };
    console.error(e);
    return { ok: false as const, erro: "erro_interno" };
  }
}

export async function receberCompraWeb(fd: FormData): Promise<void> {
  try {
    await receberCompra(formStr(fd, "id"));
  } catch (e) {
    if (!(e instanceof CoreError)) console.error(e);
  }
  revalidatePath("/compras");
  revalidatePath("/estoque");
}

// Re-exporta tipos usados pelas páginas (evita importar schema nas páginas).
export type { Agendamento, Compra, Pedido } from "@/db/schema";
