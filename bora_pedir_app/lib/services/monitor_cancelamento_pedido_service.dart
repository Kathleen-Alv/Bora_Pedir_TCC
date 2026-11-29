import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import 'package:workmanager/workmanager.dart';

const String _taskVerificarCancelamento =
    'bora_pedir_verificar_cancelamento';

const String _prefStatusPedidosKey = 'monitor_status_pedidos_v4';
const String _prefIdsNotificadosKey = 'monitor_ids_notificados_v4';
const String _prefPedidoAtivoIdKey = 'monitor_pedido_ativo_id_v4';

const String _apiBaseUrl = String.fromEnvironment(
  'API_URL',
  defaultValue: kIsWeb ? 'http://localhost:3000' : 'http://10.0.2.2:3000',
);

const List<String> _rotasCandidatasPedidos = [
  '/api/pedidos/cliente',
  '/api/pedidos/meus',
  '/api/pedidos/usuario',
  '/api/pedidos',
];

@pragma('vm:entry-point')
void callbackDispatcher() {
  WidgetsFlutterBinding.ensureInitialized();

  Workmanager().executeTask((task, inputData) async {
    try {
      if (task == _taskVerificarCancelamento) {
        await MonitorCancelamentoPedidoService.instance
            .inicializarNotificacoesBackground();

        await MonitorCancelamentoPedidoService.instance
            .verificarAgora(emBackground: true);
      }
      return true;
    } catch (e) {
      debugPrint('Erro no monitoramento em background: $e');
      return false;
    }
  });
}

class _PedidoCanceladoAviso {
  final int id;
  final String codigoPedido;
  final String nomeComercio;
  final String motivo;

  const _PedidoCanceladoAviso({
    required this.id,
    required this.codigoPedido,
    required this.nomeComercio,
    required this.motivo,
  });
}

class MonitorCancelamentoPedidoService with WidgetsBindingObserver {
  MonitorCancelamentoPedidoService._();

  static final MonitorCancelamentoPedidoService instance =
      MonitorCancelamentoPedidoService._();

  final GlobalKey<NavigatorState> navigatorKey =
      GlobalKey<NavigatorState>();

  final FlutterLocalNotificationsPlugin _notificacoes =
      FlutterLocalNotificationsPlugin();

  Timer? _timer;

  bool _inicializado = false;
  bool _notificacoesInicializadas = false;
  bool _dialogAberto = false;

  // Fila de execução sequencial para evitar race condition no SharedPreferences
  Future<void> _filaOperacoesStorage = Future<void>.value();

  String? _rotaValidaDetectada;
  bool _todasRotasListaFalharam = false;

  AppLifecycleState _appState = AppLifecycleState.resumed;

  final List<_PedidoCanceladoAviso> _filaModais = [];
  final Set<String> _idsJaProcessadosNaSessao = {};

  static String get baseUrl => _apiBaseUrl;

  Future<void> inicializar() async {
    if (_inicializado) return;

    try {
      WidgetsFlutterBinding.ensureInitialized();
      await _inicializarNotificacoes();
      WidgetsBinding.instance.addObserver(this);

      try {
        await Workmanager().initialize(callbackDispatcher);
        await Workmanager().registerPeriodicTask(
          _taskVerificarCancelamento,
          _taskVerificarCancelamento,
          frequency: const Duration(minutes: 15),
          constraints: Constraints(networkType: NetworkType.connected),
          existingWorkPolicy: ExistingWorkPolicy.keep,
        );
      } catch (e) {
        debugPrint('[MonitorCancelamento] Workmanager ignorado: $e');
      }

      _inicializado = true;
      _iniciarTimerForeground();
      await verificarAgora();
    } catch (e) {
      debugPrint('[MonitorCancelamento] Erro ao inicializar: $e');
      _inicializado = false;
    }
  }

  Future<void> inicializarNotificacoesBackground() async {
    await _inicializarNotificacoes();
  }

  Future<void> _inicializarNotificacoes() async {
    if (_notificacoesInicializadas) return;

    const androidInit = AndroidInitializationSettings('@mipmap/ic_launcher');
    const iosInit = DarwinInitializationSettings(
      requestAlertPermission: true,
      requestBadgePermission: true,
      requestSoundPermission: true,
    );

    await _notificacoes.initialize(
      const InitializationSettings(android: androidInit, iOS: iosInit),
    );

    await _notificacoes
        .resolvePlatformSpecificImplementation<
            AndroidFlutterLocalNotificationsPlugin>()
        ?.requestNotificationsPermission();

    _notificacoesInicializadas = true;
  }

