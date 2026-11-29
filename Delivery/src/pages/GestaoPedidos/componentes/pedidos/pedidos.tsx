import { useState, useEffect } from "react";
import styles from "./pedidos.module.css";

export type StatusPedido = "novo" | "preparo" | "pronto" | "cancelado";

export type ItemPedido = {
  quantidade: number;
  nome: string;
  detalhe?: string;
  imagem?: string;
  descricao?: string;
  precoUnitario?: number;
};

export type Pedido = {
  id: string;
  cliente: string;
  telefone: string;
  cpfNota?: string;
  dataHorario: string;
  tipo: "Entrega" | "Retirada";
  status: StatusPedido;
  itens: ItemPedido[];
  subtotal: number;
  taxaEntrega: number;
  desconto?: number;
  total: number;
  preparo: number;
  observacao?: string;
  codigoRetirada?: string | null;
  motivoCancelamento?: string | null;
  canceladoPor?: "CLIENTE" | "COMERCIO" | string | null;
};

interface ColunaPedidosProps {
  pedidos: Pedido[];
  pedidoSelecionadoId: string | null;
  idsPedidosComChat?: (string | number)[];
  onMarcarChatPedidoVisto?: (id: string) => void;
  onSelecionarPedido: (id: string) => void;
  onAlterarStatus: (id: string, novoStatus: StatusPedido) => void;
  onRecusarPedido: (id: string) => void;
}

const STORAGE_KEY_CANCELADOS_OCULTOS = "pedidos_cancelados_ocultos";

