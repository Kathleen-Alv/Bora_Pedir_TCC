import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart';
import 'package:image_picker/image_picker.dart';

import '../../../services/auth_storage.dart';
import '../../inicio/inicio.dart';
import '../../../pages/perfil/historico_pedidos/historico_pedidos.dart';
import '../../../pages/perfil/conta/componentes/meus_enderecos.dart';
import '../../../pages/perfil/conta/componentes/meus_dados.dart';

class ContaPage extends StatefulWidget {
  const ContaPage({super.key});

  @override
  State<ContaPage> createState() => _ContaPageState();
}

class _ContaPageState extends State<ContaPage> {
  String nome = '';
  String email = '';
  String telefone = '';
  String? fotoUrl;
  int? clienteId;

  bool carregando = true;
  bool enviandoFoto = false;

  static const Color vermelho = Color(0xFFC8102E);
  static const Color fundo = Color(0xFFF8F8F8);
  static const Color textoPrincipal = Color(0xFF252525);
  static const Color textoSecundario = Color(0xFF777777);

  final ImagePicker _picker = ImagePicker();

  static const String baseUrl = 'http://localhost:3000';

  @override
  void initState() {
    super.initState();
    _carregarDados();
  }

  Future<void> _carregarDados() async {
    final nomeSalvo = await AuthStorage.getNome();
    final emailSalvo = await AuthStorage.getEmail();
    final telefoneSalvo = await AuthStorage.getTelefone();
    final fotoSalva = await AuthStorage.getFoto();
    final idSalvo = await AuthStorage.getClienteId();

    if (!mounted) return;

    setState(() {
      nome = nomeSalvo ?? '';
      email = emailSalvo ?? '';
      telefone = telefoneSalvo ?? '';
      fotoUrl = fotoSalva;
      clienteId = idSalvo;
      carregando = false;
    });
  }

  // ============================================================
  // IDENTIFICAR MIME TYPE E NOME SEGURO PARA UPLOAD
  // ============================================================

  ({String filename, MediaType contentType}) _resolverMetadadosImagem(
    XFile arquivo,
  ) {
    final mimeOriginal = (arquivo.mimeType ?? '').toLowerCase().trim();
    final nomeOriginal = arquivo.name.toLowerCase().trim();

    if (mimeOriginal == 'image/png' || nomeOriginal.endsWith('.png')) {
      return (
        filename: 'perfil_${DateTime.now().millisecondsSinceEpoch}.png',
        contentType: MediaType('image', 'png'),
      );
    }

    if (mimeOriginal == 'image/webp' || nomeOriginal.endsWith('.webp')) {
      return (
        filename: 'perfil_${DateTime.now().millisecondsSinceEpoch}.webp',
        contentType: MediaType('image', 'webp'),
      );
    }

    // Converte qualquer outro formato (JPG, JPEG, JFIF, HEIC, GIF, BMP, etc.)
    // para JPEG compatível com a API (o ImagePicker com maxWidth/imageQuality
    // já reencoda a imagem).
    return (
      filename: 'perfil_${DateTime.now().millisecondsSinceEpoch}.jpg',
      contentType: MediaType('image', 'jpeg'),
    );
  }

  // ============================================================
  // UPLOAD DA FOTO
  // ============================================================

