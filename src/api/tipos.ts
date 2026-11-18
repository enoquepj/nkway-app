// Contratos das rotas /api/mobile/* (ver APP_ANDROID_ETAPA4.md §3 no repo web).
// Conferidos em produção (37e37d0). O app NÃO decide regra de negócio: só envia e mostra.

export type RespostaErro = { ok: false; erro: string };

export type Usuario = {
  id: string;
  nome: string;
  email: string;
  papel: string;
  perfil: string;
  perfilRotulo: string;
  permissoes: string[];
};

export type Empresa = {
  id: string;
  nome: string;
  nomeFantasia: string;
  cnpj: string;
  uf: string;
  municipio: string;
  plano: string;
  regime: string;
  porte: string;
};

// POST /api/mobile/entrar  { email, senha }
export type RespostaEntrar = {
  ok: true;
  token: string;
  tokenType: "Bearer";
  expiresIn: number; // segundos (43200 = 12h)
  usuario: Usuario;
  empresa: Empresa;
};

// GET /api/mobile/sessao
export type RespostaSessao = {
  ok: true;
  usuario: Usuario;
  empresa: Empresa;
  permissoes: string[];
  bloqueada: boolean;
  somenteLeitura: boolean;
};

export type ProdutoSync = {
  id: string;
  nome: string;
  sku: string | null;
  gtin: string | null;
  categoria: string | null;
  marca: string | null;
  unidade: string;
  preco: number;
  estoque: number;
  estoqueMin: number | null;
  pesavel: boolean;
  ativo: boolean;
  validade: string | null;
  localizacao: string | null;
  atualizadoEm: string;
};

export type ClienteSync = {
  id: string;
  nome: string;
  documento?: string | null;
  telefone?: string | null;
  ativo?: boolean;
  atualizadoEm: string;
};

// GET /api/mobile/sync            → delta a partir do cursor salvo (?cursor=ISO)
// GET /api/mobile/sync?full=1     → carga completa (periódica)
export type RespostaSync = {
  ok: true;
  produtos: ProdutoSync[];
  clientes: ClienteSync[];
  config: Record<string, unknown>;
  servidorEm: string;
  cursor: string;
  full: boolean;
};
