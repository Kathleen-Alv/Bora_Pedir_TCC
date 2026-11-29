import { Chat } from "../chat/chat.tsx";
import CancelamentoPedido, {
  BannerMotivoCancelamento,
  EtiquetaPedidoCancelado,
} from "./cancelamento_pedido/cancelamento_pedido.tsx";
import ProvaFotografica, {
  type FotoProvaPedido,
} from "./prova_fotografica/prova_fotografica.tsx";
import ValorRecebido from "./valor_recebido_pedido/valor_recebido_pedido.tsx";
import {useNotificacoesChat} from "../componentes/../notificacoes/useNotificacoes";

import { useEffect, useState } from "react";

import styles from "./detalhe_pedidos.module.css";

/* =====================================================
   TIPOS
===================================================== */

export type { FotoProvaPedido };

export type ItemPedido = {
  id: number;
  nome: string;
  quantidade: number;
  preco: number;
  foto?: string;
  descricao?: string;
  observacao?: string;
};

export type PedidoDetalhe = {
  id: number;
  codigo: string;
  status:
    | "novo"
    | "preparo"
    | "pronto"
    | "entrega"
    | "entregue"
    | "cancelado";
  cliente: string;
  iniciais?: string;
  telefone?: string;
  fotoCliente?: string;
  foto_cliente?: string;
  dataHorario?: string;

  endereco: {
    rua: string;
    numero: string;
    complemento?: string;
    bairro: string;
    cidade: string;
    estado: string;
    cep?: string;
    referencia?: string;
  };

  pagamento: {
    metodo: string;
    status: "pago" | "pendente";
    descricao?: string;
  };

  itens: ItemPedido[];
  observacao?: string;
  motivoRecusa?: string | null;
  motivo_recusa?: string | null;
  subtotal: number;
  desconto?: number;
  taxaEntrega?: number;
  total: number;
  tempoPreparo?: number;

  /* =====================================================
     DADOS FINANCEIROS RECEBIDOS DO GESTAOPEDIDOS
  ===================================================== */

  taxaPlataformaPercentual?: number;
  taxaPlataformaValor?: number;

  taxaOperacaoPercentual?: number;
  taxaOperacaoValor?: number;

  taxaEntregadorPercentual?: number;
  taxaEntregadorValor?: number;

  taxaPagamentoPercentual?: number;
  taxaPagamentoValor?: number;

  valorLiquidoComercio?: number;

  fotosProva?: (string | FotoProvaPedido)[];
};

type ResumoPedidos = {
  novos: number;
  preparo: number;
  prontos: number;
};

type DetalhePedidosProps = {
  pedido?: PedidoDetalhe | null;
  resumo?: ResumoPedidos;
  onFechar?: () => void;
  onAceitar?: (pedido: PedidoDetalhe) => void;
  onMarcarPronto?: (pedido: PedidoDetalhe) => void;
  onEnviarEntrega?: (pedido: PedidoDetalhe) => void;
  onCancelar?: (pedido: PedidoDetalhe, motivo: string) => void;
  onSelecionarPedidoCancelado?: (pedidoId: number) => void;
  onFotosSelecionadas?: (
    pedido: PedidoDetalhe,
    arquivos: File[]
  ) => void;
  onNotificacaoChatPedido?: (temNovaMensagem: boolean) => void;
};

type DadosChatPedido = {
  chatId: number;
  nomeCliente: string;
  fotoCliente: string | null;
};

/* =====================================================
   CONFIGURAÇÃO DA API
===================================================== */

const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:3000";

/* =====================================================
   TOKEN DE AUTENTICAÇÃO
===================================================== */

function obterToken(): string | null {
  return localStorage.getItem("token");
}

/* =====================================================
   IDENTIFICAR USUÁRIO PELO TOKEN
===================================================== */

