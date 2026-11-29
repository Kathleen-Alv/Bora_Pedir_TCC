import { useCallback, useEffect, useRef, useState } from "react";

/* =====================================================
   TIPOS
===================================================== */

export type PapelChat = "COMERCIO" | "CLIENTE" | "ENTREGADOR" | "ADMIN";

export type FiltroTipoChat = "TODOS" | "DUVIDA" | "PEDIDO";

export type ChatResumoAPI = {
  id: number;
  chat_id?: number;
  cliente_id?: number;
  comercio_id?: number;
  pedido_id?: number | null;
  tipo: "PEDIDO" | "DUVIDA";
  status: "ABERTO" | "ENCERRADO";
  nome_cliente?: string;
  nome_comercio?: string;
  ultima_mensagem?: string | null;
  ultima_mensagem_em?: string | null;
  criado_em?: string | null;
  atualizado_em?: string | null;
  ultima_mensagem_remetente_id?: number | null;
  ultima_mensagem_remetente_tipo?: PapelChat | null;
  remetente_ultima_mensagem?: string | null;
  mensagens_nao_lidas?: number;
  nao_lidas?: number;
};

export type OpcoesNotificacaoChat = {
  papel: PapelChat;
  tipo?: FiltroTipoChat;
  pedidoId?: number | null;
  chatId?: number | null;
  telaAtiva?: boolean;
  ignorarArquivados?: boolean;
  tocarSom?: boolean;
  notificacaoNavegador?: boolean;
  intervaloMs?: number;
  aoReceberNovaMensagem?: (chat: ChatResumoAPI) => void;
};

export type ResultadoNotificacoesChat = {
  totalNotificacoes: number;
  totalChatsAtivos: number;
  totalDuvidas: number;
  totalPedidos: number;
  temNovaNotificacao: boolean;
  idsPedidosComNovaMensagem: number[];
  ultimoChatAtualizado: ChatResumoAPI | null;
  chatsFiltrados: ChatResumoAPI[];
  marcarComoVisualizado: (pedidoIdEspecifico?: number) => void;
  atualizarAgora: () => Promise<void>;
};

/* =====================================================
   CONFIGURAÇÕES
===================================================== */

const API_URL =
  (import.meta as any).env?.VITE_API_URL || "http://localhost:3000";

/* =====================================================
   CONTROLE DO SOM "PLIN-PLIN" DE CHAT (5 SEGUNDOS)
===================================================== */

let intervaloChatSomId: number | null = null;
let timeoutChatSom5SegId: number | null = null;

function executarUmPlinPlin() {
  try {
    const AudioCtx =
      window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const agora = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(987.77, agora);
    gain1.gain.setValueAtTime(0.09, agora);
    gain1.gain.exponentialRampToValueAtTime(0.001, agora + 0.18);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(agora);
    osc1.stop(agora + 0.18);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(1318.51, agora + 0.2);
    gain2.gain.setValueAtTime(0.09, agora + 0.2);
    gain2.gain.exponentialRampToValueAtTime(0.001, agora + 0.45);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(agora + 0.2);
    osc2.stop(agora + 0.45);
  } catch {
    // Bloqueado antes de interação do usuário
  }
}

export function pararSomChat() {
  if (intervaloChatSomId !== null) {
    window.clearInterval(intervaloChatSomId);
    intervaloChatSomId = null;
  }
  if (timeoutChatSom5SegId !== null) {
    window.clearTimeout(timeoutChatSom5SegId);
    timeoutChatSom5SegId = null;
  }
}

export function tocarSomChat5Segundos() {
  pararSomChat();
  executarUmPlinPlin();

  intervaloChatSomId = window.setInterval(() => {
    executarUmPlinPlin();
  }, 2500);

  timeoutChatSom5SegId = window.setTimeout(() => {
    pararSomChat();
  }, 5000);
}

/* =====================================================
   UTILITÁRIOS DE TOKEN E STORAGE
===================================================== */

function obterUsuarioIdDoToken(token: string): number {
  try {
    const partes = token.split(".");
    if (partes.length !== 3) return 0;

    const payload = JSON.parse(
      atob(
        partes[1]
          .replace(/-/g, "+")
          .replace(/_/g, "/")
          .padEnd(partes[1].length + ((4 - (partes[1].length % 4)) % 4), "=")
      )
    );

    const id = Number(payload.id ?? payload.usuario_id ?? 0);
    return Number.isInteger(id) && id > 0 ? id : 0;
  } catch {
    return 0;
  }
}

function obterIdsArquivados(usuarioId: number): number[] {
  if (!usuarioId) return [];

  try {
    const bruto = localStorage.getItem(
      `bora_pedir_chats_arquivados_${usuarioId}`
    );
    if (!bruto) return [];

    const lista = JSON.parse(bruto);
    return Array.isArray(lista)
      ? lista.map(Number).filter((n) => Number.isInteger(n) && n > 0)
      : [];
  } catch {
    return [];
  }
}

function obterMapaVistos(usuarioId: number): Record<string, string> {
  if (!usuarioId) return {};
  try {
    const bruto = localStorage.getItem(
      `bora_pedir_chats_vistos_${usuarioId}`
    );
    return bruto ? JSON.parse(bruto) : {};
  } catch {
    return {};
  }
}