  void _iniciarTimerForeground() {
    _timer?.cancel();
    _timer = Timer.periodic(
      const Duration(seconds: 6),
      (_) {
        if (_appState == AppLifecycleState.resumed) {
          verificarAgora();
        }
        _processarFilaModais();
      },
    );
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _appState = state;
    if (state == AppLifecycleState.resumed) {
      verificarAgora();
      _processarFilaModais();
    }
  }

  /// Garante que apenas uma leitura/gravação no SharedPreferences ocorra por vez.
  Future<T> _executarExclusivo<T>(Future<T> Function() acao) {
    final completer = Completer<T>();
    _filaOperacoesStorage = _filaOperacoesStorage.then((_) async {
      try {
        final resultado = await acao();
        completer.complete(resultado);
      } catch (e, st) {
        completer.completeError(e, st);
      }
    });
    return completer.future;
  }

  /// Permite que telas (como PedidoPage) repassem um pedido diretamente.
  Future<void> processarPedidoMapa(
    Map<String, dynamic> item, {
    bool emBackground = false,
  }) {
    return _executarExclusivo(() async {
      final prefs = await SharedPreferences.getInstance();

      final int id = int.tryParse(
            (item['id'] ?? item['pedido_id'] ?? '').toString(),
          ) ??
          0;

      final String statusAtual =
          (item['status'] ?? '').toString().trim().toUpperCase();

      final bool pedidoEncerrado = statusAtual == 'CANCELADO' ||
          statusAtual == 'CANCELADA' ||
          statusAtual == 'RECUSADO' ||
          statusAtual == 'CONCLUIDO' ||
          statusAtual == 'ENTREGUE';

      if (id > 0 && !pedidoEncerrado) {
        await prefs.setInt(_prefPedidoAtivoIdKey, id);
      }

      final statusSalvos = _lerMapa(prefs.getString(_prefStatusPedidosKey));
      final idsNotificados =
          (prefs.getStringList(_prefIdsNotificadosKey) ?? <String>[]).toSet();

      await _avaliarPedido(
        item: item,
        statusSalvos: statusSalvos,
        idsNotificados: idsNotificados,
        emBackground: emBackground,
      );

      await prefs.setString(_prefStatusPedidosKey, jsonEncode(statusSalvos));
      await prefs.setStringList(
        _prefIdsNotificadosKey,
        idsNotificados.toList(),
      );
    });
  }

  Future<void> verificarAgora({bool emBackground = false}) {
    return _executarExclusivo(() async {
      try {
        final prefs = await SharedPreferences.getInstance();
        final token = prefs.getString('token');
        if (token == null || token.trim().isEmpty) return;

        final List<dynamic>? lista =
            await _buscarListaPedidosComFallback(token);

        final Map<String, dynamic> statusSalvos =
            _lerMapa(prefs.getString(_prefStatusPedidosKey));
        final Set<String> idsNotificados =
            (prefs.getStringList(_prefIdsNotificadosKey) ?? <String>[])
                .toSet();

        if (lista != null) {
          for (final item in lista) {
            if (item is Map) {
              await _avaliarPedido(
                item: Map<String, dynamic>.from(item),
                statusSalvos: statusSalvos,
                idsNotificados: idsNotificados,
                emBackground: emBackground,
              );
            }
          }
        } else {
          final int? pedidoAtivoId = prefs.getInt(_prefPedidoAtivoIdKey);
          if (pedidoAtivoId != null && pedidoAtivoId > 0) {
            await _verificarPedidoPorId(
              pedidoId: pedidoAtivoId,
              token: token,
              statusSalvos: statusSalvos,
              idsNotificados: idsNotificados,
              emBackground: emBackground,
              prefs: prefs,
            );
          }
        }

        await prefs.setString(_prefStatusPedidosKey, jsonEncode(statusSalvos));
        await prefs.setStringList(
          _prefIdsNotificadosKey,
          idsNotificados.toList(),
        );
      } catch (e) {
        debugPrint('[MonitorCancelamento] Erro na consulta: $e');
      }
    });
  }

  Future<List<dynamic>?> _buscarListaPedidosComFallback(String token) async {
    if (_todasRotasListaFalharam) return null;

    final rotas = _rotaValidaDetectada != null
        ? [_rotaValidaDetectada!]
        : _rotasCandidatasPedidos;

    for (final rota in rotas) {
      try {
        final uri = Uri.parse('$baseUrl$rota');
        final resposta = await http
            .get(
              uri,
              headers: {
                'Authorization': 'Bearer $token',
                'Accept': 'application/json',
              },
            )
            .timeout(const Duration(seconds: 8));

        if (resposta.statusCode == 200) {
          final dynamic corpo = jsonDecode(utf8.decode(resposta.bodyBytes));
          final List<dynamic>? lista = _extrairListaPedidos(corpo);
          if (lista != null) {
            _rotaValidaDetectada = rota;
            return lista;
          }
        }
      } catch (_) {
        // Tenta a próxima rota candidata
      }
    }

    if (_rotaValidaDetectada == null) {
      _todasRotasListaFalharam = true;
    }

    return null;
  }

