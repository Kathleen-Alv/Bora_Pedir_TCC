import { useState, useEffect } from 'react';
import styles from './cadastroComercio.module.css';
import { Header } from '../../components/Header/header';
import { Footer } from '../../components/Footer/footer';
import emailIcon from '../../assets/email.png';
import cozinheira from '../../assets/cadastroComercio/loja1.png';

// ================================================================
// FOTOS DAS HISTÓRIAS DE SUCESSO
// ================================================================
import fotoHistoria1 from '../../assets/cadastroComercio/historia1.jpg';
import fotoHistoria2 from '../../assets/cadastroComercio/historia2.jpg';
import fotoHistoria3 from '../../assets/cadastroComercio/historia3.jpg';

type CadastroComercioProps = {
    children?: React.ReactNode;
};

type HistoriaSucesso = {
    id: number;
    nome: string;
    comercio: string;
    categoria: string;
    bairro: string;
    resultado: string;
    relato: string;
    foto: string;
};

const historiasSucesso: HistoriaSucesso[] = [
    {
        id: 1,
        nome: 'Carlos Eduardo',
        comercio: 'Brava Burger',
        categoria: 'Hamburgueria Artesanal',
        bairro: 'Alphaville • Barueri',
        resultado: '+65% nos pedidos do jantar',
        relato: 'Antes a gente ficava refém de aplicativo que levava quase todo o lucro do lanche. Na Bora Pedir ajustamos nosso cardápio, reduzimos o tempo de entrega no bairro e hoje o delivery representa mais da metade do nosso faturamento.',
        foto: fotoHistoria1,
    },
    {
        id: 2,
        nome: 'Marco Bellini',
        comercio: 'Forno & Massa Pizzaria',
        categoria: 'Pizzaria & Esfiharia',
        bairro: 'Km 18 • Osasco',
        resultado: '3x mais clientes recorrentes',
        relato: 'O que mais pesou foi a transparência nas taxas e a facilidade de organizar os pedidos na sexta e no sábado à noite. Conquistamos clientes da região que hoje pedem toda semana direto pela plataforma.',
        foto: fotoHistoria2,
    },
    {
        id: 3,
        nome: 'Sônia Maria Ferreira',
        comercio: 'Tempero da Casa',
        categoria: 'Marmitaria & Restaurante',
        bairro: 'Vila Dirce • Carapicuíba',
        resultado: 'Mais de 120 marmitas por dia',
        relato: 'Comecei atendendo só o pessoal da rua no balcão. Depois que entrei na Bora Pedir, passei a atender empresas e moradores de vários bairros próximos sem precisar contratar equipe extra para gerenciar pedido.',
        foto: fotoHistoria3,
    },
];

