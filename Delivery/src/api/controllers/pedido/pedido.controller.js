import { db } from '../../../configBancoDeDados/database.js';
import { randomInt } from 'node:crypto';

// ============================================================
// GERAR CÓDIGOS DE 4 DÍGITOS
// ============================================================

function gerarCodigo() {
    return randomInt(0, 10000).toString().padStart(4, '0');
}

function gerarCodigosEntrega() {
    const codigoRetirada = gerarCodigo();
    let codigoEntrega = gerarCodigo();

    while (codigoEntrega === codigoRetirada) {
        codigoEntrega = gerarCodigo();
    }

    return {
        codigoRetirada,
        codigoEntrega
    };
}

// ============================================================
// CÁLCULO FINANCEIRO
// ============================================================

function calcularFinanceiro(subtotalCentavos, formaPagamento, config) {
    const percentualPlataforma = Number(config.percentual_plataforma);
    const percentualCartao = Number(config.percentual_cartao);

    if (
        !Number.isFinite(percentualPlataforma) ||
        !Number.isFinite(percentualCartao) ||
        percentualPlataforma < 0 ||
        percentualCartao < 0
    ) {
        throw new Error('Configuração financeira inválida.');
    }

    // Taxa da plataforma: 23% por padrão.
    const taxaPlataformaCentavos = Math.round(
        subtotalCentavos * percentualPlataforma / 100
    );

    // Taxa de pagamento: somente para cartão.
    const pagamentoComCartao = [
        'CARTAO_CREDITO',
        'CARTAO_DEBITO'
    ].includes(formaPagamento);

    const percentualPagamento = pagamentoComCartao
        ? percentualCartao
        : 0;

    const taxaPagamentoCentavos = Math.round(
        subtotalCentavos * percentualPagamento / 100
    );

    const valorLiquidoComercioCentavos =
        subtotalCentavos -
        taxaPlataformaCentavos -
        taxaPagamentoCentavos;

    if (valorLiquidoComercioCentavos < 0) {
        throw new Error(
            'As taxas configuradas ultrapassam o subtotal do pedido.'
        );
    }

    return {
        taxa_plataforma_percentual: percentualPlataforma,
        taxa_plataforma_valor: taxaPlataformaCentavos / 100,

        taxa_pagamento_percentual: percentualPagamento,
        taxa_pagamento_valor: taxaPagamentoCentavos / 100,

        valor_liquido_comercio:
            valorLiquidoComercioCentavos / 100
    };
}

// ============================================================
// FORMATAR DADOS FINANCEIROS DO PEDIDO
// ============================================================

function mapearFinanceiro(pedido) {
    return {
        taxa_plataforma_percentual:
            Number(pedido.taxa_plataforma_percentual ?? 23),

        taxa_plataforma_valor:
            Number(pedido.taxa_plataforma_valor ?? 0),

        taxa_pagamento_percentual:
            Number(pedido.taxa_pagamento_percentual ?? 0),

        taxa_pagamento_valor:
            Number(pedido.taxa_pagamento_valor ?? 0),

        valor_liquido_comercio:
            Number(pedido.valor_liquido_comercio ?? 0)
    };
}

// ============================================================
// CRIAR PEDIDO
// ============================================================

