// ================================================================
// IMPORTS
// ================================================================

import { db } from '../../configBancoDeDados/database.js';


// ================================================================
// HELPERS DE DATA/HORA OFICIAL DE BRASÍLIA (AMERICA/SAO_PAULO)
// ================================================================

function obterDataHoraBrasilia() {
    const agora = new Date();

    const formatador = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/Sao_Paulo',
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
    });

    const partes = formatador.formatToParts(agora);
    const mapa = {};
    for (const p of partes) {
        mapa[p.type] = p.value;
    }

    const diasMap = {
        Sun: 'DOMINGO',
        Mon: 'SEGUNDA',
        Tue: 'TERCA',
        Wed: 'QUARTA',
        Thu: 'QUINTA',
        Fri: 'SEXTA',
        Sat: 'SABADO',
    };

    const diaSemana = diasMap[mapa.weekday];
    const hora = Number(mapa.hour === '24' ? 0 : mapa.hour);
    const minuto = Number(mapa.minute);
    const segundo = Number(mapa.second);

    return {
        diaSemana,
        minutosTotais: hora * 60 + minuto,
        horaFormatada: `${String(hora).padStart(2, '0')}:${String(minuto).padStart(2, '0')}:${String(segundo).padStart(2, '0')}`,
    };
}

function horaStringParaMinutos(horaStr) {
    if (!horaStr) return 0;
    const [h, m] = String(horaStr).split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
}


// ================================================================
// SALVAR PRIMEIRO ACESSO DO COMÉRCIO
// ================================================================