function obterUsuarioLogadoId(token: string): number | null {
  try {
    const partes = token.split(".");

    if (partes.length !== 3) return null;

    const payloadBase64 = partes[1]
      .replace(/-/g, "+")
      .replace(/_/g, "/");

    const payloadTexto = atob(
      payloadBase64.padEnd(
        Math.ceil(payloadBase64.length / 4) * 4,
        "="
      )
    );

    const payload = JSON.parse(payloadTexto);

    const id = Number(
      payload.id ?? payload.usuario_id
    );

    return Number.isSafeInteger(id) && id > 0
      ? id
      : null;
  } catch (erro) {
    console.error(
      "Erro ao identificar usuário pelo token:",
      erro
    );

    return null;
  }
}

/* =====================================================
   FORMATAÇÃO E UTILITÁRIOS
===================================================== */

const formatarMoeda = (valor: number) =>
  Number(valor || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });

function resolverUrlImagem(caminho: string): string {
  const imagem = String(caminho ?? "").trim();

  if (!imagem) return "";

  if (
    imagem.startsWith("http://") ||
    imagem.startsWith("https://") ||
    imagem.startsWith("blob:") ||
    imagem.startsWith("data:")
  ) {
    return imagem;
  }

  return `${API_BASE_URL}${imagem.startsWith("/") ? "" : "/"}${imagem}`;
}

async function lerRespostaAPI(
  resposta: Response
): Promise<any> {
  const texto = await resposta.text();

  let dados: any = {};

  try {
    dados = texto ? JSON.parse(texto) : {};
  } catch {
    throw new Error(
      "A API retornou uma resposta inválida. Verifique a rota do servidor."
    );
  }

  if (!resposta.ok) {
    throw new Error(
      dados.message ||
        dados.mensagem ||
        "Não foi possível concluir a operação."
    );
  }

  return dados;
}

/* =====================================================
   CRIAR OU RECUPERAR CHAT DO PEDIDO
===================================================== */

