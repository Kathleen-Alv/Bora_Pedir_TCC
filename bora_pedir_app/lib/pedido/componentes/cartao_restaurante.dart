import 'package:flutter/material.dart';

import '../../pages/perfil/chat/chat.dart';
import '../../services/chat/chat.service.dart';
import '../../services/pedido_service.dart';

class CartaoRestaurante extends StatefulWidget {
  const CartaoRestaurante({
    super.key,
    required this.nomeRestaurante,
    required this.logoRestaurante,
    required this.baseUrl,
    required this.pedidoId,
    this.statusPedido = 'PENDENTE',
    this.endereco,
    this.categoria,
    this.avaliacao,
    this.totalAvaliacoes,
    this.onContato,
    this.onPedidoCancelado,
  });

  final String nomeRestaurante;
  final String? logoRestaurante;
  final String baseUrl;
  final int pedidoId;
  final String statusPedido;

  final String? endereco;
  final String? categoria;
  final double? avaliacao;
  final int? totalAvaliacoes;

  final VoidCallback? onContato;
  final ValueChanged<String>? onPedidoCancelado;

  @override
  State<CartaoRestaurante> createState() => _CartaoRestauranteState();
}

class _CartaoRestauranteState extends State<CartaoRestaurante> {
  static const Color vermelho = Color(0xFFBD1221);
  static const Color verdeChat = Color(0xFF00704A);
  static const Color texto = Color(0xFF111111);
  static const Color textoSuave = Color(0xFF777777);
  static const Color amarelo = Color(0xFFFFC43D);

  static const String _opcaoOutroMotivo = 'OUTRO';

  static const List<String> _motivosCancelamentoCliente = [
    'Fiz o pedido errado',
    'Esqueci de adicionar um item',
    'Endereço de entrega incorreto',
    'Demora para aceitar o pedido',
    'Desisti da compra',
  ];

  bool _abrindoChat = false;
  bool _cancelandoPedido = false;
  bool _canceladoLocalmente = false;

  String get _statusEfetivo {
    if (_canceladoLocalmente) return 'CANCELADO';
    return widget.statusPedido.trim().toUpperCase().replaceAll(' ', '_');
  }

  static const Set<String> _statusEncerrados = {
    'CANCELADO',
    'CANCELADA',
    'RECUSADO',
    'REJEITADO',
    'CONCLUIDO',
    'ENTREGUE',
  };

  bool get _podeCancelar => !_statusEncerrados.contains(_statusEfetivo);

  // ===============================================================
  // CANCELAMENTO DO PEDIDO
  // ===============================================================

