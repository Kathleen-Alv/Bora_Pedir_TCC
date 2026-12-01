
import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import '../../../services/monitor_cancelamento_pedido_service.dart';
import '../../widgets/bottom_navigation.dart';

import '../pedido/componentes/acompanhar_pedido.dart';
import '../pedido/componentes/cartao_restaurante.dart';
import '../pedido/componentes/foto_pedido.dart';
import '../pedido/componentes/pedido_header.dart';
import '../pedido/componentes/seu_pedido.dart';
import '../../services/chat/chat.service.dart';
/// ===============================================================
/// BORA PEDIR — TELA DO PEDIDO
///
/// INTEGRAÇÃO:
/// - GET /api/pedidos/:id
/// - Autenticação Bearer Token
/// - Atualização do pedido a cada 5 segundos
/// - Atualização das fotos a cada 3 segundos
/// - Atualização imediata ao retornar ao aplicativo
///
/// AVALIAÇÃO:
/// - Só aparece quando o pedido está CONCLUIDO.
/// - Envia o ID do pedido para AcompanhePedido.
/// - Não exibe novamente quando o pedido já foi avaliado.
///
/// CÓDIGO DE ENTREGA:
/// - Só aparece quando o pedido está SAIU_PARA_ENTREGA.
/// - O código é recebido da API.
/// - O aplicativo não gera nem modifica códigos.
/// ===============================================================

class PedidoCores {
  static const Color vermelho = Color(0xFFBD1221);
  static const Color vermelhoEscuro = Color(0xFFA80F1C);
  static const Color fundo = Color(0xFFF7F7F5);
  static const Color texto = Color(0xFF171717);
  static const Color textoSuave = Color(0xFF6D6D6D);
}

// ===============================================================
// TELA PRINCIPAL
// ===============================================================

class PedidoPage extends StatefulWidget {
  const PedidoPage({
    super.key,
    required this.pedidoId,
    this.onContato,
  });

  final int pedidoId;
  final VoidCallback? onContato;

  @override
  State<PedidoPage> createState() => PedidoPageState();
}