export function ColunaPedidos({
  pedidos,
  pedidoSelecionadoId,
  idsPedidosComChat = [],
  onMarcarChatPedidoVisto,
  onSelecionarPedido,
  onAlterarStatus,
  onRecusarPedido,
}: ColunaPedidosProps) {
  const [aviso, setAviso] = useState("");

  const [canceladosOcultos, setCanceladosOcultos] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const salvo = window.localStorage.getItem(STORAGE_KEY_CANCELADOS_OCULTOS);
      return salvo ? JSON.parse(salvo) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY_CANCELADOS_OCULTOS,
        JSON.stringify(canceladosOcultos)
      );
    } catch {
      // Ignora erro caso o storage esteja bloqueado
    }
  }, [canceladosOcultos]);

  const handleSelecionarCard = (id: string) => {
    onMarcarChatPedidoVisto?.(id);
    onSelecionarPedido(id);
  };

  const handleAceitar = (id: string) => {
    onAlterarStatus(id, "preparo");
    setAviso(`Pedido #${id} aceito e enviado para preparo.`);
  };

  const handleRecusar = (id: string) => {
    onRecusarPedido(id);
    setAviso(`Pedido #${id} recusado.`);
  };

  const handleMarcarPronto = (id: string) => {
    onAlterarStatus(id, "pronto");
    setAviso(`Pedido #${id} marcado como pronto.`);
  };

  const handleLimparCancelados = (idsCancelados: string[]) => {
    setCanceladosOcultos((prev) =>
      Array.from(new Set([...prev, ...idsCancelados]))
    );
    setAviso("Pedidos cancelados ocultados desta visualização.");
  };

  const pedidoTemChatChamando = (pedidoId: string) => {
    return idsPedidosComChat.some(
      (id) => String(id).trim() === String(pedidoId).trim()
    );
  };

  const renderBadgeChatChamando = (pedidoId: string) => {
    if (!pedidoTemChatChamando(pedidoId)) return null;

    return (
      <span
        title="O cliente enviou uma mensagem neste pedido"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "5px",
          padding: "3px 9px",
          borderRadius: "999px",
          backgroundColor: "#BD1221",
          color: "#FFFFFF",
          fontSize: "11px",
          fontWeight: 700,
          lineHeight: 1.2,
          marginTop: "6px",
          boxShadow: "0 2px 6px rgba(189, 18, 33, 0.3)",
        }}
      >
        <span aria-hidden="true">💬</span>
        <span>Chat chamando</span>
      </span>
    );
  };

  const statusList: StatusPedido[] = [
    "novo",
    "preparo",
    "pronto",
    "cancelado",
  ];

  const nomesStatus: Record<StatusPedido, string> = {
    novo: "Novos",
    preparo: "Em preparo",
    pronto: "Prontos",
    cancelado: "Cancelados",
  };

  const classePonto: Record<StatusPedido, string> = {
    novo: styles.pontoNovo,
    preparo: styles.pontoPreparo,
    pronto: styles.pontoPronto,
    cancelado: styles.pontoCancelado,
  };

  /* =====================================================
     CARD — PEDIDO NOVO
  ===================================================== */

  const renderPedidoNovo = (pedido: Pedido) => {
    const totalItens = pedido.itens.reduce(
      (acc, item) => acc + item.quantidade,
      0
    );
    const temChat = pedidoTemChatChamando(pedido.id);

    return (
      <article
        key={pedido.id}
        className={`${styles.pedidoNovo} ${
          pedidoSelecionadoId === pedido.id
            ? styles.pedidoSelecionado
            : ""
        }`}
        style={
          temChat
            ? {
                border: "1.5px solid #BD1221",
                boxShadow: "0 4px 14px rgba(189, 18, 33, 0.14)",
              }
            : undefined
        }
      >
        <button
          type="button"
          className={styles.pedidoNovoConteudo}
          onClick={() => handleSelecionarCard(pedido.id)}
          aria-label={`Ver pedido ${pedido.id}`}
        >
          <div className={styles.pedidoNovoTopo}>
            <strong className={styles.pedidoNovoCodigo}>
              #{pedido.id}
            </strong>

            <span className={styles.pedidoNovoQuantidade}>
              {totalItens} {totalItens === 1 ? "item" : "itens"}
            </span>
          </div>

          <div className={styles.pedidoNovoCliente}>
            <strong>{pedido.cliente}</strong>
          </div>

          {renderBadgeChatChamando(pedido.id)}
        </button>

        <div className={styles.pedidoNovoAcoes}>
          <button
            type="button"
            className={styles.pedidoNovoRecusar}
            onClick={() => handleRecusar(pedido.id)}
          >
            Recusar
          </button>

          <button
            type="button"
            className={styles.pedidoNovoAceitar}
            onClick={() => handleAceitar(pedido.id)}
          >
            Aceitar pedido
            <span className={styles.pedidoNovoSeta}>→</span>
          </button>
        </div>
      </article>
    );
  };

  /* =====================================================
     CARD — PEDIDO EM PREPARO
  ===================================================== */

  const renderPedidoPreparo = (pedido: Pedido) => {
    const totalItens = pedido.itens.reduce(
      (acc, item) => acc + item.quantidade,
      0
    );
    const temChat = pedidoTemChatChamando(pedido.id);

    return (
      <article
        key={pedido.id}
        className={`${styles.pedidoPreparo} ${
          pedidoSelecionadoId === pedido.id
            ? styles.pedidoSelecionado
            : ""
        }`}
        style={
          temChat
            ? {
                border: "1.5px solid #BD1221",
                boxShadow: "0 4px 14px rgba(189, 18, 33, 0.14)",
              }
            : undefined
        }
      >
        <button
          type="button"
          className={styles.pedidoPreparoConteudo}
          onClick={() => handleSelecionarCard(pedido.id)}
          aria-label={`Ver pedido ${pedido.id}`}
        >
          <div className={styles.pedidoPreparoTopo}>
            <strong className={styles.pedidoPreparoCodigo}>
              #{pedido.id}
            </strong>

            <span className={styles.pedidoPreparoQuantidade}>
              {totalItens} {totalItens === 1 ? "item" : "itens"}
            </span>
          </div>

          <div className={styles.pedidoPreparoCliente}>
            <strong>{pedido.cliente}</strong>
          </div>

          {renderBadgeChatChamando(pedido.id)}
        </button>

        <button
          type="button"
          className={styles.pedidoPreparoBotao}
          onClick={() => handleMarcarPronto(pedido.id)}
        >
          Marcar como pronto
          <span className={styles.pedidoPreparoSeta}>→</span>
        </button>
      </article>
    );
  };

  /* =====================================================
     CARD — PEDIDO PRONTO
  ===================================================== */

  const renderPedidoPronto = (pedido: Pedido) => {
    const totalItens = pedido.itens.reduce(
      (acc, item) => acc + item.quantidade,
      0
    );
    const temChat = pedidoTemChatChamando(pedido.id);

    return (
      <article
        key={pedido.id}
        className={`${styles.pedidoPronto} ${
          pedidoSelecionadoId === pedido.id
            ? styles.pedidoSelecionado
            : ""
        }`}
        style={
          temChat
            ? {
                border: "1.5px solid #BD1221",
                boxShadow: "0 4px 14px rgba(189, 18, 33, 0.14)",
              }
            : undefined
        }
      >
        <button
          type="button"
          className={styles.pedidoProntoConteudo}
          onClick={() => handleSelecionarCard(pedido.id)}
          aria-label={`Ver pedido ${pedido.id}`}
        >
          <div className={styles.pedidoProntoTopo}>
            <strong className={styles.pedidoProntoCodigo}>
              #{pedido.id}
            </strong>

            <span className={styles.pedidoProntoQuantidade}>
              {totalItens} {totalItens === 1 ? "item" : "itens"}
            </span>
          </div>

          <div className={styles.pedidoProntoCliente}>
            <strong>{pedido.cliente}</strong>
          </div>

          {renderBadgeChatChamando(pedido.id)}
        </button>

        <div className={styles.pedidoProntoEtiqueta}>
          <strong>✓ Pedido pronto</strong>
          <span>Aguardando entregador</span>
        </div>

        {pedido.codigoRetirada && (
          <div className={styles.codigoRetirada}>
            <span className={styles.codigoRetiradaTitulo}>
              Código de retirada
            </span>

            <strong className={styles.codigoRetiradaNumero}>
              {pedido.codigoRetirada}
            </strong>

            <small>
              Informe este código ao entregador quando ele retirar o pedido.
            </small>
          </div>
        )}
      </article>
    );
  };

  /* =====================================================
     CARD — PEDIDO CANCELADO
  ===================================================== */

  const renderPedidoCancelado = (pedido: Pedido) => {
    const totalItens = pedido.itens.reduce(
      (acc, item) => acc + item.quantidade,
      0
    );
    const temChat = pedidoTemChatChamando(pedido.id);

    const autorRaw = (pedido.canceladoPor ?? "").trim().toUpperCase();
    const origemLabel =
      autorRaw === "CLIENTE"
        ? "Cancelado pelo cliente"
        : autorRaw === "COMERCIO" || autorRaw === "COMÉRCIO"
          ? "Cancelado pelo comércio"
          : "Pedido cancelado";

    return (
      <article
        key={pedido.id}
        className={`${styles.pedidoCancelado} ${
          pedidoSelecionadoId === pedido.id
            ? styles.pedidoSelecionado
            : ""
        }`}
        style={
          temChat
            ? {
                border: "1.5px solid #BD1221",
                boxShadow: "0 4px 14px rgba(189, 18, 33, 0.14)",
              }
            : undefined
        }
      >
        <button
          type="button"
          className={styles.pedidoCanceladoConteudo}
          onClick={() => handleSelecionarCard(pedido.id)}
          aria-label={`Ver pedido cancelado ${pedido.id}`}
        >
          <div className={styles.pedidoCanceladoTopo}>
            <strong className={styles.pedidoCanceladoCodigo}>
              #{pedido.id}
            </strong>

            <span className={styles.pedidoCanceladoQuantidade}>
              {totalItens} {totalItens === 1 ? "item" : "itens"}
            </span>
          </div>

          <div className={styles.pedidoCanceladoCliente}>
            <strong>{pedido.cliente}</strong>
          </div>

          {renderBadgeChatChamando(pedido.id)}
        </button>

        <div className={styles.pedidoCanceladoEtiqueta}>
          <strong>✕ {origemLabel}</strong>
          {pedido.motivoCancelamento && (
            <span>Motivo: {pedido.motivoCancelamento}</span>
          )}
        </div>
      </article>
    );
  };

  /* =====================================================
     IDENTIFICAR E RENDERIZAR O CARD
  ===================================================== */

  const renderizarPedido = (pedido: Pedido) => {
    switch (pedido.status) {
      case "novo":
        return renderPedidoNovo(pedido);

      case "preparo":
        return renderPedidoPreparo(pedido);

      case "pronto":
        return renderPedidoPronto(pedido);

      case "cancelado":
        return renderPedidoCancelado(pedido);

      default:
        return null;
    }
  };

  /* =====================================================
     ESTRUTURA DAS COLUNAS
  ===================================================== */

  return (
    <div className={styles.colunaEsquerdaScroll}>
      {aviso && (
        <div className={styles.aviso} role="status">
          <span className={styles.avisoIcone}>✓</span>

          {aviso}

          <button
            type="button"
            className={styles.avisoFechar}
            onClick={() => setAviso("")}
            aria-label="Fechar aviso"
          >
            ×
          </button>
        </div>
      )}

      <div className={styles.colunasPedidos}>
        {statusList.map((status) => {
          const lista = pedidos.filter((pedido) => {
            if (pedido.status !== status) return false;
            if (status === "cancelado" && canceladosOcultos.includes(pedido.id)) {
              return false;
            }
            return true;
          });

          return (
            <section className={styles.coluna} key={status}>
              <header className={styles.colunaHeader}>
                <span
                  className={`${styles.pontoStatus} ${classePonto[status]}`}
                />

                <h3>{nomesStatus[status]}</h3>

                {status === "novo" && (
                  <span className={styles.indicadorNovo}>
                    NOVO
                  </span>
                )}

                {status === "cancelado" && lista.length > 0 && (
                  <div className={styles.acoesCancelados}>
                    <span className={styles.contadorCancelados}>
                      {lista.length}
                    </span>

                    <button
                      type="button"
                      className={styles.botaoLimparCancelados}
                      onClick={() =>
                        handleLimparCancelados(lista.map((p) => p.id))
                      }
                      title="Ocultar pedidos cancelados desta lista"
                    >
                      Limpar
                    </button>
                  </div>
                )}
              </header>

              <div className={styles.listaCards}>
                {lista.length === 0 ? (
                  <div className={styles.vazio}>
                    <span className={styles.vazioIcone}>
                      ✓
                    </span>

                    <strong className={styles.vazioTitulo}>
                      Nenhum pedido aqui
                    </strong>

                    <small className={styles.vazioDescricao}>
                      {status === "novo"
                        ? "Os novos pedidos aparecerão nesta coluna."
                        : status === "preparo"
                          ? "Os pedidos em preparo aparecerão aqui."
                          : status === "pronto"
                            ? "Os pedidos prontos aparecerão aqui."
                            : "Para visualizar o histórico completo de pedidos cancelados, acesse a aba Pedidos no Portal de Gestão."}
                    </small>
                  </div>
                ) : (
                  lista.map((pedido) => renderizarPedido(pedido))
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}