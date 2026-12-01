
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../services/auth_service.dart';
import '../../services/auth_storage.dart';
import '../entregas/entregas.dart';

class Entrar extends StatefulWidget {
  const Entrar({super.key});

  @override
  State<Entrar> createState() => _EntrarState();
}

class _EntrarState extends State<Entrar> {
  static const Color vermelho = Color(0xFFBD1221);
  static const Color bege = Color(0xFFFFEDC9);
  static const Color fundo = Color(0xFFFFFBF7);

  final TextEditingController _emailController =
      TextEditingController();

  final TextEditingController _senhaController =
      TextEditingController();

  final GlobalKey<FormState> _formKey =
      GlobalKey<FormState>();

  bool _mostrarSenha = false;
  bool _carregando = false;

  @override
  void dispose() {
    _emailController.dispose();
    _senhaController.dispose();
    super.dispose();
  }

  // ==========================================
  // LOGIN
  // ==========================================

  Future<void> _entrar() async {
    FocusScope.of(context).unfocus();

    if (!_formKey.currentState!.validate()) return;

    setState(() => _carregando = true);

    try {
      final dados = await AuthService.loginEntregador(
        email: _emailController.text.trim(),
        senha: _senhaController.text,
      );

      final token = dados['token']?.toString();
      // Converte os valores para String não nullable.
      // Assim, AuthStorage.salvarLogin recebe os tipos corretos.
      final tipo = dados['tipo']?.toString() ?? '';
      final nome = dados['nome']?.toString() ?? '';
      final email = dados['email']?.toString() ?? '';

      final situacao =
          dados['situacao_cadastral']?.toString() ?? '';

      final entregadorId = dados['entregador_id'];
      final usuarioId = dados['usuario_id'];

      if (token == null ||
          token.isEmpty ||
          tipo != 'entregador' ||
          nome == null ||
          email == null ||
          situacao != 'APROVADO' ||
          entregadorId is! num ||
          usuarioId is! num) {
        throw Exception(
          'Não foi possível validar os dados do entregador.',
        );
      }

      await AuthStorage.salvarLogin(
        token: token,
        tipo: tipo,
        entregadorId: entregadorId.toInt(),
        usuarioId: usuarioId.toInt(),
        nome: nome,
        email: email,
        situacaoCadastral: situacao,
      );

      if (!mounted) return;

      Navigator.pushReplacement(
        context,
        MaterialPageRoute(
          builder: (context) => const Entregas(),
        ),
      );
    } catch (erro) {
      if (!mounted) return;

      _mensagem(
        erro.toString().replaceFirst('Exception: ', ''),
        erro: true,
      );
    } finally {
      if (mounted) {
        setState(() => _carregando = false);
      }
    }
  }

  // ==========================================
  // MENSAGEM
  // ==========================================