export async function salvarPrimeiroAcesso(req, res) {

    let conexao;

    try {

        // ============================================================
        // 1. PEGAR O USUÁRIO DO TOKEN
        // ============================================================

        const usuarioId = req.usuario?.id;

        if (!usuarioId) {

            return res.status(401).json({
                message: 'Usuário não autenticado.'
            });

        }


        // ============================================================
        // 2. ABRIR CONEXÃO COM O BANCO
        // ============================================================

        conexao = await db.getConnection();


        // ============================================================
        // 3. ENCONTRAR O COMÉRCIO DO USUÁRIO
        // ============================================================

        const comercios = await conexao.query(
            `
            SELECT id
            FROM comercios
            WHERE usuario_id = ?
            `,
            [usuarioId]
        );


        if (comercios.length === 0) {

            return res.status(404).json({
                message: 'Comércio não encontrado.'
            });

        }


        const comercioId = comercios[0].id;


        // ============================================================
        // 4. PEGAR OS DADOS ENVIADOS PELO FRONTEND
        // ============================================================

        const {
            nomeComercio,
            categoria,

            banco,
            agencia,
            conta,
            tipoConta,

            cep,
            endereco,
            numero,
            complemento,
            bairro,
            cidade,
            estado,

            horarios
        } = req.body;


        // ============================================================
        // 5. VALIDAR DADOS OBRIGATÓRIOS
        // ============================================================

        if (!nomeComercio || !categoria) {

            return res.status(400).json({
                message: 'Nome do comércio e categoria são obrigatórios.'
            });

        }


        if (
            !cep ||
            !endereco ||
            !numero ||
            !bairro ||
            !cidade ||
            !estado
        ) {

            return res.status(400).json({
                message: 'Os dados de endereço são obrigatórios.'
            });

        }


        // ============================================================
        // 6. PEGAR LOGO E BANNER
        // ============================================================

        let caminhoLogo = null;
        let caminhoBanner = null;


        if (req.files?.logo?.[0]) {

            caminhoLogo =
                `/uploads/comercios/logos/${req.files.logo[0].filename}`;

        }


        if (req.files?.banner?.[0]) {

            caminhoBanner =
                `/uploads/comercios/banners/${req.files.banner[0].filename}`;

        }


        // ============================================================
        // 7. CONVERTER HORÁRIOS
        // ============================================================

        let horariosArray = [];


        if (horarios) {

            try {

                horariosArray = JSON.parse(horarios);

            } catch (error) {

                return res.status(400).json({
                    message: 'Formato dos horários inválido.'
                });

            }

        }


        // ============================================================
        // 8. INICIAR TRANSAÇÃO
        // ============================================================

        await conexao.beginTransaction();


        // ============================================================
        // 9. SALVAR DADOS DO COMÉRCIO
        // ============================================================

        await conexao.query(
            `
            INSERT INTO dados_comercio (

                comercio_id,

                nome_comercio,
                categoria,

                banco,
                agencia,
                conta,
                tipo_conta,

                cep,
                endereco,
                numero,
                complemento,
                bairro,
                cidade,
                estado,

                logo,
                banner,

                aberto

            )

            VALUES (
                ?, ?, ?,
                ?, ?, ?, ?,
                ?, ?, ?, ?, ?, ?, ?,
                ?, ?,
                ?
            )

            ON DUPLICATE KEY UPDATE

                nome_comercio = VALUES(nome_comercio),
                categoria = VALUES(categoria),

                banco = VALUES(banco),
                agencia = VALUES(agencia),
                conta = VALUES(conta),
                tipo_conta = VALUES(tipo_conta),

                cep = VALUES(cep),
                endereco = VALUES(endereco),
                numero = VALUES(numero),
                complemento = VALUES(complemento),
                bairro = VALUES(bairro),
                cidade = VALUES(cidade),
                estado = VALUES(estado),

                logo = COALESCE(VALUES(logo), logo),
                banner = COALESCE(VALUES(banner), banner),

                atualizado_em = CURRENT_TIMESTAMP
            `,
            [

                comercioId,

                nomeComercio,
                categoria,

                banco || null,
                agencia || null,
                conta || null,

                tipoConta
                    ? tipoConta.toUpperCase()
                    : null,

                cep.replace(/\D/g, ''),
                endereco,
                numero,
                complemento || null,
                bairro,
                cidade,
                estado.toUpperCase(),

                caminhoLogo,
                caminhoBanner,

                false

            ]
        );


        // ============================================================
        // 10. REMOVER HORÁRIOS ANTIGOS
        // ============================================================

        await conexao.query(
            `
            DELETE FROM horarios_comercio
            WHERE comercio_id = ?
            `,
            [comercioId]
        );


        // ============================================================
        // 11. SALVAR NOVOS HORÁRIOS
        // ============================================================

        for (const horario of horariosArray) {

            // --------------------------------------------------------
            // Ignorar horário incompleto
            // --------------------------------------------------------

            if (
                !horario.dia ||
                !horario.abertura ||
                !horario.fechamento
            ) {

                continue;

            }


            // --------------------------------------------------------
            // Converter dia para o ENUM do banco
            // --------------------------------------------------------

            const diaSemana =
                horario.dia.toUpperCase();


            // --------------------------------------------------------
            // Inserir horário
            // --------------------------------------------------------

            await conexao.query(
                `
                INSERT INTO horarios_comercio (

                    comercio_id,
                    dia_semana,
                    abertura,
                    fechamento

                )

                VALUES (?, ?, ?, ?)
                `,
                [

                    comercioId,
                    diaSemana,
                    horario.abertura,
                    horario.fechamento

                ]
            );

        }


        // ============================================================
        // 12. FINALIZAR PRIMEIRO ACESSO
        // ============================================================

        await conexao.query(
            `
            UPDATE comercios

            SET primeiro_acesso = FALSE

            WHERE id = ?
            `,
            [comercioId]
        );


        // ============================================================
        // 13. CONFIRMAR TRANSAÇÃO
        // ============================================================

        await conexao.commit();


        // ============================================================
        // 14. RESPONDER AO FRONTEND
        // ============================================================

        return res.status(200).json({

            message: 'Dados do comércio salvos com sucesso.'

        });


    } catch (error) {

        // ============================================================
        // DESFAZER ALTERAÇÕES SE DER ERRO
        // ============================================================

        if (conexao) {

            try {

                await conexao.rollback();

            } catch (rollbackError) {

                console.error(
                    'Erro ao desfazer transação:',
                    rollbackError
                );

            }

        }


        // ============================================================
        // MOSTRAR ERRO NO TERMINAL
        // ============================================================

        console.error(
            'Erro ao salvar primeiro acesso:',
            error
        );


        // ============================================================
        // RESPONDER ERRO
        // ============================================================

        return res.status(500).json({

            message:
                'Erro interno ao salvar os dados do comércio.'

        });


    } finally {

        // ============================================================
        // LIBERAR CONEXÃO
        // ============================================================

        if (conexao) {

            conexao.release();

        }

    }

}


