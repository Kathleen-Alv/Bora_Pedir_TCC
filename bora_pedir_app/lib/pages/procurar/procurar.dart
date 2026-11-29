
import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import '../../services/comercio_service.dart';
import '../../widgets/bottom_navigation.dart';

class PesquisarPage extends StatefulWidget {
  const PesquisarPage({
    super.key,
    this.onAbrirComercio,
    this.onAbrirItem,
    this.termoInicial,
  });

  /// Callbacks opcionais para navegar ao tocar em um comércio ou prato encontrado.
  final void Function(Map<String, dynamic> comercio)? onAbrirComercio;
  final void Function(Map<String, dynamic> item)? onAbrirItem;

  /// Termo recebido ao abrir a pesquisa por uma categoria.
  final String? termoInicial;

  static const Color vermelho = Color(0xFFBD1221);
  static const Color fundo = Color(0xFFF7F7F7);
  static const Color textoPrincipal = Color(0xFF242424);
  static const Color textoSecundario = Color(0xFF777777);

  @override
  State<PesquisarPage> createState() => _PesquisarPageState();
}

enum _FiltroBusca { tudo, pratos, comercios }

class _PesquisarPageState extends State<PesquisarPage> {
  final TextEditingController _buscaController = TextEditingController();
  final FocusNode _buscaFocus = FocusNode();

  Timer? _debounce;

  bool _carregando = false;
  String? _erro;
  String _termoAtual = '';
  _FiltroBusca _filtro = _FiltroBusca.tudo;

  List<Map<String, dynamic>> _comerciosEncontrados = [];
  List<Map<String, dynamic>> _itensEncontrados = [];

  static const List<Map<String, String>> _sugestoesPratos = [
    {
      'nome': 'Bolo de chocolate',
      'termoBusca': 'Bolo',
      'descricao': 'Uma sobremesa irresistível',
      'imagem':
          'https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=800',
    },
    {
      'nome': 'Macarrão à bolonhesa',
      'termoBusca': 'Macarrão',
      'descricao': 'Massa com molho caseiro',
      'imagem':
          'https://images.unsplash.com/photo-1551183053-bf91a1d81141?w=800',
    },
    {
      'nome': 'Lasanha',
      'termoBusca': 'Lasanha',
      'descricao': 'Camadas de muito sabor',
      'imagem':
          'https://images.unsplash.com/photo-1574894709920-11b28e7367e3?w=800',
    },
    {
      'nome': 'Strogonoff de frango',
      'termoBusca': 'Strogonoff',
      'descricao': 'Com arroz e batata palha',
      'imagem':
          'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?w=800',
    },
    {
      'nome': 'Panquecas',
      'termoBusca': 'Panqueca',
      'descricao': 'Recheadas e bem servidas',
      'imagem':
          'https://images.unsplash.com/photo-1528207776546-365bb710ee93?w=800',
    },
    {
      'nome': 'Pizza de calabresa',
      'termoBusca': 'Pizza',
      'descricao': 'Uma combinação clássica',
      'imagem':
          'https://images.unsplash.com/photo-1571407970349-bc81e7e96d47?w=800',
    },
  ];

