import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import styles from "./prova_fotografica.module.css";

/* =====================================================
   TIPOS EXPORTADOS
===================================================== */

export type FotoProvaPedido = {
  id?: number;
  url: string;
  criadoEm?: string;
  etapa?: string;
};

type FotoGaleria = {
  id: string;
  url: string;
  criadoEm?: string;
};

type ProvaFotograficaProps = {
  pedidoId: number;
  pedidoCodigo: string;
  fotosIniciais?: (string | FotoProvaPedido)[];
  onFotosSelecionadas?: (arquivos: File[]) => void;
};

/* =====================================================
   CONFIGURAÇÃO DA API E CONSTANTES
===================================================== */

const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:3000";

const TOTAL_VISIVEL = 4;
const LIMITE_FOTOS = 10;

/* =====================================================
   FUNÇÕES AUXILIARES
===================================================== */

function obterToken(): string | null {
  return localStorage.getItem("token");
}

function resolverUrlFoto(caminho: string): string {
  const foto = String(caminho ?? "").trim();

  if (!foto) return "";

  if (
    foto.startsWith("http://") ||
    foto.startsWith("https://") ||
    foto.startsWith("blob:") ||
    foto.startsWith("data:")
  ) {
    return foto;
  }

  return `${API_BASE_URL}${foto.startsWith("/") ? "" : "/"}${foto}`;
}

const formatarDataHora = (valor?: string) => {
  if (!valor) return "Data não disponível";

  const dataTexto = valor.trim();

  const dataSQL =
    /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(
      dataTexto
    );

  const data = new Date(
    dataSQL ? dataTexto.replace(" ", "T") : dataTexto
  );

  if (Number.isNaN(data.getTime())) {
    return "Data não disponível";
  }

  const dataFormatada = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(data);

  const horaFormatada = new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(data);

  return `${dataFormatada} às ${horaFormatada}`;
};

