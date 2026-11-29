
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;

import '../../../../services/auth_storage.dart';
import '../../../../services/comercio_service.dart';
import '../../../../services/cep_service.dart';

class MeusEnderecosPage extends StatefulWidget {
  const MeusEnderecosPage({super.key});

  @override
  State<MeusEnderecosPage> createState() => _MeusEnderecosPageState();
}

class _MeusEnderecosPageState extends State<MeusEnderecosPage> {
  static const Color vermelho = Color(0xFFC8102E);
  static const Color fundo = Color(0xFFF8F8F8);
  static const Color texto = Color(0xFF222222);
  static const Color cinza = Color(0xFF777777);

  final String baseUrl = ComercioService.baseUrl;

  List<Map<String, dynamic>> enderecos = [];

  bool carregando = true;

  @override
  void initState() {
    super.initState();
    _carregarEnderecos();
  }

  Future<String?> _obterToken() async {
    return await AuthStorage.getToken();
  }

  Future<Map<String, String>> _headers() async {
    final token = await _obterToken();

    return {
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      if (token != null && token.isNotEmpty)
        'Authorization': 'Bearer $token',
    };
  }

  // ============================================================
  // CARREGAR ENDEREÇOS
  // ============================================================

  Future<void> _carregarEnderecos() async {
    if (mounted) {
      setState(() => carregando = true);
    }

    try {
      final resposta = await http.get(
        Uri.parse('$baseUrl/api/enderecos-clientes'),
        headers: await _headers(),
      );

      final dados = jsonDecode(resposta.body);

      if (resposta.statusCode == 200) {
        List lista = [];

        if (dados is List) {
          lista = dados;
        } else if (dados is Map) {
          final resultado =
              dados['enderecos'] ??
              dados['dados'] ??
              dados['data'];

          if (resultado is List) {
            lista = resultado;
          }
        }

        if (mounted) {
          setState(() {
            enderecos = lista
                .whereType<Map>()
                .map((item) => Map<String, dynamic>.from(item))
                .toList();
          });
        }
      } else {
        throw Exception(
          dados is Map
              ? dados['message'] ?? 'Não foi possível carregar os endereços.'
              : 'Não foi possível carregar os endereços.',
        );
      }
    } catch (e) {
      if (mounted) {
        _mensagem('Erro ao carregar os endereços: $e');
      }
    } finally {
      if (mounted) {
        setState(() => carregando = false);
      }
    }
  }

  // ============================================================
  // SALVAR ENDEREÇO
  // ============================================================

  Future<void> _salvarEndereco({
    required Map<String, dynamic> dados,
    int? id,
  }) async {
    try {
      final bool editando = id != null;

      final url = editando
          ? '$baseUrl/api/enderecos-clientes/$id'
          : '$baseUrl/api/enderecos-clientes';

      final resposta = editando
          ? await http.put(
              Uri.parse(url),
              headers: await _headers(),
              body: jsonEncode(dados),
            )
          : await http.post(
              Uri.parse(url),
              headers: await _headers(),
              body: jsonEncode(dados),
            );

      final retorno = jsonDecode(resposta.body);

      if (resposta.statusCode == 200 ||
          resposta.statusCode == 201) {
        if (!mounted) return;

        Navigator.pop(context);

        _mensagem(
          editando
              ? 'Endereço atualizado com sucesso!'
              : 'Endereço adicionado com sucesso!',
        );

        await _carregarEnderecos();
      } else {
        throw Exception(
          retorno is Map
              ? retorno['message'] ?? 'Não foi possível salvar o endereço.'
              : 'Não foi possível salvar o endereço.',
        );
      }
    } catch (e) {
      if (mounted) {
        _mensagem('Erro ao salvar endereço: $e');
      }
    }
  }

  // ============================================================
  // FORMULÁRIO DE ENDEREÇO
  // ============================================================

