
import { db } from '../../../configBancoDeDados/database.js';

// ================================================================
// ATUALIZAR FOTO DO CLIENTE
// ================================================================

export async function atualizarFotoCliente(req, res) {
  let conexao;

  try {
    const { id } = req.params;

    if (!req.file) {
      return res.status(400).json({
        message: 'Nenhuma foto enviada.'
      });
    }

    const caminhoFoto = `/uploads/clientes/${req.file.filename}`;

    conexao = await db.getConnection();

    const resultado = await conexao.query(
      `UPDATE clientes
       SET foto = ?, atualizado_em = NOW()
       WHERE id = ?`,
      [caminhoFoto, id]
    );

    if (resultado.affectedRows === 0) {
      const [cliente] = await conexao.query(
        'SELECT id FROM clientes WHERE id = ?',
        [id]
      );

      if (!cliente) {
        return res.status(404).json({
          message: 'Cliente não encontrado.'
        });
      }
    }

    return res.status(200).json({
      message: 'Foto atualizada com sucesso!',
      foto: caminhoFoto
    });

  } catch (error) {
    console.error('Erro ao atualizar foto:', error);

    return res.status(500).json({
      message: 'Erro interno ao salvar foto.'
    });

  } finally {
    if (conexao) conexao.release();
  }
}

// ================================================================
// ATUALIZAR DADOS DO CLIENTE
// PUT /api/clientes/:id
// ================================================================

export async function atualizarCliente(req, res) {
    let conexao;

    try {
        const { id } = req.params;
        const { nome, email, telefone } = req.body;

        // ========================================================
        // VALIDAÇÃO DOS CAMPOS
        // ========================================================

        if (!nome || !email || !telefone) {
            return res.status(400).json({
                message: 'Preencha todos os campos.'
            });
        }

        const nomeLimpo = String(nome).trim();
        const emailLimpo = String(email).trim();
        const telefoneLimpo = String(telefone).replace(/\D/g, '');

        if (!nomeLimpo) {
            return res.status(400).json({
                message: 'Informe um nome válido.'
            });
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLimpo)) {
            return res.status(400).json({
                message: 'Informe um e-mail válido.'
            });
        }

        if (
            telefoneLimpo.length !== 10 &&
            telefoneLimpo.length !== 11
        ) {
            return res.status(400).json({
                message: 'Telefone inválido.'
            });
        }

        // ========================================================
        // CONEXÃO E TRANSAÇÃO
        // ========================================================

        conexao = await db.getConnection();

        await conexao.beginTransaction();

        // Busca o usuário relacionado ao cliente
        const clientes = await conexao.query(
            `
            SELECT usuario_id
            FROM clientes
            WHERE id = ?
            `,
            [id]
        );

        if (!clientes || clientes.length === 0) {
            await conexao.rollback();

            return res.status(404).json({
                message: 'Cliente não encontrado.'
            });
        }

        const usuarioId = clientes[0].usuario_id;

        // ========================================================
        // VERIFICA SE O E-MAIL JÁ ESTÁ SENDO UTILIZADO
        // ========================================================

        const emailsExistentes = await conexao.query(
            `
            SELECT id
            FROM usuarios
            WHERE email = ?
              AND id <> ?
            `,
            [emailLimpo, usuarioId]
        );

        if (emailsExistentes.length > 0) {
            await conexao.rollback();

            return res.status(409).json({
                message: 'Este e-mail já está sendo utilizado.'
            });
        }

        // ========================================================
        // ATUALIZA O E-MAIL NA TABELA USUARIOS
        // ========================================================

        await conexao.query(
            `
            UPDATE usuarios
            SET email = ?
            WHERE id = ?
            `,
            [
                emailLimpo,
                usuarioId
            ]
        );

        // ========================================================
        // ATUALIZA NOME E TELEFONE NA TABELA CLIENTES
        // ========================================================

        await conexao.query(
            `
            UPDATE clientes
            SET nome = ?,
                telefone = ?,
                atualizado_em = NOW()
            WHERE id = ?
            `,
            [
                nomeLimpo,
                telefoneLimpo,
                id
            ]
        );

        await conexao.commit();

        return res.status(200).json({
            message: 'Dados atualizados com sucesso!'
        });

    } catch (error) {

        if (conexao) {
            await conexao.rollback();
        }

        console.error(
            'Erro ao atualizar dados do cliente:',
            error
        );

        return res.status(500).json({
            message: 'Erro interno ao atualizar os dados.'
        });

    } finally {

        if (conexao) {
            conexao.release();
        }
    }
}