  Future<void> _abrirModalCancelamento() async {
    if (_cancelandoPedido || !_podeCancelar) return;

    String opcaoSelecionada = '';
    String? erroModal;
    bool enviandoModal = false;

    final motivoController = TextEditingController();

    try {
      await showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        backgroundColor: Colors.white,
        shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(
            top: Radius.circular(22),
          ),
        ),
        builder: (modalContext) {
          return StatefulBuilder(
            builder: (contextModal, setModalState) {
              Future<void> confirmar() async {
                if (enviandoModal || _cancelandoPedido) return;

                if (opcaoSelecionada.isEmpty) {
                  setModalState(() {
                    erroModal =
                        'Selecione um motivo de cancelamento para continuar.';
                  });
                  return;
                }

                final motivoFinal =
                    opcaoSelecionada == _opcaoOutroMotivo
                        ? motivoController.text.trim()
                        : opcaoSelecionada;

                if (motivoFinal.isEmpty) {
                  setModalState(() {
                    erroModal =
                        'Digite o motivo do cancelamento para continuar.';
                  });
                  return;
                }

                if (motivoFinal.length > 300) {
                  setModalState(() {
                    erroModal =
                        'O motivo deve possuir no máximo 300 caracteres.';
                  });
                  return;
                }

                setModalState(() {
                  enviandoModal = true;
                  erroModal = null;
                });

                if (mounted) {
                  setState(() {
                    _cancelandoPedido = true;
                  });
                }

                try {
                  await PedidoService.cancelarPedido(
                    pedidoId: widget.pedidoId,
                    motivo: motivoFinal,
                  );

                  if (!mounted) return;

                  setState(() {
                    _canceladoLocalmente = true;
                    _cancelandoPedido = false;
                  });

                  widget.onPedidoCancelado?.call(motivoFinal);

                  if (modalContext.mounted) {
                    Navigator.of(modalContext).pop();
                  }

                  if (!mounted) return;

                  ScaffoldMessenger.of(this.context).showSnackBar(
                    const SnackBar(
                      content: Text(
                        'Pedido cancelado com sucesso.',
                      ),
                      backgroundColor: vermelho,
                      behavior: SnackBarBehavior.floating,
                    ),
                  );
                } catch (e) {
                  if (mounted) {
                    setState(() {
                      _cancelandoPedido = false;
                    });
                  }

                  if (modalContext.mounted) {
                    setModalState(() {
                      enviandoModal = false;
                      erroModal = e
                          .toString()
                          .replaceFirst('Exception: ', '');
                    });
                  }
                }
              }

              final bottomInset =
                  MediaQuery.of(contextModal).viewInsets.bottom;

              return Padding(
                padding: EdgeInsets.fromLTRB(
                  20,
                  14,
                  20,
                  20 + bottomInset,
                ),
                child: SingleChildScrollView(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Center(
                        child: Container(
                          width: 40,
                          height: 4,
                          decoration: BoxDecoration(
                            color: const Color(0xFFDDDDDD),
                            borderRadius: BorderRadius.circular(10),
                          ),
                        ),
                      ),

                      const SizedBox(height: 14),

                      Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                const Text(
                                  'CANCELAR PEDIDO',
                                  style: TextStyle(
                                    color: vermelho,
                                    fontSize: 10.5,
                                    fontWeight: FontWeight.w800,
                                    letterSpacing: 0.8,
                                  ),
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  'Pedido #${widget.pedidoId}',
                                  style: const TextStyle(
                                    color: texto,
                                    fontSize: 18,
                                    fontWeight: FontWeight.w900,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          IconButton(
                            onPressed: enviandoModal
                                ? null
                                : () => Navigator.of(modalContext).pop(),
                            icon: const Icon(Icons.close_rounded),
                            color: textoSuave,
                          ),
                        ],
                      ),

                      const SizedBox(height: 6),

                      const Text(
                        'Selecione o motivo do cancelamento. '
                        'O estabelecimento será notificado:',
                        style: TextStyle(
                          color: textoSuave,
                          fontSize: 13,
                          height: 1.4,
                        ),
                      ),

                      const SizedBox(height: 14),

                      ..._motivosCancelamentoCliente.map((motivo) {
                        return Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: _itemOpcaoMotivo(
                            titulo: motivo,
                            selecionado: opcaoSelecionada == motivo,
                            desabilitado: enviandoModal,
                            onTap: () {
                              setModalState(() {
                                opcaoSelecionada = motivo;
                                erroModal = null;
                              });
                            },
                          ),
                        );
                      }),

                      _itemOpcaoMotivo(
                        titulo: 'Digite o motivo',
                        selecionado:
                            opcaoSelecionada == _opcaoOutroMotivo,
                        desabilitado: enviandoModal,
                        onTap: () {
                          setModalState(() {
                            opcaoSelecionada = _opcaoOutroMotivo;
                            erroModal = null;
                          });
                        },
                      ),

                      if (opcaoSelecionada == _opcaoOutroMotivo) ...[
                        const SizedBox(height: 12),
                        TextField(
                          controller: motivoController,
                          enabled: !enviandoModal,
                          maxLines: 3,
                          maxLength: 300,
                          autofocus: true,
                          onChanged: (_) {
                            if (erroModal != null) {
                              setModalState(() {
                                erroModal = null;
                              });
                            }
                          },
                          decoration: InputDecoration(
                            hintText:
                                'Escreva aqui o motivo do cancelamento...',
                            hintStyle: const TextStyle(
                              fontSize: 13,
                              color: textoSuave,
                            ),
                            filled: true,
                            fillColor: const Color(0xFFFAFAFA),
                            contentPadding: const EdgeInsets.all(12),
                            border: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(12),
                              borderSide: const BorderSide(
                                color: Color(0xFFDADADA),
                              ),
                            ),
                            focusedBorder: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(12),
                              borderSide: const BorderSide(
                                color: vermelho,
                                width: 1.5,
                              ),
                            ),
                          ),
                        ),
                      ],

                      if (erroModal != null) ...[
                        const SizedBox(height: 8),
                        Text(
                          erroModal!,
                          style: const TextStyle(
                            color: vermelho,
                            fontSize: 12.5,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ],

                      const SizedBox(height: 16),

                      Row(
                        children: [
                          Expanded(
                            child: OutlinedButton(
                              onPressed: enviandoModal
                                  ? null
                                  : () =>
                                      Navigator.of(modalContext).pop(),
                              style: OutlinedButton.styleFrom(
                                minimumSize: const Size.fromHeight(46),
                                side: const BorderSide(
                                  color: Color(0xFFD8D8D8),
                                ),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(12),
                                ),
                              ),
                              child: const Text(
                                'Voltar',
                                style: TextStyle(
                                  color: texto,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                          ),

                          const SizedBox(width: 10),

                          Expanded(
                            flex: 2,
                            child: ElevatedButton(
                              onPressed:
                                  enviandoModal ? null : confirmar,
                              style: ElevatedButton.styleFrom(
                                minimumSize: const Size.fromHeight(46),
                                backgroundColor: vermelho,
                                foregroundColor: Colors.white,
                                elevation: 0,
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(12),
                                ),
                              ),
                              child: enviandoModal
                                  ? const SizedBox(
                                      width: 18,
                                      height: 18,
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2.2,
                                        valueColor:
                                            AlwaysStoppedAnimation<Color>(
                                          Colors.white,
                                        ),
                                      ),
                                    )
                                  : const Text(
                                      'Confirmar cancelamento',
                                      style: TextStyle(
                                        fontWeight: FontWeight.w800,
                                        fontSize: 13.5,
                                      ),
                                    ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              );
            },
          );
        },
      );
    } finally {
      motivoController.dispose();
    }
  }

  // ===============================================================
  // ITEM DE MOTIVO DE CANCELAMENTO
  // ===============================================================

  Widget _itemOpcaoMotivo({
    required String titulo,
    required bool selecionado,
    required bool desabilitado,
    required VoidCallback onTap,
  }) {
    return InkWell(
      onTap: desabilitado ? null : onTap,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.symmetric(
          horizontal: 12,
          vertical: 11,
        ),
        decoration: BoxDecoration(
          color: selecionado
              ? const Color(0xFFFDEBEC)
              : const Color(0xFFF9FAF9),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: selecionado
                ? vermelho
                : const Color(0xFFE2E6E4),
            width: selecionado ? 1.5 : 1,
          ),
        ),
        child: Row(
          children: [
            Container(
              width: 18,
              height: 18,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: Colors.white,
                border: Border.all(
                  color: selecionado
                      ? vermelho
                      : const Color(0xFF9AA5A0),
                  width: 1.6,
                ),
              ),
              child: selecionado
                  ? Center(
                      child: Container(
                        width: 9,
                        height: 9,
                        decoration: const BoxDecoration(
                          shape: BoxShape.circle,
                          color: vermelho,
                        ),
                      ),
                    )
                  : null,
            ),

            const SizedBox(width: 10),

            Expanded(
              child: Text(
                titulo,
                style: TextStyle(
                  color: selecionado
                      ? const Color(0xFF9C0E1B)
                      : texto,
                  fontSize: 13.5,
                  fontWeight: selecionado
                      ? FontWeight.w800
                      : FontWeight.w600,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  // ===============================================================
  // ABRIR CHAT DO PEDIDO
  // ===============================================================

  Future<void> _abrirChat() async {
    if (_abrindoChat) return;

    setState(() {
      _abrindoChat = true;
    });

    try {
      final chatService = ChatService(
        baseUrl: widget.baseUrl,
      );

      final Map<String, dynamic> resposta =
          await chatService.criarChatPedido(
        pedidoId: widget.pedidoId,
      );

      final dynamic idRecebido =
          resposta['chat_id'] ??
          resposta['id'] ??
          (resposta['chat'] is Map
              ? (resposta['chat'] as Map)['id']
              : null);

      final int? chatId = idRecebido is int
          ? idRecebido
          : int.tryParse(idRecebido?.toString() ?? '');

      if (chatId == null || chatId <= 0) {
        throw Exception(
          'A API não retornou um ID de conversa válido.',
        );
      }

      if (!mounted) return;

      await Navigator.push(
        context,
        MaterialPageRoute(
          builder: (context) => ChatPage(
            chatId: chatId,
            nomeComercio: widget.nomeRestaurante,
          ),
        ),
      );
    } catch (e) {
      if (!mounted) return;

      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Não foi possível abrir a conversa: '
            '${e.toString().replaceFirst('Exception: ', '')}',
          ),
          backgroundColor: vermelho,
          behavior: SnackBarBehavior.floating,
        ),
      );
    } finally {
      if (mounted) {
        setState(() {
          _abrindoChat = false;
        });
      }
    }
  }

  // ===============================================================
  // INTERFACE PRINCIPAL
  // ===============================================================

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(
        horizontal: 16,
        vertical: 14,
      ),
      decoration: const BoxDecoration(
        color: Colors.white,
        border: Border(
          bottom: BorderSide(
            color: Color(0xFFEFEFEF),
            width: 1,
          ),
        ),
      ),
      child: LayoutBuilder(
        builder: (context, constraints) {
          final largura = constraints.maxWidth;
          final tamanhoLogo = largura < 350 ? 66.0 : 78.0;

          return SizedBox(
            height: tamanhoLogo,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.center,
              children: [
                // LOGO
                Container(
                  width: tamanhoLogo,
                  height: tamanhoLogo,
                  decoration: BoxDecoration(
                    color: const Color(0xFFE9EDF0),
                    borderRadius: BorderRadius.circular(17),
                    border: Border.all(
                      color: const Color(0xFFE6E6E6),
                    ),
                  ),
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(16),
                    child: _imagemRestaurante(),
                  ),
                ),

                const SizedBox(width: 12),

                // INFORMAÇÕES DO RESTAURANTE
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        widget.nomeRestaurante.trim().isEmpty
                            ? 'Nome do comércio'
                            : widget.nomeRestaurante.trim(),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: texto,
                          fontSize: largura < 350 ? 14 : 16,
                          fontWeight: FontWeight.w900,
                          letterSpacing: -0.4,
                          height: 1.1,
                        ),
                      ),

                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Endereço:',
                            style: TextStyle(
                              color: texto,
                              fontSize: largura < 350 ? 10 : 11,
                              fontWeight: FontWeight.w800,
                              height: 1.0,
                            ),
                          ),
                          Text(
                            _textoOuPadrao(
                              widget.endereco,
                              'Endereço não informado',
                            ),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              color: textoSuave,
                              fontSize: largura < 350 ? 9.5 : 10.5,
                              fontWeight: FontWeight.w500,
                              height: 1.1,
                            ),
                          ),
                        ],
                      ),

                      Row(
                        children: [
                          Text(
                            'Categoria:',
                            style: TextStyle(
                              color: texto,
                              fontSize: largura < 350 ? 10 : 11,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                          const SizedBox(width: 4),
                          Expanded(
                            child: Text(
                              _textoOuPadrao(
                                widget.categoria,
                                'Não informada',
                              ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                color: textoSuave,
                                fontSize: largura < 350 ? 9.5 : 10.5,
                                fontWeight: FontWeight.w500,
                              ),
                            ),
                          ),
                        ],
                      ),

                      Row(
                        children: [
                          const Icon(
                            Icons.star_rounded,
                            color: amarelo,
                            size: 16,
                          ),
                          const SizedBox(width: 3),
                          Text(
                            widget.avaliacao != null
                                ? widget.avaliacao!
                                    .toStringAsFixed(1)
                                    .replaceAll('.', ',')
                                : '—',
                            style: TextStyle(
                              color: texto,
                              fontSize: largura < 350 ? 11 : 12,
                              fontWeight: FontWeight.w900,
                            ),
                          ),
                          const SizedBox(width: 3),
                          Flexible(
                            child: Text(
                              widget.totalAvaliacoes != null
                                  ? '(${widget.totalAvaliacoes} avaliações)'
                                  : 'Avaliações dos clientes',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                color: textoSuave,
                                fontSize: largura < 350 ? 8.5 : 10,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),

                const SizedBox(width: 8),

                // AÇÕES
                _colunaAcoes(largura),
              ],
            ),
          );
        },
      ),
    );
  }