async function lerRespostaAPI(resposta: Response): Promise<any> {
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

function converterFotosIniciais(
  fotos: ProvaFotograficaProps["fotosIniciais"],
  pedidoId: number
): FotoGaleria[] {
  return (fotos ?? []).map((foto, index) => {
    if (typeof foto === "string") {
      return {
        id: `inicial-${pedidoId}-${index}`,
        url: resolverUrlFoto(foto),
      };
    }

    return {
      id: String(foto.id ?? `inicial-${pedidoId}-${index}`),
      url: resolverUrlFoto(foto.url),
      criadoEm: foto.criadoEm,
    };
  });
}

async function buscarFotosPedidoAPI(
  pedidoId: number,
  token: string
): Promise<FotoGaleria[]> {
  const resposta = await fetch(
    `${API_BASE_URL}/api/pedidos/${pedidoId}/fotos`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  const dados = await lerRespostaAPI(resposta);

  return (dados.fotos ?? []).map((foto: any, index: number) => ({
    id: String(foto.id ?? index),
    url: resolverUrlFoto(foto.foto),
    criadoEm: foto.criado_em ?? undefined,
  }));
}

/* =====================================================
   COMPONENTE PRINCIPAL: PROVA FOTOGRÁFICA
===================================================== */

export default function ProvaFotografica({
  pedidoId,
  pedidoCodigo,
  fotosIniciais,
  onFotosSelecionadas,
}: ProvaFotograficaProps) {
  const [inicioFotos, setInicioFotos] = useState(0);
  const [fotoAmpliada, setFotoAmpliada] = useState<string | null>(
    null
  );
  const [fotosServidor, setFotosServidor] = useState<FotoGaleria[]>(
    []
  );
  const [carregandoFotos, setCarregandoFotos] = useState(false);
  const [enviandoFotos, setEnviandoFotos] = useState(false);
  const [erroFotos, setErroFotos] = useState<string | null>(null);

  const inputFotosRef = useRef<HTMLInputElement>(null);

  /* =====================================================
     FECHAR MODAL DE ZOOM COM ESC
  ===================================================== */

  useEffect(() => {
    if (!fotoAmpliada) return;

    const tratarTecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") {
        setFotoAmpliada(null);
      }
    };

    window.addEventListener("keydown", tratarTecla);
    return () => window.removeEventListener("keydown", tratarTecla);
  }, [fotoAmpliada]);

  /* =====================================================
     CARREGAR FOTOS AO TROCAR DE PEDIDO
  ===================================================== */

  useEffect(() => {
    let ativo = true;

    setInicioFotos(0);
    setFotoAmpliada(null);
    setErroFotos(null);

    if (!pedidoId) {
      setFotosServidor([]);
      setCarregandoFotos(false);
      return () => {
        ativo = false;
      };
    }

    setFotosServidor(
      converterFotosIniciais(fotosIniciais, pedidoId)
    );

    async function carregarFotos() {
      const token = obterToken();

      if (!token) {
        if (ativo) {
          setErroFotos(
            "Token de autenticação não encontrado. Faça login novamente."
          );
        }
        return;
      }

      try {
        setCarregandoFotos(true);
        const fotos = await buscarFotosPedidoAPI(pedidoId, token);

        if (ativo) {
          setFotosServidor(fotos);
          setErroFotos(null);
        }
      } catch (erro) {
        console.error("Erro ao carregar fotos do pedido:", erro);

        if (ativo) {
          setErroFotos(
            erro instanceof Error
              ? erro.message
              : "Não foi possível carregar as fotografias."
          );
        }
      } finally {
        if (ativo) {
          setCarregandoFotos(false);
        }
      }
    }

    carregarFotos();

    return () => {
      ativo = false;
    };
  }, [pedidoId]);

  /* =====================================================
     CONTROLES DA GALERIA E UPLOAD
  ===================================================== */

  const todasFotos = fotosServidor;

  const fotosVisiveis = todasFotos.slice(
    inicioFotos,
    inicioFotos + TOTAL_VISIVEL
  );

  const podeAvancar =
    inicioFotos + TOTAL_VISIVEL < todasFotos.length;

  const podeVoltar = inicioFotos > 0;

  const abrirSeletorFotos = () => {
    if (enviandoFotos) return;
    inputFotosRef.current?.click();
  };

  const selecionarFotos = async (
    evento: ChangeEvent<HTMLInputElement>
  ) => {
    const input = evento.currentTarget;
    const arquivos = Array.from(input.files ?? []);

    if (!arquivos.length || !pedidoId) return;

    setErroFotos(null);

    const token = obterToken();

    if (!token) {
      setErroFotos("Sua sessão expirou. Faça login novamente.");
      input.value = "";
      return;
    }

    const formatosPermitidos = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    const imagensValidas = arquivos.filter(
      (arquivo) =>
        formatosPermitidos.includes(arquivo.type) &&
        arquivo.size <= 5 * 1024 * 1024
    );

    if (imagensValidas.length !== arquivos.length) {
      setErroFotos(
        "Algumas imagens foram ignoradas. São permitidos JPEG, PNG e WEBP de até 5 MB cada."
      );
    }

    const espacoDisponivel = LIMITE_FOTOS - todasFotos.length;

    const selecionadas = imagensValidas.slice(
      0,
      Math.max(0, espacoDisponivel)
    );

    if (!selecionadas.length) {
      if (espacoDisponivel <= 0) {
        setErroFotos(
          "Este pedido já atingiu o limite de 10 fotografias."
        );
      }

      input.value = "";
      return;
    }

    if (selecionadas.length < imagensValidas.length) {
      setErroFotos(
        `Foram selecionadas apenas ${selecionadas.length} imagens, respeitando o limite de 10 fotografias.`
      );
    }

    try {
      setEnviandoFotos(true);

      const formulario = new FormData();
      selecionadas.forEach((arquivo) => {
        formulario.append("fotos", arquivo);
      });

      const resposta = await fetch(
        `${API_BASE_URL}/api/pedidos/${pedidoId}/fotos`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: formulario,
        }
      );

      await lerRespostaAPI(resposta);

      const fotosAtualizadas = await buscarFotosPedidoAPI(
        pedidoId,
        token
      );

      setFotosServidor(fotosAtualizadas);

      setInicioFotos(
        Math.max(
          0,
          Math.floor(
            (fotosAtualizadas.length - 1) / TOTAL_VISIVEL
          ) * TOTAL_VISIVEL
        )
      );

      onFotosSelecionadas?.(selecionadas);
      setErroFotos(null);
    } catch (erro) {
      console.error("Erro ao enviar fotografias:", erro);

      setErroFotos(
        erro instanceof Error
          ? erro.message
          : "Não foi possível enviar as fotografias."
      );
    } finally {
      setEnviandoFotos(false);
      input.value = "";
    }
  };

  const avancarFotos = () => {
    setInicioFotos((atual) =>
      Math.min(
        atual + TOTAL_VISIVEL,
        Math.max(0, todasFotos.length - TOTAL_VISIVEL)
      )
    );
  };

  const voltarFotos = () => {
    setInicioFotos((atual) => Math.max(0, atual - TOTAL_VISIVEL));
  };

  return (
    <>
      <section className={styles.provaFotografica}>
        <div className={styles.provaCabecalho}>
          <div>
            <span className={styles.provaEyebrow}>
              SEGURANÇA DO PEDIDO
            </span>

            <h3 className={styles.provaTitulo}>
              Prova fotográfica
            </h3>
          </div>

          <span className={styles.provaSelo}>
            <span /> Registro visual
          </span>
        </div>

        <p className={styles.provaSubtitulo}>
          Registre os itens antes de enviar o pedido. As fotografias
          ajudam a comprovar as condições da entrega e trazem mais
          transparência para o cliente.
        </p>

        <p className={styles.provaSubtitulo}>
          Seu cliente acompanha tudo em tempo real! As fotos
          registradas são compartilhadas no aplicativo, permitindo
          que ele visualize as etapas do pedido.
        </p>

        <input
          ref={inputFotosRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className={styles.provaInput}
          onChange={selecionarFotos}
          disabled={enviandoFotos}
        />

        {carregandoFotos && <p>Carregando fotografias...</p>}

        {erroFotos && (
          <p role="alert" className={styles.erroFotos}>
            {erroFotos}
          </p>
        )}

        <div className={styles.provaGaleria}>
          {podeVoltar && (
            <button
              type="button"
              className={styles.provaSeta}
              onClick={voltarFotos}
              aria-label="Fotografias anteriores"
            >
              ‹
            </button>
          )}

          <div className={styles.provaLista}>
            {fotosVisiveis.map((foto, index) => {
              const numeroFoto = inicioFotos + index + 1;

              return (
                <div className={styles.provaFotoCard} key={foto.id}>
                  <button
                    type="button"
                    className={styles.provaFotoBotao}
                    onClick={() => setFotoAmpliada(foto.url)}
                    aria-label={`Ampliar fotografia ${numeroFoto}`}
                  >
                    <img
                      src={foto.url}
                      alt={`Fotografia ${numeroFoto} do pedido ${pedidoCodigo}`}
                      className={styles.provaFoto}
                      loading="lazy"
                    />
                  </button>

                  <div className={styles.provaFotoInfo}>
                    <strong className={styles.provaFotoLegenda}>
                      Foto {numeroFoto}
                    </strong>

                    <span
                      className={styles.provaFotoDataHora}
                      title={formatarDataHora(foto.criadoEm)}
                    >
                      <span aria-hidden="true">◷ </span>
                      {formatarDataHora(foto.criadoEm)}
                    </span>
                  </div>
                </div>
              );
            })}

            {todasFotos.length < LIMITE_FOTOS && (
              <button
                type="button"
                className={styles.provaAdicionar}
                onClick={abrirSeletorFotos}
                disabled={enviandoFotos || carregandoFotos}
              >
                <span className={styles.provaAdicionarIcone}>
                  {enviandoFotos ? "…" : "+"}
                </span>

                <strong>
                  {enviandoFotos
                    ? "Enviando fotos..."
                    : todasFotos.length === 0
                      ? "Adicionar fotos"
                      : "Adicionar mais"}
                </strong>

                <small>
                  {enviandoFotos
                    ? "Aguarde o envio"
                    : "Selecionar imagens"}
                </small>
              </button>
            )}
          </div>

          {podeAvancar && (
            <button
              type="button"
              className={styles.provaSeta}
              onClick={avancarFotos}
              aria-label="Próximas fotografias"
            >
              ›
            </button>
          )}
        </div>

        <div className={styles.provaRodape}>
          <span>
            {todasFotos.length} de {LIMITE_FOTOS} fotografias
          </span>

          <span>
            {enviandoFotos
              ? "Enviando fotografias..."
              : carregandoFotos
                ? "Carregando fotografias..."
                : todasFotos.length === 0
                  ? "Nenhuma foto adicionada"
                  : "Fotografias registradas no servidor"}
          </span>
        </div>

        <div className={styles.provaExplicacao}>
          <div className={styles.provaExplicacaoIcone}>✓</div>

          <div>
            <strong>
              Mais transparência e segurança para todos
            </strong>

            <p>
              A prova fotográfica documenta as condições do pedido
              durante sua preparação e conferência. Os registros
              ajudam a esclarecer possíveis divergências, como itens
              faltantes, problemas de qualidade ou violação da
              embalagem.
            </p>

            <p>
              Ao registrar o pedido, o estabelecimento demonstra
              compromisso com a transparência e com a qualidade do
              atendimento.
            </p>
          </div>
        </div>
      </section>

      {/* =====================================================
          MODAL DE FOTOGRAFIA AMPLIADA
      ===================================================== */}

      {fotoAmpliada && (
        <div
          className={styles.provaModal}
          onClick={() => setFotoAmpliada(null)}
          role="presentation"
        >
          <button
            type="button"
            className={styles.provaModalFechar}
            onClick={() => setFotoAmpliada(null)}
            aria-label="Fechar fotografia"
          >
            ×
          </button>

          <img
            src={fotoAmpliada}
            alt="Fotografia ampliada do pedido"
            className={styles.provaModalImagem}
            onClick={(evento) => evento.stopPropagation()}
          />
        </div>
      )}
    </>
  );
}