export async function criarPedido(req, res) {
    let conexao;
    let transacaoIniciada = false;

    try {
        const clienteId = Number(req.usuario?.cliente_id);

        if (!Number.isSafeInteger(clienteId) || clienteId <= 0) {
            return res.status(401).json({
                message: 'Cliente não autenticado.'
            });
        }

        const {
            endereco_id,
            forma_pagamento,
            troco_para,
            observacao
        } = req.body;

        const enderecoId = Number(endereco_id);

        const formasPagamento = [
            'PIX',
            'CARTAO_CREDITO',
            'CARTAO_DEBITO',
            'DINHEIRO'
        ];

        if (!Number.isSafeInteger(enderecoId) || enderecoId <= 0) {
            return res.status(400).json({
                message: 'Selecione um endereço válido.'
            });
        }

        if (!formasPagamento.includes(forma_pagamento)) {
            return res.status(400).json({
                message: 'Forma de pagamento inválida.'
            });
        }

        if (
            observacao !== undefined &&
            observacao !== null &&
            typeof observacao !== 'string'
        ) {
            return res.status(400).json({
                message: 'Observação inválida.'
            });
        }

        const observacaoFinal = observacao?.trim() || null;

        if (observacaoFinal && observacaoFinal.length > 1000) {
            return res.status(400).json({
                message: 'A observação deve ter no máximo 1000 caracteres.'
            });
        }

        // ====================================================
        // VALIDAR TROCO
        // ====================================================

        let trocoFinal = null;

        if (forma_pagamento === 'DINHEIRO') {
            if (
                troco_para !== undefined &&
                troco_para !== null &&
                troco_para !== ''
            ) {
                trocoFinal = Number(troco_para);

                if (!Number.isFinite(trocoFinal) || trocoFinal <= 0) {
                    return res.status(400).json({
                        message: 'Valor para troco inválido.'
                    });
                }
            }
        }

        conexao = await db.getConnection();

        await conexao.beginTransaction();
        transacaoIniciada = true;

        // ====================================================
        // 1. BUSCAR ENDEREÇO DO CLIENTE
        // ====================================================

        const enderecos = await conexao.query(
            `
            SELECT
                id,
                nome_endereco,
                cep,
                endereco,
                numero,
                complemento,
                bairro,
                cidade,
                estado,
                referencia

            FROM enderecos_clientes

            WHERE id = ?
              AND cliente_id = ?

            LIMIT 1
            FOR UPDATE
            `,
            [enderecoId, clienteId]
        );

        if (enderecos.length === 0) {
            throw Object.assign(
                new Error(
                    'Endereço não encontrado ou não pertence ao cliente.'
                ),
                { status: 404 }
            );
        }

        const endereco = enderecos[0];

        // ====================================================
        // 2. BUSCAR CARRINHO
        // ====================================================

        const carrinhos = await conexao.query(
            `
            SELECT
                id,
                comercio_id

            FROM carrinho_de_compras

            WHERE cliente_id = ?

            LIMIT 1
            FOR UPDATE
            `,
            [clienteId]
        );

        if (carrinhos.length === 0) {
            throw Object.assign(
                new Error('Seu carrinho está vazio.'),
                { status: 400 }
            );
        }

        const carrinho = carrinhos[0];

        const carrinhoId = Number(carrinho.id);
        const comercioId = Number(carrinho.comercio_id);

        // ====================================================
        // 3. BUSCAR PRODUTOS E PREÇOS ATUAIS
        // ====================================================

        const itens = await conexao.query(
            `
            SELECT
                ic.item_cardapio_id,
                ic.quantidade,

                it.nome,
                it.preco,
                it.disponivel,

                ca.comercio_id

            FROM itens_carrinho_de_compras ic

            INNER JOIN itens_cardapio it
                ON it.id = ic.item_cardapio_id

            INNER JOIN categorias_cardapio cc
                ON cc.id = it.categoria_id

            INNER JOIN cardapios ca
                ON ca.id = cc.cardapio_id

            WHERE ic.carrinho_id = ?

            ORDER BY ic.id ASC

            FOR UPDATE
            `,
            [carrinhoId]
        );

        if (itens.length === 0) {
            throw Object.assign(
                new Error('Seu carrinho está vazio.'),
                { status: 400 }
            );
        }

        let subtotalCentavos = 0;

        const itensValidados = [];

        for (const item of itens) {
            const quantidade = Number(item.quantidade);
            const preco = Number(item.preco);
            const itemComercioId = Number(item.comercio_id);

            if (itemComercioId !== comercioId) {
                throw Object.assign(
                    new Error(
                        'Existem produtos de outro comércio no carrinho.'
                    ),
                    { status: 400 }
                );
            }

            if (Number(item.disponivel) !== 1) {
                throw Object.assign(
                    new Error(
                        `O produto "${item.nome}" não está disponível.`
                    ),
                    { status: 400 }
                );
            }

            if (
                !Number.isSafeInteger(quantidade) ||
                quantidade <= 0 ||
                !Number.isFinite(preco) ||
                preco < 0
            ) {
                throw Object.assign(
                    new Error(
                        'Um dos produtos do carrinho possui dados inválidos.'
                    ),
                    { status: 400 }
                );
            }

            const precoCentavos = Math.round(preco * 100);
            const itemSubtotalCentavos = precoCentavos * quantidade;

            subtotalCentavos += itemSubtotalCentavos;

            itensValidados.push({
                item_cardapio_id: Number(item.item_cardapio_id),
                nome_produto: item.nome,
                quantidade,
                preco_unitario: precoCentavos,
                subtotal: itemSubtotalCentavos
            });
        }

        // ====================================================
        // 4. BUSCAR CONFIGURAÇÃO FINANCEIRA ATIVA
        // ====================================================

        const configuracoes = await conexao.query(
            `
            SELECT
                percentual_plataforma,
                percentual_cartao

            FROM configuracao_financeira

            WHERE ativo = 1

            ORDER BY id DESC

            LIMIT 1
            FOR UPDATE
            `,
            []
        );

        if (configuracoes.length === 0) {
            throw Object.assign(
                new Error(
                    'Nenhuma configuração financeira ativa foi encontrada.'
                ),
                { status: 500 }
            );
        }

        const configuracao = configuracoes[0];

        // ====================================================
        // 5. CALCULAR VALORES
        // ====================================================

        const subtotal = subtotalCentavos / 100;

        // Entrega permanece separada.
        // Valor temporário: gratuita.
        const taxaEntregaCentavos = 0;
        const taxaEntrega = taxaEntregaCentavos / 100;

        const valorTotalCentavos =
            subtotalCentavos + taxaEntregaCentavos;

        const valorTotal = valorTotalCentavos / 100;

        const financeiro = calcularFinanceiro(
            subtotalCentavos,
            forma_pagamento,
            configuracao
        );

        // ====================================================
        // 6. VALIDAR TROCO
        // ====================================================

        if (
            trocoFinal !== null &&
            Math.round(trocoFinal * 100) < valorTotalCentavos
        ) {
            throw Object.assign(
                new Error(
                    'O valor informado para troco é menor que o total do pedido.'
                ),
                { status: 400 }
            );
        }

        // ====================================================
        // 7. CRIAR PEDIDO
        // ====================================================

        const resultadoPedido = await conexao.query(
            `
            INSERT INTO pedidos (
                cliente_id,
                comercio_id,
                endereco_id,
                status,
                forma_pagamento,
                troco_para,

                subtotal,
                taxa_entrega,
                valor_total,

                taxa_plataforma_percentual,
                taxa_plataforma_valor,

                taxa_pagamento_percentual,
                taxa_pagamento_valor,

                valor_liquido_comercio,

                observacao
            )

            VALUES (
                ?, ?, ?, 'PENDENTE', ?, ?,
                ?, ?, ?,
                ?, ?,
                ?, ?,
                ?,
                ?
            )
            `,
            [
                clienteId,
                comercioId,
                enderecoId,
                forma_pagamento,
                trocoFinal,

                subtotal,
                taxaEntrega,
                valorTotal,

                financeiro.taxa_plataforma_percentual,
                financeiro.taxa_plataforma_valor,

                financeiro.taxa_pagamento_percentual,
                financeiro.taxa_pagamento_valor,

                financeiro.valor_liquido_comercio,

                observacaoFinal
            ]
        );

        const pedidoId = Number(resultadoPedido.insertId);

        if (!Number.isSafeInteger(pedidoId) || pedidoId <= 0) {
            throw new Error(
                'Não foi possível identificar o pedido criado.'
            );
        }

        // ====================================================
        // 8. GRAVAR ITENS DO PEDIDO
        // ====================================================

        for (const item of itensValidados) {
            await conexao.query(
                `
                INSERT INTO itens_pedido (
                    pedido_id,
                    item_cardapio_id,
                    nome_produto,
                    quantidade,
                    preco_unitario,
                    subtotal
                )

                VALUES (?, ?, ?, ?, ?, ?)
                `,
                [
                    pedidoId,
                    item.item_cardapio_id,
                    item.nome_produto,
                    item.quantidade,
                    item.preco_unitario / 100,
                    item.subtotal / 100
                ]
            );
        }

        // ====================================================
        // 9. COPIAR ENDEREÇO PARA O PEDIDO
        // ====================================================

        await conexao.query(
            `
            INSERT INTO enderecos_pedido (
                pedido_id,
                cep,
                endereco,
                numero,
                complemento,
                bairro,
                cidade,
                estado,
                referencia
            )

            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `,
            [
                pedidoId,
                endereco.cep,
                endereco.endereco,
                endereco.numero,
                endereco.complemento,
                endereco.bairro,
                endereco.cidade,
                endereco.estado,
                endereco.referencia
            ]
        );

        // ====================================================
        // 10. LIMPAR CARRINHO
        // ====================================================

        await conexao.query(
            `
            DELETE FROM itens_carrinho_de_compras

            WHERE carrinho_id = ?
            `,
            [carrinhoId]
        );

        // ====================================================
        // 11. CONFIRMAR TRANSAÇÃO
        // ====================================================

        await conexao.commit();
        transacaoIniciada = false;

        return res.status(201).json({
            sucesso: true,
            message: 'Pedido realizado com sucesso.',

            pedido: {
                id: pedidoId,
                status: 'PENDENTE',
                forma_pagamento,

                subtotal,
                taxa_entrega: taxaEntrega,
                valor_total: valorTotal,

                ...financeiro
            }
        });

    } catch (error) {
        if (conexao && transacaoIniciada) {
            await conexao.rollback();
            transacaoIniciada = false;
        }

        console.error('Erro ao criar pedido:', error);

        return res.status(error.status || 500).json({
            message: error.status
                ? error.message
                : 'Erro interno ao criar o pedido.'
        });

    } finally {
        if (conexao) {
            conexao.release();
        }
    }
}