  // ===============================================================
  // COLUNA DE AÇÕES
  // ===============================================================

  Widget _colunaAcoes(double largura) {
    final compacto = largura < 350;
    final larguraBotao = compacto ? 78.0 : 90.0;

    return SizedBox(
      width: larguraBotao,
      child: Column(
        mainAxisAlignment: _podeCancelar
            ? MainAxisAlignment.spaceBetween
            : MainAxisAlignment.center,
        children: [
          // CHAT
          Material(
            color: verdeChat,
            borderRadius: BorderRadius.circular(11),
            child: InkWell(
              onTap: _abrindoChat ? null : _abrirChat,
              borderRadius: BorderRadius.circular(11),
              child: Container(
                width: larguraBotao,
                height: compacto ? 30 : 34,
                padding: const EdgeInsets.symmetric(horizontal: 6),
                alignment: Alignment.center,
                child: _abrindoChat
                    ? const SizedBox(
                        width: 14,
                        height: 14,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          valueColor: AlwaysStoppedAnimation<Color>(
                            Colors.white,
                          ),
                        ),
                      )
                    : Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            Icons.forum_outlined,
                            color: Colors.white,
                            size: compacto ? 13 : 14.5,
                          ),
                          const SizedBox(width: 4),
                          Text(
                            'Conversar',
                            style: TextStyle(
                              color: Colors.white,
                              fontSize: compacto ? 9.5 : 10.5,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ],
                      ),
              ),
            ),
          ),

          // CANCELAR
          if (_podeCancelar)
            Material(
              color: vermelho,
              borderRadius: BorderRadius.circular(11),
              child: InkWell(
                onTap: _cancelandoPedido
                    ? null
                    : _abrirModalCancelamento,
                borderRadius: BorderRadius.circular(11),
                child: Container(
                  width: larguraBotao,
                  height: compacto ? 30 : 34,
                  padding: const EdgeInsets.symmetric(horizontal: 6),
                  alignment: Alignment.center,
                  child: _cancelandoPedido
                      ? const SizedBox(
                          width: 14,
                          height: 14,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            valueColor: AlwaysStoppedAnimation<Color>(
                              Colors.white,
                            ),
                          ),
                        )
                      : Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(
                              Icons.cancel_outlined,
                              color: Colors.white,
                              size: compacto ? 13 : 14.5,
                            ),
                            const SizedBox(width: 4),
                            Text(
                              'Cancelar',
                              style: TextStyle(
                                color: Colors.white,
                                fontSize: compacto ? 9.5 : 10.5,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ],
                        ),
                ),
              ),
            ),
        ],
      ),
    );
  }

  // ===============================================================
  // IMAGEM DO RESTAURANTE
  // ===============================================================

  Widget _imagemRestaurante() {
    if (widget.logoRestaurante == null ||
        widget.logoRestaurante!.trim().isEmpty) {
      return _imagemPadrao();
    }

    final caminho = widget.logoRestaurante!.trim();

    final url = caminho.startsWith('http://') ||
            caminho.startsWith('https://')
        ? caminho
        : '${widget.baseUrl}${caminho.startsWith('/') ? '' : '/'}$caminho';

    return Image.network(
      url,
      width: double.infinity,
      height: double.infinity,
      fit: BoxFit.cover,
      errorBuilder: (context, error, stackTrace) {
        return _imagemPadrao();
      },
    );
  }

  // ===============================================================
  // IMAGEM PADRÃO
  // ===============================================================

  Widget _imagemPadrao() {
    return Container(
      color: const Color(0xFFF5E9E7),
      alignment: Alignment.center,
      child: const Icon(
        Icons.storefront_rounded,
        color: vermelho,
        size: 34,
      ),
    );
  }

  // ===============================================================
  // TEXTO PADRÃO
  // ===============================================================

  String _textoOuPadrao(String? valor, String padrao) {
    if (valor == null || valor.trim().isEmpty) {
      return padrao;
    }

    return valor.trim();
  }
}