  Future<void> _verificarPedidoPorId({
    required int pedidoId,
    required String token,
    required Map<String, dynamic> statusSalvos,
    required Set<String> idsNotificados,
    required bool emBackground,
    required SharedPreferences prefs,
  }) async {
    try {
      final resposta = await http
          .get(
            Uri.parse('$baseUrl/api/pedidos/$pedidoId'),
            headers: {
              'Authorization': 'Bearer $token',
              'Accept': 'application/json',
            },
          )
          .timeout(const Duration(seconds: 8));

      if (resposta.statusCode != 200) return;

      final dynamic corpo = jsonDecode(utf8.decode(resposta.bodyBytes));
      if (corpo is Map && corpo['pedido'] is Map) {
        final pedidoMap = Map<String, dynamic>.from(corpo['pedido']);
        await _avaliarPedido(
          item: pedidoMap,
          statusSalvos: statusSalvos,
          idsNotificados: idsNotificados,
          emBackground: emBackground,
        );

        final statusAtual =
            (pedidoMap['status'] ?? '').toString().trim().toUpperCase();
        if (statusAtual == 'CANCELADO' ||
            statusAtual == 'CANCELADA' ||
            statusAtual == 'RECUSADO' ||
            statusAtual == 'CONCLUIDO' ||
            statusAtual == 'ENTREGUE') {
          await prefs.remove(_prefPedidoAtivoIdKey);
        }
      }
    } catch (_) {
      // Silencioso no fallback
    }
  }

  Future<void> _avaliarPedido({
    required Map<String, dynamic> item,
    required Map<String, dynamic> statusSalvos,
    required Set<String> idsNotificados,
    required bool emBackground,
  }) async {
    final int id = int.tryParse(
          (item['id'] ?? item['pedido_id'] ?? '').toString(),
        ) ??
        0;
    if (id <= 0) return;

    final String chaveId = id.toString();
    final String statusAtual =
        (item['status'] ?? '').toString().trim().toUpperCase();
    final String? statusAnterior = statusSalvos[chaveId]?.toString();

    final String motivoBruto = (item['motivo_recusa'] ??
            item['motivo_cancelamento'] ??
            item['motivo'] ??
            '')
        .toString()
        .trim();

    final String canceladoPor =
        (item['cancelado_por'] ?? '').toString().trim().toUpperCase();

    final bool canceladoPeloCliente = canceladoPor == 'CLIENTE' ||
        RegExp(r'^Cancelado pelo CLIENTE:', caseSensitive: false)
            .hasMatch(motivoBruto);

    final bool isCancelado = statusAtual == 'CANCELADO' ||
        statusAtual == 'CANCELADA' ||
        statusAtual == 'RECUSADO';

    final bool canceladoPeloComercio = isCancelado && !canceladoPeloCliente;

    // Se já estava cancelado antes mesmo de ser observado pelo app, apenas registra o estado
    if (statusAnterior == null && isCancelado) {
      statusSalvos[chaveId] = statusAtual;
      idsNotificados.add(chaveId);
      _idsJaProcessadosNaSessao.add(chaveId);
      return;
    }

    final bool jaNotificado = idsNotificados.contains(chaveId) ||
        _idsJaProcessadosNaSessao.contains(chaveId);

    final bool deveNotificar = canceladoPeloComercio &&
        !jaNotificado &&
        statusAnterior != statusAtual;

    // Atualiza imediatamente o status e trava o ID antes de qualquer operação assíncrona
    statusSalvos[chaveId] = statusAtual;

    if (deveNotificar) {
      idsNotificados.add(chaveId);
      _idsJaProcessadosNaSessao.add(chaveId);

      final String codigoPedido =
          (item['codigo'] ?? '#$id').toString().trim();

      final String nomeComercio = (item['nome_restaurante'] ??
              item['nome_comercio'] ??
              item['comercio_nome'] ??
              item['estabelecimento'] ??
              'o comércio')
          .toString()
          .trim();

      final String motivoLimpo = motivoBruto
          .replaceFirst(
            RegExp(r'^Cancelado pelo COM[ÉE]RCIO:\s*', caseSensitive: false),
            '',
          )
          .trim();

      final aviso = _PedidoCanceladoAviso(
        id: id,
        codigoPedido: codigoPedido,
        nomeComercio: nomeComercio.isEmpty ? 'o comércio' : nomeComercio,
        motivo: motivoLimpo.isEmpty ? 'Motivo não informado.' : motivoLimpo,
      );

      final bool appEmSegundoPlano =
          emBackground || _appState != AppLifecycleState.resumed;

      if (appEmSegundoPlano) {
        await _exibirNotificacaoSistema(aviso);
      } else {
        _enfileirarModal(aviso);
      }
    }
  }

