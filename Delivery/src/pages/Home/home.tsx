import { Footer } from '../../components/Footer/footer';
import { Header } from '../../components/Header/header';

import styles from './home.module.css';

import imagemEntregador from '../../assets/Home/entregador.jpg';
import imagemRestaurante from '../../assets/Home/comercio.png';

import bannerPrincipal from '../../assets/Home/bannerPrincipal.svg';
import imagemOsasco from '../../assets/Home/cidade.jpg';
import bannerEntregador from '../../assets/Home/entregadorBanner.jpg';

import { useNavigate } from 'react-router-dom';

export function Home() {
  const navigate = useNavigate();

  return (
    <>
      <Header />

      {/* =========================
          BANNER PRINCIPAL
      ========================= */}
      <div className={styles.bannerPrincipal}>
        <img
          src={bannerPrincipal}
          alt="Bora Pedir"
          className={styles.imagemBanner}
          draggable="false"
          onContextMenu={(e) => e.preventDefault()}
        />
      </div>

      {/* =========================
          SEJA UM PARCEIRO (CARDS)
      ========================= */}
      <section className={styles.secaoParceiros}>
        <div className={styles.headerParceiros}>
          <h2>Seja um Parceiro</h2>
          <h3>Bora começar?</h3>
        </div>

        <div className={styles.cardsGrid}>
          {/* CARD 1: ENTREGADOR */}
          <div className={styles.cardParceiro}>
            <div className={styles.cardInfo}>
              <span className={styles.tagParceiro}>Entregadores</span>

              <h3>Entregador Parceiro</h3>

              <p>
                Faça entregas, escolha seus horários e aumente sua renda.
              </p>
            </div>

            <div className={styles.imagemContainer}>
              <img
                src={imagemEntregador}
                alt="Cadastro de entregador"
                className={styles.imagemCard}
                draggable="false"
                onContextMenu={(e) => e.preventDefault()}
              />
            </div>

            <button
              className={styles.btnParceiro}
              onClick={() => navigate('/cadastro-entregador')}
            >
              Cadastrar Entregador
            </button>
          </div>

          {/* CARD 2: RESTAURANTE / COMERCIAL */}
          <div className={styles.cardParceiro}>
            <div className={styles.cardInfo}>
              <span className={styles.tagParceiro}>
                Restaurantes & Lojas
              </span>

              <h3>Seu Comércio</h3>

              <p>
                Cadastre seu Comércio, alcance novos clientes e aumente suas
                vendas.
              </p>
            </div>

            <div className={styles.imagemContainer}>
              <img
                src={imagemRestaurante}
                alt="Cadastro comercial"
                className={styles.imagemCard}
                draggable="false"
                onContextMenu={(e) => e.preventDefault()}
              />
            </div>

            <button
              className={styles.btnParceiro}
              onClick={() => navigate('/cadastro-comercial')}
            >
              Cadastrar Comércio
            </button>
          </div>
        </div>
      </section>

      {/* =========================
          SOBRE NÓS / LOCALIZAÇÃO (OSASCO - SP)
      ========================= */}
      <section className={styles.secaoSobre}>
        <div className={styles.sobreContainer}>
          
          {/* COLUNA ESQUERDA: FOTO DA CIDADE */}
          <div className={styles.bannerCidadeWrapper}>
            <img
              src={imagemOsasco}
              alt="Cidade de Osasco - SP"
              className={styles.imagemCidade}
              draggable="false"
              onContextMenu={(e) => e.preventDefault()}
            />
            <span className={styles.legendaCidade}>Osasco, São Paulo</span>
          </div>

          {/* COLUNA DIREITA: INFORMAÇÕES E DIFERENCIAIS */}
          <div className={styles.sobreConteudo}>
            <span className={styles.tagLocalizacao}>Osasco - SP</span>

            <h2>
              Feito para o comércio local vender mais sem perder margem
            </h2>

            <p className={styles.sobreDescricao}>
              Nascemos em <strong>Osasco</strong> para atender os restaurantes,
              mercados e lojas da região com uma operação simples, rápida e
              próxima de quem realmente faz o balcão girar todos os dias.
            </p>

            {/* LISTA DE DIFERENCIAIS */}
            <div className={styles.pilaresGrid}>
              <div className={styles.pilarItem}>
                <h4>Operação ágil</h4>
                <p>
                  Recebimento e despacho de pedidos sem travamentos para
                  diminuir o tempo de espera.
                </p>
              </div>

              <div className={styles.pilarItem}>
                <h4>Gestão automatizada</h4>
                <p>
                  Controle de cardápio, horários e status dos pedidos em um só
                  painel.
                </p>
              </div>

              <div className={styles.pilarItem}>
                <h4>Apoio comercial</h4>
                <p>
                  Acompanhamento com dicas práticas para melhorar sua vitrine e
                  vender mais na região.
                </p>
              </div>

              <div className={styles.pilarItem}>
                <h4>Taxas transparentes</h4>
                <p>
                  Repasses claros e condições justas para você manter o lucro no
                  seu caixa.
                </p>
              </div>
            </div>
          </div>

        </div>
      </section>

      {/* =========================
          CHAMADA PARA ENTREGADORES
      ========================= */}
      <section className={styles.secaoEntregadores}>
        <div className={styles.entregadoresContainer}>
          
          {/* CABEÇALHO EM LINHA (TEXTO À ESQUERDA, AÇÃO À DIREITA) */}
          <div className={styles.entregadoresTopo}>
            <div className={styles.entregadoresTituloArea}>
              <span className={styles.tagEntregador}>Para Entregadores</span>
              <h2>Quem faz a entrega acontecer é você. Vem rodar com a gente.</h2>
              <p>
                Precisamos de entregadores na rua para manter rodando sem
                atraso. Aqui você sabe quanto vai ganhar antes de aceitar a
                corrida.
              </p>
            </div>

            <button
              className={styles.btnEntregadorDestaque}
              onClick={() => navigate('/cadastro-entregador')}
            >
              Quero fazer entregas
            </button>
          </div>

          {/* BANNER CENTRALIZADO DO ENTREGADOR */}
          <div className={styles.bannerEntregadorWrapper}>
            <img
              src={bannerEntregador}
              alt="Entregador parceiro Bora Pedir"
              className={styles.imagemBannerEntregador}
              draggable="false"
              onContextMenu={(e) => e.preventDefault()}
            />
          </div>

          {/* FAIXA INFERIOR COM 3 BENEFÍCIOS REAIS */}
          <div className={styles.entregadoresVantagens}>
            <div className={styles.vantagemItem}>
              <span className={styles.vantagemNumero}>01</span>
              <h3>Ganhos reais por entrega</h3>
              <p>
                Valor justo por quilômetro rodado e taxas adicionais em horários
                de pico e chuva, sem desconto escondido.
              </p>
            </div>

            <div className={styles.vantagemItem}>
              <span className={styles.vantagemNumero}>02</span>
              <h3>Você faz o seu horário</h3>
              <p>
                Fique online quando quiser. Rode no almoço, no jantar ou só nos
                finais de semana, sem meta obrigatória.
              </p>
            </div>

            <div className={styles.vantagemItem}>
              <span className={styles.vantagemNumero}>03</span>
              <h3>Rotas curtas</h3>
              <p>
                Pedidos concentrados nos bairros da região para você rodar menos
                km vazio e fechar mais corridas por hora.
              </p>
            </div>
          </div>

        </div>
      </section>

      {/* =========================
          FOOTER
      ========================= */}
      <Footer />
    </>
  );
}