import styles from "./valor_recebido_pedido.module.css";

/* =====================================================
   TIPOS EXPORTADOS
===================================================== */

export type DadosValorRecebidoPedido = {
  subtotal: number;
  desconto?: number;
  taxaEntrega?: number;
  total: number;
  pagamento: {
    metodo: string;
    status: "pago" | "pendente";
    descricao?: string;
  };
  taxaPlataformaPercentual?: number;
  taxaPlataformaValor?: number;
  taxaOperacaoPercentual?: number;
  taxaOperacaoValor?: number;
  taxaEntregadorPercentual?: number;
  taxaEntregadorValor?: number;
  taxaPagamentoPercentual?: number;
  taxaPagamentoValor?: number;
  valorLiquidoComercio?: number;
};

type ResumoFinanceiro = {
  subtotal: number;
  taxaPlataformaPercentual: number;
  taxaPlataforma: number;
  taxaOperacaoPercentual: number;
  taxaOperacao: number;
  taxaEntregadorPercentual: number;
  taxaEntregador: number;
  taxaPagamentoPercentual: number;
  taxaPagamento: number;
  taxaEntrega: number;
  valorLiquido: number;
  percentualComercio: number;
};

type ValorRecebidoProps = {
  pedido: DadosValorRecebidoPedido;
};

/* =====================================================
   FUNÇÕES AUXILIARES DE FORMATAÇÃO E CÁLCULO
===================================================== */

const formatarMoeda = (valor: number) =>
  Number(valor || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });

function numeroFinanceiro(valor: unknown): number {
  if (valor === null || valor === undefined || valor === "") {
    return 0;
  }

  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : 0;
}

