import { useRef, useState } from 'react';
import styles from './primeiroAcessoComercio.module.css';

/* =========================================================
   SERVICE VIACEP (OU IMPORTE DO SEU ARQUIVO DE SERVICE)
========================================================= */

const URL_VIACEP = 'https://viacep.com.br/ws';

export async function buscarCep(cep: string) {
    const cepLimpo = String(cep).replace(/\D/g, '');

    if (cepLimpo.length !== 8) {
        throw new Error('O CEP deve conter 8 números.');
    }

    const resposta = await fetch(`${URL_VIACEP}/${cepLimpo}/json/`);

    if (!resposta.ok) {
        throw new Error('Não foi possível consultar o CEP.');
    }

    const dados = await resposta.json();

    if (dados.erro) {
        throw new Error('CEP não encontrado.');
    }

    return {
        cep: dados.cep,
        endereco: dados.logradouro || '',
        complemento: dados.complemento || '',
        bairro: dados.bairro || '',
        cidade: dados.localidade || '',
        estado: dados.uf || '',
    };
}

/* =========================================================
   TIPOS E CONSTANTES
========================================================= */

type Horario = {
    id: number;
    dia: string;
    abertura: string;
    fechamento: string;
};

const ETAPAS = [
    { numero: 1, titulo: 'Comércio' },
    { numero: 2, titulo: 'Banco' },
    { numero: 3, titulo: 'Endereço' },
    { numero: 4, titulo: 'Imagens' },
];

/* =========================================================
   COMPONENTE
========================================================= */

