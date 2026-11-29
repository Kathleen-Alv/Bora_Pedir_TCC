import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import styles from "./header.module.css";

interface HeaderProps {
  nomeLoja?: string;
  logoLoja?: string | null;
  cargoUsuario?: string;
  iniciaisAvatar?: string;
  qtdNotificacoes?: number;
  paginaAtual?: string;
  onToggleLoja?: (aberta: boolean) => void;
  onNavigatePortal?: () => void;
  onLogout?: () => void;
}

export function Header({
  nomeLoja = "Recanto Nordestino",
  logoLoja,
  cargoUsuario = "Administrador",
  iniciaisAvatar = "RN",
  qtdNotificacoes = 0,
  onToggleLoja,
  onNavigatePortal,
  onLogout,
}: HeaderProps) {
  const navigate = useNavigate();
  const [lojaAberta, setLojaAberta] = useState(true);
  const [menuUsuarioAberto, setMenuUsuarioAberto] = useState(false);
  const [erroLogo, setErroLogo] = useState(false);

  const menuRef = useRef<HTMLDivElement>(null);

  /* =========================================================
     CARREGAR STATUS ATUAL DA LOJA AO MONTAR
  ========================================================= */
  useEffect(() => {
    async function buscarStatusInicial() {
      const token = localStorage.getItem("token");
      if (!token) return;

      try {
        const resposta = await fetch(
          "http://localhost:3000/api/comercios/horarios",
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (!resposta.ok) return;

        const dados = await resposta.json();
        if (typeof dados.aberto !== "undefined") {
          setLojaAberta(Boolean(dados.aberto));
        }
      } catch (erro) {
        console.error("Erro ao buscar status da loja:", erro);
      }
    }

    buscarStatusInicial();
  }, []);

  /* =========================================================
     FECHAR DROPDOWN AO CLICAR FORA
  ========================================================= */
  useEffect(() => {
    function handleClickFora(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuUsuarioAberto(false);
      }
    }

    document.addEventListener("mousedown", handleClickFora);
    return () => document.removeEventListener("mousedown", handleClickFora);
  }, []);

  /* =========================================================
     ALTERNAR STATUS (ABRIR / FECHAR COMÉRCIO)
  ========================================================= */
  const handleToggleLoja = async () => {
    const novoStatus = !lojaAberta;

    setLojaAberta(novoStatus);

    if (onToggleLoja) {
      onToggleLoja(novoStatus);
    }

    const token = localStorage.getItem("token");
    if (!token) return;

    try {
      await fetch("http://localhost:3000/api/comercios/status", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ aberto: novoStatus }),
      });
    } catch (erro) {
      console.error("Erro ao sincronizar status da loja com o servidor:", erro);
    }
  };

  const handlePortalClick = () => {
    if (onNavigatePortal) {
      onNavigatePortal();
    } else {
      navigate("/gestao");
    }
  };

  const handleSair = () => {
    setMenuUsuarioAberto(false);
    localStorage.removeItem("token");

    if (onLogout) {
      onLogout();
    }

    navigate("/");
  };

  return (
    <header className={styles.header}>
      {/* LADO ESQUERDO: PORTAL DO COMERCIANTE + BOTÃO ABRIR/FECHAR */}
      <div className={styles.headerEsquerda}>
        <button
          type="button"
          className={styles.portalButton}
          onClick={handlePortalClick}
        >
          Portal Do Comerciante
        </button>

        {/* BOTÃO STATUS DA LOJA AO LADO DIREITO DO PORTAL */}
        <button
          type="button"
          className={`${styles.statusLoja} ${
            lojaAberta ? styles.lojaAberta : styles.lojaFechada
          }`}
          onClick={handleToggleLoja}
          title={
            lojaAberta
              ? "Clique para fechar o comércio manualmente"
              : "Clique para abrir o comércio"
          }
        >
          <span className={styles.chave}>
            <span className={styles.bolinha} />
          </span>
          <span className={styles.textoStatus}>
            {lojaAberta ? "Loja aberta" : "Loja fechada"}
          </span>
        </button>
      </div>

      {/* LADO DIREITO: NOTIFICAÇÃO E USUÁRIO */}
      <div className={styles.headerDireita}>
        {/* BOTÃO NOTIFICAÇÃO */}
        <button
          type="button"
          className={styles.botaoNotificacao}
          aria-label="Notificações"
        />

        {/* INFORMAÇÕES DO COMÉRCIO + DROPDOWN SAIR */}
        <div className={styles.usuarioWrapper} ref={menuRef}>
          <button
            type="button"
            className={styles.usuario}
            onClick={() => setMenuUsuarioAberto((prev) => !prev)}
            aria-expanded={menuUsuarioAberto}
            aria-haspopup="menu"
          >
            <div className={styles.avatar}>
              {logoLoja && !erroLogo ? (
                <img
                  src={logoLoja}
                  alt={`Logo ${nomeLoja}`}
                  className={styles.logoAvatar}
                  onError={() => setErroLogo(true)}
                />
              ) : (
                iniciaisAvatar
              )}
            </div>

            <div className={styles.dadosUsuario}>
              <strong>{nomeLoja}</strong>
              <span>{cargoUsuario}</span>
            </div>

            <svg
              className={`${styles.setaMenu} ${
                menuUsuarioAberto ? styles.setaMenuAberta : ""
              }`}
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>

          {menuUsuarioAberto && (
            <div className={styles.dropdownUsuario} role="menu">
              <button
                type="button"
                className={styles.botaoSair}
                onClick={handleSair}
                role="menuitem"
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
                Sair
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}