// ============================================================
// BUSCAR PEDIDO POR ID - CLIENTE
// ============================================================

export async function buscarPedidoPorId(req, res) {
    let conexao;

    try {
        const pedidoId = Number(req.params.id);
        const clienteId = Number(req.usuario?.cliente_id);

        if (!Number.isSafeInteger(pedidoId) || pedidoId <= 0) {
            return res.status(400).json({
                message: 'ID do pedido inválido.'
            });
        }

        if (!Number.isSafeInteger(clienteId) || clienteId <= 0) {
            return res.status(401).json({
                message: 'Cliente não autenticado.'
            });
        }

        conexao = await db.getConnection();

        // ====================================================
        // 1. BUSCAR DADOS PRINCIPAIS
        // ====================================================

        const pedidos = await conexao.query(
            `
            SELECT
                p.id,
                p.status,
                p.forma_pagamento,
                p.troco_para,

                p.subtotal,
                p.taxa_entrega,
                p.valor_total,

                p.taxa_plataforma_percentual,
                p.taxa_plataforma_valor,
                p.taxa_pagamento_percentual,
                p.taxa_pagamento_valor,
                p.valor_liquido_comercio,

                p.observacao,
                p.motivo_recusa,
                p.criado_em,

                c.nome AS nome_cliente,

                dc.nome_comercio AS nome_restaurante,
                dc.logo AS logo_restaurante,
                dc.endereco AS endereco_restaurante,
                dc.numero AS numero_restaurante,
                dc.bairro AS bairro_restaurante,
                dc.cidade AS cidade_restaurante,
                dc.categoria AS categoria_restaurante,

                (
                    SELECT ROUND(AVG(ap.nota), 1)
                    FROM avaliacoes_pedido ap
                    INNER JOIN pedidos p2 ON p2.id = ap.pedido_id
                    WHERE p2.comercio_id = p.comercio_id
                ) AS avaliacao_restaurante,

                (
                    SELECT COUNT(*)
                    FROM avaliacoes_pedido ap
                    INNER JOIN pedidos p2 ON p2.id = ap.pedido_id
                    WHERE p2.comercio_id = p.comercio_id
                ) AS total_avaliacoes_restaurante,

                (
                    SELECT ap_atual.id
                    FROM avaliacoes_pedido ap_atual
                    WHERE ap_atual.pedido_id = p.id
                      AND ap_atual.cliente_id = p.cliente_id
                    LIMIT 1
                ) AS avaliacao_pedido_id,

                ep.cep,
                ep.endereco,
                ep.numero,
                ep.complemento,
                ep.bairro,
                ep.cidade,
                ep.estado,
                ep.referencia,

                CASE
                    WHEN p.status = 'SAIU_PARA_ENTREGA'
                    THEN e.codigo_entrega
                    ELSE NULL
                END AS codigo_entrega

            FROM pedidos p

            INNER JOIN clientes c
                ON c.id = p.cliente_id

            LEFT JOIN dados_comercio dc
                ON dc.comercio_id = p.comercio_id

            LEFT JOIN enderecos_pedido ep
                ON ep.pedido_id = p.id

            LEFT JOIN entregas e
                ON e.pedido_id = p.id

            WHERE p.id = ?
              AND p.cliente_id = ?

            LIMIT 1
            `,
            [pedidoId, clienteId]
        );

        if (pedidos.length === 0) {
            return res.status(404).json({
                message: 'Pedido não encontrado.'
            });
        }

        const pedido = pedidos[0];

        // ====================================================
        // 2. BUSCAR ITENS
        // ====================================================

        const itens = await conexao.query(
            `
            SELECT
                id,
                item_cardapio_id,
                nome_produto,
                quantidade,
                preco_unitario,
                subtotal,
                observacao

            FROM itens_pedido

            WHERE pedido_id = ?

            ORDER BY id ASC
            `,
            [pedidoId]
        );

        // ====================================================
        // 3. MONTAR RESPOSTA
        // ====================================================

        const enderecoRestauranteFormatado = pedido.endereco_restaurante
            ? [
                pedido.endereco_restaurante,
                pedido.numero_restaurante,
                pedido.bairro_restaurante,
                pedido.cidade_restaurante
            ]
                .filter(parte => parte !== null && String(parte).trim() !== '')
                .join(', ')
            : null;

        return res.status(200).json({
            message: 'Pedido encontrado.',

            pedido: {
                id: Number(pedido.id),
                status: pedido.status,
                forma_pagamento: pedido.forma_pagamento,

                troco_para: pedido.troco_para !== null
                    ? Number(pedido.troco_para)
                    : null,

                subtotal: Number(pedido.subtotal),
                taxa_entrega: Number(pedido.taxa_entrega),
                valor_total: Number(pedido.valor_total),

                ...mapearFinanceiro(pedido),

                observacao: pedido.observacao,
                motivo_recusa: pedido.motivo_recusa ?? null,
                criado_em: pedido.criado_em,

                avaliado: pedido.avaliacao_pedido_id !== null,

                nome_cliente: pedido.nome_cliente,

                nome_restaurante:
                    pedido.nome_restaurante ?? 'Restaurante',

                logo_restaurante: pedido.logo_restaurante,

                endereco_restaurante: enderecoRestauranteFormatado,

                categoria_restaurante: pedido.categoria_restaurante ?? null,

                avaliacao_restaurante: pedido.avaliacao_restaurante !== null
                    ? Number(pedido.avaliacao_restaurante)
                    : null,

                total_avaliacoes_restaurante: Number(
                    pedido.total_avaliacoes_restaurante ?? 0
                ),

                codigo_entrega: pedido.codigo_entrega ?? null,

                endereco: pedido.endereco
                    ? {
                        cep: pedido.cep,
                        endereco: pedido.endereco,
                        numero: pedido.numero,
                        complemento: pedido.complemento,
                        bairro: pedido.bairro,
                        cidade: pedido.cidade,
                        estado: pedido.estado,
                        referencia: pedido.referencia
                    }
                    : null,

                itens: itens.map(item => ({
                    id: Number(item.id),
                    item_cardapio_id: Number(item.item_cardapio_id),
                    nome: item.nome_produto,
                    quantidade: Number(item.quantidade),
                    preco: Number(item.preco_unitario),
                    subtotal: Number(item.subtotal),
                    observacao: item.observacao
                }))
            }
        });

    } catch (error) {
        console.error('Erro ao buscar pedido:', error);

        return res.status(500).json({
            message: 'Erro interno ao consultar o pedido.'
        });

    } finally {
        if (conexao) {
            conexao.release();
        }
    }
}

