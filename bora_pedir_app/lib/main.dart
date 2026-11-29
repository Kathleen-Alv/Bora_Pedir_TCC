import 'package:flutter/material.dart';

import 'app/app.dart';
import 'services/monitor_cancelamento_pedido_service.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  await MonitorCancelamentoPedidoService.instance.inicializar();

  runApp(const MeuApp());
}