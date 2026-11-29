import { useEffect, useRef, useState, type FormEvent } from "react";
import styles from "./cancelamento_pedido.module.css";

/* =====================================================
   TIPOS EXPORTADOS
===================================================== */

export type PedidoCancelamentoInfo = {
  id: number;
  codigo: string;
  status: string;
  cliente: string;
  motivoRecusa?: string | null;
  motivo_recusa?: string | null;
};

type CancelamentoPedidoProps = {
  pedido?: PedidoCancelamentoInfo | null;
  modalAberto: boolean;
  onFecharModal: () => void;
  onPedidoCancelado?: (
    pedidoId: number,
    motivoFormatado: string,
    motivoLimpo: string
  ) => void;
  onSelecionarPedidoCancelado?: (pedidoId: number) => void;
};

type BannerCancelamentoProps = {
  motivoBruto?: string | null;
};

type AlertaCancelamentoCliente = {
  pedidoId: number;
  codigo: string;
  nomeCliente: string;
  motivo: string;
};

type MapaStatusPedidos = Map<number, string>;
type ConjuntoIdsNotificados = Set<number>;

/* =====================================================
   MOTIVOS PRONTOS DO COMÉRCIO
===================================================== */

const OPCAO_OUTRO_MOTIVO = "OUTRO";

const MOTIVOS_CANCELAMENTO_COMERCIO = [
  "Falta de itens ou ingredientes",
  "Comércio fechado ou encerrando expediente",
  "Alta demanda / cozinha sobrecarregada",
  "Suspeita de golpe ou pedido inválido",
  "Problema técnico ou operacional",
] as const;

const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:3000";

/* =====================================================
   FUNÇÕES AUXILIARES
===================================================== */

function obterToken(): string | null {
  return localStorage.getItem("token");
}

export function interpretarMotivoCancelamento(bruto?: string | null): {
  autor: "CLIENTE" | "COMÉRCIO" | null;
  tituloAutor: string;
  descricao: string;
} {
  const texto = String(bruto ?? "").trim();

  if (!texto) {
    return {
      autor: null,
      tituloAutor: "Pedido cancelado",
      descricao: "Nenhum motivo detalhado foi informado.",
    };
  }

  if (/^Cancelado pelo CLIENTE:/i.test(texto)) {
    return {
      autor: "CLIENTE",
      tituloAutor: "Cancelado pelo cliente",
      descricao:
        texto.replace(/^Cancelado pelo CLIENTE:\s*/i, "").trim() ||
        "Motivo não especificado.",
    };
  }

  if (/^Cancelado pelo COM[ÉE]RCIO:/i.test(texto)) {
    return {
      autor: "COMÉRCIO",
      tituloAutor: "Cancelado pelo comércio",
      descricao:
        texto.replace(/^Cancelado pelo COM[ÉE]RCIO:\s*/i, "").trim() ||
        "Motivo não especificado.",
    };
  }

  return {
    autor: null,
    tituloAutor: "Motivo do cancelamento",
    descricao: texto,
  };
}

async function cancelarPedidoComercioAPI(
  pedidoId: number,
  motivo: string,
  token: string
): Promise<void> {
  const resposta = await fetch(
    `${API_BASE_URL}/api/pedidos/${pedidoId}/cancelar`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        motivo_cancelamento: motivo,
        cancelado_por: "COMERCIO",
      }),
    }
  );

  const texto = await resposta.text();
  let dados: any = {};

  try {
    dados = texto ? JSON.parse(texto) : {};
  } catch {
    throw new Error("Resposta inválida do servidor.");
  }

  if (!resposta.ok) {
    throw new Error(
      dados.message ||
        dados.mensagem ||
        "Não foi possível cancelar o pedido."
    );
  }
}

/* =====================================================
   SUBCOMPONENTE: ETIQUETA DE CANCELADO (PARA O TOPO)
===================================================== */

export function EtiquetaPedidoCancelado() {
  return (
    <span className={styles.etiquetaCanceladoTopo}>
      ✕ PEDIDO CANCELADO
    </span>
  );
}

/* =====================================================
   SUBCOMPONENTE: BANNER COM AUTOR E MOTIVO DO CANCELAMENTO
===================================================== */

