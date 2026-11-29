import {
    useCallback,
    useEffect,
    useRef,
    useState,
    type MouseEvent,
} from "react";

import styles from "./duvidas.module.css";

import { Chat } from "../componentes/chat/chat";
import { pararSomChat } from "../componentes/notificacoes/useNotificacoes";

/* =====================================================
   TIPOS
===================================================== */

type Conversa = {
    id: number;
    chat_id?: number;
    cliente_id: number;
    comercio_id: number;
    pedido_id?: number | null;
    tipo: "PEDIDO" | "DUVIDA";
    status: "ABERTO" | "ENCERRADO";
    nome_cliente: string;
    foto_cliente?: string | null;
    ultima_mensagem?: string | null;
    ultima_mensagem_em?: string | null;
    criado_em?: string | null;
    atualizado_em?: string | null;
};

type AbaSidebar = "ATIVAS" | "ARQUIVADAS";

type DuvidasProps = {
    onConversasAtualizadas?: () => void;
};

/* =====================================================
   CONFIGURAÇÕES
===================================================== */

const API_URL =
    (import.meta as any).env?.VITE_API_URL ||
    "http://localhost:3000";

/* =====================================================
   MONTAR URL DA FOTO DO CLIENTE
===================================================== */

function montarUrlFotoCliente(
    foto?: string | null
): string | null {
    if (!foto || !String(foto).trim()) {
        return null;
    }

    const caminho = String(foto).trim();

    if (
        /^https?:\/\//i.test(caminho) ||
        caminho.startsWith("data:") ||
        caminho.startsWith("blob:")
    ) {
        return caminho;
    }

    const baseLimpa = API_URL.replace(/\/+$/, "");
    const caminhoLimpo = caminho.replace(/^\/+/, "");

    return `${baseLimpa}/${caminhoLimpo}`;
}

/* =====================================================
   NORMALIZAR NOME PARA CRUZAMENTO
===================================================== */