export function PrimeiroAcessoComercio() {
    const [etapaAtual, setEtapaAtual] = useState(1);
    const [erroValidacao, setErroValidacao] = useState('');
    const [enviando, setEnviando] = useState(false);

    /* DADOS DO COMÉRCIO */
    const [nomeComercio, setNomeComercio] = useState('');
    const [categoria, setCategoria] = useState('');

    /* HORÁRIOS */
    const [horarios, setHorarios] = useState<Horario[]>([
        { id: 1, dia: 'segunda', abertura: '', fechamento: '' },
    ]);

    /* DADOS BANCÁRIOS */
    const [banco, setBanco] = useState('');
    const [agencia, setAgencia] = useState('');
    const [conta, setConta] = useState('');
    const [tipoConta, setTipoConta] = useState('');

    /* ENDEREÇO */
    const [cep, setCep] = useState('');
    const [endereco, setEndereco] = useState('');
    const [numero, setNumero] = useState('');
    const [complemento, setComplemento] = useState('');
    const [bairro, setBairro] = useState('');
    const [cidade, setCidade] = useState('');
    const [estado, setEstado] = useState('');

    /* CONSULTA DE CEP */
    const [consultandoCep, setConsultandoCep] = useState(false);
    const [erroCep, setErroCep] = useState('');

    const requisicaoCep = useRef(0);
    const inputNumeroRef = useRef<HTMLInputElement | null>(null);

    /* IMAGENS */
    const [logo, setLogo] = useState<File | null>(null);
    const [banner, setBanner] = useState<File | null>(null);
    const [logoPreview, setLogoPreview] = useState('');
    const [bannerPreview, setBannerPreview] = useState('');

    /* =========================================================
       CONSULTAR CEP VIA VIACEP
    ========================================================= */

    async function consultarCep(valor: string) {
        const cepLimpo = valor.replace(/\D/g, '').slice(0, 8);

        requisicaoCep.current++;
        const idRequisicao = requisicaoCep.current;

        const cepFormatado =
            cepLimpo.length > 5
                ? `${cepLimpo.slice(0, 5)}-${cepLimpo.slice(5)}`
                : cepLimpo;

        setCep(cepFormatado);
        setErroCep('');
        setErroValidacao('');

        if (cepLimpo.length !== 8) {
            setConsultandoCep(false);
            return;
        }

        setConsultandoCep(true);

        try {
            const dados = await buscarCep(cepLimpo);

            if (idRequisicao !== requisicaoCep.current) return;

            setEndereco(dados.endereco);
            setComplemento(dados.complemento);
            setBairro(dados.bairro);
            setCidade(dados.cidade);
            setEstado(dados.estado);

            setTimeout(() => {
                inputNumeroRef.current?.focus();
            }, 50);
        } catch (erro) {
            if (idRequisicao !== requisicaoCep.current) return;

            setErroCep(
                erro instanceof Error
                    ? erro.message
                    : 'Não foi possível consultar o CEP.'
            );
        } finally {
            if (idRequisicao === requisicaoCep.current) {
                setConsultandoCep(false);
            }
        }
    }

    /* =========================================================
       HORÁRIOS
    ========================================================= */

    function adicionarHorario() {
        setHorarios((atuais) => [
            ...atuais,
            { id: Date.now(), dia: 'segunda', abertura: '', fechamento: '' },
        ]);
    }

    function removerHorario(id: number) {
        setHorarios((atuais) => atuais.filter((h) => h.id !== id));
    }

    function alterarHorario(
        id: number,
        campo: 'dia' | 'abertura' | 'fechamento',
        valor: string
    ) {
        setErroValidacao('');
        setHorarios((atuais) =>
            atuais.map((h) => (h.id === id ? { ...h, [campo]: valor } : h))
        );
    }

    /* =========================================================
       IMAGENS
    ========================================================= */

    function selecionarLogo(evento: React.ChangeEvent<HTMLInputElement>) {
        const arquivo = evento.target.files?.[0];
        if (!arquivo) return;

        setErroValidacao('');
        setLogo(arquivo);
        setLogoPreview(URL.createObjectURL(arquivo));
    }

    function selecionarBanner(evento: React.ChangeEvent<HTMLInputElement>) {
        const arquivo = evento.target.files?.[0];
        if (!arquivo) return;

        setErroValidacao('');
        setBanner(arquivo);
        setBannerPreview(URL.createObjectURL(arquivo));
    }

    /* =========================================================
       VALIDAÇÕES
    ========================================================= */

    function validarEtapa1() {
        if (!nomeComercio.trim()) {
            setErroValidacao('Informe o nome do comércio.');
            return false;
        }
        if (!categoria) {
            setErroValidacao('Selecione uma categoria.');
            return false;
        }
        if (horarios.length === 0) {
            setErroValidacao('Adicione pelo menos um horário.');
            return false;
        }
        for (const horario of horarios) {
            if (!horario.dia || !horario.abertura || !horario.fechamento) {
                setErroValidacao('Preencha todos os campos de horário.');
                return false;
            }
        }
        return true;
    }

    function validarEtapa2() {
        if (!banco) {
            setErroValidacao('Selecione o banco.');
            return false;
        }
        if (!agencia.trim()) {
            setErroValidacao('Informe a agência.');
            return false;
        }
        if (!conta.trim()) {
            setErroValidacao('Informe a conta.');
            return false;
        }
        if (!tipoConta) {
            setErroValidacao('Selecione o tipo da conta.');
            return false;
        }
        return true;
    }

    function validarEtapa3() {
        const cepLimpo = cep.replace(/\D/g, '');

        if (cepLimpo.length !== 8) {
            setErroValidacao('Informe um CEP válido com 8 números.');
            return false;
        }
        if (consultandoCep) {
            setErroValidacao('Aguarde a consulta do CEP terminar.');
            return false;
        }
        if (erroCep) {
            setErroValidacao('Corrija o CEP antes de continuar.');
            return false;
        }
        if (!endereco.trim() || !numero.trim() || !bairro.trim() || !cidade.trim() || !estado) {
            setErroValidacao('Preencha todos os campos obrigatórios do endereço.');
            return false;
        }
        return true;
    }

    /* =========================================================
       NAVEGAÇÃO
    ========================================================= */

    function proximaEtapa() {
        setErroValidacao('');

        if (etapaAtual === 1 && validarEtapa1()) {
            setEtapaAtual(2);
            return;
        }
        if (etapaAtual === 2 && validarEtapa2()) {
            setEtapaAtual(3);
            return;
        }
        if (etapaAtual === 3 && validarEtapa3()) {
            setEtapaAtual(4);
        }
    }

    function etapaAnterior() {
        setErroValidacao('');
        if (etapaAtual > 1) {
            setEtapaAtual((prev) => prev - 1);
        }
    }

    /* =========================================================
       FINALIZAR CADASTRO
    ========================================================= */

    async function finalizarCadastro() {
        setErroValidacao('');

        if (!banner) {
            setErroValidacao('Selecione uma imagem para o banner.');
            return;
        }
        if (!logo) {
            setErroValidacao('Selecione uma imagem para a logo.');
            return;
        }

        const token = localStorage.getItem('token');
        if (!token) {
            alert('Sessão expirada. Faça login novamente.');
            window.location.href = '/login_comercial';
            return;
        }

        const formData = new FormData();
        formData.append('nomeComercio', nomeComercio);
        formData.append('categoria', categoria);
        formData.append('banco', banco);
        formData.append('agencia', agencia);
        formData.append('conta', conta);
        formData.append('tipoConta', tipoConta);
        formData.append('cep', cep.replace(/\D/g, ''));
        formData.append('endereco', endereco);
        formData.append('numero', numero);
        formData.append('complemento', complemento);
        formData.append('bairro', bairro);
        formData.append('cidade', cidade);
        formData.append('estado', estado);
        formData.append('horarios', JSON.stringify(horarios));
        formData.append('logo', logo);
        formData.append('banner', banner);

        setEnviando(true);

        try {
            const resposta = await fetch(
                'http://localhost:3000/api/comercios/primeiro-acesso',
                {
                    method: 'POST',
                    headers: { Authorization: `Bearer ${token}` },
                    body: formData,
                }
            );

            const dados = await resposta.json();

            if (!resposta.ok) {
                setErroValidacao(dados.message || 'Erro ao finalizar cadastro.');
                return;
            }

            alert('Cadastro concluído com sucesso!');
            window.location.href = '/gestao';
        } catch (erro) {
            console.error('Erro ao enviar cadastro:', erro);
            setErroValidacao('Não foi possível conectar ao servidor.');
        } finally {
            setEnviando(false);
        }
    }

    /* =========================================================
       RENDER
    ========================================================= */

    return (
        <div className={styles.container}>
            <div className={styles.card}>
                {/* TOPO COMPACTO */}
              <div className={styles.topo}>
                <div>
                    <span className={styles.badgeTopo}>Primeiro Acesso</span>
                    <h1>Configure seu comércio</h1>
                    <p className={styles.subtituloTopo}>
                        Parabéns pela aprovação do seu cadastro! Estamos muito felizes por
                        você ter escolhido o <strong>Bora Pedir</strong>. Complete os
                        dados abaixo para ativar sua loja.
                    </p>
                </div>
                <span className={styles.contadorEtapa}>
                    {etapaAtual} / {ETAPAS.length}
                </span>
            </div>

                {/* BARRA DE ETAPAS */}
                <div className={styles.etapas}>
                    {ETAPAS.map((item, index) => {
                        const ativa = etapaAtual === item.numero;
                        const concluida = etapaAtual > item.numero;

                        return (
                            <div key={item.numero} className={styles.etapaWrapper}>
                                <div
                                    className={`${styles.etapa} ${
                                        ativa ? styles.etapaAtiva : ''
                                    } ${concluida ? styles.etapaConcluida : ''}`}
                                >
                                    <span>{concluida ? '✓' : item.numero}</span>
                                    <p>{item.titulo}</p>
                                </div>

                                {index < ETAPAS.length - 1 && (
                                    <div
                                        className={`${styles.linha} ${
                                            concluida ? styles.linhaAtiva : ''
                                        }`}
                                    />
                                )}
                            </div>
                        );
                    })}
                </div>

                {/* CONTEÚDO */}
                <div className={styles.conteudo}>
                    {erroValidacao && (
                        <div className={styles.alertaErro}>{erroValidacao}</div>
                    )}

                    {/* =================================================
                        ETAPA 1 - COMÉRCIO E HORÁRIOS
                    ================================================= */}
                    {etapaAtual === 1 && (
                        <form
                            className={styles.form}
                            onSubmit={(e) => {
                                e.preventDefault();
                                proximaEtapa();
                            }}
                        >
                            <div className={styles.gridDoisCampos}>
                                <div className={styles.campo}>
                                    <label>Nome do comércio</label>
                                    <input
                                        type="text"
                                        
                                        value={nomeComercio}
                                        onChange={(e) => {
                                            setErroValidacao('');
                                            setNomeComercio(e.target.value);
                                        }}
                                    />
                                </div>

                                <div className={styles.campo}>
                                    <label>Categoria</label>
                                    <select
                                        value={categoria}
                                        onChange={(e) => {
                                            setErroValidacao('');
                                            setCategoria(e.target.value);
                                        }}
                                    >
                                        <option value="">Selecione</option>
                                        <option value="lanches">Lanches</option>
                                        <option value="marmita">Marmita</option>
                                        <option value="pizza">Pizza</option>
                                        <option value="japonesa">Japonesa</option>
                                        <option value="doces">Doces</option>
                                        <option value="bebidas">Bebidas</option>
                                        <option value="salgados">Salgados</option>
                                        <option value="acai">Açaí</option>
                                        <option value="saladas">Saladas</option>
                                        <option value="massas">Massas</option>
                                        <option value="churrasco">Churrasco</option>
                                        <option value="brasileira">Brasileira</option>
                                        <option value="internacional">Internacional</option>
                                        <option value="adega">Adega</option>
                                        <option value="italiana">Italiana</option>
                                        <option value="vegetariana">Vegetariana</option>
                                        <option value="vegana">Vegana</option>
                                    </select>
                                </div>
                            </div>

                            <div className={styles.boxHorarios}>
                                <div className={styles.tituloHorario}>
                                    <h3>Horário de atendimento</h3>
                                    <button
                                        type="button"
                                        className={styles.botaoAdicionar}
                                        onClick={adicionarHorario}
                                    >
                                        + Adicionar dia
                                    </button>
                                </div>

                                <div className={styles.listaHorarios}>
                                    {horarios.map((horario) => (
                                        <div key={horario.id} className={styles.linhaHorario}>
                                            <select
                                                className={styles.selectDia}
                                                value={horario.dia}
                                                onChange={(e) =>
                                                    alterarHorario(
                                                        horario.id,
                                                        'dia',
                                                        e.target.value
                                                    )
                                                }
                                            >
                                                <option value="segunda">Segunda-feira</option>
                                                <option value="terca">Terça-feira</option>
                                                <option value="quarta">Quarta-feira</option>
                                                <option value="quinta">Quinta-feira</option>
                                                <option value="sexta">Sexta-feira</option>
                                                <option value="sabado">Sábado</option>
                                                <option value="domingo">Domingo</option>
                                            </select>

                                            <div className={styles.horarioInputs}>
                                                <input
                                                    type="time"
                                                    value={horario.abertura}
                                                    onChange={(e) =>
                                                        alterarHorario(
                                                            horario.id,
                                                            'abertura',
                                                            e.target.value
                                                        )
                                                    }
                                                />
                                                <span>às</span>
                                                <input
                                                    type="time"
                                                    value={horario.fechamento}
                                                    onChange={(e) =>
                                                        alterarHorario(
                                                            horario.id,
                                                            'fechamento',
                                                            e.target.value
                                                        )
                                                    }
                                                />

                                                {horarios.length > 1 && (
                                                    <button
                                                        type="button"
                                                        title="Remover"
                                                        className={styles.botaoRemover}
                                                        onClick={() =>
                                                            removerHorario(horario.id)
                                                        }
                                                    >
                                                        ×
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className={styles.acoesDireita}>
                                <button type="submit" className={styles.botaoProximo}>
                                    Continuar
                                </button>
                            </div>
                        </form>
                    )}

                    {/* =================================================
                        ETAPA 2 - DADOS BANCÁRIOS
                    ================================================= */}
                    {etapaAtual === 2 && (
                        <form
                            className={styles.form}
                            onSubmit={(e) => {
                                e.preventDefault();
                                proximaEtapa();
                            }}
                        >
                            <div className={styles.gridDoisCampos}>
                                <div className={styles.campo}>
                                    <label>Banco</label>
                                    <select
                                        value={banco}
                                        onChange={(e) => {
                                            setErroValidacao('');
                                            setBanco(e.target.value);
                                        }}
                                    >
                                        <option value="">Selecione o banco</option>
                                        <option value="001">001 - Banco do Brasil</option>
                                        <option value="033">033 - Santander</option>
                                        <option value="104">104 - Caixa Econômica</option>
                                        <option value="237">237 - Bradesco</option>
                                        <option value="341">341 - Itaú</option>
                                        <option value="260">260 - Nubank</option>
                                        <option value="077">077 - Inter</option>
                                        <option value="outro">Outro</option>
                                    </select>
                                </div>

                                <div className={styles.campo}>
                                    <label>Tipo de conta</label>
                                    <select
                                        value={tipoConta}
                                        onChange={(e) => {
                                            setErroValidacao('');
                                            setTipoConta(e.target.value);
                                        }}
                                    >
                                        <option value="">Selecione</option>
                                        <option value="corrente">Conta Corrente</option>
                                        <option value="poupanca">Conta Poupança</option>
                                    </select>
                                </div>
                            </div>

                            <div className={styles.gridDoisCampos}>
                                <div className={styles.campo}>
                                    <label>Agência</label>
                                    <input
                                        type="text"
                                        placeholder="Ex: 0001"
                                        value={agencia}
                                        onChange={(e) => {
                                            setErroValidacao('');
                                            setAgencia(e.target.value);
                                        }}
                                    />
                                </div>

                                <div className={styles.campo}>
                                    <label>Conta com dígito</label>
                                    <input
                                        type="text"
                                        placeholder="Ex: 12345-6"
                                        value={conta}
                                        onChange={(e) => {
                                            setErroValidacao('');
                                            setConta(e.target.value);
                                        }}
                                    />
                                </div>
                            </div>

                            <div className={styles.acoes}>
                                <button
                                    type="button"
                                    className={styles.botaoVoltar}
                                    onClick={etapaAnterior}
                                >
                                    Voltar
                                </button>
                                <button type="submit" className={styles.botaoProximo}>
                                    Continuar
                                </button>
                            </div>
                        </form>
                    )}

                    {/* =================================================
                        ETAPA 3 - ENDEREÇO (COMPACTO EM 3 LINHAS)
                    ================================================= */}
                    {etapaAtual === 3 && (
                        <form
                            className={styles.form}
                            onSubmit={(e) => {
                                e.preventDefault();
                                proximaEtapa();
                            }}
                        >
                            {/* LINHA 1: CEP + ENDEREÇO */}
                            <div className={styles.linhaCepEndereco}>
                                <div className={styles.campo}>
                                    <label>CEP</label>
                                    <div className={styles.inputCepWrapper}>
                                        <input
                                            type="text"
                                            placeholder="00000-000"
                                            maxLength={9}
                                            value={cep}
                                            onChange={(e) => consultarCep(e.target.value)}
                                        />
                                        {consultandoCep && (
                                            <span className={styles.statusCep}>...</span>
                                        )}
                                    </div>
                                    {erroCep && (
                                        <span className={styles.textoErroCep}>
                                            {erroCep}
                                        </span>
                                    )}
                                </div>

                                <div className={styles.campo}>
                                    <label>Endereço</label>
                                    <input
                                        type="text"
                                        placeholder="Rua, Avenida..."
                                        value={endereco}
                                        onChange={(e) => setEndereco(e.target.value)}
                                    />
                                </div>
                            </div>

                            {/* LINHA 2: NÚMERO + COMPLEMENTO + BAIRRO */}
                            <div className={styles.linhaNumeroBairro}>
                                <div className={styles.campo}>
                                    <label>Número</label>
                                    <input
                                        ref={inputNumeroRef}
                                        type="text"
                                        placeholder="123"
                                        value={numero}
                                        onChange={(e) => setNumero(e.target.value)}
                                    />
                                </div>

                                <div className={styles.campo}>
                                    <label>Complemento</label>
                                    <input
                                        type="text"
                                        placeholder="Opcional"
                                        value={complemento}
                                        onChange={(e) => setComplemento(e.target.value)}
                                    />
                                </div>

                                <div className={styles.campo}>
                                    <label>Bairro</label>
                                    <input
                                        type="text"
                                        placeholder="Bairro"
                                        value={bairro}
                                        onChange={(e) => setBairro(e.target.value)}
                                    />
                                </div>
                            </div>

                            {/* LINHA 3: CIDADE + UF */}
                            <div className={styles.linhaCidadeEstado}>
                                <div className={styles.campo}>
                                    <label>Cidade</label>
                                    <input
                                        type="text"
                                        placeholder="Cidade"
                                        value={cidade}
                                        onChange={(e) => setCidade(e.target.value)}
                                    />
                                </div>

                                <div className={styles.campo}>
                                    <label>UF</label>
                                    <select
                                        value={estado}
                                        onChange={(e) => setEstado(e.target.value)}
                                    >
                                        <option value="">UF</option>
                                        <option value="AC">AC</option>
                                        <option value="AL">AL</option>
                                        <option value="AP">AP</option>
                                        <option value="AM">AM</option>
                                        <option value="BA">BA</option>
                                        <option value="CE">CE</option>
                                        <option value="DF">DF</option>
                                        <option value="ES">ES</option>
                                        <option value="GO">GO</option>
                                        <option value="MA">MA</option>
                                        <option value="MT">MT</option>
                                        <option value="MS">MS</option>
                                        <option value="MG">MG</option>
                                        <option value="PA">PA</option>
                                        <option value="PB">PB</option>
                                        <option value="PR">PR</option>
                                        <option value="PE">PE</option>
                                        <option value="PI">PI</option>
                                        <option value="RJ">RJ</option>
                                        <option value="RN">RN</option>
                                        <option value="RS">RS</option>
                                        <option value="RO">RO</option>
                                        <option value="RR">RR</option>
                                        <option value="SC">SC</option>
                                        <option value="SP">SP</option>
                                        <option value="SE">SE</option>
                                        <option value="TO">TO</option>
                                    </select>
                                </div>
                            </div>

                            <div className={styles.acoes}>
                                <button
                                    type="button"
                                    className={styles.botaoVoltar}
                                    onClick={etapaAnterior}
                                >
                                    Voltar
                                </button>
                                <button
                                    type="submit"
                                    className={styles.botaoProximo}
                                    disabled={consultandoCep}
                                >
                                    Continuar
                                </button>
                            </div>
                        </form>
                    )}

                    {/* =================================================
                        ETAPA 4 - IMAGENS
                    ================================================= */}
                    {etapaAtual === 4 && (
                        <div className={styles.form}>
                            <div className={styles.bannerContainer}>
                                <label htmlFor="banner" className={styles.bannerUpload}>
                                    {bannerPreview ? (
                                        <img
                                            src={bannerPreview}
                                            alt="Preview do banner"
                                            className={styles.imagemBanner}
                                        />
                                    ) : (
                                        <div className={styles.placeholderUpload}>
                                            <strong>Clique para enviar o banner</strong>
                                            <span>1200x400px (JPG ou PNG)</span>
                                        </div>
                                    )}

                                    <input
                                        id="banner"
                                        type="file"
                                        accept="image/*"
                                        className={styles.inputImagem}
                                        onChange={selecionarBanner}
                                    />
                                </label>

                                <label htmlFor="logo" className={styles.logoUpload}>
                                    {logoPreview ? (
                                        <img
                                            src={logoPreview}
                                            alt="Preview da logo"
                                            className={styles.imagemLogo}
                                        />
                                    ) : (
                                        <div className={styles.placeholderLogo}>
                                            <strong>Logo</strong>
                                            <span>500x500px</span>
                                        </div>
                                    )}

                                    <input
                                        id="logo"
                                        type="file"
                                        accept="image/*"
                                        className={styles.inputImagem}
                                        onChange={selecionarLogo}
                                    />
                                </label>
                            </div>

                            <div className={styles.acoes}>
                                <button
                                    type="button"
                                    className={styles.botaoVoltar}
                                    onClick={etapaAnterior}
                                    disabled={enviando}
                                >
                                    Voltar
                                </button>

                                <button
                                    type="button"
                                    className={styles.botaoFinalizar}
                                    onClick={finalizarCadastro}
                                    disabled={enviando}
                                >
                                    {enviando ? 'Salvando...' : 'Finalizar cadastro'}
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}