
import 'dart:convert';

import 'package:http/http.dart' as http;

class AuthService {
  static const String baseUrl = 'http://localhost:3000';

  // =============================================================
  // VALIDAR E CONVERTER STRING
  // =============================================================

  static String _validarTexto(
    String? valor, {
    required String mensagem,
  }) {
    final texto = valor?.trim() ?? '';

    if (texto.isEmpty) {
      throw Exception(mensagem);
    }

    return texto;
  }

  // =============================================================
  // DECODIFICAR RESPOSTA DO SERVIDOR
  // =============================================================

  static Map<String, dynamic> _decodificarResposta(
    http.Response response,
  ) {
    try {
      if (response.body.isEmpty) {
        throw Exception('O servidor retornou uma resposta vazia.');
      }

      final decoded = jsonDecode(response.body);

      if (decoded is Map) {
        return Map<String, dynamic>.from(decoded);
      }

      throw Exception('Formato de resposta inválido.');
    } catch (_) {
      throw Exception(
        'Não foi possível interpretar a resposta do servidor. '
        'Verifique se a API está funcionando.',
      );
    }
  }

  // =============================================================
  // LOGIN DO ENTREGADOR
  // =============================================================

  static Future<Map<String, dynamic>> loginEntregador({
    required String? email,
    required String? senha,
  }) async {
    final emailValidado = _validarTexto(
      email,
      mensagem: 'Informe seu e-mail.',
    );

    final senhaValidada = _validarTexto(
      senha,
      mensagem: 'Informe sua senha.',
    );

    final response = await http.post(
      Uri.parse('$baseUrl/api/login-entregador'),
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: jsonEncode({
        'email': emailValidado,
        'senha': senhaValidada,
      }),
    );

    final dados = _decodificarResposta(response);

    if (response.statusCode != 200) {
      throw Exception(
        dados['message']?.toString() ??
            dados['error']?.toString() ??
            'Erro ao realizar login.',
      );
    }

    // Obtém os dados do entregador.
    final entregador = dados['entregador'] is Map
        ? Map<String, dynamic>.from(dados['entregador'])
        : dados;

    final situacao = (entregador['situacao_cadastral'] ?? '')
        .toString()
        .trim()
        .toUpperCase();

    // Verifica a situação cadastral.
    if (situacao != 'APROVADO') {
      switch (situacao) {
        case 'PENDENTE':
          throw Exception(
            'Seu cadastro ainda está em análise. '
            'Aguarde a aprovação para acessar o aplicativo.',
          );

        case 'SUSPENSO':
          throw Exception(
            'Seu cadastro está suspenso. '
            'Entre em contato com o suporte.',
          );

        case 'INATIVO':
          throw Exception(
            'Seu cadastro está inativo. '
            'Entre em contato com o suporte.',
          );

        default:
          throw Exception(
            'Não foi possível verificar a situação do seu cadastro. '
            'Entre em contato com o suporte.',
          );
      }
    }

    return dados;
  }

  // =============================================================
  // ENVIAR CÓDIGO DE RECUPERAÇÃO
  // =============================================================

  static Future<Map<String, dynamic>> enviarCodigoRecuperacao({
    required String? email,
  }) async {
    final emailValidado = _validarTexto(
      email,
      mensagem: 'Informe seu e-mail.',
    );

    return _requisicaoRecuperacao(
      rota: 'enviar-codigo',
      dados: {
        'email': emailValidado,
      },
    );
  }

  // =============================================================
  // VERIFICAR CÓDIGO DE RECUPERAÇÃO
  // =============================================================

  static Future<Map<String, dynamic>> verificarCodigoRecuperacao({
    required String? email,
    required String? codigo,
  }) async {
    final emailValidado = _validarTexto(
      email,
      mensagem: 'Informe seu e-mail.',
    );

    final codigoValidado = _validarTexto(
      codigo,
      mensagem: 'Informe o código recebido.',
    );

    return _requisicaoRecuperacao(
      rota: 'verificar-codigo',
      dados: {
        'email': emailValidado,
        'codigo': codigoValidado,
      },
    );
  }

  // =============================================================
  // CADASTRAR NOVA SENHA
  // =============================================================

  static Future<Map<String, dynamic>> novaSenha({
    required String? email,
    required String? codigo,
    required String? novaSenha,
  }) async {
    final emailValidado = _validarTexto(
      email,
      mensagem: 'Informe seu e-mail.',
    );

    final codigoValidado = _validarTexto(
      codigo,
      mensagem: 'Informe o código de recuperação.',
    );

    final senhaValidada = _validarTexto(
      novaSenha,
      mensagem: 'Informe sua nova senha.',
    );

    return _requisicaoRecuperacao(
      rota: 'nova-senha',
      dados: {
        'email': emailValidado,
        'codigo': codigoValidado,
        'novaSenha': senhaValidada,
      },
    );
  }

  // =============================================================
  // REQUISIÇÃO PADRÃO DA RECUPERAÇÃO DE SENHA
  // =============================================================

  static Future<Map<String, dynamic>> _requisicaoRecuperacao({
    required String rota,
    required Map<String, dynamic> dados,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/api/recuperacao-senha/$rota'),
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: jsonEncode(dados),
    );

    final resposta = _decodificarResposta(response);

    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(
        resposta['message']?.toString() ??
            resposta['error']?.toString() ??
            'Não foi possível realizar a operação. Tente novamente.',
      );
    }

    return resposta;
  }
}
