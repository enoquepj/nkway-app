"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  lerMarcacoes,
  ORIGEM_NKWAY,
  ROTEIRO,
  SHA_PILOTO,
  type ConferenciaPublicacao,
  type PassoPiloto,
} from "@/lib/aceite-piloto";
import estilos from "./painel.module.css";

const CHAVE_REGISTRO = `nkway:aceite-piloto:${SHA_PILOTO}`;
const EVENTO_REGISTRO = "nkway-aceite-piloto-alterado";
const TOTAL = ROTEIRO.length;

function observarRegistro(notificar: () => void) {
  function mudouEmOutraAba(evento: StorageEvent) {
    if (evento.key === CHAVE_REGISTRO || evento.key === null) notificar();
  }

  window.addEventListener("storage", mudouEmOutraAba);
  window.addEventListener(EVENTO_REGISTRO, notificar);
  return () => {
    window.removeEventListener("storage", mudouEmOutraAba);
    window.removeEventListener(EVENTO_REGISTRO, notificar);
  };
}

function registroNoNavegador() {
  try {
    return window.localStorage.getItem(CHAVE_REGISTRO) ?? "";
  } catch {
    return null;
  }
}

function registroNoServidor() {
  return "";
}

type EstadoPublicacao =
  | { estado: "consultando" | "erro" }
  | { estado: "consultada"; dados: ConferenciaPublicacao };

const VERSOES: Record<ConferenciaPublicacao["versao"], { texto: string; aviso: string }> = {
  confirmada: { texto: "Fase 1 confirmada", aviso: "Publicação confirmada. O aceite depende do teste no aparelho." },
  anterior: { texto: "Versão anterior", aviso: "A Fase 1 ainda não está publicada. Aguarde o deploy antes de testar." },
  diferente: { texto: "SHA não reconhecido", aviso: "O SHA da produção difere da referência da Fase 1. Não prossiga com o piloto." },
  indisponivel: { texto: "SHA indisponível", aviso: "Não foi possível identificar a versão publicada. O roteiro segue bloqueado." },
  "nao-consultada": { texto: "Não consultada", aviso: "O health falhou. Consulte os Runtime Logs da Vercel antes de prosseguir." },
};

const HORA = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

const TRACOS = {
  atualizar: <><path d="M20 7v5h-5M4 17v-5h5"/><path d="M6 7a7 7 0 0 1 11.5-.9L20 12M4 12l2.5 5.9A7 7 0 0 0 18 17"/></>,
  externo: <><path d="M13 5h6v6m0-6-8 8"/><path d="M19 13v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/></>,
  sinal: <path d="M2 12h4l3-7 5 14 3-7h5"/>,
  escudo: <><path d="m12 22 1.6-.8A11 11 0 0 0 20 11V5l-8-3-8 3v6a11 11 0 0 0 6.4 10.2L12 22Z"/><path d="m9 12 2 2 4-4"/></>,
  check: <path d="m5 12 4 4L19 6"/>,
  cadeado: <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v1"/></>,
  baixar: <><path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4"/></>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></>,
  celular: <><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/></>,
};

function Icone({ nome, tamanho = 18 }: { nome: keyof typeof TRACOS; tamanho?: number }) {
  return (
    <svg aria-hidden="true" width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {TRACOS[nome]}
    </svg>
  );
}