export function BannerMotivoCancelamento({
  motivoBruto,
}: BannerCancelamentoProps) {
  const info = interpretarMotivoCancelamento(motivoBruto);

  return (
    <div className={styles.bannerCancelamento} role="alert">
      <div className={styles.bannerCancelamentoIcone}>✕</div>

      <div className={styles.bannerCancelamentoConteudo}>
        <div className={styles.bannerCancelamentoTopo}>
          <strong>{info.tituloAutor}</strong>

          {info.autor && (
            <span className={styles.bannerCancelamentoSelo}>
              {info.autor}
            </span>
          )}
        </div>

        <p>
          <b>Motivo:</b> {info.descricao}
        </p>
      </div>
    </div>
  );
}

/* =====================================================
   COMPONENTE PRINCIPAL: MODAIS DE CANCELAMENTO E ALERTA
===================================================== */

export default function CancelamentoPedido({
  pedido = null,
  modalAberto,
  onFecharModal,
  onPedidoCancelado,
  onSelecionarPedidoCancelado,
}: CancelamentoPedidoProps) {
  const [opcaoMotivoSelecionada, setOpcaoMotivoSelecionada] =
    useState("");
  const [motivoPersonalizado, setMotivoPersonalizado] = useState("");
  const [cancelandoPedido, setCancelandoPedido] = useState(false);
  const [erroCancelamento, setErroCancelamento] = useState<
    string | null
  >(null);

  const [alertaCliente, setAlertaCliente] =
    useState<AlertaCancelamentoCliente | null>(null);

  const statusConhecidosRef = useRef(new Map() as MapaStatusPedidos);
  const cargaInicialConcluidaRef = useRef(false);
  const idsNotificadosRef = useRef(new Set() as ConjuntoIdsNotificados);

  /* Resetar formulário ao abrir/fechar modal ou trocar pedido */
  useEffect(() => {
    if (modalAberto) {
      setOpcaoMotivoSelecionada("");
      setMotivoPersonalizado("");
      setErroCancelamento(null);
      setCancelandoPedido(false);
    }
  }, [modalAberto, pedido?.id]);

  /* Fechar modais com ESC */
  useEffect(() => {
    if (!modalAberto && !alertaCliente) return;

    const tratarTecla = (evento: KeyboardEvent) => {
      if (evento.key !== "Escape") return;

      if (alertaCliente) {
        setAlertaCliente(null);
      } else if (modalAberto && !cancelandoPedido) {
        onFecharModal();
      }
    };

    window.addEventListener("keydown", tratarTecla);
    return () => window.removeEventListener("keydown", tratarTecla);
  }, [modalAberto, alertaCliente, cancelandoPedido, onFecharModal]);

  /* =====================================================
     MONITORAMENTO EM TEMPO REAL: CLIENTE CANCELOU PEDIDO
  ===================================================== */

  useEffect(() => {
    let ativo = true;

    async function verificarCancelamentosCliente() {
      const token = obterToken();
      if (!token) return;

      try {
        const resposta = await fetch(
          `${API_BASE_URL}/api/pedidos/comercio`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (!resposta.ok) return;

        const dados = await resposta.json();
        const lista = Array.isArray(dados.pedidos)
          ? dados.pedidos
          : [];

        if (!ativo) return;

        for (const item of lista) {
          const id = Number(item.id);
          if (!Number.isSafeInteger(id) || id <= 0) continue;

          const statusItem = String(item.status ?? "")
            .trim()
            .toUpperCase();
          const statusAnterior = statusConhecidosRef.current.get(id);
          const motivoBruto = String(
            item.motivo_recusa ?? ""
          ).trim();

          const canceladoPeloCliente =
            statusItem === "CANCELADO" &&
            /^Cancelado pelo CLIENTE:/i.test(motivoBruto);

          // Se o pedido atualmente aberto nos detalhes foi cancelado pelo cliente
          if (
            pedido &&
            pedido.id === id &&
            statusItem === "CANCELADO" &&
            pedido.status !== "cancelado"
          ) {
            const info = interpretarMotivoCancelamento(motivoBruto);
            onPedidoCancelado?.(id, motivoBruto, info.descricao);
          }

          // Abre o modal global de alerta se o cliente acabou de cancelar
          const mudouParaCancelado =
            cargaInicialConcluidaRef.current &&
            statusAnterior !== undefined &&
            statusAnterior !== "CANCELADO" &&
            canceladoPeloCliente;

          if (
            mudouParaCancelado &&
            !idsNotificadosRef.current.has(id)
          ) {
            idsNotificadosRef.current.add(id);
            const info = interpretarMotivoCancelamento(motivoBruto);

            setAlertaCliente({
              pedidoId: id,
              codigo: `#${String(id).padStart(4, "0")}`,
              nomeCliente:
                String(item.nome_cliente ?? "").trim() || "Cliente",
              motivo: info.descricao,
            });
          }

          statusConhecidosRef.current.set(id, statusItem);
        }

        cargaInicialConcluidaRef.current = true;
      } catch {
        // Silencioso durante polling
      }
    }

    verificarCancelamentosCliente();

    const intervalo = window.setInterval(
      verificarCancelamentosCliente,
      5000
    );

    return () => {
      ativo = false;
      window.clearInterval(intervalo);
    };
  }, [pedido?.id, pedido?.status, onPedidoCancelado]);

  /* =====================================================
     CONFIRMAR CANCELAMENTO PELO COMÉRCIO
  ===================================================== */

  const selecionarOpcaoMotivo = (opcao: string) => {
    setOpcaoMotivoSelecionada(opcao);
    setErroCancelamento(null);

    if (opcao !== OPCAO_OUTRO_MOTIVO) {
      setMotivoPersonalizado("");
    }
  };

  const confirmarCancelamento = async (
    evento: FormEvent<HTMLFormElement>
  ) => {
    evento.preventDefault();

    if (!pedido || cancelandoPedido) return;

    if (!opcaoMotivoSelecionada) {
      setErroCancelamento(
        "Selecione um motivo de cancelamento para continuar."
      );
      return;
    }

    const motivoFinal =
      opcaoMotivoSelecionada === OPCAO_OUTRO_MOTIVO
        ? motivoPersonalizado.trim()
        : opcaoMotivoSelecionada;

    if (!motivoFinal) {
      setErroCancelamento(
        "Digite o motivo do cancelamento para continuar."
      );
      return;
    }

    const token = obterToken();

    if (!token) {
      setErroCancelamento(
        "Sua sessão expirou. Faça login novamente."
      );
      return;
    }

    try {
      setCancelandoPedido(true);
      setErroCancelamento(null);

      await cancelarPedidoComercioAPI(
        pedido.id,
        motivoFinal,
        token
      );

      const motivoFormatado = `Cancelado pelo COMÉRCIO: ${motivoFinal}`;

      statusConhecidosRef.current.set(pedido.id, "CANCELADO");
      idsNotificadosRef.current.add(pedido.id);

      onFecharModal();
      onPedidoCancelado?.(pedido.id, motivoFormatado, motivoFinal);
    } catch (erro) {
      console.error("Erro ao cancelar pedido:", erro);

      setErroCancelamento(
        erro instanceof Error
          ? erro.message
          : "Não foi possível cancelar o pedido."
      );
    } finally {
      setCancelandoPedido(false);
    }
  };

  const abrirDetalhesDoAlerta = () => {
    if (!alertaCliente) return;
    const idAlvo = alertaCliente.pedidoId;
    setAlertaCliente(null);
    onSelecionarPedidoCancelado?.(idAlvo);
  };

  return (
    <>
      {/* =====================================================
          MODAL DE CANCELAMENTO PELO COMÉRCIO
      ===================================================== */}

      {modalAberto && pedido && (
        <div
          className={styles.cancelarOverlay}
          onMouseDown={(evento) => {
            if (
              evento.target === evento.currentTarget &&
              !cancelandoPedido
            ) {
              onFecharModal();
            }
          }}
        >
          <div
            className={styles.cancelarModal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="tituloCancelarPedido"
          >
            <header className={styles.cancelarModalTopo}>
              <div>
                <span className={styles.cancelarEyebrow}>
                  AÇÃO IRREVERSÍVEL
                </span>
                <h4 id="tituloCancelarPedido">
                  Cancelar Pedido {pedido.codigo}
                </h4>
              </div>

              <button
                type="button"
                onClick={onFecharModal}
                disabled={cancelandoPedido}
                aria-label="Fechar janela de cancelamento"
                title="Fechar"
              >
                ×
              </button>
            </header>

            <form
              className={styles.cancelarModalCorpo}
              onSubmit={confirmarCancelamento}
            >
              <p className={styles.cancelarDescricao}>
                Selecione um motivo abaixo para cancelar o pedido e
                notificar o cliente imediatamente:
              </p>

              <div
                className={styles.cancelarOpcoesLista}
                role="radiogroup"
                aria-label="Motivos de cancelamento"
              >
                {MOTIVOS_CANCELAMENTO_COMERCIO.map((motivo) => {
                  const selecionado =
                    opcaoMotivoSelecionada === motivo;

                  return (
                    <button
                      key={motivo}
                      type="button"
                      role="radio"
                      aria-checked={selecionado}
                      className={`${styles.cancelarOpcaoItem} ${
                        selecionado
                          ? styles.cancelarOpcaoItemAtiva
                          : ""
                      }`}
                      onClick={() => selecionarOpcaoMotivo(motivo)}
                      disabled={cancelandoPedido}
                    >
                      <span className={styles.cancelarRadioCirculo}>
                        {selecionado && <i />}
                      </span>
                      <span>{motivo}</span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  role="radio"
                  aria-checked={
                    opcaoMotivoSelecionada === OPCAO_OUTRO_MOTIVO
                  }
                  className={`${styles.cancelarOpcaoItem} ${
                    opcaoMotivoSelecionada === OPCAO_OUTRO_MOTIVO
                      ? styles.cancelarOpcaoItemAtiva
                      : ""
                  }`}
                  onClick={() =>
                    selecionarOpcaoMotivo(OPCAO_OUTRO_MOTIVO)
                  }
                  disabled={cancelandoPedido}
                >
                  <span className={styles.cancelarRadioCirculo}>
                    {opcaoMotivoSelecionada ===
                      OPCAO_OUTRO_MOTIVO && <i />}
                  </span>
                  <span>Digite o motivo</span>
                </button>
              </div>

              {opcaoMotivoSelecionada === OPCAO_OUTRO_MOTIVO && (
                <div className={styles.cancelarCampoLivre}>
                  <label
                    htmlFor="motivoCancelamentoInput"
                    className={styles.cancelarLabel}
                  >
                    Descreva o motivo *
                  </label>

                  <textarea
                    id="motivoCancelamentoInput"
                    className={styles.cancelarTextarea}
                    rows={3}
                    maxLength={300}
                    placeholder="Escreva aqui o motivo do cancelamento..."
                    value={motivoPersonalizado}
                    onChange={(evento) => {
                      setMotivoPersonalizado(evento.target.value);
                      if (erroCancelamento) {
                        setErroCancelamento(null);
                      }
                    }}
                    disabled={cancelandoPedido}
                    autoFocus
                  />
                </div>
              )}

              {erroCancelamento && (
                <p className={styles.cancelarErro} role="alert">
                  {erroCancelamento}
                </p>
              )}

              <div className={styles.cancelarModalAcoes}>
                <button
                  type="button"
                  className={styles.cancelarBtnSecundario}
                  onClick={onFecharModal}
                  disabled={cancelandoPedido}
                >
                  Voltar
                </button>

                <button
                  type="submit"
                  className={styles.cancelarBtnConfirmar}
                  disabled={cancelandoPedido}
                >
                  {cancelandoPedido
                    ? "Cancelando..."
                    : "Confirmar cancelamento"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================
          MODAL GLOBAL DE ALERTA: CLIENTE CANCELOU O PEDIDO
      ===================================================== */}

      {alertaCliente && (
        <div
          className={styles.alertaClienteOverlay}
          onMouseDown={(evento) => {
            if (evento.target === evento.currentTarget) {
              setAlertaCliente(null);
            }
          }}
        >
          <div
            className={styles.alertaClienteModal}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="tituloAlertaCancelamentoCliente"
          >
            <header className={styles.alertaClienteTopo}>
              <div className={styles.alertaClienteBadge}>
                <span>✕</span>
                <span>PEDIDO CANCELADO PELO CLIENTE</span>
              </div>

              <button
                type="button"
                onClick={() => setAlertaCliente(null)}
                aria-label="Fechar alerta"
              >
                ×
              </button>
            </header>

            <div className={styles.alertaClienteCorpo}>
              <h4 id="tituloAlertaCancelamentoCliente">
                Pedido {alertaCliente.codigo} foi cancelado
              </h4>

              <p className={styles.alertaClienteSubtitulo}>
                O cliente{" "}
                <strong>{alertaCliente.nomeCliente}</strong>{" "}
                cancelou este pedido agora mesmo. Não dê
                prosseguimento ao preparo ou entrega.
              </p>

              <div className={styles.alertaClienteMotivoBox}>
                <span>MOTIVO INFORMADO PELO CLIENTE</span>
                <p>{alertaCliente.motivo}</p>
              </div>

              <div className={styles.alertaClienteAcoes}>
                <button
                  type="button"
                  className={styles.cancelarBtnSecundario}
                  onClick={() => setAlertaCliente(null)}
                >
                  Fechar aviso
                </button>

                <button
                  type="button"
                  className={styles.cancelarBtnConfirmar}
                  onClick={abrirDetalhesDoAlerta}
                >
                  Ver pedido cancelado
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}