// ============================================================
// LISTAR PEDIDOS DO COMÉRCIO
// ============================================================

export async function listarPedidosComercio(req, res) {
    let conexao;

    try {
        const comercioId = Number(req.usuario?.comercio_id);

        if (
            req.usuario?.papel !== 'COMERCIO' ||
            !Number.isSafeInteger(comercioId) ||
            comercioId <= 0
        ) {
            return res.status(403).json({
                message: 'Acesso permitido somente ao comércio autenticado.'
            });
        }

        conexao = await db.getConnection();

        // ====================================================
        // 1. BUSCAR PEDIDOS
        // ====================================================

        const pedidos = await conexao.query(
            `
            SELECT
                p.id,
                p.status,
                p.forma_pagamento,
                p.troco_para,

                p.subtotal,
                p.taxa_entrega,
                p.valor_total,

                p.taxa_plataforma_percentual,
                p.taxa_plataforma_valor,
                p.taxa_pagamento_percentual,
                p.taxa_pagamento_valor,
                p.valor_liquido_comercio,

                p.observacao,
                p.motivo_recusa,
                p.criado_em,

                c.nome AS nome_cliente,
                c.telefone AS telefone_cliente,
                c.foto AS foto_cliente,

                dc.nome_comercio,
                dc.logo AS logo_comercio,

                NULL AS nome_endereco,

                ep.cep,
                ep.endereco,
                ep.numero,
                ep.complemento,
                ep.bairro,
                ep.cidade,
                ep.estado,
                ep.referencia,

                e.codigo_retirada

            FROM pedidos p

            LEFT JOIN clientes c
                ON c.id = p.cliente_id

            LEFT JOIN dados_comercio dc
                ON dc.comercio_id = p.comercio_id

            LEFT JOIN enderecos_pedido ep
                ON ep.pedido_id = p.id

            LEFT JOIN entregas e
                ON e.pedido_id = p.id

            WHERE p.comercio_id = ?

            ORDER BY p.criado_em DESC, p.id DESC
            `,
            [comercioId]
        );

        if (pedidos.length === 0) {
            return res.status(200).json({
                message: 'Nenhum pedido encontrado.',
                pedidos: []
            });
        }

        // ====================================================
        // 2. BUSCAR ITENS DOS PEDIDOS
        // ====================================================

        const idsPedidos = pedidos.map(
            pedido => Number(pedido.id)
        );

        const placeholders = idsPedidos.map(() => '?').join(',');

        const itens = await conexao.query(
            `
            SELECT
                id,
                pedido_id,
                item_cardapio_id,
                nome_produto,
                quantidade,
                preco_unitario,
                subtotal,
                observacao

            FROM itens_pedido

            WHERE pedido_id IN (${placeholders})

            ORDER BY id ASC
            `,
            idsPedidos
        );

        // ====================================================
        // 3. ORGANIZAR ITENS POR PEDIDO
        // ====================================================

        const itensPorPedido = new Map();

        for (const item of itens) {
            const pedidoId = Number(item.pedido_id);

            if (!itensPorPedido.has(pedidoId)) {
                itensPorPedido.set(pedidoId, []);
            }

            itensPorPedido.get(pedidoId).push({
                id: Number(item.id),
                item_cardapio_id: Number(item.item_cardapio_id),
                nome: item.nome_produto,
                quantidade: Number(item.quantidade),
                preco: Number(item.preco_unitario),
                subtotal: Number(item.subtotal),
                observacao: item.observacao
            });
        }

        // ====================================================
        // 4. MONTAR RESPOSTA
        // ====================================================

        const resultado = pedidos.map(pedido => {
            const possuiEndereco = pedido.endereco !== null;

            return {
                id: Number(pedido.id),
                status: pedido.status,
                forma_pagamento: pedido.forma_pagamento,

                troco_para: pedido.troco_para !== null
                    ? Number(pedido.troco_para)
                    : null,

                subtotal: Number(pedido.subtotal),
                taxa_entrega: Number(pedido.taxa_entrega),
                valor_total: Number(pedido.valor_total),

                ...mapearFinanceiro(pedido),

                observacao: pedido.observacao,
                motivo_recusa: pedido.motivo_recusa ?? null,
                criado_em: pedido.criado_em,

                nome_cliente: pedido.nome_cliente ?? 'Cliente',
                telefone_cliente: pedido.telefone_cliente ?? '',
                foto_cliente: pedido.foto_cliente ?? null,

                nome_comercio: pedido.nome_comercio ?? 'Comércio',
                logo_comercio: pedido.logo_comercio,

                codigo_retirada: pedido.codigo_retirada ?? null,

                endereco: possuiEndereco
                    ? {
                        nome_endereco: null,
                        cep: pedido.cep,
                        endereco: pedido.endereco,
                        numero: pedido.numero,
                        complemento: pedido.complemento,
                        bairro: pedido.bairro,
                        cidade: pedido.cidade,
                        estado: pedido.estado,
                        referencia: pedido.referencia
                    }
                    : null,

                itens: itensPorPedido.get(Number(pedido.id)) ?? []
            };
        });

        return res.status(200).json({
            message: 'Pedidos encontrados.',
            pedidos: resultado
        });

    } catch (error) {
        console.error(
            'Erro ao listar pedidos do comércio:',
            error
        );

        return res.status(500).json({
            message: 'Erro interno ao consultar os pedidos.'
        });

    } finally {
        if (conexao) {
            conexao.release();
        }
    }
}

