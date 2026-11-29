
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import '../../../../services/auth_storage.dart';
import '../../../../services/comercio_service.dart';

class MeusDadosPage extends StatefulWidget {
  const MeusDadosPage({super.key});

  @override
  State<MeusDadosPage> createState() => _MeusDadosPageState();
}

class _MeusDadosPageState extends State<MeusDadosPage> {
  static const Color vermelho = Color(0xFFC8102E);
  static const Color fundo = Color(0xFFF8F8F8);
  static const Color texto = Color(0xFF222222);
  static const Color cinza = Color(0xFF777777);

  final _formKey = GlobalKey<FormState>();

  final nomeController = TextEditingController();
  final emailController = TextEditingController();
  final telefoneController = TextEditingController();

  String? clienteId;
  bool carregando = true;
  bool salvando = false;

  String get baseUrl => ComercioService.baseUrl;

  @override
  void initState() {
    super.initState();
    _carregarDados();
  }

  @override
  void dispose() {
    nomeController.dispose();
    emailController.dispose();
    telefoneController.dispose();
    super.dispose();
  }

  // ============================================================
  // FORMATAÇÃO DO TELEFONE
  // ============================================================

  String _somenteNumeros(String valor) {
    return valor.replaceAll(RegExp(r'\D'), '');
  }

  String _formatarTelefone(String valor) {
    String numeros = _somenteNumeros(valor);

    if (numeros.length > 11) {
      numeros = numeros.substring(0, 11);
    }

    if (numeros.isEmpty) return '';

    if (numeros.length <= 2) {
      return '($numeros';
    }

    return '(${numeros.substring(0, 2)}) ${numeros.substring(2)}';
  }

  // ============================================================
  // CARREGAR DADOS DO CLIENTE
  // ============================================================

  Future<void> _carregarDados() async {
    try {
      final nome = await AuthStorage.getNome();
      final email = await AuthStorage.getEmail();
      final telefone = await AuthStorage.getTelefone();
      final id = await AuthStorage.getClienteId();

      nomeController.text = nome ?? '';
      emailController.text = email ?? '';
      telefoneController.text = _formatarTelefone(telefone ?? '');

      clienteId = id?.toString();
    } catch (e) {
      _mensagem('Não foi possível carregar seus dados.');
    } finally {
      if (mounted) {
        setState(() {
          carregando = false;
        });
      }
    }
  }

  // ============================================================
  // HEADERS
  // ============================================================

  Future<Map<String, String>> _headers() async {
    final token = await AuthStorage.getToken();

    return {
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      if (token != null && token.isNotEmpty)
        'Authorization': 'Bearer $token',
    };
  }

  // ============================================================
  // SALVAR ALTERAÇÕES
  // ============================================================

  Future<void> _salvarDados() async {
    if (!_formKey.currentState!.validate()) {
      return;
    }

    if (clienteId == null || clienteId!.isEmpty) {
      _mensagem('Não foi possível identificar sua conta.');
      return;
    }

    setState(() {
      salvando = true;
    });

    try {
      final telefoneSemMascara =
          _somenteNumeros(telefoneController.text);

      final dados = {
        'nome': nomeController.text.trim(),
        'email': emailController.text.trim(),
        'telefone': telefoneSemMascara,
      };

      final resposta = await http.put(
        Uri.parse('$baseUrl/api/clientes/$clienteId'),
        headers: await _headers(),
        body: jsonEncode(dados),
      );

      Map<String, dynamic> retorno = {};

      try {
        final decodificado = jsonDecode(resposta.body);

        if (decodificado is Map) {
          retorno = Map<String, dynamic>.from(decodificado);
        }
      } catch (_) {
        // Resposta sem JSON.
      }

      if (resposta.statusCode == 200 ||
          resposta.statusCode == 201) {
        final prefs = await SharedPreferences.getInstance();

        await prefs.setString('nome', dados['nome']!);
        await prefs.setString('email', dados['email']!);
        await prefs.setString('telefone', dados['telefone']!);

        if (!mounted) return;

        _mensagem('Seus dados foram atualizados com sucesso!');
      } else {
        throw Exception(
          retorno['message'] ??
              retorno['erro'] ??
              'Não foi possível atualizar seus dados.',
        );
      }
    } catch (e) {
      if (mounted) {
        _mensagem(
          e.toString().replaceFirst('Exception: ', ''),
        );
      }
    } finally {
      if (mounted) {
        setState(() {
          salvando = false;
        });
      }
    }
  }

  // ============================================================
  // MENSAGEM
  // ============================================================

  void _mensagem(String mensagem) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(mensagem),
        backgroundColor: texto,
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  // ============================================================
  // CAMPO
  // ============================================================