function arredondarMoeda(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

function pagamentoComCartao(metodo: string): boolean {
  const normalizado = String(metodo ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

  return (
    normalizado.includes("credito") ||
    normalizado.includes("debito") ||
    normalizado.includes("credit") ||
    normalizado.includes("debit") ||
    normalizado.includes("cartao") ||
    normalizado.includes("card")
  );
}

export function calcularFinanceiro(
  pedido: DadosValorRecebidoPedido
): ResumoFinanceiro {
  const subtotal = numeroFinanceiro(pedido.subtotal);
  const totalPedido = numeroFinanceiro(pedido.total);

  const metodoPagamento = pedido.pagamento.metodo;
  const usaCartao = pagamentoComCartao(metodoPagamento);

  /* COMISSÃO TOTAL */

  const taxaPlataformaPercentual =
    pedido.taxaPlataformaPercentual !== undefined
      ? numeroFinanceiro(pedido.taxaPlataformaPercentual)
      : 23;

  const taxaOperacaoPercentual =
    pedido.taxaOperacaoPercentual !== undefined
      ? numeroFinanceiro(pedido.taxaOperacaoPercentual)
      : 15;

  const taxaEntregadorPercentual =
    pedido.taxaEntregadorPercentual !== undefined
      ? numeroFinanceiro(pedido.taxaEntregadorPercentual)
      : 8;

  const taxaOperacao =
    pedido.taxaOperacaoValor !== undefined
      ? numeroFinanceiro(pedido.taxaOperacaoValor)
      : arredondarMoeda(
          subtotal * (taxaOperacaoPercentual / 100)
        );

  const taxaEntregador =
    pedido.taxaEntregadorValor !== undefined
      ? numeroFinanceiro(pedido.taxaEntregadorValor)
      : arredondarMoeda(
          subtotal * (taxaEntregadorPercentual / 100)
        );

  const taxaPlataforma =
    pedido.taxaPlataformaValor !== undefined
      ? numeroFinanceiro(pedido.taxaPlataformaValor)
      : arredondarMoeda(taxaOperacao + taxaEntregador);

  /* TAXA DO MEIO DE PAGAMENTO */

  const taxaPagamentoPercentual =
    pedido.taxaPagamentoPercentual !== undefined
      ? numeroFinanceiro(pedido.taxaPagamentoPercentual)
      : usaCartao
        ? 3.2
        : 0;

  const taxaPagamento =
    pedido.taxaPagamentoValor !== undefined
      ? numeroFinanceiro(pedido.taxaPagamentoValor)
      : arredondarMoeda(
          subtotal * (taxaPagamentoPercentual / 100)
        );

  /* TAXA DE ENTREGA */

  const taxaEntrega = numeroFinanceiro(pedido.taxaEntrega);

  /* VALOR LÍQUIDO */

  const valorLiquidoCalculado = arredondarMoeda(
    subtotal - taxaPlataforma - taxaPagamento
  );

  const valorLiquido =
    pedido.valorLiquidoComercio !== undefined
      ? numeroFinanceiro(pedido.valorLiquidoComercio)
      : valorLiquidoCalculado;

  const basePercentual =
    totalPedido > 0 ? totalPedido : subtotal;
  const percentualComercio =
    basePercentual > 0
      ? Math.max(
          0,
          Math.min(
            100,
            Math.round((valorLiquido / basePercentual) * 100)
          )
        )
      : 0;

  return {
    subtotal,
    taxaPlataformaPercentual,
    taxaPlataforma,
    taxaOperacaoPercentual,
    taxaOperacao,
    taxaEntregadorPercentual,
    taxaEntregador,
    taxaPagamentoPercentual,
    taxaPagamento,
    taxaEntrega,
    valorLiquido,
    percentualComercio,
  };
}

/* =====================================================
   COMPONENTE PRINCIPAL: VALOR RECEBIDO E DETALHAMENTO
===================================================== */

export default function ValorRecebido({
  pedido,
}: ValorRecebidoProps) {
  const financeiro = calcularFinanceiro(pedido);

  return (
    <div className={styles.resumoValores}>
      <div className={styles.linhaTotal}>
        <span>Subtotal dos itens</span>
        <strong>{formatarMoeda(pedido.subtotal)}</strong>
      </div>

      {(pedido.desconto ?? 0) > 0 && (
        <div
          className={`${styles.linhaTotal} ${styles.linhaDesconto}`}
        >
          <span>Desconto</span>
          <strong>
            -{formatarMoeda(pedido.desconto ?? 0)}
          </strong>
        </div>
      )}

      {(pedido.taxaEntrega ?? 0) > 0 && (
        <div className={styles.linhaTotal}>
          <span>Taxa de entrega</span>
          <strong>
            {formatarMoeda(pedido.taxaEntrega ?? 0)}
          </strong>
        </div>
      )}

      <div
        className={`${styles.linhaTotal} ${styles.linhaTotalDestaque}`}
      >
        <span>Total do pedido</span>
        <strong>{formatarMoeda(pedido.total)}</strong>
      </div>

      {/* RESUMO FINANCEIRO DO COMÉRCIO */}
      <div className={styles.financeiroCompacto}>
        <div className={styles.financeiroCompactoTopo}>
          <div className={styles.financeiroCompactoLiquido}>
            <span>Valor recebido pelo comércio:</span>
            <strong>
              {formatarMoeda(financeiro.valorLiquido)}
            </strong>
          </div>
        </div>

        <div className={styles.financeiroCompactoCorpo}>
          {/* BARRA DE DISTRIBUIÇÃO */}
          <div className={styles.financeiroCompactoBarra}>
            <span
              className={styles.financeiroCompactoBarraComercio}
              style={{
                width: `${financeiro.percentualComercio}%`,
              }}
            />
            <span
              className={styles.financeiroCompactoBarraTaxas}
              style={{
                width: `${100 - financeiro.percentualComercio}%`,
              }}
            />
          </div>

          <p className={styles.financeiroCompactoLegenda}>
            {financeiro.percentualComercio}% do valor total
            ficou com o comércio.
          </p>

          <strong className={styles.financeiroCompactoSecao}>
            Detalhamento dos valores
          </strong>

          {/* COMÉRCIO */}
          <div className={styles.financeiroCompactoLinha}>
            <span>
              <i className={styles.pontoComercio} />
              Comércio
            </span>
            <strong>
              {formatarMoeda(financeiro.valorLiquido)}
            </strong>
          </div>

          {/* ENTREGA / MOTOBOY */}
          <div className={styles.financeiroCompactoLinha}>
            <span>
              <i className={styles.pontoTaxa} />
              Entrega / motoboy (Taxa:{" "}
              {formatarMoeda(financeiro.taxaEntrega)} + Repasse:{" "}
              {formatarMoeda(financeiro.taxaEntregador)})
            </span>
            <strong>
              {formatarMoeda(
                arredondarMoeda(
                  financeiro.taxaEntrega +
                    financeiro.taxaEntregador
                )
              )}
            </strong>
          </div>

          {/* MEIO DE PAGAMENTO */}
          <div className={styles.financeiroCompactoLinha}>
            <span>
              <i className={styles.pontoTaxa} />
              Meio de pagamento ({pedido.pagamento.metodo})
            </span>
            <strong>
              {formatarMoeda(financeiro.taxaPagamento)}
            </strong>
          </div>

          {/* TAXA DA PLATAFORMA */}
          <div className={styles.financeiroCompactoLinha}>
            <span>
              <i className={styles.pontoTaxa} />
              Taxa da plataforma (
              {financeiro.taxaOperacaoPercentual}%)
            </span>
            <strong>
              {formatarMoeda(financeiro.taxaOperacao)}
            </strong>
          </div>

          <div className={styles.financeiroCompactoDivisor} />

          {/* TOTAL */}
          <div className={styles.financeiroCompactoTotal}>
            <span>Total pago pelo cliente</span>
            <strong>{formatarMoeda(pedido.total)}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}