// ============================================================
// CANCELAR PEDIDO (COMÉRCIO OU CLIENTE)
// PATCH /api/pedidos/:id/cancelar
// ============================================================

export async function cancelarPedido(req, res) {
    let conexao;
    let transacaoIniciada = false;

    try {
        const pedidoId = Number(req.params.id);
        const usuarioId = Number(
            req.usuario?.id ?? req.usuario?.usuario_id ?? req.usuario?.sub
        );
        let clienteId = Number(req.usuario?.cliente_id);
        let comercioId = Number(req.usuario?.comercio_id);
        const papel = String(
            req.usuario?.papel ?? req.usuario?.tipo ?? req.usuario?.role ?? ''
        )
            .trim()
            .toUpperCase();

        if (!Number.isSafeInteger(pedidoId) || pedidoId <= 0) {
            return res.status(400).json({
                message: 'ID do pedido inválido.'
            });
        }

        if (!Number.isSafeInteger(usuarioId) || usuarioId <= 0) {
            return res.status(401).json({
                message: 'Usuário não autenticado.'
            });
        }

        const motivoRecebido =
            req.body?.motivo_cancelamento ??
            req.body?.motivo_recusa ??
            req.body?.motivo;

        if (
            typeof motivoRecebido !== 'string' ||
            motivoRecebido.trim().length === 0
        ) {
            return res.status(400).json({
                message: 'Informe o motivo do cancelamento.'
            });
        }

        const motivoLimpo = motivoRecebido.trim();

        if (motivoLimpo.length > 500) {
            return res.status(400).json({
                message: 'O motivo do cancelamento deve ter no máximo 500 caracteres.'
            });
        }

        conexao = await db.getConnection();

        // Fallback caso o JWT não traga cliente_id ou comercio_id diretamente
        if (papel === 'CLIENTE' && (!Number.isSafeInteger(clienteId) || clienteId <= 0)) {
            const clientes = await conexao.query(
                `SELECT id FROM clientes WHERE usuario_id = ? LIMIT 1`,
                [usuarioId]
            );
            if (clientes.length > 0) {
                clienteId = Number(clientes[0].id);
            } else {
                clienteId = usuarioId;
            }
        }

        if (papel === 'COMERCIO' && (!Number.isSafeInteger(comercioId) || comercioId <= 0)) {
            const comercios = await conexao.query(
                `SELECT id FROM comercios WHERE usuario_id = ? LIMIT 1`,
                [usuarioId]
            );
            if (comercios.length > 0) {
                comercioId = Number(comercios[0].id);
            }
        }

        const ehComercio =
            papel === 'COMERCIO' &&
            Number.isSafeInteger(comercioId) &&
            comercioId > 0;

        const ehCliente =
            (papel === 'CLIENTE' || papel === 'USUARIO' || papel === '') &&
            Number.isSafeInteger(clienteId) &&
            clienteId > 0;

        if (!ehComercio && !ehCliente) {
            return res.status(403).json({
                message: 'Apenas o cliente ou o comércio pode cancelar um pedido.'
            });
        }

        await conexao.beginTransaction();
        transacaoIniciada = true;

        // ====================================================
        // 1. LOCALIZAR E BLOQUEAR O PEDIDO
        // ====================================================

        const pedidos = await conexao.query(
            `
            SELECT
                id,
                cliente_id,
                comercio_id,
                status
            FROM pedidos
            WHERE id = ?
            LIMIT 1
            FOR UPDATE
            `,
            [pedidoId]
        );

        if (pedidos.length === 0) {
            throw Object.assign(
                new Error('Pedido não encontrado.'),
                { status: 404 }
            );
        }

        const pedido = pedidos[0];

        // ====================================================
        // 2. VALIDAR VÍNCULO DO USUÁRIO COM O PEDIDO
        // ====================================================

        if (ehComercio && Number(pedido.comercio_id) !== comercioId) {
            throw Object.assign(
                new Error('Este pedido não pertence ao seu comércio.'),
                { status: 403 }
            );
        }

        // Aceita tanto pedidos.cliente_id === clienteId quanto pedidos.cliente_id === usuarioId
        if (
            ehCliente &&
            Number(pedido.cliente_id) !== clienteId &&
            Number(pedido.cliente_id) !== usuarioId
        ) {
            throw Object.assign(
                new Error('Este pedido não pertence à sua conta.'),
                { status: 403 }
            );
        }

        // ====================================================
        // 3. VALIDAR STATUS PERMITIDO PARA CANCELAMENTO
        // ====================================================

        const statusAtual = pedido.status;

        if (statusAtual === 'CANCELADO') {
            throw Object.assign(
                new Error('Este pedido já foi cancelado.'),
                { status: 409 }
            );
        }

        if (statusAtual === 'CONCLUIDO') {
            throw Object.assign(
                new Error('Não é possível cancelar um pedido já concluído.'),
                { status: 409 }
            );
        }

        if (ehCliente) {
            const statusPermitidosCliente = [
                'PENDENTE',
                'ACEITO',
                'EM_PREPARO',
                'PRONTO',
                'SAIU_PARA_ENTREGA'
            ];

            if (!statusPermitidosCliente.includes(statusAtual)) {
                throw Object.assign(
                    new Error(
                        `Não é possível cancelar um pedido com status ${statusAtual}.`
                    ),
                    { status: 409 }
                );
            }
        }

        if (ehComercio) {
            const statusPermitidosComercio = [
                'PENDENTE',
                'ACEITO',
                'EM_PREPARO',
                'PRONTO'
            ];

            if (!statusPermitidosComercio.includes(statusAtual)) {
                throw Object.assign(
                    new Error(
                        `Não é possível cancelar um pedido com status ${statusAtual}.`
                    ),
                    { status: 409 }
                );
            }
        }

        // ====================================================
        // 4. VERIFICAR E CANCELAR ENTREGA ASSOCIADA (SE EXISTIR)
        // ====================================================

        const entregas = await conexao.query(
            `
            SELECT
                id,
                status
            FROM entregas
            WHERE pedido_id = ?
            LIMIT 1
            FOR UPDATE
            `,
            [pedidoId]
        );

        if (entregas.length > 0) {
            const entrega = entregas[0];

            if (entrega.status === 'CONCLUIDA') {
                throw Object.assign(
                    new Error(
                        'Não é possível cancelar o pedido pois a entrega já foi concluída.'
                    ),
                    { status: 409 }
                );
            }

            if (ehComercio && entrega.status === 'SAIU_PARA_ENTREGA') {
                throw Object.assign(
                    new Error(
                        'Não é possível cancelar o pedido pois a entrega já foi retirada pelo entregador.'
                    ),
                    { status: 409 }
                );
            }

            if (entrega.status !== 'CANCELADA') {
                await conexao.query(
                    `
                    UPDATE entregas
                    SET
                        status = 'CANCELADA',
                        motivo_cancelamento = ?
                    WHERE id = ?
                    `,
                    [
                        ehComercio
                            ? `Cancelado pelo comércio: ${motivoLimpo}`
                            : `Cancelado pelo cliente: ${motivoLimpo}`,
                        Number(entrega.id)
                    ]
                );
            }
        }

        // ====================================================
        // 5. ATUALIZAR PEDIDO PARA CANCELADO
        // ====================================================

        const autorTexto = ehComercio ? 'COMÉRCIO' : 'CLIENTE';
        const motivoFormatado = `Cancelado pelo ${autorTexto}: ${motivoLimpo}`;

        await conexao.query(
            `
            UPDATE pedidos
            SET
                status = 'CANCELADO',
                motivo_recusa = ?
            WHERE id = ?
            `,
            [motivoFormatado, pedidoId]
        );

        // ====================================================
        // 6. NOTIFICAR E ENCERRAR CHAT DO PEDIDO (SE EXISTIR)
        // ====================================================

        const chats = await conexao.query(
            `
            SELECT
                id,
                status
            FROM chat
            WHERE pedido_id = ?
            LIMIT 1
            FOR UPDATE
            `,
            [pedidoId]
        );

        if (chats.length > 0) {
            const chat = chats[0];
            const chatId = Number(chat.id);

            const mensagemSistema = ehComercio
                ? `Pedido cancelado pelo comércio. Motivo: ${motivoLimpo}`
                : `Pedido cancelado pelo cliente. Motivo: ${motivoLimpo}`;

            await conexao.query(
                `
                INSERT INTO mensagem_chat (
                    chat_id,
                    remetente_usuario_id,
                    remetente_tipo,
                    mensagem,
                    tipo_mensagem
                )
                VALUES (?, ?, ?, ?, 'SISTEMA')
                `,
                [
                    chatId,
                    usuarioId,
                    autorTexto,
                    mensagemSistema
                ]
            );

            if (chat.status === 'ABERTO') {
                await conexao.query(
                    `
                    UPDATE chat
                    SET
                        status = 'ENCERRADO',
                        encerrado_em = NOW()
                    WHERE id = ?
                    `,
                    [chatId]
                );
            }
        }

        // ====================================================
        // 7. CONFIRMAR TRANSAÇÃO
        // ====================================================

        await conexao.commit();
        transacaoIniciada = false;

        return res.status(200).json({
            sucesso: true,
            message: 'Pedido cancelado com sucesso.',
            pedido: {
                id: pedidoId,
                status_anterior: statusAtual,
                status_atual: 'CANCELADO',
                cancelado_por: autorTexto,
                motivo_cancelamento: motivoLimpo,
                motivo_recusa: motivoFormatado
            }
        });

    } catch (error) {
        if (conexao && transacaoIniciada) {
            await conexao.rollback();
            transacaoIniciada = false;
        }

        console.error('Erro ao cancelar pedido:', error);

        return res.status(error.status || 500).json({
            message: error.status
                ? error.message
                : 'Erro interno ao cancelar o pedido.'
        });

    } finally {
        if (conexao) {
            conexao.release();
        }
    }
}