  Widget _campo({
    required String titulo,
    required String dica,
    required IconData icone,
    required TextEditingController controller,
    TextInputType? teclado,
    String? Function(String?)? validator,
    bool email = false,
    List<TextInputFormatter>? formatters,
  }) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          titulo,
          style: const TextStyle(
            color: texto,
            fontSize: 13,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 8),
        TextFormField(
          controller: controller,
          keyboardType: teclado,
          inputFormatters: formatters,
          textCapitalization: email
              ? TextCapitalization.none
              : TextCapitalization.words,
          autocorrect: !email,
          enabled: !salvando,
          validator: validator,
          style: const TextStyle(
            fontSize: 14,
            color: texto,
          ),
          decoration: InputDecoration(
            hintText: dica,
            hintStyle: const TextStyle(
              color: Colors.grey,
              fontSize: 13,
            ),
            prefixIcon: Icon(
              icone,
              color: cinza,
              size: 20,
            ),
            filled: true,
            fillColor: const Color(0xFFF8F8F8),
            contentPadding: const EdgeInsets.symmetric(
              horizontal: 14,
              vertical: 15,
            ),
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(12),
              borderSide: BorderSide(
                color: Colors.grey.shade200,
              ),
            ),
            enabledBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(12),
              borderSide: BorderSide(
                color: Colors.grey.shade200,
              ),
            ),
            focusedBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(12),
              borderSide: const BorderSide(
                color: vermelho,
                width: 1.3,
              ),
            ),
            errorBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(12),
              borderSide: const BorderSide(
                color: vermelho,
              ),
            ),
            focusedErrorBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(12),
              borderSide: const BorderSide(
                color: vermelho,
              ),
            ),
          ),
        ),
      ],
    );
  }

  // ============================================================
  // TELA
  // ============================================================

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: fundo,
      appBar: AppBar(
        backgroundColor: Colors.white,
        elevation: 0,
        surfaceTintColor: Colors.white,
        leading: IconButton(
          onPressed: () => Navigator.pop(context),
          icon: const Icon(
            Icons.arrow_back_ios_new,
            color: texto,
            size: 19,
          ),
        ),
        title: const Text(
          'Meus dados',
          style: TextStyle(
            color: texto,
            fontSize: 18,
            fontWeight: FontWeight.w700,
          ),
        ),
      ),
      body: carregando
          ? const Center(
              child: CircularProgressIndicator(
                color: vermelho,
              ),
            )
          : SingleChildScrollView(
              padding: const EdgeInsets.all(20),
              child: Form(
                key: _formKey,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Informações pessoais',
                      style: TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w700,
                        color: texto,
                      ),
                    ),
                    const SizedBox(height: 7),
                    const Text(
                      'Mantenha seus dados atualizados para facilitar sua experiência no Bora Pedir.',
                      style: TextStyle(
                        fontSize: 13,
                        height: 1.5,
                        color: cinza,
                      ),
                    ),
                    const SizedBox(height: 27),

                    _campo(
                      titulo: 'Nome completo',
                      dica: 'Digite seu nome',
                      icone: Icons.person_outline,
                      controller: nomeController,
                      validator: (valor) {
                        if (valor == null || valor.trim().isEmpty) {
                          return 'Informe seu nome.';
                        }

                        if (valor.trim().length < 3) {
                          return 'Digite um nome válido.';
                        }

                        return null;
                      },
                    ),

                    const SizedBox(height: 21),

                    _campo(
                      titulo: 'E-mail',
                      dica: 'Digite seu e-mail',
                      icone: Icons.email_outlined,
                      controller: emailController,
                      teclado: TextInputType.emailAddress,
                      email: true,
                      validator: (valor) {
                        if (valor == null || valor.trim().isEmpty) {
                          return 'Informe seu e-mail.';
                        }

                        final emailValido = RegExp(
                          r'^[^@\s]+@[^@\s]+\.[^@\s]+$',
                        ).hasMatch(valor.trim());

                        if (!emailValido) {
                          return 'Digite um e-mail válido.';
                        }

                        return null;
                      },
                    ),

                    const SizedBox(height: 21),

                    _campo(
                      titulo: 'Telefone',
                      dica: '(11) 934567890',
                      icone: Icons.phone_outlined,
                      controller: telefoneController,
                      teclado: TextInputType.phone,
                      formatters: [
                        FilteringTextInputFormatter.digitsOnly,
                        LengthLimitingTextInputFormatter(11),
                        TextInputFormatter.withFunction(
                          (anterior, atual) {
                            final numeros = atual.text
                                .replaceAll(RegExp(r'\D'), '');

                            final formatado =
                                _formatarTelefone(numeros);

                            return TextEditingValue(
                              text: formatado,
                              selection: TextSelection.collapsed(
                                offset: formatado.length,
                              ),
                            );
                          },
                        ),
                      ],
                      validator: (valor) {
                        final numero = _somenteNumeros(valor ?? '');

                        if (numero.isEmpty) {
                          return 'Informe seu telefone.';
                        }

                        if (numero.length != 10 &&
                            numero.length != 11) {
                          return 'Digite um telefone com 10 ou 11 dígitos.';
                        }

                        return null;
                      },
                    ),

                    const SizedBox(height: 32),

                    SizedBox(
                      width: double.infinity,
                      height: 52,
                      child: ElevatedButton(
                        onPressed: salvando ? null : _salvarDados,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: vermelho,
                          foregroundColor: Colors.white,
                          disabledBackgroundColor:
                              vermelho.withOpacity(0.6),
                          elevation: 0,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(12),
                          ),
                        ),
                        child: salvando
                            ? const SizedBox(
                                width: 21,
                                height: 21,
                                child: CircularProgressIndicator(
                                  color: Colors.white,
                                  strokeWidth: 2,
                                ),
                              )
                            : const Text(
                                'Salvar alterações',
                                style: TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
    );
  }
}