// ================================================================
// MOSTRAR E-MAIL DO COMÉRCIO LOGADO
// ================================================================

export async function verEmail(req, res) {
    let conexao;

    try {
        // 1. Identificar o usuário autenticado pelo token
        const usuarioId = req.usuario?.id;

        if (!usuarioId) {
            return res.status(401).json({
                sucesso: false,
                mensagem: 'Usuário não autenticado.'
            });
        }

        // 2. Abrir conexão com o banco
        conexao = await db.getConnection();

        // 3. Buscar o e-mail do usuário associado ao comércio
        const resultado = await conexao.query(
            `
            SELECT u.email
            FROM comercios AS c
            INNER JOIN usuarios AS u
                ON u.id = c.usuario_id
            WHERE c.usuario_id = ?
            LIMIT 1
            `,
            [usuarioId]
        );

        // 4. Verificar se encontrou o e-mail
        if (resultado.length === 0) {
            return res.status(404).json({
                sucesso: false,
                mensagem: 'Comércio ou e-mail não encontrado.'
            });
        }

        // 5. Retornar o e-mail ao frontend
        return res.status(200).json({
            sucesso: true,
            email: resultado[0].email
        });

    } catch (erro) {
        console.error('Erro ao buscar e-mail:', erro);

        return res.status(500).json({
            sucesso: false,
            mensagem: 'Erro ao consultar o e-mail do comércio.'
        });

    } finally {
        if (conexao) {
            conexao.release();
        }
    }
}


// ================================================================
// BUSCAR HORÁRIOS E STATUS DO COMÉRCIO LOGADO (PAINEL WEB)
// ================================================================

export async function buscarHorariosComercio(req, res) {
    let conexao;

    try {
        const usuarioId = req.usuario?.id;

        if (!usuarioId) {
            return res.status(401).json({
                message: 'Usuário não autenticado.',
            });
        }

        conexao = await db.getConnection();

        const comercios = await conexao.query(
            `
            SELECT c.id, dc.aberto
            FROM comercios c
            INNER JOIN dados_comercio dc ON dc.comercio_id = c.id
            WHERE c.usuario_id = ?
            LIMIT 1
            `,
            [usuarioId]
        );

        if (comercios.length === 0) {
            return res.status(404).json({
                message: 'Comércio não encontrado.',
            });
        }

        const comercio = comercios[0];

        const horarios = await conexao.query(
            `
            SELECT id, dia_semana, abertura, fechamento
            FROM horarios_comercio
            WHERE comercio_id = ?
            ORDER BY FIELD(
                dia_semana,
                'SEGUNDA','TERCA','QUARTA','QUINTA','SEXTA','SABADO','DOMINGO'
            ), abertura
            `,
            [comercio.id]
        );

        return res.status(200).json({
            aberto: Boolean(comercio.aberto),
            horarios,
        });
    } catch (error) {
        console.error('Erro ao buscar horários do comércio:', error);
        return res.status(500).json({
            message: 'Erro interno ao buscar horários.',
        });
    } finally {
        if (conexao) conexao.release();
    }
}


// ================================================================
// SALVAR HORÁRIOS DE FUNCIONAMENTO (PAINEL WEB)
// ================================================================