class PedidoPageState extends State<PedidoPage>
    with TickerProviderStateMixin, WidgetsBindingObserver {
  // =============================================================
  // MENU INFERIOR
  // =============================================================

  int paginaAtual = 2;

  // =============================================================
  // ENDEREÇO DA API
  // =============================================================

  static String get baseUrl =>
      MonitorCancelamentoPedidoService.baseUrl;

  // =============================================================
  // ATUALIZAÇÕES AUTOMÁTICAS
  // =============================================================

  Timer? _timerAtualizacao;
  Timer? _timerFotos;

  bool _buscaEmAndamento = false;

  final GlobalKey<FotoPedidoState> fotoPedidoKey =
      GlobalKey<FotoPedidoState>();

  // =============================================================
  // ANIMAÇÕES
  // =============================================================

  late AnimationController movimentoController;
  late AnimationController pulsoController;

  // =============================================================
  // STATUS DO PEDIDO
  // =============================================================

  String statusPedido = 'PENDENTE';

  String statusTitulo = 'Aguardando confirmação';

  String statusDescricao =
      'O restaurante recebeu seu pedido e vai confirmar em instantes.';

  IconData statusIcone = Icons.mark_chat_unread_rounded;

  int etapaAtual = 0;

  bool pedidoEncerrado = false;

  // =============================================================
  // AVALIAÇÃO
  // =============================================================

  bool pedidoAvaliado = false;

  // =============================================================
  // CÓDIGO DE ENTREGA
  // =============================================================

  String? codigoEntrega;

  bool exibirCodigoEntrega = false;

  // =============================================================
  // CARREGAMENTO
  // =============================================================

  bool carregando = true;

  String? erro;

  // =============================================================
  // DADOS DO PEDIDO
  // =============================================================

  String nomeRestaurante = '';
  String nomeCliente = '';
  String numeroPedido = '';

  String? logoRestaurante;
  String? enderecoRestaurante;
  String? categoriaRestaurante;

  double? avaliacaoRestaurante;
  int? totalAvaliacoesRestaurante;

  double subtotal = 0;
  double taxaEntrega = 0;
  double total = 0;

  // =============================================================
  // ITENS
  // =============================================================

  List<ItemPedido> itens = [];

  // =============================================================
  // INICIALIZAÇÃO
  // =============================================================

  @override
  void initState() {
    super.initState();

    WidgetsBinding.instance.addObserver(this);

    movimentoController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1500),
    )..repeat();

    pulsoController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 900),
      lowerBound: 0.94,
      upperBound: 1.06,
    )..repeat(reverse: true);

    buscarPedido();

    _iniciarAtualizacoes();
  }

  // =============================================================
  // CICLO DE VIDA DO APLICATIVO
  // =============================================================

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _iniciarAtualizacoes();

      buscarPedido(silencioso: true);

      _atualizarFotos();
    } else if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.inactive ||
        state == AppLifecycleState.detached) {
      _pararAtualizacoes();
    }
  }

  // =============================================================
  // INICIAR ATUALIZAÇÕES AUTOMÁTICAS
  // =============================================================

  void _iniciarAtualizacoes() {
    if (!mounted) return;

    _timerAtualizacao?.cancel();

    if (!pedidoEncerrado) {
      _timerAtualizacao = Timer.periodic(
        const Duration(seconds: 5),
        (_) {
          if (!mounted || pedidoEncerrado) return;

          buscarPedido(silencioso: true);
        },
      );
    }

    _timerFotos?.cancel();

    _timerFotos = Timer.periodic(
      const Duration(seconds: 3),
      (_) {
        if (!mounted) return;

        _atualizarFotos();
      },
    );
  }

  // =============================================================
  // PARAR ATUALIZAÇÕES
  // =============================================================

  void _pararAtualizacoes() {
    _timerAtualizacao?.cancel();
    _timerFotos?.cancel();

    _timerAtualizacao = null;
    _timerFotos = null;
  }

  // =============================================================
  // ATUALIZAR FOTOS
  // =============================================================

  void _atualizarFotos() {
    if (!mounted) return;

    fotoPedidoKey.currentState?.atualizarFotos();
  }

  // =============================================================
  // NORMALIZAR STATUS
  // =============================================================

  String _normalizarStatus(String status) {
    return status.trim().toUpperCase().replaceAll(' ', '_');
  }

  // =============================================================
  // ATUALIZAR STATUS VISUAL
  // =============================================================

  void _atualizarStatusVisual(String statusRecebido) {
    final status = _normalizarStatus(statusRecebido);

    switch (status) {
      case 'PENDENTE':
      case 'AGUARDANDO_CONFIRMACAO':
        statusTitulo = 'Aguardando confirmação';
        statusDescricao =
            'O restaurante recebeu seu pedido e vai confirmar em instantes.';
        statusIcone = Icons.mark_chat_unread_rounded;
        etapaAtual = 0;
        pedidoEncerrado = false;
        break;

      case 'ACEITO':
      case 'EM_PREPARO':
      case 'PREPARO':
        statusTitulo = 'Em preparo';
        statusDescricao =
            'O restaurante confirmou seu pedido e está preparando tudo.';
        statusIcone = Icons.soup_kitchen_rounded;
        etapaAtual = 1;
        pedidoEncerrado = false;
        break;

      case 'PRONTO':
        statusTitulo = 'Pronto, aguardando entregador';
        statusDescricao =
            'Seu pedido está pronto e aguardando um entregador.';
        statusIcone = Icons.inventory_2_rounded;
        etapaAtual = 1;
        pedidoEncerrado = false;
        break;

      case 'SAIU_PARA_ENTREGA':
      case 'EM_ENTREGA':
      case 'A_CAMINHO':
        statusTitulo = 'Saiu para entrega';
        statusDescricao =
            'Seu pedido saiu do restaurante. Está a caminho!';
        statusIcone = Icons.delivery_dining_rounded;
        etapaAtual = 2;
        pedidoEncerrado = false;
        break;

      case 'CONCLUIDO':
      case 'ENTREGUE':
        statusTitulo = 'Pedido entregue';
        statusDescricao =
            'Bom apetite! Esperamos que você aproveite seu pedido.';
        statusIcone = Icons.check_circle_rounded;
        etapaAtual = 3;
        pedidoEncerrado = true;
        break;

      case 'RECUSADO':
      case 'REJEITADO':
        statusTitulo = 'Pedido recusado';
        statusDescricao =
            'O restaurante não pôde aceitar seu pedido. Consulte o suporte para mais informações.';
        statusIcone = Icons.cancel_rounded;
        etapaAtual = 0;
        pedidoEncerrado = true;
        break;

      case 'CANCELADO':
      case 'CANCELADA':
        statusTitulo = 'Pedido cancelado';
        statusDescricao = 'Este pedido foi cancelado.';
        statusIcone = Icons.block_rounded;
        etapaAtual = 0;
        pedidoEncerrado = true;
        break;

      default:
        statusTitulo = 'Aguardando confirmação';
        statusDescricao =
            'O restaurante recebeu seu pedido e vai confirmar em instantes.';
        statusIcone = Icons.mark_chat_unread_rounded;
        etapaAtual = 0;
        pedidoEncerrado = false;
    }
  }

  // =============================================================
  // BUSCAR PEDIDO NA API
  // =============================================================

  Future<void> buscarPedido({
    bool silencioso = false,
  }) async {
    if (!mounted || _buscaEmAndamento) return;

    _buscaEmAndamento = true;

    if (!silencioso) {
      setState(() {
        carregando = true;
        erro = null;
      });
    }

    try {
      final preferencias =
          await SharedPreferences.getInstance();

      final token = preferencias.getString('token');

      if (token == null || token.isEmpty) {
        throw Exception(
          'Sessão expirada. Faça login novamente.',
        );
      }

      final resposta = await http
          .get(
            Uri.parse(
              '$baseUrl/api/pedidos/${widget.pedidoId}',
            ),
            headers: {
              'Authorization': 'Bearer $token',
              'Accept': 'application/json',
            },
          )
          .timeout(
            const Duration(seconds: 20),
          );

      if (!mounted) return;

      final contentType =
          resposta.headers['content-type']?.toLowerCase() ?? '';

      if (!contentType.contains('application/json')) {
        throw Exception(
          'A API não retornou JSON. Verifique a rota /api/pedidos.',
        );
      }

      final dynamic dados = jsonDecode(
        utf8.decode(resposta.bodyBytes),
      );

      if (resposta.statusCode != 200) {
        final mensagem =
            dados is Map ? dados['message']?.toString() : null;

        throw Exception(
          mensagem ?? 'Não foi possível consultar o pedido.',
        );
      }

      if (dados is! Map || dados['pedido'] is! Map) {
        throw Exception(
          'Formato de resposta da API inválido.',
        );
      }

      final Map<String, dynamic> pedido =
          Map<String, dynamic>.from(dados['pedido']);

      // Notifica o monitor global de cancelamento.
      await MonitorCancelamentoPedidoService.instance
          .processarPedidoMapa(pedido);

      // =========================================================
      // ITENS DO PEDIDO
      // =========================================================

      final List<dynamic> itensJson =
          pedido['itens'] is List ? pedido['itens'] : [];

      final itensCarregados = itensJson.map((itemJson) {
        final item = Map<String, dynamic>.from(itemJson);

        final quantidade =
            _converterInt(item['quantidade']);

        final preco = _converterDouble(item['preco']);

        return ItemPedido(
          nome: item['nome']?.toString() ?? 'Produto',
          quantidade: quantidade,
          preco: preco,
          subtotal: item['subtotal'] == null
              ? preco * quantidade
              : _converterDouble(item['subtotal']),
          observacao: item['observacao']?.toString(),
        );
      }).toList();

      if (!mounted) return;

      // =========================================================
      // STATUS E CÓDIGO
      // =========================================================

      final statusRecebido =
          pedido['status']?.toString() ?? '';

      final statusNormalizado =
          _normalizarStatus(statusRecebido);

      final codigoRecebido =
          pedido['codigo_entrega']?.toString().trim();

      final codigoDisponivel =
          statusNormalizado == 'SAIU_PARA_ENTREGA' &&
          codigoRecebido != null &&
          codigoRecebido.isNotEmpty &&
          codigoRecebido != 'null';

      // =========================================================
      // VERIFICAR SE JÁ FOI AVALIADO
      // =========================================================

      final avaliadoRecebido = pedido['avaliado'];

      final bool avaliado =
          avaliadoRecebido == true ||
          avaliadoRecebido == 1 ||
          avaliadoRecebido?.toString() == '1' ||
          avaliadoRecebido?.toString().toLowerCase() == 'true';

      // =========================================================
      // DADOS EXTRAS DO RESTAURANTE
      // =========================================================

      final enderecoRestRecebido =
          pedido['endereco_restaurante']?.toString().trim();

      final categoriaRestRecebida =
          pedido['categoria_restaurante']?.toString().trim();

      final avaliacaoRestRecebida =
          pedido['avaliacao_restaurante'] != null
              ? _converterDouble(
                  pedido['avaliacao_restaurante'],
                )
              : null;

      final totalAvaliacoesRestRecebido =
          pedido['total_avaliacoes_restaurante'] != null
              ? _converterInt(
                  pedido['total_avaliacoes_restaurante'],
                )
              : null;

      // =========================================================
      // ATUALIZAR DADOS NA TELA
      // =========================================================

      setState(() {
        numeroPedido = pedido['id']?.toString() ?? '';

        nomeCliente =
            pedido['nome_cliente']?.toString() ?? '';

        nomeRestaurante =
            pedido['nome_restaurante']?.toString() ?? 'Restaurante';

        logoRestaurante =
            pedido['logo_restaurante']?.toString();

        enderecoRestaurante =
            (enderecoRestRecebido != null &&
                    enderecoRestRecebido.isNotEmpty)
                ? enderecoRestRecebido
                : null;

        categoriaRestaurante =
            (categoriaRestRecebida != null &&
                    categoriaRestRecebida.isNotEmpty)
                ? categoriaRestRecebida
                : null;

        avaliacaoRestaurante = avaliacaoRestRecebida;

        totalAvaliacoesRestaurante =
            totalAvaliacoesRestRecebido;

        statusPedido = statusNormalizado.isNotEmpty
            ? statusNormalizado
            : 'PENDENTE';

        subtotal = _converterDouble(pedido['subtotal']);

        taxaEntrega =
            _converterDouble(pedido['taxa_entrega']);

        total = _converterDouble(pedido['valor_total']);

        itens = itensCarregados;

        pedidoAvaliado = avaliado;

        codigoEntrega =
            codigoDisponivel ? codigoRecebido : null;

        exibirCodigoEntrega = codigoDisponivel;

        _atualizarStatusVisual(statusRecebido);

        carregando = false;
        erro = null;
      });

      // =========================================================
      // ENCERRAMENTO DO ACOMPANHAMENTO
      // =========================================================

      if (pedidoEncerrado) {
        _timerAtualizacao?.cancel();
        _timerAtualizacao = null;

        movimentoController.stop();
        pulsoController.stop();
      } else {
        if (!movimentoController.isAnimating) {
          movimentoController.repeat();
        }

        if (!pulsoController.isAnimating) {
          pulsoController.repeat(reverse: true);
        }

        if (_timerAtualizacao == null) {
          _timerAtualizacao = Timer.periodic(
            const Duration(seconds: 5),
            (_) {
              if (!mounted || pedidoEncerrado) return;

              buscarPedido(silencioso: true);
            },
          );
        }
      }
    } catch (e) {
      if (!mounted) return;

      if (!silencioso) {
        setState(() {
          erro = e.toString().replaceFirst(
                'Exception: ',
                '',
              );

          carregando = false;
        });
      }
    } finally {
      _buscaEmAndamento = false;
    }
  }

  // =============================================================
  // CARTÃO DO CÓDIGO DE ENTREGA
  // =============================================================

  Widget _cartaoCodigoEntrega() {
    if (!exibirCodigoEntrega ||
        codigoEntrega == null ||
        codigoEntrega!.isEmpty) {
      return const SizedBox.shrink();
    }

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(
          color: PedidoCores.vermelho.withOpacity(0.22),
          width: 1.2,
        ),
        boxShadow: [
          BoxShadow(
            color: PedidoCores.vermelho.withOpacity(0.06),
            blurRadius: 14,
            offset: const Offset(0, 5),
          ),
        ],
      ),
      child: Column(
        children: [
          Container(
            width: 48,
            height: 48,
            decoration: BoxDecoration(
              color: PedidoCores.vermelho.withOpacity(0.08),
              borderRadius: BorderRadius.circular(15),
            ),
            child: const Icon(
              Icons.lock_outline_rounded,
              color: PedidoCores.vermelho,
              size: 27,
            ),
          ),
          const SizedBox(height: 12),
          const Text(
            'Seu código de entrega',
            textAlign: TextAlign.center,
            style: TextStyle(
              color: PedidoCores.texto,
              fontSize: 17,
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: 6),
          const Text(
            'Informe este código ao entregador quando ele chegar.',
            textAlign: TextAlign.center,
            style: TextStyle(
              color: PedidoCores.textoSuave,
              fontSize: 12,
              height: 1.4,
            ),
          ),
          const SizedBox(height: 17),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(
              horizontal: 16,
              vertical: 15,
            ),
            decoration: BoxDecoration(
              color: const Color(0xFFFFF5F2),
              borderRadius: BorderRadius.circular(15),
              border: Border.all(
                color: PedidoCores.vermelho.withOpacity(0.15),
              ),
            ),
            child: Text(
              codigoEntrega!,
              textAlign: TextAlign.center,
              style: const TextStyle(
                color: PedidoCores.vermelho,
                fontSize: 32,
                fontWeight: FontWeight.w900,
                letterSpacing: 9,
              ),
            ),
          ),
          const SizedBox(height: 12),
          const Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(
                Icons.info_outline_rounded,
                color: PedidoCores.textoSuave,
                size: 16,
              ),
              SizedBox(width: 6),
              Flexible(
                child: Text(
                  'Compartilhe o código somente na entrega do pedido.',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: PedidoCores.textoSuave,
                    fontSize: 10,
                    height: 1.3,
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  // =============================================================
  // CONVERSÃO DOS DADOS
  // =============================================================

  double _converterDouble(dynamic valor) {
    if (valor == null) return 0;

    if (valor is num) {
      return valor.toDouble();
    }

    return double.tryParse(
          valor.toString().replaceAll(',', '.'),
        ) ??
        0;
  }

  int _converterInt(dynamic valor) {
    if (valor == null) return 0;

    if (valor is int) return valor;

    return int.tryParse(valor.toString()) ?? 0;
  }

  // =============================================================
  // DISPOSE
  // =============================================================

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);

    _pararAtualizacoes();

    movimentoController.dispose();
    pulsoController.dispose();

    super.dispose();
  }

  // =============================================================
  // BUILD
  // =============================================================

  @override
  Widget build(BuildContext context) {
    final largura = MediaQuery.sizeOf(context).width;
    final compacto = largura < 390;

    if (carregando) {
      return const Scaffold(
        backgroundColor: PedidoCores.fundo,
        body: Center(
          child: CircularProgressIndicator(
            color: PedidoCores.vermelho,
          ),
        ),
      );
    }

    if (erro != null) {
      return Scaffold(
        backgroundColor: PedidoCores.fundo,
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(
                  Icons.error_outline_rounded,
                  color: PedidoCores.vermelho,
                  size: 48,
                ),
                const SizedBox(height: 12),
                Text(
                  erro!,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    color: PedidoCores.texto,
                    fontSize: 14,
                  ),
                ),
                const SizedBox(height: 16),
                ElevatedButton(
                  onPressed: buscarPedido,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: PedidoCores.vermelho,
                    foregroundColor: Colors.white,
                  ),
                  child: const Text('Tentar novamente'),
                ),
              ],
            ),
          ),
        ),
      );
    }

    return Scaffold(
      backgroundColor: PedidoCores.fundo,
      body: SafeArea(
        top: false,
        child: Stack(
          children: [
            Positioned.fill(
              child: CustomScrollView(
                slivers: [
                  const SliverToBoxAdapter(
                    child: PedidoHeader(),
                  ),
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: EdgeInsets.fromLTRB(
                        compacto ? 16 : 22,
                        22,
                        compacto ? 16 : 22,
                        0,
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          CartaoRestaurante(
                            nomeRestaurante: nomeRestaurante,
                            logoRestaurante: logoRestaurante,
                            baseUrl: baseUrl,
                            pedidoId: widget.pedidoId,
                            statusPedido: statusPedido,
                            endereco: enderecoRestaurante,
                            categoria: categoriaRestaurante,
                            avaliacao: avaliacaoRestaurante,
                            totalAvaliacoes:
                                totalAvaliacoesRestaurante,
                            onContato: widget.onContato,
                            onPedidoCancelado: (_) {
                              buscarPedido(silencioso: true);
                            },
                          ),
                          const SizedBox(height: 24),
                          AcompanhePedido(
                            pedidoId: widget.pedidoId,
                            nomeComercio: nomeRestaurante,
                            pedidoAvaliado: pedidoAvaliado,
                            statusTitulo: statusTitulo,
                            etapaAtual: etapaAtual,
                            pedidoEncerrado: pedidoEncerrado &&
                                _normalizarStatus(statusTitulo) !=
                                    'PEDIDO_RECUSADO' &&
                                _normalizarStatus(statusTitulo) !=
                                    'PEDIDO_CANCELADO',
                            movimentoController:
                                movimentoController,
                            compacto: compacto,
                          ),
                          if (exibirCodigoEntrega) ...[
                            const SizedBox(height: 16),
                            _cartaoCodigoEntrega(),
                          ],
                          const SizedBox(height: 24),
                          FotoPedido(
                            key: fotoPedidoKey,
                            pedidoId: widget.pedidoId,
                          ),
                          const SizedBox(height: 24),
                          SeuPedido(
                            numeroPedido: numeroPedido,
                            nomeCliente: nomeCliente,
                            itens: itens,
                            subtotal: subtotal,
                            taxaEntrega: taxaEntrega,
                            total: total,
                          ),
                          const SizedBox(height: 16),
                          _ajudaCard(),
                          const SizedBox(height: 120),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Positioned(
              left: 0,
              right: 0,
              bottom: 0,
              child: BottomNavigation(
                paginaAtual: paginaAtual,
                onItemSelecionado: (indice) {
                  setState(() {
                    paginaAtual = indice;
                  });
                },
              ),
            ),
          ],
        ),
      ),
    );
  }

  // =============================================================
  // CARD DE AJUDA
  // =============================================================

  Widget _ajudaCard() {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(
          color: const Color(0xFFEDEDED),
        ),
      ),
      child: Row(
        children: [
          Container(
            width: 42,
            height: 42,
            decoration: BoxDecoration(
              color: PedidoCores.vermelho.withOpacity(0.08),
              borderRadius: BorderRadius.circular(13),
            ),
            child: const Icon(
              Icons.support_agent_rounded,
              color: PedidoCores.vermelho,
              size: 25,
            ),
          ),
          const SizedBox(width: 12),
          const Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Precisa de ajuda?',
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w900,
                  ),
                ),
                SizedBox(height: 3),
                Text(
                  'Entre em contato com o restaurante sobre seu pedido.',
                  style: TextStyle(
                    fontSize: 11,
                    height: 1.35,
                    color: PedidoCores.textoSuave,
                  ),
                ),
              ],
            ),
          ),
          const Icon(
            Icons.chevron_right_rounded,
            color: PedidoCores.textoSuave,
          ),
        ],
      ),
    );
  }
}
