import { useEffect, useState } from 'react';
import styles from './entregadorDados.module.css';

type StatusEntregador = 'Aprovado' | 'Suspenso' | 'Inativo';

type Entregador = {
  id: number;
  nome: string;
  documento: string;
  tipo: 'Entregador';
  telefone: string;
  email: string;
  status: StatusEntregador;
  cnh?: string;
  data_nascimento?: string;
  placa?: string;
};

export function EntregadorDados() {
  const [entregadores, setEntregadores] = useState<Entregador[]>([]);
  const [pesquisa, setPesquisa] = useState('');
  const [entregadorSelecionado, setEntregadorSelecionado] =
    useState<Entregador | null>(null);
  const [novoStatus, setNovoStatus] = useState<StatusEntregador>('Aprovado');
  const [motivoAlteracao, setMotivoAlteracao] = useState('');
  const [erroSalvamento, setErroSalvamento] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [paginaAtual, setPaginaAtual] = useState(1);
  const entregadoresPorPagina = 5;

  useEffect(() => {
    async function carregarEntregadores() {
      try {
        const resposta = await fetch(
          'http://localhost:3000/api/admin/entregadores/cadastrados'
        );

        if (!resposta.ok) {
          throw new Error('Erro ao buscar dados dos entregadores');
        }

        const dados = await resposta.json();
        setEntregadores(dados);
      } catch (erro) {
        console.error('Erro ao carregar entregadores:', erro);
      }
    }

    carregarEntregadores();

    const intervalo = setInterval(() => {
      carregarEntregadores();
    }, 2000);

    return () => {
      clearInterval(intervalo);
    };
  }, []);

  function limparDocumento(valor: string) {
    return valor.replace(/\D/g, '');
  }

  const entregadoresFiltrados = entregadores.filter((entregador) => {
    const busca = limparDocumento(pesquisa);

    if (!busca) {
      return true;
    }

    const documento = limparDocumento(entregador.documento);

    return documento.includes(busca);
  });

  const totalPaginas = Math.ceil(
    entregadoresFiltrados.length / entregadoresPorPagina
  );

  const indiceInicial =
    (paginaAtual - 1) * entregadoresPorPagina;

  const entregadoresPagina = entregadoresFiltrados.slice(
    indiceInicial,
    indiceInicial + entregadoresPorPagina
  );

  function pesquisar(valor: string) {
    const valorNumerico = valor.replace(/\D/g, '');

    if (valorNumerico.length > 11) {
      return;
    }

    setPesquisa(valorNumerico);
    setPaginaAtual(1);
  }

  function abrirModal(entregador: Entregador) {
    setEntregadorSelecionado(entregador);
    setNovoStatus(entregador.status);
    setMotivoAlteracao('');
    setErroSalvamento('');
  }

  function fecharModal() {
    setEntregadorSelecionado(null);
    setMotivoAlteracao('');
    setErroSalvamento('');
  }

  function classeStatus(status: StatusEntregador) {
    if (status === 'Aprovado') {
      return styles.aprovado;
    }

    if (status === 'Suspenso') {
      return styles.suspenso;
    }

    return styles.inativo;
  }

  function mapearStatusParaBanco(status: StatusEntregador) {
    if (status === 'Aprovado') return 'APROVADO';
    if (status === 'Suspenso') return 'SUSPENSO';
    return 'INATIVO';
  }

  function tituloMotivo(status: StatusEntregador) {
    if (status === 'Suspenso') return 'Motivo da Suspensão';
    if (status === 'Inativo') return 'Motivo da Inativação';
    return 'Motivo da Aprovação';
  }

  const statusAlterado =
    entregadorSelecionado !== null &&
    novoStatus !== entregadorSelecionado.status;

  const isReativacao =
    entregadorSelecionado?.status === 'Suspenso' &&
    novoStatus === 'Aprovado';

  const exigeMotivo = statusAlterado && novoStatus !== 'Aprovado';

  async function salvarAlteracaoStatus() {
    if (!entregadorSelecionado || salvando) return;
    if (!statusAlterado) return;
    if (exigeMotivo && !motivoAlteracao.trim()) return;

    try {
      setSalvando(true);
      setErroSalvamento('');

      const resposta = await fetch(
        `http://localhost:3000/api/admin/entregadores/${entregadorSelecionado.id}/status`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            status: mapearStatusParaBanco(novoStatus),
            motivo: exigeMotivo
              ? motivoAlteracao.trim()
              : 'Cadastro reativado pela administração.'
          })
        }
      );

      if (!resposta.ok) {
        let mensagemErro = 'Erro ao atualizar status do entregador';
        try {
          const dadosErro = await resposta.json();
          mensagemErro =
            dadosErro?.mensagem || dadosErro?.message || mensagemErro;
        } catch {
          // resposta não veio em JSON
        }
        throw new Error(mensagemErro);
      }

      setEntregadores((listaAtual) =>
        listaAtual.map((item) =>
          item.id === entregadorSelecionado.id
            ? { ...item, status: novoStatus }
            : item
        )
      );

      fecharModal();
    } catch (erro: any) {
      console.error('Erro ao alterar status do entregador:', erro);
      setErroSalvamento(
        erro?.message || 'Erro ao atualizar status do entregador.'
      );
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className={styles.container}>
      <div className={styles.topo}>
        <h1>Entregadores cadastrados</h1>
        <p>Gerencie os entregadores aprovados no sistema.</p>
      </div>

      <div className={styles.pesquisaContainer}>
        <div className={styles.campoPesquisa}>
          <span className={styles.lupa}>🔍</span>

          <input
            type="text"
            value={pesquisa}
            onChange={(event) => pesquisar(event.target.value)}
            placeholder="Digite o CPF..."
            inputMode="numeric"
          />

          {pesquisa && (
            <button
              className={styles.limparPesquisa}
              onClick={() => pesquisar('')}
            >
              ×
            </button>
          )}
        </div>

        <span className={styles.infoPesquisa}>
          {pesquisa.length === 11 && 'CPF'}
        </span>
      </div>

      <div className={styles.lista}>
        <div className={styles.listaHeader}>
          <span>ID</span>
          <span>Nome</span>
          <span>CPF</span>
          <span>Tipo</span>
          <span>Status</span>
          <span></span>
        </div>

        {entregadoresPagina.length > 0 ? (
          entregadoresPagina.map((entregador) => (
            <button
              key={entregador.id}
              className={styles.linha}
              onClick={() => abrirModal(entregador)}
            >
              <span className={styles.id}>#{entregador.id}</span>

              <span className={styles.nome}>{entregador.nome}</span>

              <span className={styles.documento}>{entregador.documento}</span>

              <span className={styles.tipo}>{entregador.tipo}</span>

              <span>
                <span
                  className={`${styles.status} ${classeStatus(
                    entregador.status
                  )}`}
                >
                  <span className={styles.ponto}>●</span>
                  {entregador.status}
                </span>
              </span>

              <span className={styles.seta}>→</span>
            </button>
          ))
        ) : (
          <div className={styles.semResultado}>
            Nenhum entregador encontrado.
          </div>
        )}
      </div>

      {totalPaginas > 1 && (
        <div className={styles.paginacao}>
          <button
            className={styles.paginaSeta}
            disabled={paginaAtual === 1}
            onClick={() => setPaginaAtual(paginaAtual - 1)}
          >
            ←
          </button>

          {Array.from(
            {
              length: totalPaginas
            },
            (_, index) => index + 1
          ).map((pagina) => (
            <button
              key={pagina}
              className={`${styles.pagina} ${
                paginaAtual === pagina ? styles.paginaAtiva : ''
              }`}
              onClick={() => setPaginaAtual(pagina)}
            >
              {pagina}
            </button>
          ))}

          <button
            className={styles.paginaSeta}
            disabled={paginaAtual === totalPaginas}
            onClick={() => setPaginaAtual(paginaAtual + 1)}
          >
            →
          </button>
        </div>
      )}

      {entregadorSelecionado && (
        <div className={styles.modalOverlay} onClick={fecharModal}>
          <div
            className={styles.modal}
            onClick={(event) => event.stopPropagation()}
          >
            <div className={styles.modalTopo}>
              <div>
                <span className={styles.modalCategoria}>
                  {entregadorSelecionado.tipo}
                </span>

                <h2>{entregadorSelecionado.nome}</h2>
              </div>

              <button className={styles.fechar} onClick={fecharModal}>
                ×
              </button>
            </div>

            <div className={styles.informacoes}>
              <div className={styles.informacao}>
                <span>ID</span>
                <strong>#{entregadorSelecionado.id}</strong>
              </div>

              <div className={styles.informacao}>
                <span>Tipo de usuário</span>
                <strong>{entregadorSelecionado.tipo}</strong>
              </div>

              <div className={styles.informacao}>
                <span>CPF</span>
                <strong>{entregadorSelecionado.documento}</strong>
              </div>

              <div className={styles.informacao}>
                <span>CNH</span>
                <strong>{entregadorSelecionado.cnh || 'Não informado'}</strong>
              </div>

              <div className={styles.informacao}>
                <span>Data de nascimento</span>
                <strong>
                  {entregadorSelecionado.data_nascimento || 'Não informado'}
                </strong>
              </div>

              <div className={styles.informacao}>
                <span>Placa</span>
                <strong>{entregadorSelecionado.placa || 'Não informado'}</strong>
              </div>

              <div className={styles.informacao}>
                <span>E-mail</span>
                <strong>{entregadorSelecionado.email}</strong>
              </div>

              <div className={styles.informacao}>
                <span>Telefone</span>
                <strong>{entregadorSelecionado.telefone}</strong>
              </div>

              <div className={styles.informacao}>
                <span>Status atual</span>
                <strong>
                  <span
                    className={`${styles.status} ${classeStatus(
                      entregadorSelecionado.status
                    )}`}
                  >
                    <span className={styles.ponto}>●</span>
                    {entregadorSelecionado.status}
                  </span>
                </strong>
              </div>
            </div>

            {/* CONTROLE DE ALTERAÇÃO DE STATUS */}
            <div
              style={{
                marginTop: '18px',
                paddingTop: '16px',
                borderTop: '1px solid #e5e7eb',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px'
                }}
              >
                <label
                  htmlFor="select-status-entregador"
                  style={{
                    fontSize: '13px',
                    fontWeight: 600,
                    color: '#374151'
                  }}
                >
                  Alterar situação cadastral
                </label>

                <select
                  id="select-status-entregador"
                  value={novoStatus}
                  disabled={salvando}
                  onChange={(event) => {
                    setNovoStatus(event.target.value as StatusEntregador);
                    setMotivoAlteracao('');
                    setErroSalvamento('');
                  }}
                  style={{
                    height: '40px',
                    padding: '0 12px',
                    borderRadius: '8px',
                    border: '1px solid #d1d5db',
                    fontSize: '14px',
                    backgroundColor: '#ffffff',
                    color: '#111827'
                  }}
                >
                  <option value="Aprovado">
                    {entregadorSelecionado.status === 'Suspenso'
                      ? 'Aprovado (Reativar)'
                      : 'Aprovado'}
                  </option>
                  <option value="Suspenso">Suspenso</option>
                  <option value="Inativo">Inativo</option>
                </select>
              </div>

              {exigeMotivo && (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px'
                  }}
                >
                  <label
                    htmlFor="motivo-alteracao-entregador"
                    style={{
                      fontSize: '13px',
                      fontWeight: 600,
                      color:
                        novoStatus === 'Suspenso' ? '#b91c1c' : '#4b5563'
                    }}
                  >
                    {tituloMotivo(novoStatus)} *
                  </label>

                  <textarea
                    id="motivo-alteracao-entregador"
                    rows={3}
                    value={motivoAlteracao}
                    disabled={salvando}
                    onChange={(event) =>
                      setMotivoAlteracao(event.target.value)
                    }
                    placeholder={`Descreva o ${tituloMotivo(
                      novoStatus
                    ).toLowerCase()}...`}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: '1px solid #d1d5db',
                      fontSize: '13.5px',
                      fontFamily: 'inherit',
                      resize: 'vertical'
                    }}
                  />
                </div>
              )}

              {erroSalvamento && (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: '8px',
                    backgroundColor: '#fef2f2',
                    border: '1px solid #fecaca',
                    color: '#b91c1c',
                    fontSize: '13px'
                  }}
                >
                  {erroSalvamento}
                </div>
              )}
            </div>

            <div
              className={styles.modalRodape}
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: '10px',
                marginTop: '16px'
              }}
            >
              <button
                className={styles.botaoFechar}
                onClick={fecharModal}
                disabled={salvando}
              >
                Fechar
              </button>

              {statusAlterado && (
                <button
                  type="button"
                  onClick={salvarAlteracaoStatus}
                  disabled={(exigeMotivo && !motivoAlteracao.trim()) || salvando}
                  style={{
                    padding: '10px 18px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor:
                      novoStatus === 'Aprovado'
                        ? '#16a34a'
                        : novoStatus === 'Suspenso'
                        ? '#bb1121'
                        : '#374151',
                    color: '#ffffff',
                    fontWeight: 600,
                    fontSize: '13.5px',
                    cursor:
                      (exigeMotivo && !motivoAlteracao.trim()) || salvando
                        ? 'not-allowed'
                        : 'pointer',
                    opacity:
                      (exigeMotivo && !motivoAlteracao.trim()) || salvando
                        ? 0.6
                        : 1
                  }}
                >
                  {salvando
                    ? 'Salvando...'
                    : isReativacao
                    ? 'Reativar cadastro'
                    : 'Salvar alteração'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}