async function buscarOuCriarChatPedido(
  pedidoId: number,
  token: string,
  nomeFallback: string,
  fotoFallback: string | null
): Promise<DadosChatPedido> {
  const resposta = await fetch(
    `${API_BASE_URL}/api/chat/pedido/${pedidoId}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    }
  );

  const dados = await lerRespostaAPI(resposta);

  const chatId = Number(dados.chat_id);

  if (!Number.isSafeInteger(chatId) || chatId <= 0) {
    throw new Error(
      "O servidor não retornou um identificador válido para a conversa."
    );
  }

  const nomeRetornado = String(
    dados.nome_cliente ?? ""
  ).trim();

  const fotoRetornada =
    dados.foto_cliente ??
    dados.cliente?.foto ??
    fotoFallback ??
    null;

  return {
    chatId,
    nomeCliente: nomeRetornado || nomeFallback || "Cliente",
    fotoCliente: fotoRetornada,
  };
}

/* =====================================================
   COMPONENTE
===================================================== */

export default function DetalhePedidos({
  pedido = null,
  resumo = {
    novos: 0,
    preparo: 0,
    prontos: 0,
  },
  onFechar,
  onAceitar,
  onMarcarPronto,
  onEnviarEntrega,
  onCancelar,
  onSelecionarPedidoCancelado,
  onFotosSelecionadas,
  onNotificacaoChatPedido,
}: DetalhePedidosProps) {
  const [descricoesExpandidas, setDescricoesExpandidas] =
    useState<number[]>([]);

  /* =====================================================
     ESTADO DA FOTO DO CLIENTE
  ===================================================== */

  const [erroFotoCliente, setErroFotoCliente] =
    useState(false);

  const fotoBrutaCliente =
    pedido?.fotoCliente ?? pedido?.foto_cliente ?? null;

  /* =====================================================
     ESTADOS DO CHAT
  ===================================================== */

  const [chatId, setChatId] = useState<number | null>(null);

  const [nomeCliente, setNomeCliente] = useState("Cliente");

  const [fotoClienteChat, setFotoClienteChat] =
    useState<string | null>(null);

  const [chatAberto, setChatAberto] = useState(false);

  const [carregandoChat, setCarregandoChat] =
    useState(false);

  const [erroChat, setErroChat] =
    useState<string | null>(null);

  /* =====================================================
     NOTIFICAÇÃO DE CHAT DO PEDIDO (SOM CURTO "PLIN-PLIN" 5s)
  ===================================================== */

  const {
    temNovaNotificacao: temNovaMensagemChat,
    marcarComoVisualizado: marcarChatComoVisualizado,
  } = useNotificacoesChat({
    papel: "COMERCIO",
    tipo: "PEDIDO",
    pedidoId: pedido?.id ?? null,
    chatId,
    telaAtiva: chatAberto,
    tocarSom: true,
  });

  useEffect(() => {
    onNotificacaoChatPedido?.(temNovaMensagemChat);
  }, [temNovaMensagemChat, onNotificacaoChatPedido]);

  /* =====================================================
     ESTADOS LIGADOS AO MÓDULO CANCELAMENTO_PEDIDO
  ===================================================== */

  const [modalCancelarAberto, setModalCancelarAberto] =
    useState(false);

  const [canceladoLocalmente, setCanceladoLocalmente] =
    useState(false);

  const [motivoCanceladoLocal, setMotivoCanceladoLocal] =
    useState<string | null>(null);

  /* =====================================================
     STATUS EFETIVO E MOTIVO DO PEDIDO
  ===================================================== */

  const statusAtual = canceladoLocalmente
    ? "cancelado"
    : pedido?.status;

  const motivoBrutoPedido =
    motivoCanceladoLocal ??
    pedido?.motivoRecusa ??
    pedido?.motivo_recusa ??
    null;

  const podeCancelarPedido =
    statusAtual === "novo" ||
    statusAtual === "preparo" ||
    statusAtual === "pronto";

  /* =====================================================
     DADOS DO USUÁRIO AUTENTICADO
  ===================================================== */

  const tokenChat = obterToken();

  const usuarioLogadoId = tokenChat
    ? obterUsuarioLogadoId(tokenChat)
    : null;

  /* =====================================================
     ATUALIZAR ESTADOS AO TROCAR DE PEDIDO
  ===================================================== */

  useEffect(() => {
    setErroFotoCliente(false);
    setModalCancelarAberto(false);
    setCanceladoLocalmente(false);
    setMotivoCanceladoLocal(null);
    setDescricoesExpandidas([]);
  }, [pedido?.id, fotoBrutaCliente]);

  /* =====================================================
     CARREGAR CHAT DO PEDIDO
  ===================================================== */

  useEffect(() => {
    let ativo = true;

    setChatId(null);
    setNomeCliente(pedido?.cliente || "Cliente");
    setFotoClienteChat(fotoBrutaCliente);
    setChatAberto(false);
    setErroChat(null);

    if (!pedido?.id) {
      setCarregandoChat(false);

      return () => {
        ativo = false;
      };
    }

    async function carregarChat() {
      const token = obterToken();

      if (!token) {
        if (ativo) {
          setErroChat(
            "Sessão não encontrada. Faça login novamente."
          );
          setCarregandoChat(false);
        }

        return;
      }

      const usuarioId = obterUsuarioLogadoId(token);

      if (!usuarioId) {
        if (ativo) {
          setErroChat(
            "Não foi possível identificar o usuário autenticado."
          );
          setCarregandoChat(false);
        }

        return;
      }

      try {
        setCarregandoChat(true);

        const dadosChat = await buscarOuCriarChatPedido(
          pedido!.id,
          token,
          pedido!.cliente || "Cliente",
          fotoBrutaCliente
        );

        if (ativo) {
          setChatId(dadosChat.chatId);
          setNomeCliente(dadosChat.nomeCliente);
          setFotoClienteChat(
            dadosChat.fotoCliente ?? fotoBrutaCliente
          );
          setErroChat(null);
        }
      } catch (erro) {
        console.error(
          "Erro ao carregar conversa do pedido:",
          erro
        );

        if (ativo) {
          setErroChat(
            erro instanceof Error
              ? erro.message
              : "Não foi possível abrir o chat."
          );
        }
      } finally {
        if (ativo) {
          setCarregandoChat(false);
        }
      }
    }

    carregarChat();

    return () => {
      ativo = false;
    };
  }, [pedido?.id, fotoBrutaCliente]);

  /* =====================================================
     CALLBACK QUANDO PEDIDO É CANCELADO (COMÉRCIO OU CLIENTE)
  ===================================================== */

  const aoConfirmarOuReceberCancelamento = (
    pedidoId: number,
    motivoFormatado: string,
    motivoLimpo: string
  ) => {
    if (pedido && pedido.id === pedidoId) {
      setCanceladoLocalmente(true);
      setMotivoCanceladoLocal(motivoFormatado);

      onCancelar?.(
        {
          ...pedido,
          status: "cancelado",
          motivoRecusa: motivoFormatado,
          motivo_recusa: motivoFormatado,
        },
        motivoLimpo
      );
    }
  };

  /* =====================================================
     ABRIR CHAT
  ===================================================== */

  const abrirChat = () => {
    if (!pedido) return;

    marcarChatComoVisualizado();

    if (!tokenChat) {
      setErroChat("Sua sessão expirou. Faça login novamente.");
      setChatAberto(true);
      return;
    }

    if (usuarioLogadoId === null) {
      setErroChat(
        "Não foi possível identificar o usuário autenticado."
      );
      setChatAberto(true);
      return;
    }

    setChatAberto(true);
  };

  /* =====================================================
     FECHAR CHAT
  ===================================================== */

  const fecharChat = () => {
    setChatAberto(false);
  };

  /* =====================================================
     FECHAR CHAT COM ESC
  ===================================================== */

  useEffect(() => {
    if (!chatAberto) return;

    const tratarTecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") {
        fecharChat();
      }
    };

    window.addEventListener("keydown", tratarTecla);

    return () => {
      window.removeEventListener("keydown", tratarTecla);
    };
  }, [chatAberto]);

  /* =====================================================
     DESCRIÇÃO DOS ITENS
  ===================================================== */

  const alternarDescricao = (id: number) => {
    setDescricoesExpandidas((anteriores) =>
      anteriores.includes(id)
        ? anteriores.filter((itemId) => itemId !== id)
        : [...anteriores, id]
    );
  };

  /* =====================================================
     ENDEREÇO
  ===================================================== */

  const enderecoCompleto = pedido
    ? [
        pedido.endereco.rua,
        pedido.endereco.numero,
        pedido.endereco.complemento,
        pedido.endereco.bairro,
        `${pedido.endereco.cidade} - ${pedido.endereco.estado}`,
        pedido.endereco.cep
          ? `CEP: ${pedido.endereco.cep}`
          : "",
      ]
        .filter(Boolean)
        .join(", ")
    : "";

  /* =====================================================
     RENDERIZAÇÃO
  ===================================================== */

  return (
    <div className={styles.colunaDireitaFixa}>
      <section className={styles.detalhes}>
        {/* CABEÇALHO */}

        <header
          className={`${styles.detalhesTopo} ${
            statusAtual === "cancelado"
              ? styles.detalhesTopoCancelado
              : ""
          }`}
        >
          <div className={styles.detalhesTopoTitulo}>
            <span className={styles.eyebrow}>
              DETALHES DO PEDIDO
            </span>

            <div className={styles.detalhesTituloLinha}>
              <h3>
                {pedido
                  ? `Pedido ${pedido.codigo}`
                  : "Detalhes do pedido"}
              </h3>

              {pedido && statusAtual === "cancelado" && (
                <EtiquetaPedidoCancelado />
              )}
            </div>
          </div>

          <div className={styles.detalhesTopoAcoes}>
            {pedido && podeCancelarPedido && (
              <button
                type="button"
                className={styles.cancelarPedidoButton}
                onClick={() => setModalCancelarAberto(true)}
                title="Cancelar pedido"
                aria-label="Cancelar pedido"
              >
                <span aria-hidden="true">✕</span>
                <span>Cancelar pedido</span>
              </button>
            )}

            {pedido && (
              <button
                type="button"
                className={styles.chatButton}
                onClick={abrirChat}
                title={
                  temNovaMensagemChat
                    ? "Nova mensagem do cliente"
                    : "Abrir conversa"
                }
                aria-label={
                  temNovaMensagemChat
                    ? "Abrir conversa (nova mensagem)"
                    : "Abrir conversa"
                }
                style={{ position: "relative" }}
              >
                <span aria-hidden="true">💬</span>
                <span>Chat</span>

                {temNovaMensagemChat && (
                  <span
                    aria-label="Nova mensagem não lida"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      minWidth: "18px",
                      height: "18px",
                      padding: "0 5px",
                      borderRadius: "999px",
                      backgroundColor: "#BD1221",
                      color: "#FFFFFF",
                      fontSize: "11px",
                      fontWeight: 700,
                      marginLeft: "4px",
                      lineHeight: 1,
                    }}
                  >
                    1
                  </span>
                )}
              </button>
            )}

            {onFechar && (
              <button
                type="button"
                onClick={onFechar}
                aria-label="Fechar detalhes do pedido"
                title="Fechar"
              >
                ×
              </button>
            )}
          </div>
        </header>

        {!pedido ? (
          <div className={styles.detalheVazio}>
            <p>
              Selecione um pedido para visualizar os detalhes,
              os dados do cliente e os itens comprados.
            </p>
          </div>
        ) : (
          <>
            <div className={styles.detalhesCorpoScroll}>
              {/* BANNER COM AUTOR E MOTIVO DO CANCELAMENTO */}

              {statusAtual === "cancelado" && (
                <BannerMotivoCancelamento
                  motivoBruto={motivoBrutoPedido}
                />
              )}

              {/* CLIENTE E ENDEREÇO */}

              <div className={styles.detalheClienteEEndereco}>
                <div className={styles.detalheCliente}>
                  <div className={styles.avatarGrande}>
                    {fotoBrutaCliente && !erroFotoCliente ? (
                      <img
                        src={resolverUrlImagem(fotoBrutaCliente)}
                        alt={`Foto de ${pedido.cliente}`}
                        className={styles.fotoAvatar}
                        onError={() => {
                          setErroFotoCliente(true);
                        }}
                      />
                    ) : (
                      <span
                        className={styles.avatarIniciais}
                        aria-label={`Sem foto de perfil para ${pedido.cliente}`}
                        title={pedido.cliente}
                      >
                        {pedido.iniciais ||
                          pedido.cliente
                            .trim()
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((nome) => nome[0])
                            .join("")
                            .toUpperCase() ||
                          "?"}
                      </span>
                    )}
                  </div>

                  <div className={styles.dadosCliente}>
                    <strong>{pedido.cliente}</strong>

                    {pedido.telefone && (
                      <span>{pedido.telefone}</span>
                    )}

                    {pedido.dataHorario && (
                      <span className={styles.dataHorarioText}>
                        {pedido.dataHorario}
                      </span>
                    )}
                  </div>
                </div>

                <section className={styles.secaoDetalheBloco}>
                  <div className={styles.secaoCabecalhoIcone}>
                    <span>⌖</span>
                    <strong>Endereço de entrega</strong>
                  </div>

                  <div className={styles.enderecoBox}>
                    <p>{enderecoCompleto}</p>

                    {pedido.endereco.referencia && (
                      <span className={styles.pontoRefText}>
                        Referência: {pedido.endereco.referencia}
                      </span>
                    )}
                  </div>
                </section>
              </div>

              <div className={styles.separador} />

              {/* ITENS */}

              <div className={styles.detalheSecaoTitulo}>
                <strong>Itens do pedido</strong>

                <span>
                  {pedido.itens.reduce(
                    (total, item) =>
                      total + item.quantidade,
                    0
                  )}{" "}
                  unidade(s)
                </span>
              </div>

              <div className={styles.listaDetalhes}>
                {pedido.itens.map((item) => {
                  const descricaoExpandida =
                    descricoesExpandidas.includes(item.id);

                  const descricao = item.descricao || "";

                  const descricaoLonga =
                    descricao.length > 100;

                  return (
                    <article
                      className={styles.itemDetalhe}
                      key={item.id}
                    >
                      {item.foto && (
                        <img
                          className={styles.imagemItemDetalhe}
                          src={resolverUrlImagem(item.foto)}
                          alt={item.nome}
                          loading="lazy"
                        />
                      )}

                      <div className={styles.infoItemDetalhe}>
                        <div className={styles.itemCabecalho}>
                          <span className={styles.quantidade}>
                            {item.quantidade}x
                          </span>

                          <strong>{item.nome}</strong>

                          <span className={styles.itemPreco}>
                            {formatarMoeda(
                              item.preco * item.quantidade
                            )}
                          </span>
                        </div>

                        {item.observacao && (
                          <span className={styles.itemObservacao}>
                            Observação: {item.observacao}
                          </span>
                        )}

                        {descricao && (
                          <p className={styles.itemDescricao}>
                            {descricaoLonga &&
                            !descricaoExpandida
                              ? `${descricao.slice(0, 100)}...`
                              : descricao}

                            {descricaoLonga && (
                              <button
                                type="button"
                                className={styles.botaoVerMais}
                                onClick={() =>
                                  alternarDescricao(item.id)
                                }
                              >
                                {descricaoExpandida
                                  ? "Ver menos"
                                  : "Ver mais"}
                              </button>
                            )}
                          </p>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* OBSERVAÇÃO */}

              {pedido.observacao && (
                <div className={styles.observacao}>
                  <span>⚠</span>

                  <div>
                    <strong>Observação do pedido</strong>
                    <p>{pedido.observacao}</p>
                  </div>
                </div>
              )}

              {/* =====================================================
                  VALORES DO PEDIDO E VALOR RECEBIDO (MÓDULO SEPARADO)
              ===================================================== */}

              <ValorRecebido pedido={pedido} />

              {/* =====================================================
                  PROVA FOTOGRÁFICA (MÓDULO SEPARADO)
              ===================================================== */}

              <ProvaFotografica
                pedidoId={pedido.id}
                pedidoCodigo={pedido.codigo}
                fotosIniciais={pedido.fotosProva}
                onFotosSelecionadas={(arquivos) =>
                  onFotosSelecionadas?.(pedido, arquivos)
                }
              />

              {/* PAGAMENTO */}

              <section className={styles.secaoDetalheBloco}>
                <div className={styles.secaoCabecalhoIcone}>
                  <span>▤</span>
                  <strong>Pagamento</strong>
                </div>

                <div className={styles.pagamentoBox}>
                  <div className={styles.pagamentoLinha}>
                    <span>{pedido.pagamento.metodo}</span>

                    <span
                      className={
                        pedido.pagamento.status === "pago"
                          ? styles.pagoTag
                          : styles.pendenteTag
                      }
                    >
                      {pedido.pagamento.status === "pago"
                        ? "PAGO"
                        : "PENDENTE"}
                    </span>
                  </div>

                  {pedido.pagamento.descricao && (
                    <span className={styles.detalhePagamentoTexto}>
                      {pedido.pagamento.descricao}
                    </span>
                  )}
                </div>
              </section>

              <div className={styles.separador} />

              {/* TEMPO DE PREPARO */}

              {statusAtual === "preparo" &&
                pedido.tempoPreparo !== undefined && (
                  <div className={styles.tempoPreparo}>
                    <span>◷</span>

                    <div>
                      <strong>Tempo de preparo</strong>

                      <small>
                        Previsão informada pelo estabelecimento
                      </small>
                    </div>

                    <b>{pedido.tempoPreparo} min</b>
                  </div>
                )}
            </div>

            {/* AÇÕES */}

            <footer className={styles.acoesDetalhes}>
              {statusAtual === "novo" && onAceitar && (
                <button
                  type="button"
                  className={styles.aceitarGrande}
                  onClick={() => onAceitar(pedido)}
                >
                  Aceitar pedido
                </button>
              )}

              {statusAtual === "preparo" && onMarcarPronto && (
                <button
                  type="button"
                  className={styles.aceitarGrande}
                  onClick={() => onMarcarPronto(pedido)}
                >
                  Marcar como pronto
                </button>
              )}

              {statusAtual === "pronto" && onEnviarEntrega && (
                <button
                  type="button"
                  className={styles.aceitarGrande}
                  onClick={() => onEnviarEntrega(pedido)}
                >
                  Enviar para entrega
                </button>
              )}

              {statusAtual === "entrega" && (
                <span>Pedido em rota de entrega</span>
              )}

              {statusAtual === "entregue" && (
                <span>Pedido entregue</span>
              )}

              {statusAtual === "cancelado" && (
                <span className={styles.canceladoTag}>
                  ✕ Pedido cancelado
                </span>
              )}
            </footer>
          </>
        )}
      </section>

      {/* =====================================================
          MÓDULO DE CANCELAMENTO (MODAL DO COMÉRCIO + ALERTA DO CLIENTE)
      ===================================================== */}

      <CancelamentoPedido
        pedido={
          pedido
            ? {
                id: pedido.id,
                codigo: pedido.codigo,
                status: statusAtual ?? pedido.status,
                cliente: pedido.cliente,
                motivoRecusa: motivoBrutoPedido,
              }
            : null
        }
        modalAberto={modalCancelarAberto}
        onFecharModal={() => setModalCancelarAberto(false)}
        onPedidoCancelado={aoConfirmarOuReceberCancelamento}
        onSelecionarPedidoCancelado={onSelecionarPedidoCancelado}
      />

      {/* =====================================================
          MODAL LATERAL DO CHAT
      ===================================================== */}

      {chatAberto && (
        <div
          className={styles.chatOverlay}
          onMouseDown={(evento) => {
            if (evento.target === evento.currentTarget) {
              fecharChat();
            }
          }}
        >
          <section
            className={styles.chatDrawer}
            role="dialog"
            aria-modal="true"
            aria-label="Conversa do pedido"
          >
            <header className={styles.chatDrawerTopo}>
              <div>
                <strong>Conversa com {nomeCliente}</strong>

                <span>
                  {pedido
                    ? `Pedido ${pedido.codigo}`
                    : "Atendimento"}
                </span>
              </div>

              <button
                type="button"
                onClick={fecharChat}
                aria-label="Fechar conversa"
                title="Fechar conversa"
              >
                ×
              </button>
            </header>

            <div className={styles.chatDrawerCorpo}>
              {carregandoChat && (
                <p className={styles.chatPedidoStatus}>
                  Carregando conversa...
                </p>
              )}

              {erroChat && (
                <p
                  className={styles.chatPedidoErro}
                  role="alert"
                >
                  {erroChat}
                </p>
              )}

              {!carregandoChat &&
                !erroChat &&
                chatId !== null &&
                tokenChat &&
                usuarioLogadoId !== null && (
                  <Chat
                    key={`chat-pedido-${chatId}`}
                    chatId={chatId}
                    usuarioLogadoId={usuarioLogadoId}
                    nomeExibido={nomeCliente}
                    fotoCliente={fotoClienteChat ?? fotoBrutaCliente}
                    token={tokenChat}
                    apiUrl={API_BASE_URL}
                    modoIntegrado={true}
                  />
                )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}