export function CadastroComercial({ children }: CadastroComercioProps) {
    // ================================================================
    // GARANTE QUE A PÁGINA ABRA SEMPRE NO TOPO
    // ================================================================
    useEffect(() => {
        window.scrollTo(0, 0);
    }, []);

    // ================================================================
    // CONTROLE DAS ETAPAS DO CADASTRO
    // ================================================================
    const [etapa, setEtapa] = useState(1);
    const [carregando, setCarregando] = useState(false);
    const [erroApi, setErroApi] = useState('');

    // ================================================================
    // DADOS DO FORMULÁRIO
    // ================================================================
    const [formData, setFormData] = useState({
        nome: '',
        cnpj: '',
        telefone: '',
        email: '',
        senha: '',
        senhaConfirmar: '',
    });

    // ================================================================
    // FORMATAR CNPJ
    // ================================================================
    const formatarCNPJ = (value: string) => {
        return value
            .replace(/\D/g, '')
            .replace(/^(\d{2})(\d)/, '$1.$2')
            .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
            .replace(/\.(\d{3})(\d)/, '.$1/$2')
            .replace(/(\d{4})(\d)/, '$1-$2')
            .replace(/(-\d{2})\d+?$/, '$1');
    };

    // ================================================================
    // FORMATAR TELEFONE
    // ================================================================
    const formatarTelefone = (value: string) => {
        return value
            .replace(/\D/g, '')
            .replace(/^(\d{2})(\d)/, '($1) $2')
            .replace(/(\d{5})(\d)/, '$1-$2')
            .replace(/(-\d{4})\d+?$/, '$1');
    };

    // ================================================================
    // ALTERAÇÃO DOS INPUTS
    // ================================================================
    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setErroApi('');

        if (name === 'cnpj') {
            setFormData({
                ...formData,
                cnpj: formatarCNPJ(value),
            });
        } else if (name === 'telefone') {
            setFormData({
                ...formData,
                telefone: formatarTelefone(value),
            });
        } else {
            setFormData({
                ...formData,
                [name]: value,
            });
        }
    };

    // ================================================================
    // PRÓXIMA ETAPA
    // ================================================================
    const proximaEtapa = () => {
        if (!formData.nome.trim()) {
            alert('Por favor, preencha o Nome do Responsável.');
            return;
        }

        if (formData.cnpj.length < 18) {
            alert('Por favor, digite um CNPJ válido e completo.');
            return;
        }

        if (formData.telefone.length < 14) {
            alert('Por favor, digite um Telefone válido.');
            return;
        }

        setEtapa((prev) => prev + 1);
    };

    // ================================================================
    // ETAPA ANTERIOR
    // ================================================================
    const etapaAnterior = () => {
        setErroApi('');
        setEtapa((prev) => prev - 1);
    };

    // ================================================================
    // ENVIO DO CADASTRO
    // ================================================================
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErroApi('');

        if (!formData.email.trim()) {
            alert('Por favor, informe o seu Email.');
            return;
        }

        if (!formData.senha) {
            alert('Por favor, digite uma Senha.');
            return;
        }

        if (formData.senha !== formData.senhaConfirmar) {
            alert('As senhas não coincidem!');
            return;
        }

        setCarregando(true);

        try {
            const resposta = await fetch('http://localhost:3000/api/comercios/cadastro', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    nome_responsavel: formData.nome,
                    cnpj: formData.cnpj,
                    telefone: formData.telefone,
                    email: formData.email,
                    senha: formData.senha,
                }),
            });

            const dados = await resposta.json();

            if (!resposta.ok) {
                throw new Error(
                    dados.message || dados.error || 'Erro ao realizar cadastro.'
                );
            }

            setEtapa(3);
        } catch (error: unknown) {
            if (error instanceof Error) {
                setErroApi(error.message);
            } else {
                setErroApi('Não foi possível conectar ao servidor.');
            }
        } finally {
            setCarregando(false);
        }
    };

    // ================================================================
    // PRIMEIRO NOME
    // ================================================================
    const primeiroNome = formData.nome.trim().split(' ')[0];

    // ================================================================
    // JSX
    // ================================================================
    return (
        <div className={styles.paginaWrapper}>
            <Header />

            {/* CONTAINER PRINCIPAL */}
            <div className={styles.loginContainer}>
                
                {/* FUNDO / IMAGEM */}
                <div className={styles.loginContainerEsquerda}>
                    <img
                        src={cozinheira}
                        alt="Cozinheira"
                        className={styles.cozinheira}
                    />

                    {/* TEXTO PROMOCIONAL */}
                    <div className={styles.textoPromocional}>
                        <div className={styles.mensagensPromocionais}>
                            
                            {/* PRIMEIRA MENSAGEM */}
                            <div className={styles.mensagemPromocional}>
                                <h2>Aumente suas vendas</h2>
                                <p>
                                    Seja parceiro da Bora Pedir e leve seu comércio
                                    para milhares de clientes.
                                </p>
                            </div>

                            {/* SEGUNDA MENSAGEM */}
                            <div className={styles.mensagemPromocional}>
                                <h2>Seu comércio em mais lugares</h2>
                                <p>
                                    Divulgue seus produtos, receba pedidos e
                                    conquiste novos clientes.
                                </p>
                            </div>

                        </div>
                    </div>
                </div>

                {/* ÁREA DO CADASTRO */}
                <div className={styles.loginContainerDireita}>
                    <div className={styles.login}>
                        
                        {/* TOPO */}
                        <div className={styles.loginTopo}>
                            <h1>Cadastro De Comércio</h1>
                        </div>

                        {/* CONTEÚDO */}
                        <div className={styles.loginConteudo}>
                            
                            {/* ERRO */}
                            {erroApi && (
                                <div className={styles.erroApi}>
                                    {erroApi}
                                </div>
                            )}

                            {/* ETAPA 1 */}
                            {etapa === 1 && (
                                <form className={styles.formCadastro}>
                                    <div className={styles.campo}>
                                        <label htmlFor="nome">
                                            Nome do Proprietário/Responsável
                                        </label>
                                        <input
                                            type="text"
                                            id="nome"
                                            name="nome"
                                            placeholder="Digite seu nome completo"
                                            value={formData.nome}
                                            onChange={handleChange}
                                        />
                                    </div>

                                    <div className={styles.campo}>
                                        <label htmlFor="cnpj">CNPJ</label>
                                        <input
                                            type="text"
                                            id="cnpj"
                                            name="cnpj"
                                            placeholder="00.000.000/0000-00"
                                            maxLength={18}
                                            value={formData.cnpj}
                                            onChange={handleChange}
                                        />
                                    </div>

                                    <div className={styles.campo}>
                                        <label htmlFor="telefone">
                                            Telefone / WhatsApp
                                        </label>
                                        <input
                                            type="text"
                                            id="telefone"
                                            name="telefone"
                                            placeholder="(00) 00000-0000"
                                            maxLength={15}
                                            value={formData.telefone}
                                            onChange={handleChange}
                                        />
                                    </div>

                                    <button
                                        type="button"
                                        onClick={proximaEtapa}
                                        className={styles.botaoCadastrar}
                                    >
                                        Próximo
                                    </button>
                                </form>
                            )}

                            {/* ETAPA 2 */}
                            {etapa === 2 && (
                                <form
                                    className={styles.formCadastro}
                                    onSubmit={handleSubmit}
                                >
                                    <div className={styles.campo}>
                                        <label htmlFor="email">Email</label>
                                        <input
                                            type="email"
                                            id="email"
                                            name="email"
                                            placeholder="seuemail@comercio.com"
                                            value={formData.email}
                                            onChange={handleChange}
                                        />
                                    </div>

                                    <div className={styles.campo}>
                                        <label htmlFor="senha">Senha</label>
                                        <input
                                            type="password"
                                            id="senha"
                                            name="senha"
                                            placeholder="Digite sua senha"
                                            value={formData.senha}
                                            onChange={handleChange}
                                        />
                                    </div>

                                    <div className={styles.campo}>
                                        <label htmlFor="senhaConfirmar">
                                            Confirme sua Senha
                                        </label>
                                        <input
                                            type="password"
                                            id="senhaConfirmar"
                                            name="senhaConfirmar"
                                            placeholder="Confirme sua senha"
                                            value={formData.senhaConfirmar}
                                            onChange={handleChange}
                                        />
                                    </div>

                                    <div className={styles.acoes}>
                                        <button
                                            type="button"
                                            onClick={etapaAnterior}
                                            className={styles.botaoVoltar}
                                            disabled={carregando}
                                        >
                                            Voltar
                                        </button>

                                        <button
                                            type="submit"
                                            className={styles.botaoCadastrar}
                                            disabled={carregando}
                                        >
                                            {carregando ? 'Cadastrando...' : 'Cadastrar'}
                                        </button>
                                    </div>
                                </form>
                            )}

                            {/* ETAPA 3 */}
                            {etapa === 3 && (
                                <div className={styles.sucessoContainer}>
                                    <h2 className={styles.sucessoTitulo}>
                                        Obrigado, {primeiroNome}!
                                    </h2>

                                    <p className={styles.sucessoTexto}>
                                        Por mostrar interesse em cadastrar seu
                                        comércio em nossa plataforma.
                                    </p>

                                    <p className={styles.sucessoSubtexto}>
                                        Seu cadastro está sendo analisado.
                                        Verifique o seu e-mail para acompanhar o
                                        retorno.
                                    </p>

                                    <img
                                        src={emailIcon}
                                        alt="E-mail"
                                        className={styles.emailImg}
                                    />
                                </div>
                            )}

                        </div>
                    </div>
                </div>
            </div>

            {/* ============================================================
                HISTÓRIAS DE SUCESSO DOS PARCEIROS
            ============================================================ */}
            <section className={styles.secaoHistorias}>
                <div className={styles.historiasContainer}>
                    
                    <div className={styles.historiasHeader}>
                        <span className={styles.tagHistorias}>Parceiros Reais</span>
                        <h2>Quem já vende pela Bora Pedir</h2>
                        <p>
                            Conheça comerciantes que estruturaram o delivery,
                            aumentaram o movimento e mantiveram a margem no caixa.
                        </p>
                    </div>

                    <div className={styles.historiasGrid}>
                        {historiasSucesso.map((historia) => (
                            <article key={historia.id} className={styles.cardHistoria}>
                                
                                {/* BANNER DE FOTO DO COMÉRCIO / PROPRIETÁRIO */}
                                <div className={styles.bannerFotoHistoria}>
                                    {historia.foto ? (
                                        <img
                                            src={historia.foto}
                                            alt={`${historia.nome} - ${historia.comercio}`}
                                            className={styles.fotoHistoria}
                                            draggable="false"
                                        />
                                    ) : (
                                        <div className={styles.placeholderFoto}>
                                            <span>Inserir foto ({historia.comercio})</span>
                                            <small>Proporção recomendada: 16:9</small>
                                        </div>
                                    )}

                                    <span className={styles.badgeResultado}>
                                        {historia.resultado}
                                    </span>
                                </div>

                                {/* CONTEÚDO DA HISTÓRIA */}
                                <div className={styles.conteudoHistoria}>
                                    <div className={styles.metaHistoria}>
                                        <span className={styles.categoriaComercio}>
                                            {historia.categoria}
                                        </span>
                                        <span className={styles.bairroComercio}>
                                            {historia.bairro}
                                        </span>
                                    </div>

                                    <h3>{historia.comercio}</h3>
                                    <span className={styles.nomeProprietario}>
                                        Por {historia.nome}
                                    </span>

                                    <p className={styles.relatoHistoria}>
                                        “{historia.relato}”
                                    </p>
                                </div>

                            </article>
                        ))}
                    </div>

                </div>
            </section>

            <Footer />

            {children}
        </div>
    );
}