function salvarMapaVistos(
  usuarioId: number,
  mapa: Record<string, string>
) {
  if (!usuarioId) return;
  try {
    localStorage.setItem(
      `bora_pedir_chats_vistos_${usuarioId}`,
      JSON.stringify(mapa)
    );
  } catch {
    // Ignora erro de quota
  }
}

function arraysIguais(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function gerarAssinaturaChat(item: ChatResumoAPI): string {
  const dataRef =
    item.ultima_mensagem_em ??
    item.atualizado_em ??
    item.criado_em ??
    "";
  const textoRef = item.ultima_mensagem ?? "";
  return `${dataRef}|${textoRef}`;
}

function dispararNotificacaoNavegador(titulo: string, corpo: string) {
  if (typeof window === "undefined" || !("Notification" in window)) return;

  if (Notification.permission === "granted") {
    new Notification(titulo, { body: corpo });
  } else if (Notification.permission !== "denied") {
    Notification.requestPermission().then((permissao) => {
      if (permissao === "granted") {
        new Notification(titulo, { body: corpo });
      }
    });
  }
}

/* =====================================================
   HOOK GENÉRICO DE NOTIFICAÇÕES DE CHAT
===================================================== */

export function useNotificacoesChat(
  opcoes: OpcoesNotificacaoChat
): ResultadoNotificacoesChat {
  const {
    papel,
    tipo = "TODOS",
    pedidoId = null,
    chatId = null,
    telaAtiva = false,
    ignorarArquivados = true,
    tocarSom = true,
    notificacaoNavegador = false,
    intervaloMs = 5000,
    aoReceberNovaMensagem,
  } = opcoes;

  const [chatsFiltrados, setChatsFiltrados] = useState<ChatResumoAPI[]>([]);
  const [totalNotificacoes, setTotalNotificacoes] = useState(0);
  const [totalDuvidas, setTotalDuvidas] = useState(0);
  const [totalPedidos, setTotalPedidos] = useState(0);
  const [temNovaNotificacao, setTemNovaNotificacao] = useState(false);
  const [idsPedidosComNovaMensagem, setIdsPedidosComNovaMensagem] = useState<
    number[]
  >([]);
  const [ultimoChatAtualizado, setUltimoChatAtualizado] =
    useState<ChatResumoAPI | null>(null);

  const chatsAtuaisRef = useRef<ChatResumoAPI[]>([]);
  const ultimaAssinaturaTocadaRef = useRef<string>("");
  const aoReceberRef = useRef(aoReceberNovaMensagem);
  aoReceberRef.current = aoReceberNovaMensagem;

  const marcarComoVisualizado = useCallback((pedidoIdEspecifico?: number) => {
    pararSomChat();

    const token = localStorage.getItem("token");
    const usuarioId = token ? obterUsuarioIdDoToken(token) : 0;

    if (usuarioId > 0) {
      const mapaAtual = obterMapaVistos(usuarioId);

      for (const chat of chatsAtuaisRef.current) {
        const idChat = Number(chat.id ?? chat.chat_id ?? 0);
        const pId = Number(chat.pedido_id ?? 0);

        if (
          pedidoIdEspecifico === undefined ||
          pId === Number(pedidoIdEspecifico)
        ) {
          mapaAtual[String(idChat)] = gerarAssinaturaChat(chat);
        }
      }

      salvarMapaVistos(usuarioId, mapaAtual);
    }

    if (pedidoIdEspecifico !== undefined) {
      setIdsPedidosComNovaMensagem((anteriores) => {
        const restantes = anteriores.filter(
          (id) => id !== Number(pedidoIdEspecifico)
        );
        if (restantes.length === 0) {
          setTemNovaNotificacao(false);
        }
        return arraysIguais(anteriores, restantes) ? anteriores : restantes;
      });
    } else {
      setTemNovaNotificacao(false);
      setIdsPedidosComNovaMensagem((anteriores) =>
        anteriores.length === 0 ? anteriores : []
      );
    }
  }, []);

  const verificarChats = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token) {
      setChatsFiltrados((prev) => (prev.length === 0 ? prev : []));
      setTotalNotificacoes(0);
      setTotalDuvidas(0);
      setTotalPedidos(0);
      setIdsPedidosComNovaMensagem((prev) => (prev.length === 0 ? prev : []));
      return;
    }

    const usuarioId = obterUsuarioIdDoToken(token);
    const arquivados = ignorarArquivados
      ? obterIdsArquivados(usuarioId)
      : [];
    const mapaVistos = obterMapaVistos(usuarioId);

    // A rota real existente no servidor é /api/chat
    const endpoint = `${API_URL}/api/chat`;

    try {
      const resposta = await fetch(endpoint, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      });

      if (!resposta.ok) return;

      const dados = await resposta.json();
      const listaBruta: ChatResumoAPI[] = Array.isArray(dados?.chats)
        ? dados.chats
        : Array.isArray(dados?.conversas)
        ? dados.conversas
        : Array.isArray(dados)
        ? dados
        : [];

      const chatsAbertos = listaBruta.filter((item) => {
        const idAtual = Number(item.id ?? item.chat_id ?? 0);
        if (!idAtual) return false;
        if (arquivados.includes(idAtual)) return false;

        const status = String(item.status ?? "ABERTO").toUpperCase();
        return status === "ABERTO";
      });

      setTotalDuvidas(
        chatsAbertos.filter(
          (c) => String(c.tipo ?? "").toUpperCase() === "DUVIDA"
        ).length
      );
      setTotalPedidos(
        chatsAbertos.filter(
          (c) => String(c.tipo ?? "").toUpperCase() === "PEDIDO"
        ).length
      );

      const filtrados = chatsAbertos.filter((item) => {
        const idAtual = Number(item.id ?? item.chat_id ?? 0);

        if (chatId !== null && idAtual !== Number(chatId)) {
          return false;
        }

        if (
          pedidoId !== null &&
          Number(item.pedido_id ?? 0) !== Number(pedidoId)
        ) {
          return false;
        }

        if (
          tipo !== "TODOS" &&
          String(item.tipo ?? "").toUpperCase() !== tipo
        ) {
          return false;
        }

        return true;
      });

      chatsAtuaisRef.current = filtrados;
      setChatsFiltrados(filtrados);

      const pedidosPendentes: number[] = [];
      let qtdNaoVistos = 0;
      let chatComNovidade: ChatResumoAPI | null = null;
      let assinaturaGeralNovidades = "";

      for (const item of filtrados) {
        const idAtual = Number(item.id ?? item.chat_id ?? 0);
        const assinatura = gerarAssinaturaChat(item);

        const remetenteTipo = String(
          item.ultima_mensagem_remetente_tipo ??
            item.remetente_ultima_mensagem ??
            ""
        ).toUpperCase();

        const enviadaPorMim =
          (remetenteTipo && remetenteTipo === papel) ||
          (Number(item.ultima_mensagem_remetente_id ?? 0) > 0 &&
            Number(item.ultima_mensagem_remetente_id) === usuarioId &&
            !remetenteTipo);

        const jaVisto = mapaVistos[String(idAtual)] === assinatura;

        if (telaAtiva) {
          mapaVistos[String(idAtual)] = assinatura;
          continue;
        }

        if (!enviadaPorMim && !jaVisto) {
          qtdNaoVistos += 1;
          chatComNovidade = item;
          assinaturaGeralNovidades += `${idAtual}:${assinatura};`;

          const pId = Number(item.pedido_id ?? 0);
          if (pId > 0) {
            pedidosPendentes.push(pId);
          }
        }
      }

      if (telaAtiva && usuarioId > 0) {
        salvarMapaVistos(usuarioId, mapaVistos);
      }

      const idsUnicos = Array.from(new Set(pedidosPendentes));
      setIdsPedidosComNovaMensagem((anteriores) =>
        arraysIguais(anteriores, idsUnicos) ? anteriores : idsUnicos
      );

      setTotalNotificacoes(
        tipo === "PEDIDO" ? idsUnicos.length : qtdNaoVistos
      );

      if (chatComNovidade && !telaAtiva) {
        setUltimoChatAtualizado(chatComNovidade);
        setTemNovaNotificacao(true);

        if (
          assinaturaGeralNovidades &&
          assinaturaGeralNovidades !== ultimaAssinaturaTocadaRef.current
        ) {
          ultimaAssinaturaTocadaRef.current = assinaturaGeralNovidades;
          aoReceberRef.current?.(chatComNovidade);

          if (tocarSom) {
            tocarSomChat5Segundos();
          }

          if (notificacaoNavegador) {
            const remetenteNome =
              papel === "CLIENTE"
                ? chatComNovidade.nome_comercio || "Restaurante"
                : chatComNovidade.nome_cliente || "Cliente";

            dispararNotificacaoNavegador(
              `Nova mensagem de ${remetenteNome}`,
              chatComNovidade.ultima_mensagem || "Você recebeu uma mensagem."
            );
          }
        }
      } else {
        setTemNovaNotificacao(false);
      }
    } catch {
      // Silencioso em falhas temporárias de rede
    }
  }, [
    papel,
    tipo,
    pedidoId,
    chatId,
    telaAtiva,
    ignorarArquivados,
    tocarSom,
    notificacaoNavegador,
  ]);

  useEffect(() => {
    if (telaAtiva) {
      marcarComoVisualizado();
    }
  }, [telaAtiva, marcarComoVisualizado]);

  useEffect(() => {
    verificarChats();

    const intervalo = window.setInterval(() => {
      verificarChats();
    }, intervaloMs);

    return () => {
      window.clearInterval(intervalo);
    };
  }, [verificarChats, intervaloMs]);

  return {
    totalNotificacoes,
    totalChatsAtivos: chatsFiltrados.length,
    totalDuvidas,
    totalPedidos,
    temNovaNotificacao,
    idsPedidosComNovaMensagem,
    ultimoChatAtualizado,
    chatsFiltrados,
    marcarComoVisualizado,
    atualizarAgora: verificarChats,
  };
}