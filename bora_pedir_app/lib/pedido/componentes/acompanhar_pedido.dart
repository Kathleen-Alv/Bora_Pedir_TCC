import 'package:flutter/material.dart';

import 'avaliacao_pedido.dart';

/// ===============================================================
/// BORA PEDIR — COMPONENTE ACOMPANHE SEU PEDIDO
///
/// Responsável por:
/// - Título e badge moderno do status atual
/// - Timeline horizontal com alinhamento geométrico exato entre
///   ícones, trilha de progresso e rótulos
/// - Botão estilizado para avaliar quando o pedido for entregue
/// ===============================================================

class AcompanhePedido extends StatefulWidget {
  const AcompanhePedido({
    super.key,
    required this.pedidoId,
    required this.statusTitulo,
    required this.etapaAtual,
    required this.pedidoEncerrado,
    required this.movimentoController,
    required this.compacto,
    this.nomeComercio = 'Seu comércio',
    this.pedidoAvaliado = false,
  });

  final int pedidoId;

  final String statusTitulo;
  final int etapaAtual;
  final bool pedidoEncerrado;

  final AnimationController movimentoController;

  final bool compacto;
  final String nomeComercio;

  // Informa se o pedido já possui avaliação no banco.
  final bool pedidoAvaliado;

  @override
  State<AcompanhePedido> createState() => _AcompanhePedidoState();
}

class _AcompanhePedidoState extends State<AcompanhePedido> {
  static const Color vermelho = Color(0xFFBD1221);
  static const Color vermelhoClaro = Color(0xFFE52536);
  static const Color amarelo = Color(0xFFF8E267);
  static const Color texto = Color(0xFF171717);
  static const Color textoSuave = Color(0xFF6D6D6D);
  static const Color trilha = Color(0xFFE9E9EC);
  static const Color verde = Color(0xFF1E8E4E);

  bool avaliacaoEnviada = false;
  bool abrindoAvaliacao = false;

  bool get avaliacaoDisponivel =>
      widget.pedidoEncerrado &&
      !widget.pedidoAvaliado &&
      !avaliacaoEnviada;

  // ===============================================================
  // ABRIR AVALIAÇÃO
  // ===============================================================

