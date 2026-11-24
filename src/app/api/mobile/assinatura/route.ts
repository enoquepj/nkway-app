import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, nkAssinaturas, nkEmpresas, nkUsuarios } from "@/db";
import {
  ErroDominio,
  alterarPlanoAssinatura,
  alterarUsuariosExtras,
  avaliarCicloAssinatura,
  calcularCobrancaMensalCentavos,
} from "@/lib/assinatura-engine";
import { ensureBootstrapped } from "@/lib/bootstrap";
import { formatarReais } from "@/lib/nkway-constants";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Content-Type": "application/json; charset=utf-8",
};

function jsonRes(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: CORS_HEADERS });
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET() {
  return jsonRes({
    ok: true,
    rota: "/api/mobile/assinatura",
    metodo: "POST",
    contrato: "central-espelho-v1",
    mensagem:
      "Endpoint ativo na Central NKway (sempre responde JSON). Envie POST com email ou empresa_id e metodo (pix|cartao).",
  });
}

/**
 * Espelho oficial do contrato POST /api/mobile/assinatura (E7).
 * Consulta estado/direitos, gera intenção de cobrança Pix/cartão ou solicita troca de plano.
 * Sempre responde JSON válido (nunca HTML) para evitar erro de parse no APK.
 */
export async function POST(req: Request) {
  try {
    await ensureBootstrapped();

    let body: Record<string, unknown>;
    try {
      const parsed = (await req.json()) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return jsonRes(
          {
            ok: false,
            codigo: "JSON_INVALIDO",
            erro: "Corpo JSON inválido. Envie empresa_id ou email e metodo (pix|cartao).",
          },
          400
        );
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return jsonRes(
        {
          ok: false,
          codigo: "JSON_MALFORMADO",
          erro: "Não foi possível ler o JSON enviado na requisição.",
        },
        400
      );
    }

    const email = body.email ? String(body.email).trim().toLowerCase() : null;
    const empresaIdRaw = body.empresa_id ?? body.empresaId;
    const metodo = body.metodo === "cartao" ? "cartao" : "pix";
    const planoSolicitado =
      body.plano === "completo"
        ? "completo"
        : body.plano === "app_only"
          ? "app_only"
          : null;
    const usuariosExtrasSolicitado =
      body.usuarios_extras !== undefined
        ? Number(body.usuarios_extras)
        : body.usuariosExtras !== undefined
          ? Number(body.usuariosExtras)
          : null;

    let empresaId = empresaIdRaw ? Number(empresaIdRaw) : NaN;

    if ((!Number.isInteger(empresaId) || empresaId <= 0) && email) {
      const [u] = await db
        .select({ empresaId: nkUsuarios.empresaId })
        .from(nkUsuarios)
        .where(eq(nkUsuarios.email, email))
        .limit(1);
      if (u?.empresaId) empresaId = u.empresaId;
    }

    if (!Number.isInteger(empresaId) || empresaId <= 0) {
      return jsonRes(
        {
          ok: false,
          codigo: "EMPRESA_OBRIGATORIA",
          erro: "Informe empresa_id ou email cadastrado.",
        },
        400
      );
    }

    const [row] = await db
      .select({ ass: nkAssinaturas, emp: nkEmpresas })
      .from(nkAssinaturas)
      .innerJoin(nkEmpresas, eq(nkAssinaturas.empresaId, nkEmpresas.id))
      .where(eq(nkAssinaturas.empresaId, empresaId))
      .limit(1);

    if (!row) {
      return jsonRes(
        {
          ok: false,
          codigo: "ASSINATURA_NAO_ENCONTRADA",
          erro: "Nenhuma assinatura localizada para esta empresa.",
        },
        404
      );
    }

    let assAtual = row.ass;

    if (planoSolicitado && planoSolicitado !== assAtual.plano) {
      assAtual = await alterarPlanoAssinatura(
        assAtual.id,
        planoSolicitado,
        `Solicitação via app Android (/api/mobile/assinatura) para ${planoSolicitado}.`
      );
    }

    if (
      usuariosExtrasSolicitado !== null &&
      Number.isInteger(usuariosExtrasSolicitado) &&
      usuariosExtrasSolicitado >= 0 &&
      usuariosExtrasSolicitado !== assAtual.usuariosExtras
    ) {
      assAtual = await alterarUsuariosExtras(
        assAtual.id,
        usuariosExtrasSolicitado
      );
    }

    const avaliacao = avaliarCicloAssinatura(assAtual);
    const totalCentavos = calcularCobrancaMensalCentavos(assAtual);
    const cobrancaRef = `nk_${metodo}_${assAtual.empresaId}_${crypto.randomBytes(4).toString("hex")}`;

    await db
      .update(nkAssinaturas)
      .set({
        metodoPagamento: metodo,
        gatewayRef: cobrancaRef,
        atualizadoEm: new Date(),
      })
      .where(eq(nkAssinaturas.id, assAtual.id));

    return jsonRes({
      ok: true,
      contrato: "central-espelho-v1",
      empresa: { id: row.emp.id, nome: row.emp.nome },
      assinatura: {
        id: assAtual.id,
        plano: assAtual.plano,
        plano_nome: assAtual.planoNome,
        status: avaliacao.statusCalculado,
        erp_web: assAtual.erpWeb,
        pode_escrever: avaliacao.podeEscreverApp,
        pode_ler: avaliacao.podeLerApp,
        aviso: avaliacao.aviso,
        mensagem_aviso: avaliacao.mensagemAviso,
        usuarios_inclusos: assAtual.limiteUsuarios,
        usuarios_extras: assAtual.usuariosExtras,
        capacidade_usuarios: avaliacao.capacidadeUsuarios,
        total_mensal_centavos: totalCentavos,
        total_mensal: formatarReais(totalCentavos),
      },
      cobranca: {
        referencia: cobrancaRef,
        metodo,
        valor_centavos: totalCentavos,
        valor_formatado: formatarReais(totalCentavos),
        aguardando_webhook: true,
        webhook_endpoint: "/api/webhooks/pagamento",
        ...(metodo === "pix"
          ? {
              pix_copia_cola: `00020126360014br.gov.bcb.pix0114nkway-cobranca5204000053039865405${(totalCentavos / 100).toFixed(2)}5802BR5905NKWAY62180514${cobrancaRef.slice(0, 14)}6304NK01`,
            }
          : {
              checkout_cartao: `cartao:${cobrancaRef}`,
            }),
      },
    });
  } catch (err) {
    if (err instanceof ErroDominio) {
      return jsonRes(
        { ok: false, codigo: err.codigo, erro: err.message },
        err.status
      );
    }
    console.error("Erro em POST /api/mobile/assinatura:", err);
    return jsonRes(
      { ok: false, codigo: "ERRO_INTERNO", erro: "Falha ao processar assinatura mobile." },
      500
    );
  }
}