function normalizarNome(nome?: string | null): string {
    return String(nome ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim()
        .toLowerCase();
}

/* =====================================================
   PÁGINA DE DÚVIDAS
===================================================== */

export function Duvidas({ onConversasAtualizadas }: DuvidasProps) {

    const [conversas, setConversas] = useState<Conversa[]>([]);

    const [conversaSelecionada, setConversaSelecionada] =
        useState<Conversa | null>(null);

    const [carregando, setCarregando] = useState(true);

    const [erro, setErro] = useState("");

    const [token, setToken] = useState("");

    const [usuarioLogadoId, setUsuarioLogadoId] = useState(0);

    const [fotosPorClienteId, setFotosPorClienteId] =
        useState<Record<number, string>>({});

    const [fotosPorNome, setFotosPorNome] =
        useState<Record<string, string>>({});

    const [fotosComErro, setFotosComErro] =
        useState<Record<number, boolean>>({});

    /* =================================================
       ESTADOS DE OCULTAR / ARQUIVAR E AUTOMAÇÕES
    ================================================= */

    const [abaAtiva, setAbaAtiva] = useState<AbaSidebar>("ATIVAS");

    const [idsArquivados, setIdsArquivados] = useState<number[]>([]);

    const [menuAutomacoesAberto, setMenuAutomacoesAberto] =
        useState(false);

    const [modoSelecao, setModoSelecao] = useState(false);

    const [idsSelecionados, setIdsSelecionados] = useState<number[]>([]);

    const menuAutomacoesRef = useRef<HTMLDivElement>(null);

    /* =================================================
       CARREGAR E SALVAR CHATS ARQUIVADOS NO LOCALSTORAGE
    ================================================= */

    useEffect(() => {
        if (!usuarioLogadoId) return;

        const chaveStorage = `bora_pedir_chats_arquivados_${usuarioLogadoId}`;

        try {
            const salvo = localStorage.getItem(chaveStorage);
            if (salvo) {
                const lista = JSON.parse(salvo);
                if (Array.isArray(lista)) {
                    setIdsArquivados(
                        lista
                            .map(Number)
                            .filter((n) => Number.isInteger(n) && n > 0)
                    );
                }
            }
        } catch {
            setIdsArquivados([]);
        }
    }, [usuarioLogadoId]);

    const salvarIdsArquivados = useCallback(
        (novosIds: number[]) => {
            const unicos = Array.from(new Set(novosIds));
            setIdsArquivados(unicos);

            if (usuarioLogadoId > 0) {
                const chaveStorage = `bora_pedir_chats_arquivados_${usuarioLogadoId}`;
                localStorage.setItem(chaveStorage, JSON.stringify(unicos));
            }

            onConversasAtualizadas?.();
        },
        [usuarioLogadoId, onConversasAtualizadas]
    );

    const marcarConversaVistaNoStorage = useCallback(
        (conversa: Conversa) => {
            if (!usuarioLogadoId) return;

            try {
                const chaveVistos = `bora_pedir_chats_vistos_${usuarioLogadoId}`;
                const bruto = localStorage.getItem(chaveVistos);
                const mapa: Record<string, string> = bruto
                    ? JSON.parse(bruto)
                    : {};

                const dataRef =
                    conversa.ultima_mensagem_em ??
                    conversa.atualizado_em ??
                    conversa.criado_em ??
                    "";
                const textoRef = conversa.ultima_mensagem ?? "";

                mapa[String(conversa.id)] = `${dataRef}|${textoRef}`;
                localStorage.setItem(chaveVistos, JSON.stringify(mapa));
                pararSomChat();
                onConversasAtualizadas?.();
            } catch {
                // Ignora erro de storage
            }
        },
        [usuarioLogadoId, onConversasAtualizadas]
    );

    /* =================================================
       FECHAR MENU DE AUTOMAÇÕES AO CLICAR FORA
    ================================================= */

    useEffect(() => {
        if (!menuAutomacoesAberto) return;

        function tratarCliqueFora(evento: globalThis.MouseEvent) {
            if (
                menuAutomacoesRef.current &&
                !menuAutomacoesRef.current.contains(evento.target as Node)
            ) {
                setMenuAutomacoesAberto(false);
            }
        }

        document.addEventListener("mousedown", tratarCliqueFora);
        return () => {
            document.removeEventListener("mousedown", tratarCliqueFora);
        };
    }, [menuAutomacoesAberto]);

    /* =================================================
       RECUPERAR AUTENTICAÇÃO
    ================================================= */

    useEffect(() => {

        const tokenSalvo = localStorage.getItem("token");

        if (!tokenSalvo) {

            setErro("Sessão não encontrada. Faça login novamente.");
            setCarregando(false);

            return;
        }

        try {

            const partes = tokenSalvo.split(".");

            if (partes.length !== 3) {
                throw new Error("Token JWT inválido.");
            }

            const payload = JSON.parse(
                atob(
                    partes[1]
                        .replace(/-/g, "+")
                        .replace(/_/g, "/")
                        .padEnd(
                            partes[1].length +
                            (4 - partes[1].length % 4) % 4,
                            "="
                        )
                )
            );

            const id =
                payload.id ??
                payload.usuario_id;

            if (!id || !Number.isInteger(Number(id))) {

                setErro(
                    "Não foi possível identificar o usuário autenticado."
                );

                setCarregando(false);

                return;
            }

            setUsuarioLogadoId(Number(id));
            setToken(tokenSalvo);

        } catch (error) {

            console.error("Erro ao interpretar token:", error);

            setErro("Não foi possível validar a sessão.");

            setCarregando(false);
        }

    }, []);

    /* =================================================
       BUSCAR FOTOS DOS CLIENTES VIA ROTA DE PEDIDOS
    ================================================= */

    const carregarFotosClientesDosPedidos = useCallback(async () => {
        if (!token) return;

        try {
            const resposta = await fetch(
                `${API_URL}/api/pedidos/comercio`,
                {
                    method: "GET",
                    headers: {
                        Authorization: `Bearer ${token}`,
                        Accept: "application/json",
                    },
                }
            );

            if (!resposta.ok) return;

            const dados = await resposta.json();
            const listaPedidos = Array.isArray(dados?.pedidos)
                ? dados.pedidos
                : [];

            const mapaPorId: Record<number, string> = {};
            const mapaPorNome: Record<string, string> = {};

            for (const pedido of listaPedidos) {
                const foto =
                    pedido?.foto_cliente ??
                    pedido?.cliente_foto ??
                    pedido?.cliente?.foto ??
                    null;

                if (!foto || !String(foto).trim()) continue;

                const cId = Number(
                    pedido?.cliente_id ?? pedido?.cliente?.id ?? 0
                );
                if (cId > 0) {
                    mapaPorId[cId] = String(foto).trim();
                }

                const nomeNorm = normalizarNome(
                    pedido?.nome_cliente ?? pedido?.cliente?.nome
                );
                if (nomeNorm) {
                    mapaPorNome[nomeNorm] = String(foto).trim();
                }
            }

            if (Object.keys(mapaPorId).length > 0) {
                setFotosPorClienteId((prev) => ({
                    ...prev,
                    ...mapaPorId,
                }));
            }

            if (Object.keys(mapaPorNome).length > 0) {
                setFotosPorNome((prev) => ({
                    ...prev,
                    ...mapaPorNome,
                }));
            }
        } catch {
            // Falha silenciosa: mantém fallback com inicial
        }
    }, [token]);

    /* =================================================
       BUSCAR CONVERSAS
    ================================================= */

    const carregarConversas = useCallback(async () => {

        if (!token) return;

        try {

            setErro("");

            const resposta = await fetch(
                `${API_URL}/api/chat`,
                {
                    method: "GET",
                    headers: {
                        Authorization: `Bearer ${token}`,
                        Accept: "application/json",
                    },
                }
            );

            const textoResposta = await resposta.text();

            let dados: any = {};

            try {

                dados = textoResposta
                    ? JSON.parse(textoResposta)
                    : {};

            } catch {

                console.error(
                    "Resposta inválida da API de conversas:",
                    textoResposta
                );

                throw new Error(
                    "O servidor não retornou uma resposta JSON válida."
                );
            }

            if (!resposta.ok) {

                throw new Error(
                    dados.message ||
                    dados.mensagem ||
                    `Erro ao carregar conversas (${resposta.status}).`
                );
            }

            const lista =
                dados.chats ??
                dados.conversas ??
                [];

            if (!Array.isArray(lista)) {

                throw new Error(
                    "A API retornou uma lista de conversas inválida."
                );
            }

            const conversasNormalizadas: Conversa[] = lista
                .map((conversa: any) => {

                    const identificador =
                        conversa.id ??
                        conversa.chat_id;

                    const fotoExtraida =
                        conversa.foto_cliente ??
                        conversa.cliente_foto ??
                        conversa.foto ??
                        conversa.cliente?.foto ??
                        null;

                    return {
                        ...conversa,

                        id: Number(identificador),

                        chat_id: Number(identificador),

                        cliente_id: Number(conversa.cliente_id),

                        comercio_id: Number(conversa.comercio_id),

                        foto_cliente: fotoExtraida,
                    };

                })
                .filter((conversa: Conversa) => {

                    return (
                        Number.isInteger(conversa.id) &&
                        conversa.id > 0
                    );

                });

            setConversas(conversasNormalizadas);

            setConversaSelecionada((anterior) => {

                if (!anterior) return null;

                const atualizada =
                    conversasNormalizadas.find(
                        (conversa) => conversa.id === anterior.id
                    ) ?? null;

                if (atualizada) {
                    marcarConversaVistaNoStorage(atualizada);
                }

                return atualizada;

            });

            onConversasAtualizadas?.();

        } catch (error) {

            console.error("Erro ao buscar conversas:", error);

            setErro(
                error instanceof Error
                    ? error.message
                    : "Erro ao carregar conversas."
            );

        } finally {

            setCarregando(false);

        }

    }, [token, marcarConversaVistaNoStorage, onConversasAtualizadas]);

    /* =================================================
       CARREGAMENTO INICIAL
    ================================================= */

    useEffect(() => {

        if (!token) return;

        carregarConversas();
        carregarFotosClientesDosPedidos();

        const intervalo = window.setInterval(() => {

            carregarConversas();

        }, 10000);

        return () => {

            window.clearInterval(intervalo);

        };

    }, [token, carregarConversas, carregarFotosClientesDosPedidos]);

    /* =================================================
       CONVERSAS FILTRADAS POR ABA
    ================================================= */

    const conversasAtivas = conversas.filter(
        (conversa) => !idsArquivados.includes(conversa.id)
    );

    const conversasArquivadas = conversas.filter((conversa) =>
        idsArquivados.includes(conversa.id)
    );

    const conversasExibidas =
        abaAtiva === "ATIVAS" ? conversasAtivas : conversasArquivadas;

    /* =================================================
       AÇÕES DE ARQUIVAR / OCULTAR E AUTOMAÇÕES
    ================================================= */

    function alternarAba(novaAba: AbaSidebar) {
        setAbaAtiva(novaAba);
        setModoSelecao(false);
        setIdsSelecionados([]);
        setMenuAutomacoesAberto(false);
    }

    function arquivarConversaIndividual(
        evento: MouseEvent<HTMLButtonElement>,
        conversaId: number
    ) {
        evento.stopPropagation();

        if (idsArquivados.includes(conversaId)) {
            salvarIdsArquivados(
                idsArquivados.filter((id) => id !== conversaId)
            );
        } else {
            salvarIdsArquivados([...idsArquivados, conversaId]);
            if (conversaSelecionada?.id === conversaId) {
                setConversaSelecionada(null);
            }
        }
    }

    function ocultarTodosChats() {
        const todosIds = conversas.map((c) => c.id);
        salvarIdsArquivados([...idsArquivados, ...todosIds]);

        if (conversaSelecionada) {
            setConversaSelecionada(null);
        }

        setModoSelecao(false);
        setIdsSelecionados([]);
        setMenuAutomacoesAberto(false);
    }

    function ocultarChatsEncerrados() {
        const encerradosIds = conversasAtivas
            .filter((c) => c.status === "ENCERRADO")
            .map((c) => c.id);

        salvarIdsArquivados([...idsArquivados, ...encerradosIds]);

        if (
            conversaSelecionada &&
            encerradosIds.includes(conversaSelecionada.id)
        ) {
            setConversaSelecionada(null);
        }

        setModoSelecao(false);
        setIdsSelecionados([]);
        setMenuAutomacoesAberto(false);
    }

    function restaurarTodosChats() {
        salvarIdsArquivados([]);
        setModoSelecao(false);
        setIdsSelecionados([]);
        setMenuAutomacoesAberto(false);
    }

    function iniciarModoSelecao() {
        setModoSelecao(true);
        setIdsSelecionados([]);
        setMenuAutomacoesAberto(false);
    }

    function cancelarModoSelecao() {
        setModoSelecao(false);
        setIdsSelecionados([]);
    }

    function alternarSelecaoConversa(conversaId: number) {
        setIdsSelecionados((anterior) =>
            anterior.includes(conversaId)
                ? anterior.filter((id) => id !== conversaId)
                : [...anterior, conversaId]
        );
    }

    function selecionarTodosDaAba() {
        if (idsSelecionados.length === conversasExibidas.length) {
            setIdsSelecionados([]);
        } else {
            setIdsSelecionados(conversasExibidas.map((c) => c.id));
        }
    }

    function aplicarAcaoNosSelecionados() {
        if (idsSelecionados.length === 0) return;

        if (abaAtiva === "ATIVAS") {
            salvarIdsArquivados([...idsArquivados, ...idsSelecionados]);
            if (
                conversaSelecionada &&
                idsSelecionados.includes(conversaSelecionada.id)
            ) {
                setConversaSelecionada(null);
            }
        } else {
            salvarIdsArquivados(
                idsArquivados.filter((id) => !idsSelecionados.includes(id))
            );
        }

        setModoSelecao(false);
        setIdsSelecionados([]);
    }

    /* =================================================
       ABRIR CONVERSA
    ================================================= */

    function abrirConversa(conversa: Conversa) {

        if (modoSelecao) {
            alternarSelecaoConversa(conversa.id);
            return;
        }

        if (!conversa.id || conversa.id <= 0) {

            console.error(
                "Não foi possível abrir a conversa. ID inválido:",
                conversa
            );

            setErro("Não foi possível identificar esta conversa.");

            return;
        }

        setErro("");

        setConversaSelecionada(conversa);
        marcarConversaVistaNoStorage(conversa);

    }

    /* =================================================
       OBTER CAMINHO/URL RESOLVIDA DA FOTO DO CLIENTE
    ================================================= */

    function obterCaminhoFotoCliente(conversa: Conversa): string | null {
        if (conversa.foto_cliente) {
            return conversa.foto_cliente;
        }

        if (
            conversa.cliente_id > 0 &&
            fotosPorClienteId[conversa.cliente_id]
        ) {
            return fotosPorClienteId[conversa.cliente_id];
        }

        const nomeNorm = normalizarNome(conversa.nome_cliente);
        if (nomeNorm && fotosPorNome[nomeNorm]) {
            return fotosPorNome[nomeNorm];
        }

        return null;
    }

    function obterFotoCliente(conversa: Conversa): string | null {
        if (fotosComErro[conversa.cliente_id]) {
            return null;
        }

        const caminho = obterCaminhoFotoCliente(conversa);
        return montarUrlFotoCliente(caminho);
    }

    /* =================================================
       FORMATAÇÃO
    ================================================= */

    function formatarHorario(data?: string | null) {

        if (!data) return "";

        const dataFormatada = new Date(
            data.replace(" ", "T")
        );

        if (Number.isNaN(dataFormatada.getTime())) {
            return "";
        }

        return dataFormatada.toLocaleTimeString("pt-BR", {
            hour: "2-digit",
            minute: "2-digit",
        });

    }

    /* =================================================
       RENDERIZAÇÃO
    ================================================= */

    const fotoConversaSelecionada = conversaSelecionada
        ? obterCaminhoFotoCliente(conversaSelecionada)
        : null;

    return (

        <main className={styles.container}>

            {/* =========================================
                CABEÇALHO
            ========================================= */}

            <header className={styles.pageHeader}>

                <div>

                    <h1>
                        Dúvidas e conversas
                    </h1>

                    <p>
                        Converse com seus clientes pelo Bora Pedir.
                    </p>

                </div>

            </header>

            {/* =========================================
                CONTEÚDO
            ========================================= */}

            <section className={styles.content}>

                {/* =====================================
                    LISTA DE CONVERSAS
                ===================================== */}

                <aside className={styles.sidebar}>

                    <div className={styles.sidebarHeader}>

                        <div className={styles.sidebarAbas}>
                            <button
                                type="button"
                                className={`${styles.abaButton} ${
                                    abaAtiva === "ATIVAS"
                                        ? styles.abaButtonAtiva
                                        : ""
                                }`}
                                onClick={() => alternarAba("ATIVAS")}
                            >
                                <span>Conversas</span>
                                <em>{conversasAtivas.length}</em>
                            </button>

                            <button
                                type="button"
                                className={`${styles.abaButton} ${
                                    abaAtiva === "ARQUIVADAS"
                                        ? styles.abaButtonAtiva
                                        : ""
                                }`}
                                onClick={() => alternarAba("ARQUIVADAS")}
                            >
                                <span>Arquivadas</span>
                                <em>{conversasArquivadas.length}</em>
                            </button>
                        </div>

                        {/* BOTÃO E MENU DE AUTOMAÇÕES */}
                        <div
                            className={styles.automacoesWrapper}
                            ref={menuAutomacoesRef}
                        >
                            <button
                                type="button"
                                className={`${styles.automacoesButton} ${
                                    menuAutomacoesAberto
                                        ? styles.automacoesButtonAtivo
                                        : ""
                                }`}
                                onClick={() =>
                                    setMenuAutomacoesAberto((prev) => !prev)
                                }
                                title="Automações de organização"
                                aria-label="Automações de chat"
                            >
                                ⚙
                            </button>

                            {menuAutomacoesAberto && (
                                <div className={styles.automacoesMenu}>
                                    <span className={styles.automacoesTitulo}>
                                        Automações
                                    </span>

                                    {abaAtiva === "ATIVAS" ? (
                                        <>
                                            <button
                                                type="button"
                                                onClick={ocultarTodosChats}
                                                disabled={
                                                    conversasAtivas.length === 0
                                                }
                                            >
                                                Ocultar todos os chats
                                            </button>

                                            <button
                                                type="button"
                                                onClick={ocultarChatsEncerrados}
                                                disabled={
                                                    !conversasAtivas.some(
                                                        (c) =>
                                                            c.status ===
                                                            "ENCERRADO"
                                                    )
                                                }
                                            >
                                                Ocultar chats encerrados
                                            </button>

                                            <button
                                                type="button"
                                                onClick={iniciarModoSelecao}
                                                disabled={
                                                    conversasAtivas.length === 0
                                                }
                                            >
                                                Selecionar chats...
                                            </button>
                                        </>
                                    ) : (
                                        <>
                                            <button
                                                type="button"
                                                onClick={restaurarTodosChats}
                                                disabled={
                                                    conversasArquivadas.length ===
                                                    0
                                                }
                                            >
                                                Restaurar todos os chats
                                            </button>

                                            <button
                                                type="button"
                                                onClick={iniciarModoSelecao}
                                                disabled={
                                                    conversasArquivadas.length ===
                                                    0
                                                }
                                            >
                                                Selecionar chats...
                                            </button>
                                        </>
                                    )}
                                </div>
                            )}
                        </div>

                    </div>

                    {/* BARRA DE SELEÇÃO MÚLTIPLA */}
                    {modoSelecao && (
                        <div className={styles.selecaoBarra}>
                            <button
                                type="button"
                                className={styles.selecaoLink}
                                onClick={selecionarTodosDaAba}
                            >
                                {idsSelecionados.length ===
                                    conversasExibidas.length &&
                                conversasExibidas.length > 0
                                    ? "Desmarcar todos"
                                    : "Selecionar todos"}
                            </button>

                            <div className={styles.selecaoAcoes}>
                                <button
                                    type="button"
                                    className={styles.selecaoCancelar}
                                    onClick={cancelarModoSelecao}
                                >
                                    Cancelar
                                </button>

                                <button
                                    type="button"
                                    className={styles.selecaoConfirmar}
                                    onClick={aplicarAcaoNosSelecionados}
                                    disabled={idsSelecionados.length === 0}
                                >
                                    {abaAtiva === "ATIVAS"
                                        ? `Ocultar (${idsSelecionados.length})`
                                        : `Restaurar (${idsSelecionados.length})`}
                                </button>
                            </div>
                        </div>
                    )}

                    {carregando && (

                        <div className={styles.empty}>
                            Carregando conversas...
                        </div>

                    )}

                    {!carregando && erro && (

                        <div className={styles.error}>
                            {erro}
                        </div>

                    )}

                    {!carregando &&
                        !erro &&
                        conversasExibidas.length === 0 && (

                            <div className={styles.empty}>
                                {abaAtiva === "ATIVAS"
                                    ? "Nenhuma conversa ativa encontrada."
                                    : "Nenhum chat arquivado no momento."}
                            </div>

                        )}

                    {!carregando &&

                        conversasExibidas.map((conversa) => {
                            const urlFoto = obterFotoCliente(conversa);
                            const inicial =
                                conversa.nome_cliente
                                    ?.trim()
                                    .charAt(0)
                                    .toUpperCase() || "C";
                            const estaSelecionadaLote =
                                idsSelecionados.includes(conversa.id);

                            return (
                                <div
                                    key={`conversa-${conversa.id}`}
                                    role="button"
                                    tabIndex={0}
                                    className={`${styles.conversa} ${
                                        conversaSelecionada?.id === conversa.id
                                            ? styles.conversaAtiva
                                            : ""
                                    } ${
                                        estaSelecionadaLote
                                            ? styles.conversaMarcada
                                            : ""
                                    }`}
                                    onClick={() => abrirConversa(conversa)}
                                    onKeyDown={(evento) => {
                                        if (
                                            evento.key === "Enter" ||
                                            evento.key === " "
                                        ) {
                                            evento.preventDefault();
                                            abrirConversa(conversa);
                                        }
                                    }}
                                >

                                    {modoSelecao && (
                                        <input
                                            type="checkbox"
                                            className={styles.checkboxSelecao}
                                            checked={estaSelecionadaLote}
                                            onChange={() =>
                                                alternarSelecaoConversa(
                                                    conversa.id
                                                )
                                            }
                                            onClick={(evento) =>
                                                evento.stopPropagation()
                                            }
                                            aria-label={`Selecionar conversa de ${
                                                conversa.nome_cliente ||
                                                "Cliente"
                                            }`}
                                        />
                                    )}

                                    <div
                                        className={styles.avatar}
                                        style={{ overflow: "hidden" }}
                                    >
                                        {urlFoto ? (
                                            <img
                                                src={urlFoto}
                                                alt={`Foto de ${conversa.nome_cliente || "Cliente"}`}
                                                onError={() =>
                                                    setFotosComErro((prev) => ({
                                                        ...prev,
                                                        [conversa.cliente_id]: true,
                                                    }))
                                                }
                                                style={{
                                                    width: "100%",
                                                    height: "100%",
                                                    objectFit: "cover",
                                                    display: "block",
                                                    borderRadius: "50%",
                                                }}
                                            />
                                        ) : (
                                            inicial
                                        )}
                                    </div>

                                    <div className={styles.conversaInfo}>

                                        <div className={styles.conversaTopo}>

                                            <strong>
                                                {conversa.nome_cliente || "Cliente"}
                                            </strong>

                                            <div className={styles.conversaDireita}>
                                                <span>
                                                    {formatarHorario(
                                                        conversa.ultima_mensagem_em
                                                    )}
                                                </span>

                                                {!modoSelecao && (
                                                    <button
                                                        type="button"
                                                        className={
                                                            styles.arquivarItemButton
                                                        }
                                                        onClick={(evento) =>
                                                            arquivarConversaIndividual(
                                                                evento,
                                                                conversa.id
                                                            )
                                                        }
                                                        title={
                                                            abaAtiva === "ATIVAS"
                                                                ? "Ocultar / Arquivar chat"
                                                                : "Restaurar para conversas"
                                                        }
                                                        aria-label={
                                                            abaAtiva === "ATIVAS"
                                                                ? "Ocultar chat"
                                                                : "Restaurar chat"
                                                        }
                                                    >
                                                        {abaAtiva === "ATIVAS"
                                                            ? "Arquivar"
                                                            : "Restaurar"}
                                                    </button>
                                                )}
                                            </div>

                                        </div>

                                        <p>
                                            {conversa.ultima_mensagem ||
                                                "Nenhuma mensagem ainda."}
                                        </p>

                                        <small>
                                            {conversa.tipo === "PEDIDO"
                                                ? "Conversa sobre pedido"
                                                : "Dúvida"}
                                        </small>

                                    </div>

                                </div>
                            );
                        })

                    }

                </aside>

                {/* =====================================
                    ÁREA DA CONVERSA
                ===================================== */}

                <section className={styles.chatArea}>

                    {conversaSelecionada && (

                        usuarioLogadoId > 0 && token ? (

                            <div className={styles.chatContent}>

                                <Chat
                                    key={`chat-${conversaSelecionada.id}`}
                                    chatId={conversaSelecionada.id}
                                    usuarioLogadoId={usuarioLogadoId}
                                    nomeExibido={
                                        conversaSelecionada.nome_cliente
                                    }
                                    fotoCliente={fotoConversaSelecionada}
                                    token={token}
                                    modoIntegrado
                                />

                            </div>

                        ) : (

                            <div className={styles.error}>
                                Não foi possível identificar sua sessão.
                                Faça login novamente.
                            </div>

                        )

                    )}

                    {!conversaSelecionada && (

                        <div className={styles.selecione}>

                            <div className={styles.selecioneIcon}>
                                <span>☏</span>
                            </div>

                            <h2>
                                {abaAtiva === "ATIVAS"
                                    ? "Suas conversas"
                                    : "Chats arquivados"}
                            </h2>

                            <p>
                                {abaAtiva === "ATIVAS"
                                    ? "Selecione uma conversa ao lado para visualizar e responder às mensagens."
                                    : "Selecione um chat arquivado para visualizar o histórico ou restaurá-lo."}
                            </p>

                        </div>

                    )}

                </section>

            </section>

        </main>

    );

}