  Future<void> _selecionarEEnviarFoto() async {
    if (enviandoFoto) return;

    final idAtual = clienteId;

    if (idAtual == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('ID do cliente não encontrado. Faça login novamente.'),
          backgroundColor: Colors.red,
        ),
      );
      return;
    }

    final XFile? imagemSelecionada = await _picker.pickImage(
      source: ImageSource.gallery,
      maxWidth: 1600,
      maxHeight: 1600,
      imageQuality: 85,
    );

    if (imagemSelecionada == null) return;

    if (!mounted) return;

    setState(() => enviandoFoto = true);

    try {
      final uri = Uri.parse('$baseUrl/api/clientes/$idAtual/foto');
      final request = http.MultipartRequest('PATCH', uri);

      final token = await AuthStorage.getToken();

      if (token != null && token.isNotEmpty) {
        request.headers['Authorization'] = 'Bearer $token';
      }

      final bytes = await imagemSelecionada.readAsBytes();
      final metadados = _resolverMetadadosImagem(imagemSelecionada);

      request.files.add(
        http.MultipartFile.fromBytes(
          'foto',
          bytes,
          filename: metadados.filename,
          contentType: metadados.contentType,
        ),
      );

      final response = await request.send();
      final responseBody = await response.stream.bytesToString();

      if (response.statusCode == 200 || response.statusCode == 201) {
        final Map<String, dynamic> json = jsonDecode(responseBody);
        final String? novoCaminhoFoto =
            (json['foto'] ?? json['cliente']?['foto'])?.toString();

        if (novoCaminhoFoto != null && novoCaminhoFoto.isNotEmpty) {
          final caminhoLimpo = novoCaminhoFoto.split('?').first;
          await AuthStorage.salvarFoto(caminhoLimpo);

          if (!mounted) return;

          setState(() {
            fotoUrl =
                '$caminhoLimpo?v=${DateTime.now().millisecondsSinceEpoch}';
          });
        }

        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('Foto de perfil atualizada!'),
            ),
          );
        }
      } else {
        debugPrint('Erro API (${response.statusCode}): $responseBody');

        String mensagemErro = 'Não foi possível atualizar a foto.';
        try {
          final erroJson = jsonDecode(responseBody);
          if (erroJson is Map &&
              (erroJson['mensagem'] ?? erroJson['message']) != null) {
            mensagemErro =
                (erroJson['mensagem'] ?? erroJson['message']).toString();
          }
        } catch (_) {}

        throw Exception(mensagemErro);
      }
    } catch (e) {
      debugPrint('Erro detalhado ao enviar foto: $e');

      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              e.toString().replaceFirst('Exception: ', ''),
            ),
            backgroundColor: Colors.red,
          ),
        );
      }
    } finally {
      if (mounted) {
        setState(() => enviandoFoto = false);
      }
    }
  }

  // ============================================================
  // NAVEGAR PARA MEUS DADOS
  // ============================================================

  Future<void> _abrirMeusDados() async {
    await Navigator.push(
      context,
      MaterialPageRoute(
        builder: (context) => const MeusDadosPage(),
      ),
    );

    if (!mounted) return;

    await _carregarDados();
  }

  // ============================================================
  // NAVEGAR PARA HISTÓRICO DE PEDIDOS
  // ============================================================

  void _abrirHistoricoPedidos() {
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (context) => const HistoricoPedidoPage(),
      ),
    );
  }

  // ============================================================
  // NAVEGAR PARA MEUS ENDEREÇOS
  // ============================================================

  void _abrirMeusEnderecos() {
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (context) => const MeusEnderecosPage(),
      ),
    );
  }

  // ============================================================
  // CONSTRUIR TELA
  // ============================================================

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: fundo,
      appBar: AppBar(
        backgroundColor: vermelho,
        foregroundColor: Colors.white,
        elevation: 0,
        centerTitle: true,
        title: const Text(
          'Minha conta',
          style: TextStyle(
            fontSize: 18,
            fontWeight: FontWeight.bold,
          ),
        ),
      ),
      body: carregando
          ? const Center(
              child: CircularProgressIndicator(color: vermelho),
            )
          : SingleChildScrollView(
              padding: const EdgeInsets.symmetric(
                horizontal: 18,
                vertical: 20,
              ),
              child: Column(
                children: [
                  _cartaoPerfil(),

                  const SizedBox(height: 22),

                  _opcao(
                    icone: Icons.person_outline,
                    titulo: 'Meus dados',
                    subtitulo: 'Nome, telefone e informações pessoais',
                    onTap: _abrirMeusDados,
                  ),

                  const SizedBox(height: 10),

                  _opcao(
                    icone: Icons.location_on_outlined,
                    titulo: 'Meus endereços',
                    subtitulo: 'Gerencie seus endereços de entrega',
                    onTap: _abrirMeusEnderecos,
                  ),

                  const SizedBox(height: 10),

                  _opcao(
                    icone: Icons.receipt_long_outlined,
                    titulo: 'Meus pedidos',
                    subtitulo: 'Consulte seus pedidos realizados',
                    onTap: _abrirHistoricoPedidos,
                  ),

                  const SizedBox(height: 24),

                  SizedBox(
                    width: double.infinity,
                    height: 47,
                    child: OutlinedButton.icon(
                      onPressed: () async {
                        await AuthStorage.sair();

                        if (!mounted) return;

                        Navigator.pushAndRemoveUntil(
                          context,
                          MaterialPageRoute(
                            builder: (context) => const InicioPage(),
                          ),
                          (route) => false,
                        );
                      },
                      icon: const Icon(Icons.logout, size: 19),
                      label: const Text(
                        'Sair da conta',
                        style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      style: OutlinedButton.styleFrom(
                        foregroundColor: vermelho,
                        side: const BorderSide(color: vermelho),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(13),
                        ),
                      ),
                    ),
                  ),

                  const SizedBox(height: 18),
                ],
              ),
            ),
    );
  }

  // ============================================================
  // CARTÃO DE PERFIL
  // ============================================================

  Widget _cartaoPerfil() {
    String? urlCompletaFoto;

    if (fotoUrl != null && fotoUrl!.isNotEmpty) {
      urlCompletaFoto = fotoUrl!.startsWith('http')
          ? fotoUrl
          : '$baseUrl${fotoUrl!.startsWith('/') ? '' : '/'}$fotoUrl';
    }

    return SizedBox(
      width: double.infinity,
      height: 390,
      child: Stack(
        children: [
          Positioned(
            top: 0,
            left: 9,
            right: 0,
            bottom: 9,
            child: Container(
              decoration: BoxDecoration(
                color: const Color(0xFFE5E5E5),
                borderRadius: BorderRadius.circular(27),
                border: Border.all(
                  color: const Color(0xFFD8D8D8),
                  width: 1,
                ),
              ),
            ),
          ),

          Positioned(
            top: 9,
            left: 0,
            right: 9,
            bottom: 0,
            child: Container(
              clipBehavior: Clip.antiAlias,
              decoration: BoxDecoration(
                color: const Color(0xFF292929),
                borderRadius: BorderRadius.circular(25),
                border: Border.all(
                  color: Colors.white.withOpacity(0.12),
                  width: 1,
                ),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withOpacity(0.15),
                    blurRadius: 15,
                    offset: const Offset(0, 6),
                  ),
                ],
              ),
              child: Stack(
                fit: StackFit.expand,
                children: [
                  if (urlCompletaFoto != null)
                    Image.network(
                      urlCompletaFoto,
                      key: ValueKey(urlCompletaFoto),
                      fit: BoxFit.cover,
                      alignment: Alignment.center,
                      errorBuilder: (context, error, stackTrace) {
                        return _fundoPadrao();
                      },
                    )
                  else
                    _fundoPadrao(),

                  Positioned.fill(
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          begin: Alignment.topCenter,
                          end: Alignment.bottomCenter,
                          stops: const [0.35, 0.65, 1.0],
                          colors: [
                            Colors.transparent,
                            Colors.black.withOpacity(0.35),
                            Colors.black.withOpacity(0.92),
                          ],
                        ),
                      ),
                    ),
                  ),

                  Positioned(
                    left: 16,
                    right: 16,
                    bottom: 17,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          nome.isNotEmpty ? nome : 'Nome da pessoa',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 20,
                            fontWeight: FontWeight.bold,
                          ),
                        ),

                        const SizedBox(height: 8),

                        _informacaoPerfil(
                          icone: Icons.email_outlined,
                          texto: email.isNotEmpty
                              ? email
                              : 'E-mail não informado',
                        ),

                        const SizedBox(height: 6),

                        _informacaoPerfil(
                          icone: Icons.phone_outlined,
                          texto: telefone.isNotEmpty
                              ? telefone
                              : 'Telefone não informado',
                        ),

                        const SizedBox(height: 13),

                        Align(
                          alignment: Alignment.centerLeft,
                          child: Material(
                            color: Colors.transparent,
                            child: InkWell(
                              onTap: enviandoFoto
                                  ? null
                                  : _selecionarEEnviarFoto,
                              borderRadius: BorderRadius.circular(30),
                              child: Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 15,
                                  vertical: 9,
                                ),
                                decoration: BoxDecoration(
                                  color: Colors.white.withOpacity(0.17),
                                  borderRadius: BorderRadius.circular(30),
                                  border: Border.all(
                                    color: Colors.white.withOpacity(0.3),
                                    width: 0.8,
                                  ),
                                ),
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    if (enviandoFoto)
                                      const SizedBox(
                                        width: 15,
                                        height: 15,
                                        child: CircularProgressIndicator(
                                          color: Colors.white,
                                          strokeWidth: 2,
                                        ),
                                      )
                                    else
                                      const Icon(
                                        Icons.camera_alt_outlined,
                                        color: Colors.white,
                                        size: 15,
                                      ),

                                    const SizedBox(width: 7),

                                    Text(
                                      enviandoFoto
                                          ? 'Enviando foto...'
                                          : 'Alterar foto',
                                      style: const TextStyle(
                                        color: Colors.white,
                                        fontSize: 12,
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  // ============================================================
  // INFORMAÇÕES DO PERFIL
  // ============================================================

  Widget _informacaoPerfil({
    required IconData icone,
    required String texto,
  }) {
    return Row(
      children: [
        Icon(
          icone,
          color: Colors.white70,
          size: 14,
        ),
        const SizedBox(width: 7),
        Expanded(
          child: Text(
            texto,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              color: Colors.white70,
              fontSize: 12,
              fontWeight: FontWeight.w400,
            ),
          ),
        ),
      ],
    );
  }

  // ============================================================
  // FUNDO NEUTRO QUANDO NÃO EXISTE FOTO
  // ============================================================

  Widget _fundoPadrao() {
    return Container(
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [
            Color(0xFF555555),
            Color(0xFF303030),
            Color(0xFF171717),
          ],
        ),
      ),
      child: const Center(
        child: Icon(
          Icons.person_outline_rounded,
          color: Colors.white70,
          size: 100,
        ),
      ),
    );
  }

  // ============================================================
  // OPÇÕES DA CONTA
  // ============================================================

  Widget _opcao({
    required IconData icone,
    required String titulo,
    required String subtitulo,
    required VoidCallback onTap,
  }) {
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(14),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Container(
          padding: const EdgeInsets.symmetric(
            horizontal: 14,
            vertical: 13,
          ),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(14),
            border: Border.all(
              color: const Color(0xFFF0F0F0),
              width: 0.7,
            ),
          ),
          child: Row(
            children: [
              Container(
                width: 42,
                height: 42,
                decoration: const BoxDecoration(
                  color: Color(0xFFFDE8EC),
                  shape: BoxShape.circle,
                ),
                child: Icon(
                  icone,
                  color: vermelho,
                  size: 21,
                ),
              ),

              const SizedBox(width: 13),

              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      titulo,
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        color: textoPrincipal,
                      ),
                    ),

                    const SizedBox(height: 3),

                    Text(
                      subtitulo,
                      style: const TextStyle(
                        fontSize: 11,
                        color: textoSecundario,
                      ),
                    ),
                  ],
                ),
              ),

              const Icon(
                Icons.chevron_right,
                color: Color(0xFF999999),
                size: 22,
              ),
            ],
          ),
        ),
      ),
    );
  }
}