  List<dynamic>? _extrairListaPedidos(dynamic corpo) {
    if (corpo is List) return corpo;
    if (corpo is! Map) return null;
    if (corpo['pedidos'] is List) return corpo['pedidos'] as List<dynamic>;
    if (corpo['dados'] is List) return corpo['dados'] as List<dynamic>;
    if (corpo['data'] is List) return corpo['data'] as List<dynamic>;
    return null;
  }

  Map<String, dynamic> _lerMapa(String? raw) {
    if (raw == null || raw.isEmpty) return <String, dynamic>{};
    try {
      final decoded = jsonDecode(raw);
      return decoded is Map
          ? Map<String, dynamic>.from(decoded)
          : <String, dynamic>{};
    } catch (_) {
      return <String, dynamic>{};
    }
  }

  Future<void> _exibirNotificacaoSistema(_PedidoCanceladoAviso aviso) async {
    await _inicializarNotificacoes();

    const androidDetalhes = AndroidNotificationDetails(
      'cancelamento_pedidos_channel',
      'Cancelamento de Pedidos',
      channelDescription: 'Notifica quando um comércio cancela seu pedido.',
      importance: Importance.max,
      priority: Priority.high,
      color: Color(0xFFBD1221),
      playSound: true,
      enableVibration: true,
    );

    const iosDetalhes = DarwinNotificationDetails(
      presentAlert: true,
      presentSound: true,
      presentBadge: true,
    );

    await _notificacoes.show(
      aviso.id,
      'Pedido ${aviso.codigoPedido} cancelado',
      'Seu pedido do comércio ${aviso.nomeComercio} '
          'foi cancelado. Motivo: ${aviso.motivo}',
      const NotificationDetails(
        android: androidDetalhes,
        iOS: iosDetalhes,
      ),
    );
  }

  void _enfileirarModal(_PedidoCanceladoAviso aviso) {
    if (!_filaModais.any((item) => item.id == aviso.id)) {
      _filaModais.add(aviso);
    }
    _processarFilaModais();
  }

  void _processarFilaModais() {
    if (_dialogAberto || _filaModais.isEmpty) return;

    final context = navigatorKey.currentContext;
    if (context == null) return;

    final aviso = _filaModais.removeAt(0);
    _dialogAberto = true;

    showDialog<void>(
      context: context,
      barrierDismissible: false,
      useRootNavigator: true,
      builder: (dialogContext) {
        return AlertDialog(
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(20),
          ),
          titlePadding: const EdgeInsets.fromLTRB(24, 24, 24, 8),
          contentPadding: const EdgeInsets.fromLTRB(24, 4, 24, 16),
          actionsPadding: const EdgeInsets.fromLTRB(24, 0, 24, 20),
          title: Row(
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: const Color(0xFFBD1221).withValues(alpha: 0.1),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: const Icon(
                  Icons.cancel_rounded,
                  color: Color(0xFFBD1221),
                  size: 24,
                ),
              ),
              const SizedBox(width: 12),
              const Expanded(
                child: Text(
                  'Pedido cancelado',
                  style: TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w900,
                    color: Color(0xFF171717),
                  ),
                ),
              ),
            ],
          ),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Seu pedido ${aviso.codigoPedido} do comércio '
                '${aviso.nomeComercio} foi cancelado.',
                style: const TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w600,
                  height: 1.4,
                  color: Color(0xFF171717),
                ),
              ),
              const SizedBox(height: 12),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: const Color(0xFFFDEBEC),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: const Color(0xFFF2B8BE)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'MOTIVO INFORMADO',
                      style: TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.w800,
                        letterSpacing: 0.6,
                        color: Color(0xFF8F0D19),
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      aviso.motivo,
                      style: const TextStyle(
                        fontSize: 13.5,
                        fontWeight: FontWeight.w600,
                        color: Color(0xFF3A1216),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          actions: [
            SizedBox(
              width: double.infinity,
              height: 46,
              child: ElevatedButton(
                onPressed: () => Navigator.of(dialogContext).pop(),
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFFBD1221),
                  foregroundColor: Colors.white,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                child: const Text(
                  'OK',
                  style: TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
            ),
          ],
        );
      },
    ).whenComplete(() {
      _dialogAberto = false;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        _processarFilaModais();
      });
    });
  }

  void pararMonitoramento() {
    _timer?.cancel();
    _timer = null;
    WidgetsBinding.instance.removeObserver(this);
    _inicializado = false;
  }
}