  Future<void> _abrirAvaliacao(BuildContext context) async {
    if (abrindoAvaliacao || !avaliacaoDisponivel) return;

    if (widget.pedidoId <= 0) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Não foi possível identificar o pedido.'),
          backgroundColor: vermelho,
        ),
      );
      return;
    }

    setState(() {
      abrindoAvaliacao = true;
    });

    try {
      final resultado = await Navigator.push<bool>(
        context,
        MaterialPageRoute(
          builder: (_) => AvaliacaoPedido(
            pedidoId: widget.pedidoId,
            nomeComercio: widget.nomeComercio,
          ),
        ),
      );

      if (!mounted) return;

      if (resultado == true) {
        setState(() {
          avaliacaoEnviada = true;
        });
      }
    } finally {
      if (mounted) {
        setState(() {
          abrindoAvaliacao = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final atual = widget.etapaAtual.clamp(0, 3);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // =======================================================
        // CABEÇALHO + BADGE DE STATUS
        // =======================================================
        Row(
          crossAxisAlignment: CrossAxisAlignment.center,
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Acompanhe seu pedido',
                    style: TextStyle(
                      color: texto,
                      fontSize: widget.compacto ? 19 : 21,
                      fontWeight: FontWeight.w900,
                      letterSpacing: -0.4,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Atualização em tempo real',
                    style: TextStyle(
                      color: textoSuave,
                      fontSize: widget.compacto ? 11.5 : 12.5,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            _badgeStatus(),
          ],
        ),

        const SizedBox(height: 16),

        // =======================================================
        // LINHA DE PROGRESSO ALINHADA
        // =======================================================
        _linhaProgresso(atual),

        // =======================================================
        // AVALIAR PEDIDO (SOMENTE APÓS ENTREGA)
        // =======================================================
        AnimatedSize(
          duration: const Duration(milliseconds: 400),
          curve: Curves.easeInOut,
          child: avaliacaoDisponivel
              ? Padding(
                  padding: const EdgeInsets.only(top: 18),
                  child: _botaoAvaliar(context),
                )
              : const SizedBox.shrink(),
        ),
      ],
    );
  }

  // ===============================================================
  // BADGE ESTILOSO DO STATUS ATUAL
  // ===============================================================

  Widget _badgeStatus() {
    final bool concluido = widget.pedidoEncerrado && widget.etapaAtual >= 3;
    final Color corDestaque = concluido ? verde : vermelho;

    return AnimatedBuilder(
      animation: widget.movimentoController,
      builder: (context, _) {
        final pulso = widget.pedidoEncerrado
            ? 0.0
            : (0.5 - (widget.movimentoController.value - 0.5).abs()) * 2;

        return Container(
          constraints: BoxConstraints(
            maxWidth: widget.compacto ? 155 : 190,
          ),
          padding: const EdgeInsets.symmetric(
            horizontal: 11,
            vertical: 7,
          ),
          decoration: BoxDecoration(
            color: corDestaque.withOpacity(0.09),
            borderRadius: BorderRadius.circular(999),
            border: Border.all(
              color: corDestaque.withOpacity(0.22),
              width: 1,
            ),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 8,
                height: 8,
                decoration: BoxDecoration(
                  color: corDestaque,
                  shape: BoxShape.circle,
                  boxShadow: widget.pedidoEncerrado
                      ? null
                      : [
                          BoxShadow(
                            color: corDestaque.withOpacity(0.45 * pulso),
                            blurRadius: 6 * pulso + 2,
                            spreadRadius: 2 * pulso,
                          ),
                        ],
                ),
              ),
              const SizedBox(width: 7),
              Flexible(
                child: Text(
                  widget.statusTitulo,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: corDestaque,
                    fontSize: widget.compacto ? 10.5 : 11.5,
                    fontWeight: FontWeight.w800,
                    letterSpacing: -0.1,
                  ),
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  // ===============================================================
  // LINHA DE PROGRESSO (ÍCONES E TEXTOS PERFEITAMENTE ALINHADOS)
  // ===============================================================

  Widget _linhaProgresso(int atual) {
    final etapas = <_Etapa>[
      _Etapa('Recebido', Icons.receipt_long_rounded),
      _Etapa('Em preparo', Icons.soup_kitchen_rounded),
      _Etapa('A caminho', Icons.delivery_dining_rounded),
      _Etapa('Entregue', Icons.check_circle_rounded),
    ];

    final double tamanhoCirculo = widget.compacto ? 40 : 44;
    final double metadeCirculo = tamanhoCirculo / 2;

    return Container(
      padding: EdgeInsets.fromLTRB(
        widget.compacto ? 8 : 12,
        20,
        widget.compacto ? 8 : 12,
        18,
      ),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(
          color: const Color(0xFFECECEE),
          width: 1,
        ),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withOpacity(0.04),
            blurRadius: 16,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      child: LayoutBuilder(
        builder: (context, constraints) {
          final larguraTotal = constraints.maxWidth;
          final larguraColuna = larguraTotal / etapas.length;

          // Centro X exato da primeira e da última coluna
          final xInicio = larguraColuna / 2;
          final xFim = larguraTotal - (larguraColuna / 2);
          final distanciaEntreCentros = xFim - xInicio;

          final progressoAtual = atual / (etapas.length - 1);

          return Column(
            children: [
              // -------------------------------------------------
              // ÁREA DA TRILHA + CÍRCULOS DAS ETAPAS
              // -------------------------------------------------
              SizedBox(
                height: tamanhoCirculo + 8,
                child: AnimatedBuilder(
                  animation: widget.movimentoController,
                  builder: (context, _) {
                    final proximaEtapa =
                        atual < etapas.length - 1 &&
                                !widget.pedidoEncerrado
                            ? atual + widget.movimentoController.value
                            : atual.toDouble();

                    final xIndicador = xInicio +
                        (distanciaEntreCentros *
                            proximaEtapa /
                            (etapas.length - 1));

                    return Stack(
                      alignment: Alignment.centerLeft,
                      children: [
                        // Trilha de fundo (do centro do 1º ao centro do último)
                        Positioned(
                          left: xInicio,
                          width: distanciaEntreCentros,
                          top: 4 + metadeCirculo - 2.5,
                          child: Container(
                            height: 5,
                            decoration: BoxDecoration(
                              color: trilha,
                              borderRadius: BorderRadius.circular(10),
                            ),
                          ),
                        ),

                        // Trilha preenchida com gradiente
                        Positioned(
                          left: xInicio,
                          top: 4 + metadeCirculo - 2.5,
                          child: AnimatedContainer(
                            duration: const Duration(milliseconds: 450),
                            curve: Curves.easeOutCubic,
                            width: distanciaEntreCentros * progressoAtual,
                            height: 5,
                            decoration: BoxDecoration(
                              gradient: const LinearGradient(
                                colors: [vermelho, vermelhoClaro],
                              ),
                              borderRadius: BorderRadius.circular(10),
                            ),
                          ),
                        ),

                        // Ponto luminoso animado em movimento
                        if (!widget.pedidoEncerrado &&
                            atual < etapas.length - 1)
                          Positioned(
                            left: (xIndicador - 7).clamp(
                              xInicio,
                              xFim - 14,
                            ),
                            top: 4 + metadeCirculo - 7,
                            child: IgnorePointer(
                              child: Container(
                                width: 14,
                                height: 14,
                                decoration: BoxDecoration(
                                  color: amarelo,
                                  shape: BoxShape.circle,
                                  border: Border.all(
                                    color: vermelho,
                                    width: 2.2,
                                  ),
                                  boxShadow: [
                                    BoxShadow(
                                      color: vermelho.withOpacity(0.32),
                                      blurRadius: 8,
                                      spreadRadius: 1,
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),

                        // Ícones centralizados exatamente em cada coluna
                        Row(
                          children: List.generate(etapas.length, (i) {
                            final concluido = i < atual;
                            final etapaCorrente = i == atual;
                            final ativo = i <= atual;

                            return SizedBox(
                              width: larguraColuna,
                              child: Center(
                                child: AnimatedContainer(
                                  duration:
                                      const Duration(milliseconds: 350),
                                  curve: Curves.easeOutBack,
                                  width: tamanhoCirculo,
                                  height: tamanhoCirculo,
                                  decoration: BoxDecoration(
                                    gradient: ativo
                                        ? const LinearGradient(
                                            begin: Alignment.topLeft,
                                            end: Alignment.bottomRight,
                                            colors: [
                                              vermelhoClaro,
                                              vermelho,
                                            ],
                                          )
                                        : null,
                                    color: ativo ? null : Colors.white,
                                    shape: BoxShape.circle,
                                    border: Border.all(
                                      color: ativo ? vermelho : trilha,
                                      width: etapaCorrente ? 2.5 : 2,
                                    ),
                                    boxShadow: etapaCorrente &&
                                            !widget.pedidoEncerrado
                                        ? [
                                            BoxShadow(
                                              color: vermelho
                                                  .withOpacity(0.28),
                                              blurRadius: 12,
                                              offset: const Offset(0, 4),
                                            ),
                                          ]
                                        : null,
                                  ),
                                  child: Icon(
                                    concluido
                                        ? Icons.check_rounded
                                        : etapas[i].icone,
                                    size: widget.compacto ? 19 : 21,
                                    color: ativo
                                        ? Colors.white
                                        : textoSuave,
                                  ),
                                ),
                              ),
                            );
                          }),
                        ),
                      ],
                    );
                  },
                ),
              ),

              const SizedBox(height: 10),

              // -------------------------------------------------
              // RÓTULOS DAS ETAPAS (MESMA LARGURA DE COLUNA)
              // -------------------------------------------------
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: List.generate(etapas.length, (i) {
                  final etapaCorrente = i == atual;
                  final ativo = i <= atual;

                  return SizedBox(
                    width: larguraColuna,
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 2),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            etapas[i].titulo,
                            textAlign: TextAlign.center,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: widget.compacto ? 10 : 11,
                              height: 1.2,
                              letterSpacing: -0.1,
                              fontWeight: etapaCorrente
                                  ? FontWeight.w900
                                  : (ativo
                                      ? FontWeight.w700
                                      : FontWeight.w500),
                              color: etapaCorrente
                                  ? vermelho
                                  : (ativo ? texto : textoSuave),
                            ),
                          ),
                          if (etapaCorrente) ...[
                            const SizedBox(height: 4),
                            Container(
                              width: 14,
                              height: 3,
                              decoration: BoxDecoration(
                                color: vermelho,
                                borderRadius: BorderRadius.circular(4),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  );
                }),
              ),
            ],
          );
        },
      ),
    );
  }

  // ===============================================================
  // BOTÃO AVALIAR PEDIDO
  // ===============================================================

  Widget _botaoAvaliar(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [
            Color(0xFFFFFBE8),
            Color(0xFFFFF3C4),
          ],
        ),
        borderRadius: BorderRadius.circular(22),
        border: Border.all(
          color: amarelo,
          width: 1.2,
        ),
        boxShadow: [
          BoxShadow(
            color: const Color(0xFFE5B800).withOpacity(0.14),
            blurRadius: 14,
            offset: const Offset(0, 5),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 36,
                height: 36,
                decoration: BoxDecoration(
                  color: verde.withOpacity(0.12),
                  borderRadius: BorderRadius.circular(11),
                ),
                child: const Icon(
                  Icons.check_circle_rounded,
                  color: verde,
                  size: 22,
                ),
              ),
              const SizedBox(width: 10),
              const Expanded(
                child: Text(
                  'Pedido entregue!',
                  style: TextStyle(
                    color: texto,
                    fontSize: 16,
                    fontWeight: FontWeight.w900,
                    letterSpacing: -0.2,
                  ),
                ),
              ),
            ],
          ),

          const SizedBox(height: 9),

          const Text(
            'Agora queremos saber como foi sua experiência. '
            'Sua avaliação ajuda outros clientes!',
            style: TextStyle(
              color: textoSuave,
              fontSize: 12,
              height: 1.4,
              fontWeight: FontWeight.w500,
            ),
          ),

          const SizedBox(height: 15),

          SizedBox(
            width: double.infinity,
            height: 49,
            child: ElevatedButton.icon(
              onPressed: abrindoAvaliacao
                  ? null
                  : () => _abrirAvaliacao(context),
              icon: abrindoAvaliacao
                  ? const SizedBox(
                      width: 19,
                      height: 19,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: Colors.black,
                      ),
                    )
                  : const Icon(
                      Icons.star_rounded,
                      color: Colors.black,
                      size: 22,
                    ),
              label: Text(
                abrindoAvaliacao
                    ? 'AGUARDE...'
                    : 'AVALIAR PEDIDO',
                style: const TextStyle(
                  color: Colors.black,
                  fontSize: 13,
                  fontWeight: FontWeight.w900,
                  letterSpacing: 0.6,
                ),
              ),
              style: ElevatedButton.styleFrom(
                backgroundColor: amarelo,
                disabledBackgroundColor: amarelo.withOpacity(0.6),
                foregroundColor: Colors.black,
                elevation: 0,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

// ===============================================================
// MODELO AUXILIAR DAS ETAPAS
// ===============================================================

class _Etapa {
  const _Etapa(this.titulo, this.icone);

  final String titulo;
  final IconData icone;
}