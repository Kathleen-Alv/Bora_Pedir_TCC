import {db} from '../../../configBancoDeDados/database.js'; // ajuste o caminho do seu pool de conexão se necessário

export async function buscarGeral(req, res) {
  let conexao;

  try {
    const termoBruto = String(req.query.q ?? '').trim();

    if (!termoBruto) {
      return res.status(200).json({
        comercios: [],
        itens: [],
      });
    }

    const like = `%${termoBruto}%`;
    conexao = await db.getConnection();

    // 1. Buscar comércios aprovados por nome, categoria ou descrição
    const comercios = await conexao.query(
      `
      SELECT
        c.id,
        dc.nome_comercio,
        dc.categoria,
        dc.descricao,
        dc.logo,
        dc.banner,
        dc.aberto,
        dc.bairro,
        dc.cidade,
        ROUND(AVG(ap.nota), 1) AS avaliacao,
        COUNT(ap.id) AS total_avaliacoes
      FROM comercios c
      INNER JOIN dados_comercio dc
        ON dc.comercio_id = c.id
      LEFT JOIN avaliacoes_pedido ap
        ON ap.comercio_id = c.id
      WHERE c.situacao_cadastral = 'APROVADO'
        AND (
          dc.nome_comercio LIKE ?
          OR dc.categoria LIKE ?
          OR dc.descricao LIKE ?
        )
      GROUP BY
        c.id,
        dc.nome_comercio,
        dc.categoria,
        dc.descricao,
        dc.logo,
        dc.banner,
        dc.aberto,
        dc.bairro,
        dc.cidade
      ORDER BY dc.aberto DESC, dc.nome_comercio ASC
      LIMIT 30
      `,
      [like, like, like]
    );

    // 2. Buscar itens disponíveis nos cardápios de todos os comércios aprovados
    const itens = await conexao.query(
      `
      SELECT
        ic.id,
        ic.nome,
        ic.foto,
        ic.preco,
        ic.preco_promocional,
        ic.descricao,
        ic.disponivel,
        cc.id AS categoria_id,
        cc.nome AS categoria_nome,
        c.id AS comercio_id,
        dc.nome_comercio,
        dc.logo AS logo_comercio,
        dc.aberto AS comercio_aberto
      FROM itens_cardapio ic
      INNER JOIN categorias_cardapio cc
        ON cc.id = ic.categoria_id
      INNER JOIN cardapios ca
        ON ca.id = cc.cardapio_id
      INNER JOIN comercios c
        ON c.id = ca.comercio_id
      INNER JOIN dados_comercio dc
        ON dc.comercio_id = c.id
      WHERE c.situacao_cadastral = 'APROVADO'
        AND ic.disponivel = 1
        AND (
          ic.nome LIKE ?
          OR ic.descricao LIKE ?
          OR cc.nome LIKE ?
        )
      ORDER BY dc.aberto DESC, ic.nome ASC
      LIMIT 50
      `,
      [like, like, like]
    );

    return res.status(200).json({
      comercios: comercios.map((c) => ({
        id: Number(c.id),
        nome_comercio: c.nome_comercio,
        categoria: c.categoria,
        descricao: c.descricao,
        logo: c.logo,
        banner: c.banner,
        aberto: Boolean(c.aberto),
        bairro: c.bairro,
        cidade: c.cidade,
        avaliacao: c.avaliacao !== null ? Number(c.avaliacao) : null,
        total_avaliacoes: Number(c.total_avaliacoes ?? 0),
      })),
      itens: itens.map((item) => ({
        id: Number(item.id),
        nome: item.nome,
        foto: item.foto,
        preco: Number(item.preco_promocional ?? item.preco),
        preco_original: Number(item.preco),
        preco_promocional:
          item.preco_promocional !== null
            ? Number(item.preco_promocional)
            : null,
        descricao: item.descricao,
        categoria: item.categoria_nome,
        comercio_id: Number(item.comercio_id),
        nome_comercio: item.nome_comercio,
        logo_comercio: item.logo_comercio,
        comercio_aberto: Boolean(item.comercio_aberto),
      })),
    });
  } catch (error) {
    console.error('Erro na busca geral:', error);
    return res.status(500).json({
      message: 'Erro interno ao realizar a pesquisa.',
    });
  } finally {
    if (conexao) {
      conexao.release();
    }
  }
}