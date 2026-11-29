
import 'dart:async';
import 'dart:ui';

import 'package:flutter/material.dart';

class BannerInicio extends StatefulWidget {
  /// Proporção inicial (largura / altura) antes da imagem terminar de decodificar.
  /// Padrão 2.4 (ex: 1200x500). Assim que a imagem carrega, o widget se ajusta
  /// automaticamente à proporção exata do arquivo PNG/JPG.
  final double proporcaoInicial;

  const BannerInicio({
    super.key,
    this.proporcaoInicial = 2.4,
  });

  @override
  State<BannerInicio> createState() => _BannerInicioState();
}

class _BannerInicioState extends State<BannerInicio> {
  // =========================================================
  // LISTA DE BANNERS
  // =========================================================

  final List<Map<String, String>> banners = [
    {
      'nome': 'Seleção',
      'imagem': 'assets/promo_inicio/selecao.png',
      'categoria': 'Seleção',
    },
    {
      'nome': 'Pizzas',
      'imagem': 'assets/promo_inicio/pizzas.png',
      'categoria': 'Pizza',
    },
    {
      'nome': 'Carnes',
      'imagem': 'assets/promo_inicio/carnes.png',
      'categoria': 'Carnes',
    },
    {
      'nome': 'Japonesa',
      'imagem': 'assets/promo_inicio/comidasJaponesa.png',
      'categoria': 'Japonesa',
    },
  ];

  // =========================================================
  // CONTROLE DOS BANNERS - LOOP INFINITO MANUAL
  // =========================================================

  late final PageController _pageController;

  late double _proporcaoReal;

  int paginaAtual = 0;

  @override
  void initState() {
    super.initState();

    _proporcaoReal = widget.proporcaoInicial;

    final int paginaInicial = banners.isNotEmpty
        ? banners.length * 1000
        : 0;

    _pageController = PageController(
      initialPage: paginaInicial,
    );

    _detectarProporcaoDaImagem();
  }

  // =========================================================
  // DETECTA A PROPORÇÃO EXATA DO ASSET AUTOMATICAMENTE
  // =========================================================

  void _detectarProporcaoDaImagem() {
    if (banners.isEmpty) return;

    final String primeiraImagem = banners.first['imagem'] ?? '';

    if (primeiraImagem.isEmpty) return;

    final ImageStream stream = AssetImage(primeiraImagem).resolve(
      ImageConfiguration.empty,
    );

    late ImageStreamListener listener;

    listener = ImageStreamListener(
      (ImageInfo info, bool synchronousCall) {
        final int largura = info.image.width;
        final int altura = info.image.height;

        if (largura > 0 && altura > 0 && mounted) {
          setState(() {
            _proporcaoReal = largura / altura;
          });
        }

        stream.removeListener(listener);
      },
      onError: (dynamic exception, StackTrace? stackTrace) {
        stream.removeListener(listener);
      },
    );

    stream.addListener(listener);
  }

  // =========================================================
  // DESCARTAR CONTROLLER
  // =========================================================

  @override
  void dispose() {
    _pageController.dispose();
    super.dispose();
  }

  // =========================================================
  // AÇÃO AO CLICAR NO BANNER
  // =========================================================

  void _aoClicarNoBanner(Map<String, String> banner) {
    debugPrint('Banner clicado: ${banner['nome']}');

    // A navegação por categoria pode ser adicionada aqui.
  }

  // =========================================================
  // BUILD
  // =========================================================

  @override
  Widget build(BuildContext context) {
    if (banners.isEmpty) {
      return const SizedBox.shrink();
    }

    return LayoutBuilder(
      builder: (context, constraints) {
        // Desconta as margens laterais (4px de cada lado).
        final double larguraUtil = (constraints.maxWidth - 8).clamp(
          0.0,
          double.infinity,
        );

        // Calcula a altura baseada na proporção real da imagem.
        final double alturaBanner = larguraUtil / _proporcaoReal;

        return Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            SizedBox(
              width: double.infinity,
              height: alturaBanner,
              child: ScrollConfiguration(
                behavior: const _BannerScrollBehavior(),
                child: PageView.builder(
                  controller: _pageController,
                  pageSnapping: true,

                  // Passagem exclusivamente manual.
                  physics: const PageScrollPhysics(
                    parent: BouncingScrollPhysics(),
                  ),

                  onPageChanged: (index) {
                    if (!mounted) return;

                    setState(() {
                      paginaAtual = index % banners.length;
                    });
                  },

                  itemBuilder: (context, index) {
                    // Loop infinito entre os banners.
                    final int realIndex = index % banners.length;

                    final Map<String, String> banner =
                        banners[realIndex];

                    return _BannerCard(
                      imagem: banner['imagem'] ?? '',
                      onTap: () => _aoClicarNoBanner(banner),
                    );
                  },
                ),
              ),
            ),

            const SizedBox(height: 8),

            // =================================================
            // INDICADORES DE PÁGINA
            // =================================================

            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: List.generate(
                banners.length,
                (index) {
                  final bool ativo = paginaAtual == index;

                  return AnimatedContainer(
                    duration: const Duration(milliseconds: 250),
                    margin: const EdgeInsets.symmetric(horizontal: 3),
                    width: ativo ? 16 : 6,
                    height: 6,
                    decoration: BoxDecoration(
                      color: ativo
                          ? const Color(0xFFC8102E)
                          : Colors.grey.shade400,
                      borderRadius: BorderRadius.circular(4),
                    ),
                  );
                },
              ),
            ),
          ],
        );
      },
    );
  }
}

// ================================================================
// PERMITE ARRASTAR COM TOUCH, MOUSE E TRACKPAD
// ================================================================

class _BannerScrollBehavior extends MaterialScrollBehavior {
  const _BannerScrollBehavior();

  @override
  Set<PointerDeviceKind> get dragDevices => {
        PointerDeviceKind.touch,
        PointerDeviceKind.mouse,
        PointerDeviceKind.trackpad,
        PointerDeviceKind.stylus,
      };
}

// ================================================================
// CARD DO BANNER
// ================================================================

class _BannerCard extends StatelessWidget {
  final String imagem;
  final VoidCallback onTap;

  const _BannerCard({
    required this.imagem,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onTap,
      child: Container(
        width: double.infinity,
        margin: const EdgeInsets.symmetric(
          horizontal: 4,
        ),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(14),
          color: const Color(0xFFEFEFEF),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.08),
              blurRadius: 8,
              offset: const Offset(0, 3),
            ),
          ],
        ),
        clipBehavior: Clip.antiAlias,
        child: Image.asset(
          imagem,
          fit: BoxFit.fill,
          alignment: Alignment.center,
          width: double.infinity,
          height: double.infinity,
          errorBuilder: (
            context,
            error,
            stackTrace,
          ) {
            return Container(
              color: const Color(0xFF202020),
              child: const Center(
                child: Icon(
                  Icons.image_not_supported_outlined,
                  color: Colors.white54,
                  size: 36,
                ),
              ),
            );
          },
        ),
      ),
    );
  }
}