export async function salvarHorariosComercio(req, res) {
    let conexao;

    try {
        const usuarioId = req.usuario?.id;

        if (!usuarioId) {
            return res.status(401).json({
                message: 'Usuário não autenticado.',
            });
        }

        const { aberto, horarios } = req.body;

        conexao = await db.getConnection();

        const comercios = await conexao.query(
            `
            SELECT id
            FROM comercios
            WHERE usuario_id = ?
            LIMIT 1
            `,
            [usuarioId]
        );

        if (comercios.length === 0) {
            return res.status(404).json({
                message: 'Comércio não encontrado.',
            });
        }

        const comercioId = comercios[0].id;

        await conexao.beginTransaction();

        if (typeof aberto !== 'undefined') {
            await conexao.query(
                `
                UPDATE dados_comercio
                SET aberto = ?, atualizado_em = CURRENT_TIMESTAMP
                WHERE comercio_id = ?
                `,
                [Boolean(aberto), comercioId]
            );
        }

        // Remove todos os horários antigos (dias sem registro = fechado)
        await conexao.query(
            `
            DELETE FROM horarios_comercio
            WHERE comercio_id = ?
            `,
            [comercioId]
        );

        // Insere apenas os dias ativos enviados pelo frontend
        if (Array.isArray(horarios)) {
            for (const item of horarios) {
                if (!item.dia_semana || !item.abertura || !item.fechamento) {
                    continue;
                }

                await conexao.query(
                    `
                    INSERT INTO horarios_comercio (
                        comercio_id,
                        dia_semana,
                        abertura,
                        fechamento
                    )
                    VALUES (?, ?, ?, ?)
                    `,
                    [
                        comercioId,
                        String(item.dia_semana).toUpperCase(),
                        item.abertura,
                        item.fechamento,
                    ]
                );
            }
        }

        await conexao.commit();

        return res.status(200).json({
            message: 'Horários de funcionamento salvos com sucesso!',
        });
    } catch (error) {
        if (conexao) {
            try {
                await conexao.rollback();
            } catch (rollbackError) {
                console.error('Erro ao desfazer transação:', rollbackError);
            }
        }

        console.error('Erro ao salvar horários do comércio:', error);
        return res.status(500).json({
            message: 'Erro interno ao salvar horários.',
        });
    } finally {
        if (conexao) conexao.release();
    }
}


// ================================================================
// ALTERNAR STATUS MANUAL ABERTO / FECHADO (BOTÃO HEADER E PAINEL)
// ================================================================

export async function alterarStatusComercio(req, res) {
    let conexao;

    try {
        const usuarioId = req.usuario?.id;

        if (!usuarioId) {
            return res.status(401).json({
                message: 'Usuário não autenticado.',
            });
        }

        const { aberto } = req.body;

        if (typeof aberto === 'undefined') {
            return res.status(400).json({
                message: 'O campo "aberto" é obrigatório.',
            });
        }

        conexao = await db.getConnection();

        const resultado = await conexao.query(
            `
            UPDATE dados_comercio dc
            INNER JOIN comercios c ON c.id = dc.comercio_id
            SET dc.aberto = ?, dc.atualizado_em = CURRENT_TIMESTAMP
            WHERE c.usuario_id = ?
            `,
            [Boolean(aberto), usuarioId]
        );

        if (resultado.affectedRows === 0) {
            return res.status(404).json({
                message: 'Comércio não encontrado.',
            });
        }

        return res.status(200).json({
            aberto: Boolean(aberto),
            message: Boolean(aberto)
                ? 'Comércio ativado no modo automático.'
                : 'Comércio fechado manualmente.',
        });
    } catch (error) {
        console.error('Erro ao alterar status do comércio:', error);
        return res.status(500).json({
            message: 'Erro interno ao atualizar status do comércio.',
        });
    } finally {
        if (conexao) conexao.release();
    }
}


// ================================================================
// VERIFICAR SE O COMÉRCIO ESTÁ ABERTO AGORA (PÚBLICO - APP FLUTTER)
// ================================================================

