
import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import 'comercio_service.dart';

class PedidoService {
  static const String _caminho = '/api/pedidos';

  // ============================================================
  // OBTER TOKEN
  // ============================================================

  static Future<String> _obterToken() async {
    final preferencias = await SharedPreferences.getInstance();

    final token = preferencias.getString('token');

    if (token == null || token.trim().isEmpty) {
      throw Exception('Sessão expirada. Faça login novamente.');
    }

    return token;
  }

  // ============================================================
  // CABEÇALHOS DA REQUISIÇÃO
  // ============================================================

  static Map<String, String> _cabecalhos(String token) {
    return {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'Authorization': 'Bearer $token',
    };
  }

  // ============================================================
  // TRATAR RESPOSTA DA API
  // ============================================================

  static Map<String, dynamic> _tratarResposta(
    http.Response resposta, {
    String mensagemErro = 'Não foi possível concluir a operação.',
  }) {
    final contentType =
        resposta.headers['content-type']?.toLowerCase() ?? '';

    if (!contentType.contains('application/json')) {
      throw Exception(
        'O servidor retornou uma resposta inválida. '
        'Verifique a disponibilidade e a rota da API.',
      );
    }

    dynamic dados;

    try {
      dados = jsonDecode(resposta.body);
    } catch (_) {
      throw Exception(
        'Não foi possível interpretar a resposta do servidor.',
      );
    }

    if (dados is! Map<String, dynamic>) {
      throw Exception('Formato de resposta inválido.');
    }

    if (resposta.statusCode < 200 || resposta.statusCode >= 300) {
      final mensagem =
          dados['message'] ??
          dados['mensagem'] ??
          dados['erro'] ??
          mensagemErro;

      throw Exception(mensagem.toString());
    }

    return dados;
  }

  // ============================================================
  // CRIAR PEDIDO
  // POST /api/pedidos
  // ============================================================

  static Future<Map<String, dynamic>> criarPedido({
    required int enderecoId,
    required String formaPagamento,
    double? trocoPara,
    String? observacao,
  }) async {
    if (enderecoId <= 0) {
      throw Exception('Selecione um endereço válido.');
    }

    final pagamento = formaPagamento.trim().toUpperCase();

    if (pagamento.isEmpty) {
      throw Exception('Selecione uma forma de pagamento.');
    }

    // Validar troco.
    if (pagamento == 'DINHEIRO' &&
        trocoPara != null &&
        trocoPara <= 0) {
      throw Exception('Informe um valor válido para o troco.');
    }

    final token = await _obterToken();

    final url = Uri.parse(
      '${ComercioService.baseUrl}$_caminho',
    );

    final dados = <String, dynamic>{
      'endereco_id': enderecoId,
      'forma_pagamento': pagamento,
      'observacao': observacao?.trim() ?? '',
    };

    // Troco somente para pagamento em dinheiro.
    if (pagamento == 'DINHEIRO' && trocoPara != null) {
      dados['troco_para'] = trocoPara;
    }

    try {
      final resposta = await http.post(
        url,
        headers: _cabecalhos(token),
        body: jsonEncode(dados),
      );

      final resultado = _tratarResposta(
        resposta,
        mensagemErro: 'Não foi possível finalizar o pedido.',
      );

      // Validar se o servidor retornou os dados do pedido.
      final pedido = resultado['pedido'];

      if (pedido == null || pedido is! Map) {
        throw Exception(
          'O servidor não retornou os dados do pedido.',
        );
      }

      if (pedido['id'] == null) {
        throw Exception(
          'O servidor não retornou o ID do pedido.',
        );
      }

      return resultado;
    } on http.ClientException {
      throw Exception(
        'Não foi possível conectar ao servidor. '
        'Verifique sua conexão.',
      );
    } catch (e) {
      rethrow;
    }
  }

  // ============================================================
  // CANCELAR PEDIDO (CLIENTE)
  // PATCH /api/pedidos/:id/cancelar
  // ============================================================

  static Future<Map<String, dynamic>> cancelarPedido({
    required int pedidoId,
    required String motivo,
  }) async {
    if (pedidoId <= 0) {
      throw Exception('ID do pedido inválido.');
    }

    final motivoLimpo = motivo.trim();

    if (motivoLimpo.isEmpty) {
      throw Exception('Informe o motivo do cancelamento.');
    }

    final token = await _obterToken();

    final url = Uri.parse(
      '${ComercioService.baseUrl}$_caminho/$pedidoId/cancelar',
    );

    try {
      final resposta = await http.patch(
        url,
        headers: _cabecalhos(token),
        body: jsonEncode({
          'motivo_cancelamento': motivoLimpo,
          'cancelado_por': 'CLIENTE',
        }),
      );

      final resultado = _tratarResposta(
        resposta,
        mensagemErro: 'Não foi possível cancelar o pedido.',
      );

      return resultado;
    } on http.ClientException {
      throw Exception(
        'Não foi possível conectar ao servidor. '
        'Verifique sua conexão.',
      );
    } catch (e) {
      rethrow;
    }
  }
}