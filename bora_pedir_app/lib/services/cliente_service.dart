
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

import 'auth_storage.dart';

class ClienteService {
  // Emulador Android.
  // Para dispositivo físico, substitua pelo IP da sua máquina.
  static const String baseUrl = 'http://10.0.2.2:3000/api';

  // ============================================================
  // ATUALIZAR FOTO DO PERFIL
  // PATCH /api/clientes/:id/foto
  // ============================================================

  static Future<String?> atualizarFotoPerfil({
    required int clienteId,
    required File arquivoImagem,
  }) async {
    final uri = Uri.parse('$baseUrl/clientes/$clienteId/foto');

    final request = http.MultipartRequest('PATCH', uri);

    final token = await AuthStorage.getToken();

    if (token != null && token.isNotEmpty) {
      request.headers['Authorization'] = 'Bearer $token';
    }

    // O nome do campo deve ser exatamente "foto".
    request.files.add(
      await http.MultipartFile.fromPath(
        'foto',
        arquivoImagem.path,
      ),
    );

    final response = await request.send();
    final responseBody = await response.stream.bytesToString();

    if (response.statusCode == 200 || response.statusCode == 201) {
      final json = jsonDecode(responseBody);

      final String? novoCaminho = json['foto'];

      if (novoCaminho != null) {
        await AuthStorage.salvarFoto(novoCaminho);
        return novoCaminho;
      }

      return null;
    }

    print('ERRO AO ATUALIZAR FOTO: ${response.statusCode}');
    print('RESPOSTA DO SERVIDOR: $responseBody');

    throw Exception(
      'Erro ao atualizar foto (${response.statusCode}): $responseBody',
    );
  }

  // ============================================================
  // ATUALIZAR DADOS DO CLIENTE
  // PUT /api/clientes/:id
  // ============================================================

  static Future<void> atualizarDados({
    required int clienteId,
    required String nome,
    required String email,
    required String telefone,
  }) async {
    final uri = Uri.parse('$baseUrl/clientes/$clienteId');

    final token = await AuthStorage.getToken();

    final headers = <String, String>{
      'Content-Type': 'application/json',
    };

    if (token != null && token.isNotEmpty) {
      headers['Authorization'] = 'Bearer $token';
    }

    final response = await http.put(
      uri,
      headers: headers,
      body: jsonEncode({
        'nome': nome.trim(),
        'email': email.trim(),
        'telefone': telefone.replaceAll(RegExp(r'\D'), ''),
      }),
    );

    if (response.statusCode == 200 || response.statusCode == 201) {
      return;
    }

    print('ERRO AO ATUALIZAR DADOS: ${response.statusCode}');
    print('RESPOSTA DO SERVIDOR: ${response.body}');

    throw Exception(
      'Erro ao atualizar dados (${response.statusCode}): ${response.body}',
    );
  }
}
