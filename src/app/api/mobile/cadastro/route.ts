import { NextResponse } from "next/server";
import {
  ErroDominio,
  cadastrarEmpresaComDonoETrial,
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
    rota: "/api/mobile/cadastro",
    metodo: "POST",
    contrato: "central-espelho-v1",
    mensagem:
      "Endpoint ativo na Central NKway (sempre responde JSON). Envie POST com empresaNome, nomeDono, email e senha.",
  });
}

/**
 * Espelho oficial do contrato POST /api/mobile/cadastro (E2 + E7).
 * Cria empresa + usuário dono + assinatura em trial numa única transação atômica.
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
            erro: "Corpo JSON inválido. Envie um objeto com empresaNome, nomeDono, email e senha.",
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

    const empresaNome = String(
      body.empresaNome ??
        body.empresa_nome ??
        body.empresa ??
        body.nomeEmpresa ??
        body.nome_empresa ??
        body.razaoSocial ??
        body.loja ??
        ""
    );
    const nomeDono = String(
      body.nomeDono ?? body.nome_dono ?? body.nome ?? body.responsavel ?? ""
    );
    const email = String(body.email ?? "");
    const senha = String(body.senha ?? body.password ?? "");
    const documento =
      body.documento ?? body.cpfCnpj ?? body.cpf_cnpj ?? body.cnpj ?? body.cpf;
    const telefone =
      body.telefone ?? body.whatsapp ?? body.celular ?? body.phone;
    const plano = body.plano === "completo" ? "completo" : "app_only";

    const resultado = await cadastrarEmpresaComDonoETrial({
      empresaNome,
      nomeDono,
      email,
      senha,
      documento: documento ? String(documento) : null,
      telefone: telefone ? String(telefone) : null,
      plano,
      origem: "mobile",
    });

    return jsonRes(
      {
        ok: true,
        contrato: "central-espelho-v1",
        mensagem: `Conta criada para ${resultado.empresa.nome}. Trial de 14 dias ativo.`,
        empresa: {
          id: resultado.empresa.id,
          nome: resultado.empresa.nome,
          trial_usado: resultado.empresa.trialUsado,
        },
        usuario: {
          id: resultado.usuario.id,
          nome: resultado.usuario.nome,
          email: resultado.usuario.email,
          papel: resultado.usuario.papel,
          empresa_id: resultado.usuario.empresaId,
        },
        assinatura: {
          id: resultado.assinatura.id,
          plano: resultado.assinatura.plano,
          plano_nome: resultado.assinatura.planoNome,
          status: resultado.assinatura.status,
          erp_web: resultado.assinatura.erpWeb,
          valor_mensal: formatarReais(resultado.assinatura.valorMensalCentavos),
          valor_mensal_centavos: resultado.assinatura.valorMensalCentavos,
          limite_usuarios: resultado.assinatura.limiteUsuarios,
          valor_usuario_extra_centavos:
            resultado.assinatura.valorUsuarioExtraCentavos,
          trial_fim: resultado.assinatura.trialFim.toISOString(),
          carencia_fim: resultado.assinatura.carenciaFim.toISOString(),
          leitura_fim: resultado.assinatura.leituraFim.toISOString(),
        },
      },
      201
    );
  } catch (err) {
    if (err instanceof ErroDominio) {
      return jsonRes(
        { ok: false, codigo: err.codigo, erro: err.message },
        err.status
      );
    }
    console.error("Erro em POST /api/mobile/cadastro:", err);
    return jsonRes(
      { ok: false, codigo: "ERRO_INTERNO", erro: "Falha ao processar cadastro mobile." },
      500
    );
  }
}