  void _mensagem(String texto, {bool erro = false}) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(texto),
        backgroundColor: erro ? vermelho : Colors.green,
        behavior: SnackBarBehavior.floating,
        duration: const Duration(seconds: 4),
      ),
    );
  }

  // ==========================================
  // ABRIR RECUPERAÇÃO
  // ==========================================

  void _esqueciMinhaSenha() {
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (context) => const RecuperarSenha(),
      ),
    );
  }

  // ==========================================
  // LOGO
  // ==========================================

  Widget _logo() {
    return Container(
      width: 125,
      height: 125,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        boxShadow: [
          BoxShadow(
            color: vermelho.withOpacity(0.15),
            blurRadius: 22,
            offset: const Offset(0, 7),
          ),
        ],
      ),
      clipBehavior: Clip.antiAlias,
      child: Image.asset(
        'assets/logo.png',
        width: 125,
        height: 125,
        fit: BoxFit.cover,
        errorBuilder: (context, error, stackTrace) {
          return const ColoredBox(
            color: bege,
            child: Icon(
              Icons.fastfood_rounded,
              color: vermelho,
              size: 55,
            ),
          );
        },
      ),
    );
  }

  // ==========================================
  // DECORAÇÃO DOS CAMPOS
  // ==========================================

  InputDecoration _decoracaoCampo({
    required String dica,
    required IconData icone,
  }) {
    return InputDecoration(
      hintText: dica,
      hintStyle: TextStyle(
        fontSize: 14,
        color: Colors.grey.shade400,
      ),
      prefixIcon: Icon(
        icone,
        color: vermelho.withOpacity(0.75),
        size: 21,
      ),
      filled: true,
      fillColor: Colors.white,
      contentPadding: const EdgeInsets.symmetric(
        horizontal: 16,
        vertical: 18,
      ),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(15),
        borderSide: const BorderSide(
          color: Color(0xFFEAE5DF),
        ),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(15),
        borderSide: const BorderSide(
          color: Color(0xFFEAE5DF),
        ),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(15),
        borderSide: const BorderSide(
          color: vermelho,
          width: 1.5,
        ),
      ),
      errorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(15),
        borderSide: const BorderSide(color: Colors.red),
      ),
      focusedErrorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(15),
        borderSide: const BorderSide(
          color: Colors.red,
          width: 1.5,
        ),
      ),
    );
  }

  // ==========================================
  // CAMPO EMAIL
  // ==========================================

  Widget _campoEmail() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'E-mail',
          style: TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w700,
            color: Color(0xFF333333),
          ),
        ),
        const SizedBox(height: 9),
        TextFormField(
          controller: _emailController,
          keyboardType: TextInputType.emailAddress,
          textInputAction: TextInputAction.next,
          autofillHints: const [AutofillHints.email],
          decoration: _decoracaoCampo(
            dica: 'Digite seu e-mail',
            icone: Icons.email_outlined,
          ),
          validator: (valor) {
            if (valor == null || valor.trim().isEmpty) {
              return 'Informe seu e-mail.';
            }

            if (!RegExp(
              r'^[^@\s]+@[^@\s]+\.[^@\s]+$',
            ).hasMatch(valor.trim())) {
              return 'Digite um e-mail válido.';
            }

            return null;
          },
        ),
      ],
    );
  }

  // ==========================================
  // CAMPO SENHA
  // ==========================================

  Widget _campoSenha() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Senha',
          style: TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w700,
            color: Color(0xFF333333),
          ),
        ),
        const SizedBox(height: 9),
        TextFormField(
          controller: _senhaController,
          obscureText: !_mostrarSenha,
          textInputAction: TextInputAction.done,
          autofillHints: const [AutofillHints.password],
          onFieldSubmitted: (_) => _entrar(),
          decoration: _decoracaoCampo(
            dica: 'Digite sua senha',
            icone: Icons.lock_outline_rounded,
          ).copyWith(
            suffixIcon: IconButton(
              onPressed: () {
                setState(() {
                  _mostrarSenha = !_mostrarSenha;
                });
              },
              icon: Icon(
                _mostrarSenha
                    ? Icons.visibility_off_outlined
                    : Icons.visibility_outlined,
                color: Colors.grey.shade500,
              ),
            ),
          ),
          validator: (valor) {
            if (valor == null || valor.isEmpty) {
              return 'Informe sua senha.';
            }
            return null;
          },
        ),
      ],
    );
  }

  // ==========================================
  // BOTÃO ENTRAR
  // ==========================================

  Widget _botaoEntrar() {
    return SizedBox(
      width: double.infinity,
      height: 56,
      child: ElevatedButton(
        onPressed: _carregando ? null : _entrar,
        style: ElevatedButton.styleFrom(
          backgroundColor: vermelho,
          foregroundColor: Colors.white,
          disabledBackgroundColor: vermelho.withOpacity(0.6),
          elevation: 3,
          shadowColor: vermelho.withOpacity(0.25),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(15),
          ),
        ),
        child: _carregando
            ? const SizedBox(
                width: 23,
                height: 23,
                child: CircularProgressIndicator(
                  color: Colors.white,
                  strokeWidth: 2.5,
                ),
              )
            : const Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text(
                    'Entrar na conta',
                    style: TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  SizedBox(width: 10),
                  Icon(Icons.arrow_forward_rounded, size: 21),
                ],
              ),
      ),
    );
  }

  // ==========================================
  // TELA DE LOGIN
  // ==========================================

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: fundo,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            physics: const BouncingScrollPhysics(),
            padding: const EdgeInsets.symmetric(
              horizontal: 27,
              vertical: 25,
            ),
            child: Form(
              key: _formKey,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Center(child: _logo()),
                  const SizedBox(height: 27),

                  const Center(
                    child: Text(
                      'Bem-vindo de volta!',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 26,
                        fontWeight: FontWeight.w800,
                        color: Color(0xFF252525),
                        letterSpacing: -0.5,
                      ),
                    ),
                  ),

                  const SizedBox(height: 9),

                  Center(
                    child: Text(
                      'Entre com seus dados para continuar.',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 14,
                        color: Colors.grey.shade600,
                      ),
                    ),
                  ),

                  const SizedBox(height: 35),

                  _campoEmail(),
                  const SizedBox(height: 22),
                  _campoSenha(),
                  const SizedBox(height: 12),

                  Align(
                    alignment: Alignment.centerRight,
                    child: TextButton(
                      onPressed:
                          _carregando ? null : _esqueciMinhaSenha,
                      style: TextButton.styleFrom(
                        foregroundColor: vermelho,
                        padding: const EdgeInsets.symmetric(
                          horizontal: 4,
                          vertical: 5,
                        ),
                      ),
                      child: const Text(
                        'Esqueci minha senha',
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),

                  const SizedBox(height: 22),
                  _botaoEntrar(),
                  const SizedBox(height: 30),

                  Center(
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(
                          Icons.lock_outline_rounded,
                          color: Colors.grey.shade500,
                          size: 15,
                        ),
                        const SizedBox(width: 7),
                        Text(
                          'Seus dados protegidos com segurança.',
                          style: TextStyle(
                            fontSize: 11,
                            color: Colors.grey.shade600,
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
      ),
    );
  }
}

// =====================================================
// RECUPERAÇÃO DE SENHA
// =====================================================

class RecuperarSenha extends StatefulWidget {
  const RecuperarSenha({super.key});

  @override
  State<RecuperarSenha> createState() => _RecuperarSenhaState();
}

class _RecuperarSenhaState extends State<RecuperarSenha> {
  static const Color vermelho = Color(0xFFBD1221);
  static const Color bege = Color(0xFFFFEDC9);
  static const Color fundo = Color(0xFFFFFBF7);

  final _emailController = TextEditingController();
  final _codigoController = TextEditingController();
  final _senhaController = TextEditingController();
  final _confirmarSenhaController = TextEditingController();

  final _formKey = GlobalKey<FormState>();

  int _etapa = 0;

  bool _carregando = false;
  bool _mostrarSenha = false;
  bool _mostrarConfirmacao = false;

  @override
  void dispose() {
    _emailController.dispose();
    _codigoController.dispose();
    _senhaController.dispose();
    _confirmarSenhaController.dispose();
    super.dispose();
  }

  // ==========================================
  // MENSAGEM
  // ==========================================

  void _mensagem(String texto, {bool erro = false}) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(texto),
        backgroundColor: erro ? vermelho : Colors.green,
        behavior: SnackBarBehavior.floating,
        duration: const Duration(seconds: 4),
      ),
    );
  }

  // ==========================================
  // ENVIAR CÓDIGO PARA O E-MAIL
  // ==========================================

  Future<void> _enviarCodigo() async {
    FocusScope.of(context).unfocus();

    if (!_formKey.currentState!.validate()) return;

    setState(() => _carregando = true);

    try {
      await AuthService.enviarCodigoRecuperacao(
        email: _emailController.text.trim(),
      );

      if (!mounted) return;

      setState(() {
        _etapa = 1;
      });

      _mensagem('Código enviado para seu e-mail!');
    } catch (erro) {
      if (!mounted) return;

      _mensagem(
        erro.toString().replaceFirst('Exception: ', ''),
        erro: true,
      );
    } finally {
      if (mounted) {
        setState(() => _carregando = false);
      }
    }
  }

  // ==========================================
  // VERIFICAR CÓDIGO
  // ==========================================

  Future<void> _verificarCodigo() async {
    FocusScope.of(context).unfocus();

    if (!_formKey.currentState!.validate()) return;

    setState(() => _carregando = true);

    try {
      await AuthService.verificarCodigoRecuperacao(
        email: _emailController.text.trim(),
        codigo: _codigoController.text.trim(),
      );

      if (!mounted) return;

      setState(() {
        _etapa = 2;
      });

      _mensagem('Código verificado com sucesso!');
    } catch (erro) {
      if (!mounted) return;

      _mensagem(
        erro.toString().replaceFirst('Exception: ', ''),
        erro: true,
      );
    } finally {
      if (mounted) {
        setState(() => _carregando = false);
      }
    }
  }

  // ==========================================
  // CADASTRAR NOVA SENHA
  // ==========================================

  Future<void> _alterarSenha() async {
    FocusScope.of(context).unfocus();

    if (!_formKey.currentState!.validate()) return;

    setState(() => _carregando = true);

    try {
      await AuthService.novaSenha(
        email: _emailController.text.trim(),
        codigo: _codigoController.text.trim(),
        novaSenha: _senhaController.text,
      );

      if (!mounted) return;

      _mensagem('Senha alterada com sucesso!');

      await Future.delayed(const Duration(milliseconds: 800));

      if (!mounted) return;

      Navigator.pop(context);
    } catch (erro) {
      if (!mounted) return;

      _mensagem(
        erro.toString().replaceFirst('Exception: ', ''),
        erro: true,
      );
    } finally {
      if (mounted) {
        setState(() => _carregando = false);
      }
    }
  }

  // ==========================================
  // DECORAÇÃO
  // ==========================================

  InputDecoration _decoracao({
    required String dica,
    required IconData icone,
    Widget? sufixo,
  }) {
    return InputDecoration(
      hintText: dica,
      hintStyle: TextStyle(
        color: Colors.grey.shade400,
        fontSize: 14,
      ),
      prefixIcon: Icon(
        icone,
        color: vermelho,
      ),
      suffixIcon: sufixo,
      filled: true,
      fillColor: Colors.white,
      contentPadding: const EdgeInsets.symmetric(
        horizontal: 16,
        vertical: 18,
      ),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(15),
        borderSide: const BorderSide(
          color: Color(0xFFEAE5DF),
        ),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(15),
        borderSide: const BorderSide(
          color: Color(0xFFEAE5DF),
        ),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(15),
        borderSide: const BorderSide(
          color: vermelho,
          width: 1.5,
        ),
      ),
      errorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(15),
        borderSide: const BorderSide(color: Colors.red),
      ),
      focusedErrorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(15),
        borderSide: const BorderSide(
          color: Colors.red,
          width: 1.5,
        ),
      ),
    );
  }

  // ==========================================
  // TÍTULO DAS ETAPAS
  // ==========================================

  String get _titulo {
    switch (_etapa) {
      case 0:
        return 'Esqueceu sua senha?';
      case 1:
        return 'Verifique seu e-mail';
      default:
        return 'Crie uma nova senha';
    }
  }

  String get _descricao {
    switch (_etapa) {
      case 0:
        return 'Informe o e-mail cadastrado na sua conta para receber um código de recuperação.';
      case 1:
        return 'Enviamos um código de 6 dígitos para ${_emailController.text.trim()}. Digite-o abaixo.';
      default:
        return 'Código confirmado! Agora escolha uma nova senha para sua conta.';
    }
  }

  // ==========================================
  // INDICADOR DE ETAPAS
  // ==========================================

  Widget _indicadorEtapas() {
    return Row(
      children: List.generate(3, (index) {
        final ativo = index <= _etapa;

        return Expanded(
          child: Container(
            height: 5,
            margin: EdgeInsets.only(
              right: index == 2 ? 0 : 7,
            ),
            decoration: BoxDecoration(
              color: ativo
                  ? vermelho
                  : const Color(0xFFE8E1D9),
              borderRadius: BorderRadius.circular(10),
            ),
          ),
        );
      }),
    );
  }

  // ==========================================
  // CAMPOS
  // ==========================================

  Widget _campoEmail() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'E-mail cadastrado',
          style: TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w700,
            color: Color(0xFF333333),
          ),
        ),
        const SizedBox(height: 9),
        TextFormField(
          controller: _emailController,
          keyboardType: TextInputType.emailAddress,
          enabled: !_carregando,
          decoration: _decoracao(
            dica: 'Digite seu e-mail',
            icone: Icons.email_outlined,
          ),
          validator: (valor) {
            if (valor == null || valor.trim().isEmpty) {
              return 'Informe seu e-mail.';
            }

            if (!RegExp(
              r'^[^@\s]+@[^@\s]+\.[^@\s]+$',
            ).hasMatch(valor.trim())) {
              return 'Digite um e-mail válido.';
            }

            return null;
          },
        ),
      ],
    );
  }

  Widget _campoCodigo() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Código de recuperação',
          style: TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w700,
            color: Color(0xFF333333),
          ),
        ),
        const SizedBox(height: 9),
        TextFormField(
          controller: _codigoController,
          keyboardType: TextInputType.number,
          enabled: !_carregando,
          maxLength: 6,
          inputFormatters: [
            FilteringTextInputFormatter.digitsOnly,
            LengthLimitingTextInputFormatter(6),
          ],
          textAlign: TextAlign.center,
          style: const TextStyle(
            fontSize: 23,
            fontWeight: FontWeight.bold,
            letterSpacing: 9,
          ),
          decoration: _decoracao(
            dica: '000000',
            icone: Icons.pin_outlined,
          ).copyWith(
            counterText: '',
          ),
          validator: (valor) {
            if (valor == null || valor.isEmpty) {
              return 'Digite o código recebido.';
            }

            if (!RegExp(r'^\d{6}$').hasMatch(valor)) {
              return 'O código deve possuir 6 dígitos.';
            }

            return null;
          },
        ),
      ],
    );
  }

  Widget _campoNovaSenha() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Nova senha',
          style: TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w700,
            color: Color(0xFF333333),
          ),
        ),
        const SizedBox(height: 9),
        TextFormField(
          controller: _senhaController,
          enabled: !_carregando,
          obscureText: !_mostrarSenha,
          decoration: _decoracao(
            dica: 'Digite sua nova senha',
            icone: Icons.lock_outline,
            sufixo: IconButton(
              onPressed: () {
                setState(() {
                  _mostrarSenha = !_mostrarSenha;
                });
              },
              icon: Icon(
                _mostrarSenha
                    ? Icons.visibility_off_outlined
                    : Icons.visibility_outlined,
                color: Colors.grey.shade500,
              ),
            ),
          ),
          validator: (valor) {
            if (valor == null || valor.isEmpty) {
              return 'Informe sua nova senha.';
            }

            if (valor.length < 6) {
              return 'A senha deve ter pelo menos 6 caracteres.';
            }

            return null;
          },
        ),
      ],
    );
  }

  Widget _campoConfirmarSenha() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Confirmar nova senha',
          style: TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w700,
            color: Color(0xFF333333),
          ),
        ),
        const SizedBox(height: 9),
        TextFormField(
          controller: _confirmarSenhaController,
          enabled: !_carregando,
          obscureText: !_mostrarConfirmacao,
          decoration: _decoracao(
            dica: 'Digite novamente sua senha',
            icone: Icons.lock_outline,
            sufixo: IconButton(
              onPressed: () {
                setState(() {
                  _mostrarConfirmacao = !_mostrarConfirmacao;
                });
              },
              icon: Icon(
                _mostrarConfirmacao
                    ? Icons.visibility_off_outlined
                    : Icons.visibility_outlined,
                color: Colors.grey.shade500,
              ),
            ),
          ),
          validator: (valor) {
            if (valor == null || valor.isEmpty) {
              return 'Confirme sua nova senha.';
            }

            if (valor != _senhaController.text) {
              return 'As senhas não são iguais.';
            }

            return null;
          },
        ),
      ],
    );
  }

  // ==========================================
  // BOTÃO PRINCIPAL
  // ==========================================

  Widget _botaoPrincipal() {
    String texto;

    switch (_etapa) {
      case 0:
        texto = 'Enviar código';
        break;
      case 1:
        texto = 'Verificar código';
        break;
      default:
        texto = 'Alterar senha';
    }

    return SizedBox(
      width: double.infinity,
      height: 56,
      child: ElevatedButton(
        onPressed: _carregando
            ? null
            : () {
                switch (_etapa) {
                  case 0:
                    _enviarCodigo();
                    break;
                  case 1:
                    _verificarCodigo();
                    break;
                  case 2:
                    _alterarSenha();
                    break;
                }
              },
        style: ElevatedButton.styleFrom(
          backgroundColor: vermelho,
          foregroundColor: Colors.white,
          disabledBackgroundColor: vermelho.withOpacity(0.6),
          elevation: 3,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(15),
          ),
        ),
        child: _carregando
            ? const SizedBox(
                width: 23,
                height: 23,
                child: CircularProgressIndicator(
                  color: Colors.white,
                  strokeWidth: 2.5,
                ),
              )
            : Text(
                texto,
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                ),
              ),
      ),
    );
  }

  // ==========================================
  // REENVIAR CÓDIGO
  // ==========================================

  Future<void> _reenviarCodigo() async {
    FocusScope.of(context).unfocus();

    setState(() => _carregando = true);

    try {
      await AuthService.enviarCodigoRecuperacao(
        email: _emailController.text.trim(),
      );

      if (!mounted) return;

      _codigoController.clear();

      _mensagem('Um novo código foi enviado para seu e-mail!');
    } catch (erro) {
      if (!mounted) return;

      _mensagem(
        erro.toString().replaceFirst('Exception: ', ''),
        erro: true,
      );
    } finally {
      if (mounted) {
        setState(() => _carregando = false);
      }
    }
  }

  // ==========================================
  // VOLTAR ETAPA
  // ==========================================

  void _voltarEtapa() {
    if (_carregando) return;

    if (_etapa == 0) {
      Navigator.pop(context);
      return;
    }

    setState(() {
      _etapa--;

      if (_etapa == 0) {
        _codigoController.clear();
      }

      if (_etapa == 1) {
        _senhaController.clear();
        _confirmarSenhaController.clear();
      }
    });
  }

  // ==========================================
  // INTERFACE
  // ==========================================

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: fundo,
      body: SafeArea(
        child: Column(
          children: [
            Expanded(
              child: Center(
                child: SingleChildScrollView(
                  physics: const BouncingScrollPhysics(),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 27,
                    vertical: 25,
                  ),
                  child: Form(
                    key: _formKey,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        // VOLTAR

                        Align(
                          alignment: Alignment.centerLeft,
                          child: IconButton(
                            onPressed: _carregando
                                ? null
                                : _voltarEtapa,
                            icon: const Icon(
                              Icons.arrow_back_rounded,
                              color: vermelho,
                              size: 26,
                            ),
                          ),
                        ),

                        const SizedBox(height: 12),

                        // ÍCONE

                        Center(
                          child: Container(
                            width: 95,
                            height: 95,
                            decoration: const BoxDecoration(
                              color: bege,
                              shape: BoxShape.circle,
                            ),
                            child: Icon(
                              _etapa == 0
                                  ? Icons.lock_reset_rounded
                                  : _etapa == 1
                                      ? Icons.mark_email_read_outlined
                                      : Icons.lock_open_rounded,
                              color: vermelho,
                              size: 50,
                            ),
                          ),
                        ),

                        const SizedBox(height: 28),

                        // TÍTULO

                        Text(
                          _titulo,
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            fontSize: 25,
                            fontWeight: FontWeight.w800,
                            color: Color(0xFF252525),
                          ),
                        ),

                        const SizedBox(height: 12),

                        // DESCRIÇÃO

                        Text(
                          _descricao,
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            fontSize: 14,
                            height: 1.6,
                            color: Colors.grey.shade600,
                          ),
                        ),

                        const SizedBox(height: 25),

                        // PROGRESSO

                        _indicadorEtapas(),

                        const SizedBox(height: 30),

                        // ETAPA 1

                        if (_etapa == 0)
                          _campoEmail(),

                        // ETAPA 2

                        if (_etapa == 1) ...[
                          _campoCodigo(),

                          const SizedBox(height: 10),

                          Align(
                            alignment: Alignment.centerRight,
                            child: TextButton(
                              onPressed: _carregando
                                  ? null
                                  : _reenviarCodigo,
                              child: const Text(
                                'Não recebeu? Reenviar código',
                                style: TextStyle(
                                  color: vermelho,
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                          ),
                        ],

                        // ETAPA 3

                        if (_etapa == 2) ...[
                          _campoNovaSenha(),
                          const SizedBox(height: 20),
                          _campoConfirmarSenha(),
                        ],

                        const SizedBox(height: 28),

                        // BOTÃO

                        _botaoPrincipal(),

                        const SizedBox(height: 20),

                        // INFORMAÇÃO

                        if (_etapa == 0)
                          Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Icon(
                                Icons.security_rounded,
                                color: Colors.grey.shade500,
                                size: 16,
                              ),
                              const SizedBox(width: 7),
                              Text(
                                'Recuperação segura por e-mail.',
                                style: TextStyle(
                                  fontSize: 11,
                                  color: Colors.grey.shade600,
                                ),
                              ),
                            ],
                          ),

                        if (_etapa == 1)
                          Text(
                            'O código possui validade de 10 minutos.',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontSize: 12,
                              color: Colors.grey.shade600,
                            ),
                          ),

                        if (_etapa == 2)
                          Text(
                            'Sua nova senha deverá possuir pelo menos 6 caracteres.',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontSize: 12,
                              color: Colors.grey.shade600,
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
    );
  }
}