export const verificarStatusPublicoComercio = async (req, res) => {
    let conexao;

    try {
        const comercioId = Number(req.params.id);

        if (!comercioId || Number.isNaN(comercioId)) {
            return res.status(400).json({
                sucesso: false,
                mensagem: 'ID do comércio inválido.',
            });
        }

        conexao = await db.getConnection();

        // 1. Verifica se o comércio existe e o status manual em dados_comercio
        const dadosRows = await conexao.query(
            `
            SELECT aberto
            FROM dados_comercio
            WHERE comercio_id = ?
            LIMIT 1
            `,
            [comercioId]
        );

        if (!dadosRows || dadosRows.length === 0) {
            return res.status(404).json({
                sucesso: false,
                mensagem: 'Comércio não encontrado.',
            });
        }

        const abertoManual = Number(dadosRows[0].aberto) === 1;

        // 2. Busca os horários cadastrados na tabela horarios_comercio
        const horariosRows = await conexao.query(
            `
            SELECT dia_semana, abertura, fechamento
            FROM horarios_comercio
            WHERE comercio_id = ?
            ORDER BY FIELD(
                dia_semana,
                'SEGUNDA','TERCA','QUARTA','QUINTA','SEXTA','SABADO','DOMINGO'
            ), abertura ASC
            `,
            [comercioId]
        );

        const horarios = Array.isArray(horariosRows) ? horariosRows : [];

        // 3. Pega o dia e hora oficial de Brasília (America/Sao_Paulo)
        const { diaSemana, minutosTotais, horaFormatada } = obterDataHoraBrasilia();

        // 4. Localiza o expediente cadastrado para o dia de hoje
        const hoje = horarios.find(
            (h) => String(h.dia_semana).toUpperCase() === diaSemana
        );

        let horarioHoje = 'Fechado hoje';
        let dentroDoHorario = false;

        if (hoje && hoje.abertura && hoje.fechamento) {
            const ini = String(hoje.abertura).slice(0, 5);
            const fim = String(hoje.fechamento).slice(0, 5);
            horarioHoje = `${ini} às ${fim}`;

            const minAbertura = horaStringParaMinutos(hoje.abertura);
            const minFechamento = horaStringParaMinutos(hoje.fechamento);

            if (minFechamento >= minAbertura) {
                dentroDoHorario =
                    minutosTotais >= minAbertura && minutosTotais < minFechamento;
            } else {
                // Caso o horário vire a madrugada (ex: 18:00 às 02:00)
                dentroDoHorario =
                    minutosTotais >= minAbertura || minutosTotais < minFechamento;
            }
        }

        // 5. Define o status final e o motivo
        let abertoFinal = false;
        let motivo = 'FECHADO_HOJE';
        let mensagem = 'Fechado hoje.';

        if (!abertoManual) {
            abertoFinal = false;
            motivo = 'FECHADO_MANUALMENTE';
            mensagem = 'Estabelecimento fechado no momento.';
        } else if (!hoje) {
            abertoFinal = false;
            motivo = 'FECHADO_HOJE';
            mensagem = 'Não abre neste dia da semana.';
        } else if (!dentroDoHorario) {
            abertoFinal = false;
            motivo = 'FORA_DO_HORARIO';
            mensagem = `Fechado agora. Horário de hoje: ${horarioHoje}.`;
        } else {
            abertoFinal = true;
            motivo = 'ABERTO';
            mensagem = `Aberto agora (${horarioHoje}).`;
        }

        return res.status(200).json({
            sucesso: true,
            aberto: abertoFinal,
            motivo,
            mensagem,
            dia_atual: diaSemana,
            hora_atual: horaFormatada,
            horario_hoje: horarioHoje,
            horarios,
        });
    } catch (erro) {
        console.error('ERRO AO VERIFICAR STATUS PÚBLICO DO COMÉRCIO:', erro);
        return res.status(500).json({
            sucesso: false,
            mensagem: 'Erro ao consultar horário do comércio.',
        });
    } finally {
        if (conexao) {
            conexao.release();
        }
    }
};