  void _abrirFormulario({Map<String, dynamic>? endereco}) {
    final bool editando = endereco != null;

    final nomeController = TextEditingController(
      text: endereco?['nome_endereco']?.toString() ?? '',
    );

    final cepController = TextEditingController(
      text: endereco?['cep']?.toString() ?? '',
    );

    final enderecoController = TextEditingController(
      text: endereco?['endereco']?.toString() ?? '',
    );

    final numeroController = TextEditingController(
      text: endereco?['numero']?.toString() ?? '',
    );

    final complementoController = TextEditingController(
      text: endereco?['complemento']?.toString() ?? '',
    );

    final bairroController = TextEditingController(
      text: endereco?['bairro']?.toString() ?? '',
    );

    final cidadeController = TextEditingController(
      text: endereco?['cidade']?.toString() ?? '',
    );

    final estadoController = TextEditingController(
      text: endereco?['estado']?.toString() ?? '',
    );

    final referenciaController = TextEditingController(
      text: endereco?['referencia']?.toString() ?? '',
    );

    final formKey = GlobalKey<FormState>();

    bool consultandoCep = false;
    String? ultimoCepConsultado;
    String? erroCep;

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (contextModal) {
        return StatefulBuilder(
          builder: (contextModal, setModalState) {
            Future<void> consultarCep(String valor) async {
              final cepLimpo = valor.replaceAll(
                RegExp(r'\D'),
                '',
              );

              if (cepLimpo.length != 8) {
                setModalState(() {
                  erroCep = null;
                });
                return;
              }

              if (ultimoCepConsultado == cepLimpo) {
                return;
              }

              ultimoCepConsultado = cepLimpo;

              setModalState(() {
                consultandoCep = true;
                erroCep = null;
              });

              try {
                final resultado =
                    await CepService.buscarCep(cepLimpo);

                if (resultado == null) {
                  throw Exception('CEP não encontrado.');
                }

                enderecoController.text =
                    resultado['logradouro'] ?? '';

                complementoController.text =
                    resultado['complemento'] ?? '';

                bairroController.text =
                    resultado['bairro'] ?? '';

                cidadeController.text =
                    resultado['cidade'] ?? '';

                estadoController.text =
                    resultado['estado'] ?? '';

                setModalState(() {
                  consultandoCep = false;
                  erroCep = null;
                });
              } catch (e) {
                setModalState(() {
                  consultandoCep = false;
                  erroCep = e.toString().replaceFirst(
                    'Exception: ',
                    '',
                  );
                });
              }
            }

            return Padding(
              padding: EdgeInsets.only(
                bottom: MediaQuery.of(contextModal)
                    .viewInsets
                    .bottom,
              ),
              child: Container(
                constraints: BoxConstraints(
                  maxHeight:
                      MediaQuery.of(contextModal).size.height * 0.92,
                ),
                decoration: const BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.vertical(
                    top: Radius.circular(24),
                  ),
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      margin: const EdgeInsets.only(top: 12),
                      width: 42,
                      height: 4,
                      decoration: BoxDecoration(
                        color: Colors.grey.shade300,
                        borderRadius: BorderRadius.circular(10),
                      ),
                    ),

                    Padding(
                      padding: const EdgeInsets.fromLTRB(
                        20,
                        18,
                        12,
                        12,
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              editando
                                  ? 'Editar endereço'
                                  : 'Adicionar endereço',
                              style: const TextStyle(
                                fontSize: 19,
                                fontWeight: FontWeight.w700,
                                color: texto,
                              ),
                            ),
                          ),
                          IconButton(
                            onPressed: () =>
                                Navigator.pop(contextModal),
                            icon: const Icon(Icons.close),
                          ),
                        ],
                      ),
                    ),

                    Flexible(
                      child: SingleChildScrollView(
                        padding: const EdgeInsets.fromLTRB(
                          20,
                          4,
                          20,
                          20,
                        ),
                        child: Form(
                          key: formKey,
                          child: Column(
                            crossAxisAlignment:
                                CrossAxisAlignment.start,
                            children: [
                              _campo(
                                controller: nomeController,
                                titulo: 'Nome do endereço',
                                dica: 'Ex.: Casa, Trabalho',
                                icone: Icons.bookmark_outline,
                                validator: (v) =>
                                    v == null || v.trim().isEmpty
                                        ? 'Informe um nome para o endereço.'
                                        : null,
                              ),

                              const SizedBox(height: 16),

                              _campo(
                                controller: cepController,
                                titulo: 'CEP',
                                dica: '00000-000',
                                icone: Icons.location_on_outlined,
                                teclado: TextInputType.number,
                                maxLength: 9,
                                onChanged: (valor) {
                                  final limpo = valor.replaceAll(
                                    RegExp(r'\D'),
                                    '',
                                  );

                                  if (limpo.length < 8) {
                                    ultimoCepConsultado = null;
                                  }

                                  if (limpo.length == 8) {
                                    consultarCep(limpo);
                                  }
                                },
                                validator: (v) {
                                  final cep = (v ?? '')
                                      .replaceAll(RegExp(r'\D'), '');

                                  if (cep.length != 8) {
                                    return 'Informe um CEP válido.';
                                  }

                                  return null;
                                },
                              ),

                              if (consultandoCep) ...[
                                const SizedBox(height: 8),
                                const Row(
                                  children: [
                                    SizedBox(
                                      width: 16,
                                      height: 16,
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2,
                                        color: vermelho,
                                      ),
                                    ),
                                    SizedBox(width: 10),
                                    Text(
                                      'Consultando CEP...',
                                      style: TextStyle(
                                        fontSize: 12,
                                        color: cinza,
                                      ),
                                    ),
                                  ],
                                ),
                              ],

                              if (erroCep != null) ...[
                                const SizedBox(height: 8),
                                Text(
                                  erroCep!,
                                  style: const TextStyle(
                                    color: vermelho,
                                    fontSize: 12,
                                  ),
                                ),
                              ],

                              const SizedBox(height: 16),

                              _campo(
                                controller: enderecoController,
                                titulo: 'Logradouro',
                                dica: 'Rua, avenida...',
                                icone: Icons.signpost_outlined,
                                validator: (v) =>
                                    v == null || v.trim().isEmpty
                                        ? 'Informe o logradouro.'
                                        : null,
                              ),

                              const SizedBox(height: 16),

                              Row(
                                children: [
                                  Expanded(
                                    child: _campo(
                                      controller: numeroController,
                                      titulo: 'Número',
                                      dica: 'Nº',
                                      icone: Icons.numbers,
                                      validator: (v) =>
                                          v == null || v.trim().isEmpty
                                              ? 'Informe o número.'
                                              : null,
                                    ),
                                  ),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: _campo(
                                      controller: complementoController,
                                      titulo: 'Complemento',
                                      dica: 'Apto, bloco...',
                                      icone: Icons.home_outlined,
                                    ),
                                  ),
                                ],
                              ),

                              const SizedBox(height: 16),

                              _campo(
                                controller: bairroController,
                                titulo: 'Bairro',
                                dica: 'Bairro',
                                icone: Icons.location_city_outlined,
                                validator: (v) =>
                                    v == null || v.trim().isEmpty
                                        ? 'Informe o bairro.'
                                        : null,
                              ),

                              const SizedBox(height: 16),

                              Row(
                                children: [
                                  Expanded(
                                    flex: 3,
                                    child: _campo(
                                      controller: cidadeController,
                                      titulo: 'Cidade',
                                      dica: 'Cidade',
                                      icone: Icons.location_city,
                                      validator: (v) =>
                                          v == null || v.trim().isEmpty
                                              ? 'Informe a cidade.'
                                              : null,
                                    ),
                                  ),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: _campo(
                                      controller: estadoController,
                                      titulo: 'UF',
                                      dica: 'SP',
                                      icone: Icons.map_outlined,
                                      maxLength: 2,
                                      validator: (v) =>
                                          v == null || v.trim().isEmpty
                                              ? 'UF'
                                              : null,
                                    ),
                                  ),
                                ],
                              ),

                              const SizedBox(height: 16),

                              _campo(
                                controller: referenciaController,
                                titulo: 'Ponto de referência',
                                dica: 'Ex.: Próximo ao mercado',
                                icone: Icons.near_me_outlined,
                              ),

                              const SizedBox(height: 24),

                              SizedBox(
                                width: double.infinity,
                                height: 52,
                                child: ElevatedButton(
                                  onPressed: () {
                                    if (!formKey.currentState!
                                        .validate()) {
                                      return;
                                    }

                                    final dados = {
                                      'nome_endereco':
                                          nomeController.text.trim(),
                                      'cep': cepController.text
                                          .replaceAll(
                                        RegExp(r'\D'),
                                        '',
                                      ),
                                      'endereco':
                                          enderecoController.text.trim(),
                                      'numero':
                                          numeroController.text.trim(),
                                      'complemento':
                                          complementoController.text.trim(),
                                      'bairro':
                                          bairroController.text.trim(),
                                      'cidade':
                                          cidadeController.text.trim(),
                                      'estado':
                                          estadoController.text.trim().toUpperCase(),
                                      'referencia':
                                          referenciaController.text.trim(),
                                    };

                                    _salvarEndereco(
                                      dados: dados,
                                      id: editando
                                          ? int.tryParse(
                                              endereco['id'].toString(),
                                            )
                                          : null,
                                    );
                                  },
                                  style: ElevatedButton.styleFrom(
                                    backgroundColor: vermelho,
                                    foregroundColor: Colors.white,
                                    elevation: 0,
                                    shape: RoundedRectangleBorder(
                                      borderRadius:
                                          BorderRadius.circular(12),
                                    ),
                                  ),
                                  child: Text(
                                    editando
                                        ? 'Salvar alterações'
                                        : 'Adicionar endereço',
                                    style: const TextStyle(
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
                    ),
                  ],
                ),
              ),
            );
          },
        );
      },
    ).whenComplete(() {
      nomeController.dispose();
      cepController.dispose();
      enderecoController.dispose();
      numeroController.dispose();
      complementoController.dispose();
      bairroController.dispose();
      cidadeController.dispose();
      estadoController.dispose();
      referenciaController.dispose();
    });
  }

  // ============================================================
  // CAMPO DO FORMULÁRIO
  // ============================================================

  Widget _campo({
    required TextEditingController controller,
    required String titulo,
    required String dica,
    required IconData icone,
    String? Function(String?)? validator,
    TextInputType? teclado,
    int? maxLength,
    Function(String)? onChanged,
  }) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          titulo,
          style: const TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w600,
            color: texto,
          ),
        ),
        const SizedBox(height: 7),
        TextFormField(
          controller: controller,
          keyboardType: teclado,
          maxLength: maxLength,
          validator: validator,
          onChanged: onChanged,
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
            counterText: '',
            filled: true,
            fillColor: const Color(0xFFF8F8F8),
            contentPadding: const EdgeInsets.symmetric(
              horizontal: 12,
              vertical: 14,
            ),
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(11),
              borderSide: BorderSide(
                color: Colors.grey.shade200,
              ),
            ),
            enabledBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(11),
              borderSide: BorderSide(
                color: Colors.grey.shade200,
              ),
            ),
            focusedBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(11),
              borderSide: const BorderSide(
                color: vermelho,
                width: 1.3,
              ),
            ),
            errorBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(11),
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
  // CARD DE ENDEREÇO
  // ============================================================

  Widget _cardEndereco(Map<String, dynamic> endereco) {
    final nome = endereco['nome_endereco']?.toString() ?? 'Endereço';

    final rua = endereco['endereco']?.toString() ?? '';
    final numero = endereco['numero']?.toString() ?? '';
    final bairro = endereco['bairro']?.toString() ?? '';
    final cidade = endereco['cidade']?.toString() ?? '';
    final estado = endereco['estado']?.toString() ?? '';
    final cep = endereco['cep']?.toString() ?? '';
    final complemento =
        endereco['complemento']?.toString() ?? '';

    final enderecoCompleto = [
      if (rua.isNotEmpty) rua,
      if (numero.isNotEmpty) numero,
      if (complemento.isNotEmpty) complemento,
      if (bairro.isNotEmpty) bairro,
      if (cidade.isNotEmpty) cidade,
      if (estado.isNotEmpty) estado,
      if (cep.isNotEmpty) 'CEP: $cep',
    ].join(', ');

    return Container(
      margin: const EdgeInsets.only(bottom: 13),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(15),
        border: Border.all(
          color: Colors.grey.shade200,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 39,
                height: 39,
                decoration: BoxDecoration(
                  color: vermelho.withOpacity(0.08),
                  borderRadius: BorderRadius.circular(11),
                ),
                child: const Icon(
                  Icons.location_on_outlined,
                  color: vermelho,
                  size: 21,
                ),
              ),
              const SizedBox(width: 11),
              Expanded(
                child: Text(
                  nome,
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                    color: texto,
                  ),
                ),
              ),
              IconButton(
                onPressed: () {
                  _abrirFormulario(endereco: endereco);
                },
                icon: const Icon(
                  Icons.edit_outlined,
                  color: vermelho,
                  size: 20,
                ),
                tooltip: 'Editar endereço',
              ),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            enderecoCompleto.isEmpty
                ? 'Endereço não informado'
                : enderecoCompleto,
            style: const TextStyle(
              fontSize: 13,
              height: 1.5,
              color: cinza,
            ),
          ),
        ],
      ),
    );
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
          'Meus endereços',
          style: TextStyle(
            color: texto,
            fontSize: 18,
            fontWeight: FontWeight.w700,
          ),
        ),
        centerTitle: false,
      ),
      body: carregando
          ? const Center(
              child: CircularProgressIndicator(
                color: vermelho,
              ),
            )
          : RefreshIndicator(
              color: vermelho,
              onRefresh: _carregarEnderecos,
              child: enderecos.isEmpty
                  ? ListView(
                      physics:
                          const AlwaysScrollableScrollPhysics(),
                      padding: const EdgeInsets.all(25),
                      children: [
                        const SizedBox(height: 90),
                        Icon(
                          Icons.location_off_outlined,
                          size: 65,
                          color: Colors.grey.shade400,
                        ),
                        const SizedBox(height: 18),
                        const Text(
                          'Nenhum endereço cadastrado',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            fontSize: 17,
                            fontWeight: FontWeight.w700,
                            color: texto,
                          ),
                        ),
                        const SizedBox(height: 8),
                        const Text(
                          'Adicione um endereço para facilitar suas próximas entregas.',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            fontSize: 13,
                            height: 1.5,
                            color: cinza,
                          ),
                        ),
                      ],
                    )
                  : ListView(
                      physics:
                          const AlwaysScrollableScrollPhysics(),
                      padding: const EdgeInsets.all(18),
                      children: [
                        const Text(
                          'Endereços cadastrados',
                          style: TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w700,
                            color: texto,
                          ),
                        ),
                        const SizedBox(height: 5),
                        const Text(
                          'Gerencie os locais onde deseja receber seus pedidos.',
                          style: TextStyle(
                            fontSize: 12,
                            color: cinza,
                          ),
                        ),
                        const SizedBox(height: 18),
                        ...enderecos.map(_cardEndereco),
                      ],
                    ),
            ),
      bottomNavigationBar: SafeArea(
        minimum: const EdgeInsets.fromLTRB(18, 10, 18, 14),
        child: SizedBox(
          height: 51,
          child: ElevatedButton.icon(
            onPressed: () => _abrirFormulario(),
            icon: const Icon(Icons.add, size: 21),
            label: const Text(
              'Adicionar novo endereço',
              style: TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w700,
              ),
            ),
            style: ElevatedButton.styleFrom(
              backgroundColor: vermelho,
              foregroundColor: Colors.white,
              elevation: 0,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