function IlustracaoCelular() {
  return (
    <svg aria-hidden="true" viewBox="0 0 320 124" className={estilos.deviceArt} fill="none" focusable="false">
      <path d="M4 93h312M4 61h312M4 29h312M63 0v124M95 0v124M127 0v124M159 0v124M191 0v124M223 0v124M255 0v124" stroke="#b5c99e" strokeOpacity=".52"/>
      <circle cx="160" cy="62" r="50" fill="#d6e4ba"/>
      <circle cx="160" cy="62" r="62" stroke="#a4bb8e" strokeDasharray="3 6"/>
      <path d="M95 57h33m75 16h22" stroke="#7e9b70" strokeWidth="1.4" strokeDasharray="3 4"/>
      <g transform="rotate(10 163 62)">
        <rect x="130" y="8" width="64" height="112" rx="14" fill="#355943" opacity=".16"/>
        <rect x="126" y="5" width="64" height="112" rx="14" fill="#20392e"/>
        <rect x="130" y="9" width="56" height="104" rx="10" fill="#fffefa"/>
        <rect x="150" y="13" width="16" height="3" rx="1.5" fill="#20392e"/>
        <rect x="137" y="25" width="42" height="24" rx="5" fill="#d9edac"/>
        <path d="m151 37 5 5 8-10" stroke="#34583f" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
        <rect x="137" y="55" width="42" height="12" rx="3" fill="#ecf1e5"/>
        <rect x="137" y="71" width="42" height="12" rx="3" fill="#ecf1e5"/>
        <path d="M144 61h17m-17 16h21" stroke="#788c77" strokeWidth="1.6" strokeLinecap="round"/>
        <circle cx="173" cy="61" r="2" fill="#7c9c6e"/>
        <circle cx="173" cy="77" r="2" fill="#7c9c6e"/>
        <rect x="137" y="89" width="42" height="10" rx="3" fill="#294c38"/>
        <path d="M152 106h12" stroke="#3a5145" strokeWidth="2" strokeLinecap="round"/>
      </g>
      <rect x="64" y="42" width="35" height="30" rx="9" fill="#faffed" stroke="#9db58c"/>
      <path d="M74 53a11 11 0 0 1 15 0m-12 3a7 7 0 0 1 9 0m-7 3a4 4 0 0 1 5 0m-2.5 3h.02" stroke="#406749" strokeWidth="1.6" strokeLinecap="round"/>
      <rect x="221" y="62" width="36" height="30" rx="9" fill="#d5ed98" stroke="#9db58c"/>
      <path d="m233 77 4 4 8-9" stroke="#365e42" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}

export function PainelPiloto() {
  const [publicacao, setPublicacao] = useState<EstadoPublicacao>({ estado: "consultando" });
  const [tentativa, setTentativa] = useState(0);
  const salvo = useSyncExternalStore(observarRegistro, registroNoNavegador, registroNoServidor);
  const [registroVolatil, setRegistroVolatil] = useState<PassoPiloto[] | null>(null);
  const marcacoes = registroVolatil ?? lerMarcacoes(salvo);
  const totalMarcado = marcacoes.length;

  useEffect(() => {
    const controle = new AbortController();
    const limite = window.setTimeout(() => controle.abort(), 12000);
    let ativo = true;

    fetch("/api/aceite-piloto/publicacao", {
      cache: "no-store",
      credentials: "omit",
      signal: controle.signal,
    })
      .then((resposta) => {
        if (!resposta.ok) throw new Error("Conferência indisponível");
        return resposta.json() as Promise<ConferenciaPublicacao>;
      })
      .then((dados) => {
        if (ativo) setPublicacao({ estado: "consultada", dados });
      })
      .catch(() => {
        if (ativo) setPublicacao({ estado: "erro" });
      })
      .finally(() => window.clearTimeout(limite));

    return () => {
      ativo = false;
      window.clearTimeout(limite);
      controle.abort();
    };
  }, [tentativa]);

  const consultando = publicacao.estado === "consultando";
  const dados = publicacao.estado === "consultada" ? publicacao.dados : null;
  const liberado = dados?.saude === "ok" && dados.versao === "confirmada" && dados.commit === SHA_PILOTO;
  const rotuloSaude = consultando ? "Consultando…" : dados?.saude === "ok" ? "Operacional" : dados ? "Falhou" : "Sem resposta";
  const rotuloVersao = dados ? VERSOES[dados.versao].texto : consultando ? "Aguardando o health" : "Não consultada";
  const aviso = dados
    ? VERSOES[dados.versao].aviso
    : consultando ? "A versão só é consultada depois de um health válido." : "Não foi possível verificar a publicação. Tente atualizar.";

  function atualizar() {
    setPublicacao({ estado: "consultando" });
    setTentativa((anterior) => anterior + 1);
  }

  function marcar(id: PassoPiloto, concluido: boolean) {
    if (!liberado) return;
    const atuais = registroVolatil ?? lerMarcacoes(registroNoNavegador());
    const proximos = ROTEIRO.filter((passo) => passo.id === id ? concluido : atuais.includes(passo.id)).map((passo) => passo.id);
    try {
      window.localStorage.setItem(CHAVE_REGISTRO, JSON.stringify(proximos));
      window.dispatchEvent(new Event(EVENTO_REGISTRO));
      setRegistroVolatil(null);
    } catch {
      setRegistroVolatil(proximos);
    }
  }

  function baixarRegistro() {
    if (!liberado || !totalMarcado) return;
    const resumo = [
      "NKway — Registro local do piloto Android (Etapa 4 · Fase 1)",
      `Publicação consultada em: ${dados.consultadoEm} (UTC)`,
      `SHA público: ${dados.commit}`,
      `Testes marcados: ${totalMarcado}/${TOTAL}`,
      "",
      ...ROTEIRO.map(({ id, titulo }) => `[${marcacoes.includes(id) ? "x" : " "}] ${titulo}`),
      "",
      "Registro manual do aparelho. Este resumo não inicia a Fase 2.",
    ].join("\r\n");
    const url = URL.createObjectURL(new Blob(["\ufeff", resumo], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "nkway-registro-do-piloto.txt";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  return (
    <div className={estilos.shell}>
      <header className={estilos.topbar}>
        <div className={estilos.topInner}>
          <div className={estilos.brand}>
            <span className={estilos.brandMark} aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path d="M5 17V7l7 10V7m4 6 3-6m-1 10 2-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </span>
            <span className={estilos.wordmark}>NKway</span>
            <span className={estilos.brandCaption}>Operação de vendas</span>
          </div>
          <span className={estilos.localTag}><span aria-hidden="true"/>Painel local</span>
        </div>
      </header>

      <main className={estilos.content}>
        <section className={estilos.hero} aria-labelledby="titulo">
          <div>
            <p className={estilos.kicker}><Icone nome="celular" tamanho={15}/> Etapa 4 <span aria-hidden="true">·</span> Fase 1</p>
            <h1 id="titulo">Aceite do piloto Android</h1>
            <p className={estilos.intro}>Valide a instalação, as vendas com e sem internet e a operação do caixa no Chrome do Android.</p>
          </div>
          {liberado ? (
            <a className={estilos.primary} href={`${ORIGEM_NKWAY}/instalar-app`} target="_blank" rel="noopener noreferrer" aria-label="Abrir instalador do NKway em nova aba">
              Abrir instalador <Icone nome="externo" tamanho={17}/>
            </a>
          ) : (
            <button className={estilos.primary} type="button" disabled aria-describedby="aviso-publicacao">
              Abrir instalador <Icone nome="externo" tamanho={17}/>
            </button>
          )}
        </section>

        <section className={estilos.publication} aria-labelledby="titulo-publicacao">
          <div className={estilos.pubHead}>
            <div className={estilos.pubHeading}>
              <span className={estilos.pubIcon}><Icone nome="sinal" tamanho={21}/></span>
              <div>
                <p className={estilos.pubEyebrow}>Conferência de publicação</p>
                <h2 id="titulo-publicacao">Produção na Vercel</h2>
              </div>
            </div>
            <button className={estilos.refresh} type="button" onClick={atualizar} disabled={consultando}>
              <span className={consultando ? estilos.spin : undefined}><Icone nome="atualizar" tamanho={16}/></span>
              Atualizar
            </button>
          </div>

          <div aria-live="polite" aria-atomic="true">
            <div className={estilos.pubChecks}>
              <div className={estilos.pubCheck}>
                <p><span className={estilos.pubIndex}>01</span> Saúde <code>/api/health</code></p>
                <div className={estilos.pubResult}>
                  <span className={estilos.statusDot} data-tone={dados?.saude === "ok" ? "ok" : consultando ? "neutro" : "alerta"}/>
                  {rotuloSaude}
                </div>
              </div>
              <div className={estilos.pubCheck}>
                <p><span className={estilos.pubIndex}>02</span> Versão <code>/api/versao</code></p>
                <div className={estilos.pubResult}>
                  <span className={estilos.statusDot} data-tone={liberado ? "ok" : dados?.saude === "ok" ? "alerta" : "neutro"}/>
                  {rotuloVersao}
                  {dados?.commit && <code className={estilos.sha} title={`SHA publicado: ${dados.commit}`}>{dados.commit.slice(0, 7)}</code>}
                </div>
              </div>
            </div>
            <div className={estilos.pubFoot}>
              <p id="aviso-publicacao"><Icone nome={liberado ? "escudo" : "info"} tamanho={16}/>{aviso}</p>
              {dados && <time dateTime={dados.consultadoEm} title="Horário de Brasília">Às {HORA.format(new Date(dados.consultadoEm))} (BRT)</time>}
            </div>
          </div>
        </section>

        <div className={estilos.grid}>
          <section className={estilos.checklist} aria-labelledby="titulo-roteiro">
            <div className={estilos.checkHead}>
              <div>
                <p className={estilos.eyebrow}>Teste em campo</p>
                <h2 id="titulo-roteiro">Roteiro de aceite</h2>
              </div>
              <span className={estilos.count} data-completo={totalMarcado === TOTAL} aria-live="polite">
                <strong>{totalMarcado}</strong> de {TOTAL} marcados
              </span>
            </div>
            <div className={estilos.progress}>
              <progress aria-label="Testes marcados" value={totalMarcado} max={TOTAL}/>
            </div>
            {!liberado && <p className={estilos.paused}><Icone nome="cadeado" tamanho={16}/> O roteiro é liberado após a conferência da publicação.</p>}

            <fieldset className={estilos.steps} disabled={!liberado}>
              <legend className="sr-only">Marque apenas os testes que passaram no aparelho</legend>
              <ol>
                {ROTEIRO.map(({ id, titulo, instrucao }, i) => {
                  const marcado = marcacoes.includes(id);
                  return (
                    <li key={id}>
                      <label className={estilos.step} data-marcado={marcado}>
                        <input className={estilos.checkbox} type="checkbox" checked={marcado} onChange={(evento) => marcar(id, evento.currentTarget.checked)} aria-labelledby={`passo-${id}`} aria-describedby={`como-${id}`}/>
                        <span className={estilos.stepNumber} aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                        <span className={estilos.stepText}>
                          <strong id={`passo-${id}`}>{titulo}</strong>
                          <span id={`como-${id}`}>{instrucao}</span>
                        </span>
                        <span className={estilos.box} aria-hidden="true">{marcado && <Icone nome="check" tamanho={16}/>}</span>
                      </label>
                    </li>
                  );
                })}
              </ol>
            </fieldset>
            <div className={estilos.checkFoot}>
              <p>
                {registroVolatil !== null || salvo === null
                  ? "O navegador impediu o salvamento. Baixe o registro antes de sair."
                  : "As marcações são salvas só neste navegador."}
              </p>
              <button className={estilos.download} type="button" onClick={baixarRegistro} disabled={!liberado || totalMarcado === 0}>
                <Icone nome="baixar" tamanho={17}/> Baixar registro
              </button>
            </div>
          </section>

          <aside className={estilos.aside} aria-label="Orientações do piloto">
            <section className={estilos.device} aria-labelledby="titulo-aparelho">
              <div className={estilos.deviceVisual}><IlustracaoCelular /></div>
              <div className={estilos.deviceCopy}>
                <p className={estilos.eyebrow}>No aparelho</p>
                <h2 id="titulo-aparelho">Android físico</h2>
                <p>Marque só os testes que passaram. Se um deles falhar, deixe-o desmarcado.</p>
                <div className={estilos.deviceNote}><Icone nome="info" tamanho={18}/><p>Use uma conta autorizada para testes. O painel não faz vendas nem envia dados ao NKway.</p></div>
              </div>
            </section>
            <section className={estilos.nextPhase} aria-labelledby="titulo-fase">
              <div className={estilos.nextHead}>
                <span className={estilos.lockIcon} aria-hidden="true"><Icone nome="cadeado" tamanho={19}/></span>
                <span className={estilos.phaseTag}>Não iniciada</span>
              </div>
              <h2 id="titulo-fase">Fase 2 · App nativo</h2>
              <p>O app React Native/Expo fica no repositório separado <code>nkway-app</code>. Só começa após o aceite no Android.</p>
            </section>
          </aside>
        </div>

        <footer className={estilos.footer}>
          <span>NKway · Etapa 4 / Fase 1</span>
          <span>SHA de referência <code>{SHA_PILOTO.slice(0, 7)}</code></span>
        </footer>
      </main>
    </div>
  );
}