// ============================================================
// ATUALIZAR STATUS DO PEDIDO
// ============================================================

export async function atualizarStatusPedido(req, res) {
    let conexao;
    let transacaoIniciada = false;

    try {
        const comercioId = Number(req.usuario?.comercio_id);
        const pedidoId = Number(req.params.id);

        const { status } = req.body;

        if (
            req.usuario?.papel !== 'COMERCIO' ||
            !Number.isSafeInteger(comercioId) ||
            comercioId <= 0
        ) {
            return res.status(403).json({
                message: 'Acesso permitido somente ao comércio autenticado.'
            });
        }

        if (!Number.isSafeInteger(pedidoId) || pedidoId <= 0) {
            return res.status(400).json({
                message: 'ID do pedido inválido.'
            });
        }

        const statusSolicitado = status === 'RECUSADO'
            ? 'CANCELADO'
            : status;

        const transicoesPermitidas = {
            ACEITO: ['PENDENTE'],
            CANCELADO: ['PENDENTE'],
            PRONTO: ['ACEITO', 'EM_PREPARO']
        };

        if (
            typeof statusSolicitado !== 'string' ||
            !Object.hasOwn(transicoesPermitidas, statusSolicitado)
        ) {
            return res.status(400).json({
                message: 'Status solicitado inválido.'
            });
        }

        conexao = await db.getConnection();

        await conexao.beginTransaction();
        transacaoIniciada = true;

        // ====================================================
        // 1. LOCALIZAR PEDIDO DO COMÉRCIO
        // ====================================================

        const pedidos = await conexao.query(
            `
            SELECT
                id,
                cliente_id,
                comercio_id,
                status

            FROM pedidos

            WHERE id = ?
              AND comercio_id = ?

            LIMIT 1
            FOR UPDATE
            `,
            [pedidoId, comercioId]
        );

        if (pedidos.length === 0) {
            throw Object.assign(
                new Error('Pedido não encontrado para este comércio.'),
                { status: 404 }
            );
        }

        const pedido = pedidos[0];

        // ====================================================
        // 2. VALIDAR TRANSIÇÃO
        // ====================================================

        const statusAtual = pedido.status;
        const statusPermitidos = transicoesPermitidas[statusSolicitado];

        if (!statusPermitidos.includes(statusAtual)) {
            throw Object.assign(
                new Error(
                    `Não é possível alterar o pedido de ${statusAtual} para ${statusSolicitado}.`
                ),
                { status: 409 }
            );
        }

        let entregaCriada = null;

        // ====================================================
        // 3. SE O PEDIDO FICAR PRONTO, CRIAR ENTREGA
        // ====================================================

        if (statusSolicitado === 'PRONTO') {

            // 3.1. Buscar endereço do comércio

            const enderecosComercio = await conexao.query(
                `
                SELECT id

                FROM dados_comercio

                WHERE comercio_id = ?

                LIMIT 1
                FOR UPDATE
                `,
                [comercioId]
            );

            if (enderecosComercio.length === 0) {
                throw Object.assign(
                    new Error(
                        'O comércio ainda não possui endereço cadastrado. Cadastre o endereço antes de disponibilizar a entrega.'
                    ),
                    { status: 400 }
                );
            }

            const enderecoComercioId = Number(
                enderecosComercio[0].id
            );

            // 3.2. Buscar endereço copiado do cliente

            const enderecosCliente = await conexao.query(
                `
                SELECT id

                FROM enderecos_pedido

                WHERE pedido_id = ?

                LIMIT 1
                FOR UPDATE
                `,
                [pedidoId]
            );

            if (enderecosCliente.length === 0) {
                throw Object.assign(
                    new Error(
                        'O endereço de entrega do cliente não foi encontrado no pedido.'
                    ),
                    { status: 400 }
                );
            }

            const enderecoClienteId = Number(
                enderecosCliente[0].id
            );

            // 3.3. Verificar entrega existente

            const entregasExistentes = await conexao.query(
                `
                SELECT id

                FROM entregas

                WHERE pedido_id = ?

                LIMIT 1
                FOR UPDATE
                `,
                [pedidoId]
            );

            if (entregasExistentes.length > 0) {
                throw Object.assign(
                    new Error(
                        'Já existe uma entrega cadastrada para este pedido.'
                    ),
                    { status: 409 }
                );
            }

            // 3.4. Gerar códigos

            const {
                codigoRetirada,
                codigoEntrega
            } = gerarCodigosEntrega();

            // 3.5. Criar entrega

            const resultadoEntrega = await conexao.query(
                `
                INSERT INTO entregas (
                    pedido_id,
                    comercio_id,
                    cliente_id,
                    entregador_id,

                    endereco_comercio_id,
                    endereco_cliente_id,

                    status,

                    codigo_retirada,
                    codigo_entrega,

                    disponibilizada_em
                )

                VALUES (
                    ?, ?, ?, NULL,
                    ?, ?,
                    'AGUARDANDO_ENTREGADOR',
                    ?, ?,
                    NOW()
                )
                `,
                [
                    pedidoId,
                    comercioId,
                    Number(pedido.cliente_id),
                    enderecoComercioId,
                    enderecoClienteId,
                    codigoRetirada,
                    codigoEntrega
                ]
            );

            entregaCriada = {
                id: Number(resultadoEntrega.insertId),
                status: 'AGUARDANDO_ENTREGADOR'
            };
        }

        // ====================================================
        // 4. ATUALIZAR STATUS DO PEDIDO
        // ====================================================

        await conexao.query(
            `
            UPDATE pedidos

            SET status = ?

            WHERE id = ?
              AND comercio_id = ?
            `,
            [
                statusSolicitado,
                pedidoId,
                comercioId
            ]
        );

        // ====================================================
        // 5. CONFIRMAR TRANSAÇÃO
        // ====================================================

        await conexao.commit();
        transacaoIniciada = false;

        return res.status(200).json({
            sucesso: true,

            message: statusSolicitado === 'PRONTO'
                ? 'Pedido marcado como pronto e entrega disponibilizada.'
                : statusSolicitado === 'CANCELADO'
                    ? 'Pedido cancelado.'
                    : 'Status do pedido atualizado.',

            pedido: {
                id: pedidoId,
                status_anterior: statusAtual,
                status_atual: statusSolicitado
            },

            entrega: entregaCriada
        });

    } catch (error) {
        if (conexao && transacaoIniciada) {
            await conexao.rollback();
            transacaoIniciada = false;
        }

        console.error(
            'Erro ao atualizar status do pedido:',
            error
        );

        return res.status(error.status || 500).json({
            message: error.status
                ? error.message
                : 'Erro interno ao atualizar o pedido.'
        });

    } finally {
        if (conexao) {
            conexao.release();
        }
    }
}