  @override
  void initState() {
    super.initState();

    // Quando a tela é aberta por uma categoria, já inicia
    // pesquisando os comércios daquela categoria.
    final termo = widget.termoInicial?.trim() ?? '';

    if (termo.isNotEmpty) {
      _buscaController.text = termo;
      _termoAtual = termo;
      _filtro = _FiltroBusca.comercios;

      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) {
          _executarPesquisa(termo);
        }
      });
    }
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _buscaController.dispose();
    _buscaFocus.dispose();
    super.dispose();
  }

  // ===========================================================
  // NORMALIZAR TEXTO (REMOVE ACENTOS PARA BUSCA FLEXÍVEL)
  // ===========================================================

  String _normalizar(String texto) {
    const comAcento =
        'áàãâäéèêëíìîïóòõôöúùûüçñÁÀÃÂÄÉÈÊËÍÌÎÏÓÒÕÔÖÚÙÛÜÇÑ';
    const semAcento =
        'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN';

    var resultado = texto.trim().toLowerCase();

    for (int i = 0; i < comAcento.length; i++) {
      resultado = resultado.replaceAll(comAcento[i], semAcento[i]);
    }

    return resultado;
  }

  // ===========================================================
  // DISPARAR PESQUISA COM DEBOUNCE
  // ===========================================================

  void _onTextoAlterado(String valor) {
    _debounce?.cancel();

    final limpo = valor.trim();

    if (limpo.isEmpty) {
      setState(() {
        _termoAtual = '';
        _carregando = false;
        _erro = null;
        _comerciosEncontrados = [];
        _itensEncontrados = [];
        _filtro = _FiltroBusca.tudo;
      });

      return;
    }

    _debounce = Timer(const Duration(milliseconds: 350), () {
      _executarPesquisa(limpo);
    });
  }

  /// Usado ao clicar em uma sugestão pronta de prato.
  Future<void> _pesquisarPratoPronto(String termo) async {
    _debounce?.cancel();

    _buscaController.text = termo;

    _buscaController.selection = TextSelection.fromPosition(
      TextPosition(offset: termo.length),
    );

    _buscaFocus.unfocus();

    setState(() {
      _filtro = _FiltroBusca.pratos;
    });

    await _executarPesquisa(termo);
  }

  void _limparPesquisa() {
    _debounce?.cancel();
    _buscaController.clear();

    setState(() {
      _termoAtual = '';
      _carregando = false;
      _erro = null;
      _comerciosEncontrados = [];
      _itensEncontrados = [];
      _filtro = _FiltroBusca.tudo;
    });
  }

  // ===========================================================
  // CONSULTAR BACKEND (COMÉRCIOS + ITENS)
  // ===========================================================

  Future<void> _executarPesquisa(String termo) async {
    final consulta = termo.trim();

    if (consulta.isEmpty || !mounted) return;

    // Guarda o filtro utilizado nesta pesquisa.
    final filtroBusca = _filtro;

    setState(() {
      _termoAtual = consulta;
      _carregando = true;
      _erro = null;
    });

    try {
      final prefs = await SharedPreferences.getInstance();
      final token = prefs.getString('token');

      final headers = <String, String>{
        'Accept': 'application/json',
        if (token != null && token.isNotEmpty)
          'Authorization': 'Bearer $token',
      };

      final baseUrl = ComercioService.baseUrl;
      final termoEncoded = Uri.encodeQueryComponent(consulta);

      // 1. TENTA A ROTA UNIFICADA /api/busca?q=...
      final rotaUnificada = Uri.parse(
        '$baseUrl/api/busca?q=$termoEncoded',
      );

      final respBusca = await http
          .get(rotaUnificada, headers: headers)
          .timeout(const Duration(seconds: 10));

      if (respBusca.statusCode == 200) {
        final dynamic corpo = jsonDecode(
          utf8.decode(respBusca.bodyBytes),
        );

        if (corpo is Map) {
          final comerciosRaw = _extrairLista(
            corpo['comercios'] ??
                corpo['restaurantes'] ??
                corpo['lojas'],
          );

          final itensRaw = filtroBusca == _FiltroBusca.comercios
              ? <Map<String, dynamic>>[]
              : _extrairLista(
                  corpo['itens'] ??
                      corpo['pratos'] ??
                      corpo['produtos'],
                );

          if (!mounted) return;

          setState(() {
            _comerciosEncontrados = comerciosRaw;
            _itensEncontrados = itensRaw;
            _carregando = false;
          });

          return;
        }
      }

      // 2. FALLBACK: CONSULTA AS ROTAS EXISTENTES.
      // Se a pesquisa veio de uma categoria, consulta somente comércios.

      if (filtroBusca == _FiltroBusca.comercios) {
        final comercios = await _buscarComerciosFallback(
          baseUrl,
          headers,
          consulta,
        );

        if (!mounted) return;

        setState(() {
          _comerciosEncontrados = comercios;
          _itensEncontrados = [];
          _carregando = false;
        });

        return;
      }

      final resultados = await Future.wait<List<Map<String, dynamic>>>(
        [
          _buscarComerciosFallback(baseUrl, headers, consulta),
          _buscarItensFallback(baseUrl, headers, consulta),
        ],
      );

      if (!mounted) return;

      setState(() {
        _comerciosEncontrados = resultados[0];
        _itensEncontrados = resultados[1];
        _carregando = false;
      });
    } catch (e) {
      debugPrint('Erro na pesquisa: $e');

      if (!mounted) return;

      setState(() {
        _carregando = false;
        _erro =
            'Não foi possível concluir a busca. Verifique sua conexão.';
      });
    }
  }

  // ===========================================================
  // BUSCAR COMÉRCIOS
  // ===========================================================

  Future<List<Map<String, dynamic>>> _buscarComerciosFallback(
    String baseUrl,
    Map<String, String> headers,
    String termo,
  ) async {
    final termoEncoded = Uri.encodeQueryComponent(termo);

    final rotas = [
      '$baseUrl/api/comercios?q=$termoEncoded',
      '$baseUrl/api/comercios/publicos?q=$termoEncoded',
      '$baseUrl/api/comercios',
      '$baseUrl/api/comercios/publicos',
    ];

    for (final url in rotas) {
      try {
        final res = await http
            .get(Uri.parse(url), headers: headers)
            .timeout(const Duration(seconds: 8));

        if (res.statusCode == 200) {
          final dynamic corpo = jsonDecode(
            utf8.decode(res.bodyBytes),
          );

          final lista = _extrairLista(
            corpo is Map
                ? (corpo['comercios'] ??
                    corpo['dados'] ??
                    corpo['data'] ??
                    corpo)
                : corpo,
          );

          final alvo = _normalizar(termo);

          return lista.where((c) {
            final nome = _normalizar(
              (c['nome_comercio'] ?? c['nome'] ?? '').toString(),
            );

            final categoria = _normalizar(
              (c['categoria'] ?? c['segmento'] ?? '').toString(),
            );

            // Quando o termo é uma categoria, encontra os comércios
            // que possuem aquela categoria cadastrada.
            return nome.contains(alvo) || categoria.contains(alvo);
          }).toList();
        }
      } catch (_) {
        // Tenta a próxima rota.
      }
    }

    return [];
  }

  // ===========================================================
  // BUSCAR ITENS DO CARDÁPIO
  // ===========================================================

  Future<List<Map<String, dynamic>>> _buscarItensFallback(
    String baseUrl,
    Map<String, String> headers,
    String termo,
  ) async {
    final termoEncoded = Uri.encodeQueryComponent(termo);

    final rotas = [
      '$baseUrl/api/cardapio/buscar?q=$termoEncoded',
      '$baseUrl/api/itens-cardapio?q=$termoEncoded',
      '$baseUrl/api/cardapio/publico',
      '$baseUrl/api/cardapio',
      '$baseUrl/api/itens-cardapio',
    ];

    for (final url in rotas) {
      try {
        final res = await http
            .get(Uri.parse(url), headers: headers)
            .timeout(const Duration(seconds: 8));

        if (res.statusCode == 200) {
          final dynamic corpo = jsonDecode(
            utf8.decode(res.bodyBytes),
          );

          final lista = _extrairLista(
            corpo is Map
                ? (corpo['itens'] ??
                    corpo['produtos'] ??
                    corpo['cardapio'] ??
                    corpo['dados'] ??
                    corpo['data'] ??
                    corpo)
                : corpo,
          );

          final alvo = _normalizar(termo);

          return lista.where((item) {
            final nome = _normalizar(
              (item['nome'] ?? item['nome_produto'] ?? '').toString(),
            );

            final desc = _normalizar(
              (item['descricao'] ?? item['detalhes'] ?? '').toString(),
            );

            final cat = _normalizar(
              (item['categoria'] ?? '').toString(),
            );

            return nome.contains(alvo) ||
                desc.contains(alvo) ||
                cat.contains(alvo);
          }).toList();
        }
      } catch (_) {
        // Tenta a próxima rota.
      }
    }

    // ÚLTIMO RECURSO: VARRE OS COMÉRCIOS E BUSCA SEUS CARDÁPIOS.

    final comercios = await _buscarComerciosFallback(
      baseUrl,
      headers,
      '',
    );

    if (comercios.isEmpty) return [];

    final alvo = _normalizar(termo);
    final List<Map<String, dynamic>> acumulados = [];

    for (final comercio in comercios) {
      final comercioId = comercio['id'] ?? comercio['comercio_id'];

      if (comercioId == null) continue;

      final nomeComercio =
          (comercio['nome_comercio'] ?? comercio['nome'] ?? 'Comércio')
              .toString();

      final rotasCardapioComercio = [
        '$baseUrl/api/cardapio/comercio/$comercioId',
        '$baseUrl/api/comercios/$comercioId/cardapio',
      ];

      for (final urlCardapio in rotasCardapioComercio) {
        try {
          final res = await http
              .get(Uri.parse(urlCardapio), headers: headers)
              .timeout(const Duration(seconds: 6));

          if (res.statusCode == 200) {
            final dynamic corpo = jsonDecode(
              utf8.decode(res.bodyBytes),
            );

            final itensComercio = _extrairLista(
              corpo is Map
                  ? (corpo['itens'] ??
                      corpo['cardapio'] ??
                      corpo['produtos'] ??
                      corpo)
                  : corpo,
            );

            for (final item in itensComercio) {
              final nome = _normalizar(
                (item['nome'] ?? item['nome_produto'] ?? '').toString(),
              );

              final desc = _normalizar(
                (item['descricao'] ?? '').toString(),
              );

              if (nome.contains(alvo) || desc.contains(alvo)) {
                acumulados.add({
                  ...item,
                  'comercio_id': comercioId,
                  'nome_comercio':
                      item['nome_comercio'] ?? nomeComercio,
                });
              }
            }

            break;
          }
        } catch (_) {
          // Tenta a próxima rota do cardápio.
        }
      }
    }

    return acumulados;
  }

  // ===========================================================
  // EXTRAIR LISTA DA RESPOSTA
  // ===========================================================

  List<Map<String, dynamic>> _extrairLista(dynamic bruto) {
    if (bruto is! List) return [];

    return bruto
        .whereType<Map>()
        .map((e) => Map<String, dynamic>.from(e))
        .toList();
  }

  // ===========================================================
  // RESOLVER URL DA IMAGEM
  // ===========================================================

  String _resolverUrlImagem(dynamic caminho) {
    if (caminho == null) return '';

    final texto = caminho.toString().trim();

    if (texto.isEmpty || texto == 'null') return '';

    if (texto.startsWith('http://') || texto.startsWith('https://')) {
      return texto;
    }

    final base = ComercioService.baseUrl;

    return '$base${texto.startsWith('/') ? '' : '/'}$texto';
  }

  // ===========================================================
  // FORMATAR PREÇO
  // ===========================================================

  String _formatarPreco(dynamic valor) {
    final numero = valor is num
        ? valor.toDouble()
        : double.tryParse(
              valor?.toString().replaceAll(',', '.') ?? '',
            ) ??
            0;

    return 'R\$ ${numero.toStringAsFixed(2).replaceAll('.', ',')}';
  }

  // ===========================================================
  // INTERFACE
  // ===========================================================

  @override
  Widget build(BuildContext context) {
    final bool exibindoResultados = _termoAtual.isNotEmpty;

    return Scaffold(
      backgroundColor: PesquisarPage.fundo,
      body: SafeArea(
        child: Column(
          children: [
            // CABEÇALHO

            Container(
              height: 64,
              width: double.infinity,
              color: PesquisarPage.vermelho,
              alignment: Alignment.center,
              child: Image.asset(
                'assets/logoInicio.png',
                height: 43,
                fit: BoxFit.contain,
                errorBuilder: (context, error, stackTrace) {
                  return const Icon(
                    Icons.restaurant,
                    color: Colors.white,
                    size: 32,
                  );
                },
              ),
            ),

            // CONTEÚDO

            Expanded(
              child: SingleChildScrollView(
                physics: const BouncingScrollPhysics(),
                padding: const EdgeInsets.fromLTRB(20, 24, 20, 25),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // CAMPO DE PESQUISA

                    Container(
                      height: 54,
                      padding: const EdgeInsets.symmetric(horizontal: 14),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(
                          color: const Color(0xFF292929),
                          width: 1.2,
                        ),
                      ),
                      child: Row(
                        children: [
                          const Icon(
                            Icons.search,
                            color: Color(0xFF292929),
                            size: 23,
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: TextField(
                              controller: _buscaController,
                              focusNode: _buscaFocus,
                              textInputAction: TextInputAction.search,
                              onChanged: _onTextoAlterado,
                              onSubmitted: (valor) {
                                _debounce?.cancel();

                                if (valor.trim().isNotEmpty) {
                                  _executarPesquisa(valor.trim());
                                }
                              },
                              style: const TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w600,
                                color: PesquisarPage.textoPrincipal,
                              ),
                              decoration: const InputDecoration(
                                hintText: 'Buscar pratos ou restaurantes',
                                hintStyle: TextStyle(
                                  fontSize: 14,
                                  fontWeight: FontWeight.w400,
                                  color: Color(0xFF999999),
                                ),
                                border: InputBorder.none,
                                isDense: true,
                              ),
                            ),
                          ),
                          if (_buscaController.text.isNotEmpty)
                            IconButton(
                              onPressed: _limparPesquisa,
                              icon: const Icon(
                                Icons.close_rounded,
                                color: Color(0xFF666666),
                                size: 20,
                              ),
                              tooltip: 'Limpar busca',
                            ),
                        ],
                      ),
                    ),

                    const SizedBox(height: 22),

                    if (!exibindoResultados)
                      _construirTelaSugestoes()
                    else
                      _construirResultadosBusca(),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),

      // NAVEGAÇÃO INFERIOR

      bottomNavigationBar: BottomNavigation(
        paginaAtual: 1,
        onItemSelecionado: (_) {},
      ),
    );
  }

  // ===========================================================
  // TELA INICIAL COM SUGESTÕES CLICÁVEIS
  // ===========================================================

  Widget _construirTelaSugestoes() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const SizedBox(height: 8),
        const Text(
          'O que você deseja?',
          style: TextStyle(
            fontSize: 25,
            fontWeight: FontWeight.w800,
            letterSpacing: -0.6,
            color: PesquisarPage.textoPrincipal,
          ),
        ),
        const SizedBox(height: 6),
        const Text(
          'Encontre seu próximo prato favorito ou busque um comércio.',
          style: TextStyle(
            fontSize: 13,
            color: PesquisarPage.textoSecundario,
            height: 1.4,
          ),
        ),
        const SizedBox(height: 25),
        Row(
          children: [
            const Text(
              'Sugestões para você',
              style: TextStyle(
                fontSize: 17,
                fontWeight: FontWeight.bold,
                color: PesquisarPage.textoPrincipal,
              ),
            ),
            const Spacer(),
            Text(
              '${_sugestoesPratos.length} opções',
              style: const TextStyle(
                fontSize: 12,
                color: PesquisarPage.textoSecundario,
              ),
            ),
          ],
        ),
        const SizedBox(height: 15),
        LayoutBuilder(
          builder: (context, constraints) {
            final largura = (constraints.maxWidth - 13) / 2;

            return Wrap(
              spacing: 13,
              runSpacing: 15,
              children: _sugestoesPratos.map((prato) {
                return SizedBox(
                  width: largura,
                  child: _CardPrato(
                    nome: prato['nome']!,
                    descricao: prato['descricao']!,
                    imagem: prato['imagem']!,
                    onTap: () => _pesquisarPratoPronto(
                      prato['termoBusca'] ?? prato['nome']!,
                    ),
                  ),
                );
              }).toList(),
            );
          },
        ),
      ],
    );
  }

  // ===========================================================
  // RESULTADOS DA BUSCA
  // ===========================================================

  Widget _construirResultadosBusca() {
    final totalGeral =
        _comerciosEncontrados.length + _itensEncontrados.length;

    final mostrarComercios = _filtro == _FiltroBusca.tudo ||
        _filtro == _FiltroBusca.comercios;

    final mostrarPratos = _filtro == _FiltroBusca.tudo ||
        _filtro == _FiltroBusca.pratos;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // FILTROS

        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: [
              _chipFiltro(
                titulo: 'Tudo ($totalGeral)',
                selecionado: _filtro == _FiltroBusca.tudo,
                onTap: () {
                  setState(() => _filtro = _FiltroBusca.tudo);
                },
              ),
              const SizedBox(width: 8),
              _chipFiltro(
                titulo: 'Pratos (${_itensEncontrados.length})',
                selecionado: _filtro == _FiltroBusca.pratos,
                onTap: () {
                  setState(() => _filtro = _FiltroBusca.pratos);
                },
              ),
              const SizedBox(width: 8),
              _chipFiltro(
                titulo: 'Comércios (${_comerciosEncontrados.length})',
                selecionado: _filtro == _FiltroBusca.comercios,
                onTap: () {
                  setState(() => _filtro = _FiltroBusca.comercios);
                },
              ),
            ],
          ),
        ),

        const SizedBox(height: 18),

        if (_carregando)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 48),
            child: Center(
              child: CircularProgressIndicator(
                color: PesquisarPage.vermelho,
              ),
            ),
          )
        else if (_erro != null)
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: const Color(0xFFEDEDED)),
            ),
            child: Column(
              children: [
                const Icon(
                  Icons.wifi_off_rounded,
                  color: PesquisarPage.vermelho,
                  size: 36,
                ),
                const SizedBox(height: 10),
                Text(
                  _erro!,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 13.5,
                    color: PesquisarPage.textoPrincipal,
                  ),
                ),
                const SizedBox(height: 12),
                ElevatedButton(
                  onPressed: () => _executarPesquisa(_termoAtual),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: PesquisarPage.vermelho,
                    foregroundColor: Colors.white,
                  ),
                  child: const Text('Tentar novamente'),
                ),
              ],
            ),
          )
        else if (totalGeral == 0)
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(
              horizontal: 20,
              vertical: 40,
            ),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: const Color(0xFFECECEC)),
            ),
            child: Column(
              children: [
                const Icon(
                  Icons.search_off_rounded,
                  size: 44,
                  color: Color(0xFFAAAAAA),
                ),
                const SizedBox(height: 12),
                Text(
                  'Nenhum resultado para "$_termoAtual"',
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w800,
                    color: PesquisarPage.textoPrincipal,
                  ),
                ),
                const SizedBox(height: 6),
                const Text(
                  'Tente buscar por outro prato, ingrediente ou nome de restaurante.',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 12.5,
                    color: PesquisarPage.textoSecundario,
                  ),
                ),
              ],
            ),
          )
        else ...[
          // COMÉRCIOS ENCONTRADOS

          if (mostrarComercios && _comerciosEncontrados.isNotEmpty) ...[
            Text(
              'Comércios (${_comerciosEncontrados.length})',
              style: const TextStyle(
                fontSize: 17,
                fontWeight: FontWeight.w800,
                color: PesquisarPage.textoPrincipal,
              ),
            ),
            const SizedBox(height: 12),
            ..._comerciosEncontrados.map(_cardComercioResultado),
            const SizedBox(height: 22),
          ],

          // PRATOS ENCONTRADOS

          if (mostrarPratos && _itensEncontrados.isNotEmpty) ...[
            Text(
              'Pratos encontrados (${_itensEncontrados.length})',
              style: const TextStyle(
                fontSize: 17,
                fontWeight: FontWeight.w800,
                color: PesquisarPage.textoPrincipal,
              ),
            ),
            const SizedBox(height: 12),
            ..._itensEncontrados.map(_cardItemResultado),
          ],
        ],
      ],
    );
  }

  // ===========================================================
  // CHIP DE FILTRO
  // ===========================================================

  Widget _chipFiltro({
    required String titulo,
    required bool selecionado,
    required VoidCallback onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(20),
      child: Container(
        padding: const EdgeInsets.symmetric(
          horizontal: 14,
          vertical: 8,
        ),
        decoration: BoxDecoration(
          color: selecionado ? PesquisarPage.vermelho : Colors.white,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(
            color: selecionado
                ? PesquisarPage.vermelho
                : const Color(0xFFDDDDDD),
          ),
        ),
        child: Text(
          titulo,
          style: TextStyle(
            fontSize: 12.5,
            fontWeight: FontWeight.w700,
            color: selecionado
                ? Colors.white
                : PesquisarPage.textoPrincipal,
          ),
        ),
      ),
    );
  }

  // ===========================================================
  // CARD DE COMÉRCIO
  // ===========================================================

  Widget _cardComercioResultado(Map<String, dynamic> comercio) {
    final nome =
        (comercio['nome_comercio'] ?? comercio['nome'] ?? 'Comércio')
            .toString();

    final categoria =
        (comercio['categoria'] ?? comercio['segmento'] ?? 'Restaurante')
            .toString();

    final logoUrl = _resolverUrlImagem(
      comercio['logo'] ??
          comercio['logo_comercio'] ??
          comercio['imagem'],
    );

    final avaliacao = comercio['avaliacao'] ?? comercio['nota'];

    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Material(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        child: InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: () {
            if (widget.onAbrirComercio != null) {
              widget.onAbrirComercio!(comercio);
            } else {
              // Mantém o comportamento anterior quando não há callback.
              _pesquisarPratoPronto(nome);
            }
          },
          child: Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: const Color(0xFFECECEC)),
            ),
            child: Row(
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(12),
                  child: Container(
                    width: 56,
                    height: 56,
                    color: const Color(0xFFF5E9E7),
                    child: logoUrl.isNotEmpty
                        ? Image.network(
                            logoUrl,
                            fit: BoxFit.cover,
                            errorBuilder: (_, __, ___) => const Icon(
                              Icons.storefront_rounded,
                              color: PesquisarPage.vermelho,
                              size: 28,
                            ),
                          )
                        : const Icon(
                            Icons.storefront_rounded,
                            color: PesquisarPage.vermelho,
                            size: 28,
                          ),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        nome,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w800,
                          color: PesquisarPage.textoPrincipal,
                        ),
                      ),
                      const SizedBox(height: 3),
                      Text(
                        categoria,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 12,
                          color: PesquisarPage.textoSecundario,
                        ),
                      ),
                      if (avaliacao != null) ...[
                        const SizedBox(height: 4),
                        Row(
                          children: [
                            const Icon(
                              Icons.star_rounded,
                              color: Color(0xFFFFC43D),
                              size: 16,
                            ),
                            const SizedBox(width: 3),
                            Text(
                              avaliacao.toString(),
                              style: const TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                color: PesquisarPage.textoPrincipal,
                              ),
                            ),
                          ],
                        ),
                      ],
                    ],
                  ),
                ),
                const Icon(
                  Icons.chevron_right_rounded,
                  color: PesquisarPage.textoSecundario,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  // ===========================================================
  // CARD DE ITEM
  // ===========================================================

  Widget _cardItemResultado(Map<String, dynamic> item) {
    final nome =
        (item['nome'] ?? item['nome_produto'] ?? 'Prato').toString();

    final descricao =
        (item['descricao'] ?? item['observacao'] ?? '').toString();

    final nomeComercio =
        (item['nome_comercio'] ?? item['nome_restaurante'] ?? '')
            .toString();

    final preco = _formatarPreco(
      item['preco'] ?? item['preco_unitario'] ?? item['valor'],
    );

    final fotoUrl = _resolverUrlImagem(
      item['imagem'] ?? item['foto'] ?? item['imagem_url'],
    );

    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Material(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        child: InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: () {
            if (widget.onAbrirItem != null) {
              widget.onAbrirItem!(item);
            } else if (widget.onAbrirComercio != null) {
              widget.onAbrirComercio!(item);
            }
          },
          child: Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: const Color(0xFFECECEC)),
            ),
            child: Row(
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(12),
                  child: Container(
                    width: 72,
                    height: 72,
                    color: const Color(0xFFF2F2F2),
                    child: fotoUrl.isNotEmpty
                        ? Image.network(
                            fotoUrl,
                            fit: BoxFit.cover,
                            errorBuilder: (_, __, ___) => const Icon(
                              Icons.restaurant_menu_rounded,
                              color: Colors.grey,
                              size: 28,
                            ),
                          )
                        : const Icon(
                            Icons.restaurant_menu_rounded,
                            color: Colors.grey,
                            size: 28,
                          ),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (nomeComercio.isNotEmpty)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 3),
                          child: Row(
                            children: [
                              const Icon(
                                Icons.storefront_outlined,
                                size: 13,
                                color: PesquisarPage.vermelho,
                              ),
                              const SizedBox(width: 4),
                              Expanded(
                                child: Text(
                                  nomeComercio,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w700,
                                    color: PesquisarPage.vermelho,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      Text(
                        nome,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 14.5,
                          fontWeight: FontWeight.w800,
                          color: PesquisarPage.textoPrincipal,
                        ),
                      ),
                      if (descricao.isNotEmpty) ...[
                        const SizedBox(height: 3),
                        Text(
                          descricao,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 12,
                            color: PesquisarPage.textoSecundario,
                          ),
                        ),
                      ],
                      const SizedBox(height: 6),
                      Text(
                        preco,
                        style: const TextStyle(
                          fontSize: 13.5,
                          fontWeight: FontWeight.w900,
                          color: Color(0xFF1F7A47),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

// ===========================================================
// CARTÃO DE PRATO (SUGESTÕES PRONTAS)
// ===========================================================

class _CardPrato extends StatelessWidget {
  final String nome;
  final String descricao;
  final String imagem;
  final VoidCallback onTap;

  const _CardPrato({
    required this.nome,
    required this.descricao,
    required this.imagem,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(14),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            AspectRatio(
              aspectRatio: 1.55,
              child: Image.network(
                imagem,
                width: double.infinity,
                fit: BoxFit.cover,
                errorBuilder: (context, error, stackTrace) {
                  return Container(
                    color: const Color(0xFFECECEC),
                    child: const Center(
                      child: Icon(
                        Icons.restaurant_outlined,
                        color: Colors.grey,
                        size: 32,
                      ),
                    ),
                  );
                },
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(11, 10, 8, 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    nome,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: Color(0xFF252525),
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    descricao,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 11,
                      color: Color(0xFF888888),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