// ============================================================
// LISTAR HISTÓRICO DE PEDIDOS
// ============================================================

export async function listarHistoricoPedidos(req, res) {
    try {
        const clienteId = Number(req.usuario?.cliente_id);

        if (!Number.isSafeInteger(clienteId) || clienteId <= 0) {
            return res.status(401).json({
                message: 'Cliente não autenticado.'
            });
        }

        // ====================================================
        // 1. BUSCAR PEDIDOS DO CLIENTE
        // ====================================================

        const pedidos = await db.query(
            `
            SELECT
                p.id,
                p.status,
                p.forma_pagamento,

                p.subtotal,
                p.taxa_entrega,
                p.valor_total,

                p.taxa_plataforma_percentual,
                p.taxa_plataforma_valor,
                p.taxa_pagamento_percentual,
                p.taxa_pagamento_valor,
                p.valor_liquido_comercio,

                p.motivo_recusa,
                p.criado_em,

                dc.nome_comercio,
                dc.logo AS logo_comercio,

                ap.nota AS avaliacao_nota,
                ap.comentario AS avaliacao_comentario,
                ap.criado_em AS avaliacao_criada_em

            FROM pedidos p

            LEFT JOIN dados_comercio dc
                ON dc.comercio_id = p.comercio_id

            LEFT JOIN avaliacoes_pedido ap
                ON ap.pedido_id = p.id
                AND ap.cliente_id = p.cliente_id

            WHERE p.cliente_id = ?

            ORDER BY p.criado_em DESC
            `,
            [clienteId]
        );

        if (pedidos.length === 0) {
            return res.status(200).json({
                message: 'Nenhum pedido encontrado.',
                pedidos: []
            });
        }

        // ====================================================
        // 2. BUSCAR ITENS DOS PEDIDOS
        // ====================================================

        const idsPedidos = pedidos.map(
            pedido => Number(pedido.id)
        );

        const placeholders = idsPedidos.map(() => '?').join(', ');

        const itens = await db.query(
            `
            SELECT
                id,
                pedido_id,
                item_cardapio_id,
                nome_produto,
                quantidade,
                preco_unitario,
                subtotal,
                observacao

            FROM itens_pedido

            WHERE pedido_id IN (${placeholders})

            ORDER BY id ASC
            `,
            idsPedidos
        );

        // ====================================================
        // 3. AGRUPAR PRODUTOS POR PEDIDO
        // ====================================================

        const itensPorPedido = new Map();

        for (const item of itens) {
            const pedidoId = Number(item.pedido_id);

            if (!itensPorPedido.has(pedidoId)) {
                itensPorPedido.set(pedidoId, []);
            }

            itensPorPedido.get(pedidoId).push({
                id: Number(item.id),
                item_cardapio_id: Number(item.item_cardapio_id),
                nome: item.nome_produto,
                quantidade: Number(item.quantidade),
                preco: Number(item.preco_unitario),
                subtotal: Number(item.subtotal),
                observacao: item.observacao
            });
        }

        // ====================================================
        // 4. MONTAR HISTÓRICO
        // ====================================================

        const historico = pedidos.map(pedido => {
            const itensPedido =
                itensPorPedido.get(Number(pedido.id)) ?? [];

            return {
                id: Number(pedido.id),
                status: pedido.status,
                forma_pagamento: pedido.forma_pagamento,

                subtotal: Number(pedido.subtotal),
                taxa_entrega: Number(pedido.taxa_entrega),
                valor_total: Number(pedido.valor_total),

                ...mapearFinanceiro(pedido),

                motivo_recusa: pedido.motivo_recusa ?? null,
                criado_em: pedido.criado_em,

                nome_comercio: pedido.nome_comercio,
                logo_comercio: pedido.logo_comercio,

                avaliacao: pedido.avaliacao_nota !== null
                    ? {
                        nota: Number(pedido.avaliacao_nota),
                        comentario: pedido.avaliacao_comentario,
                        criado_em: pedido.avaliacao_criada_em
                    }
                    : null,

                itens: itensPedido
            };
        });

        return res.status(200).json({
            message: 'Histórico de pedidos encontrado.',
            pedidos: historico
        });

    } catch (error) {
        console.error(
            'Erro ao listar histórico de pedidos:',
            error
        );

        return res.status(500).json({
            message: 'Erro ao buscar histórico de pedidos.'
        });
    }
}