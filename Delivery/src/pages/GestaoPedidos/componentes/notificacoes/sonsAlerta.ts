/* =====================================================
   GERENCIADOR DE SONS DO BORA PEDIR
   - Chat / Dúvidas: "Plin-plin" suave por 5 segundos
   - Pedidos Novos: Campainha contínua por até 5 minutos
===================================================== */

let intervaloPedidoId: number | null = null;
let timeoutLimite5MinId: number | null = null;
let intervaloChatId: number | null = null;
let timeoutChat5SegId: number | null = null;

function obterAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext || (window as any).webkitAudioContext;
    return AudioCtx ? new AudioCtx() : null;
  } catch {
    return null;
  }
}

/* =====================================================
   1. SOM DE CHAT / DÚVIDAS ("PLIN-PLIN" POR 5 SEGUNDOS)
===================================================== */

function executarUmPlinPlin() {
  const ctx = obterAudioContext();
  if (!ctx) return;

  const agora = ctx.currentTime;

  // Primeiro "Plin"
  const osc1 = ctx.createOscillator();
  const gain1 = ctx.createGain();
  osc1.type = "sine";
  osc1.frequency.setValueAtTime(987.77, agora); // Nota Si5
  gain1.gain.setValueAtTime(0.09, agora);
  gain1.gain.exponentialRampToValueAtTime(0.001, agora + 0.18);
  osc1.connect(gain1);
  gain1.connect(ctx.destination);
  osc1.start(agora);
  osc1.stop(agora + 0.18);

  // Segundo "Plin" (mais agudo, 0.20s depois)
  const osc2 = ctx.createOscillator();
  const gain2 = ctx.createGain();
  osc2.type = "sine";
  osc2.frequency.setValueAtTime(1318.51, agora + 0.2); // Nota Mi6
  gain2.gain.setValueAtTime(0.09, agora + 0.2);
  gain2.gain.exponentialRampToValueAtTime(0.001, agora + 0.45);
  osc2.connect(gain2);
  gain2.connect(ctx.destination);
  osc2.start(agora + 0.2);
  osc2.stop(agora + 0.45);
}

export function tocarSomChat5Segundos() {
  // Evita sobrepor se já estiver tocando
  pararSomChat();

  // Toca imediatamente e repete uma vez aos 2.5s (totalizando 5 segundos)
  executarUmPlinPlin();

  intervaloChatId = window.setInterval(() => {
    executarUmPlinPlin();
  }, 2500);

  timeoutChat5SegId = window.setTimeout(() => {
    pararSomChat();
  }, 5000);
}

export function pararSomChat() {
  if (intervaloChatId !== null) {
    window.clearInterval(intervaloChatId);
    intervaloChatId = null;
  }
  if (timeoutChat5SegId !== null) {
    window.clearTimeout(timeoutChat5SegId);
    timeoutChat5SegId = null;
  }
}

/* =====================================================
   2. SOM DE PEDIDO NOVO (ATÉ 5 MINUTOS OU ATÉ ACEITAR)
===================================================== */

function executarToqueCampainhaPedido() {
  const ctx = obterAudioContext();
  if (!ctx) return;

  const agora = ctx.currentTime;
  const notas = [659.25, 880, 1046.5]; // Acorde chamativo (Mi5 -> Lá5 -> Dó6)

  notas.forEach((freq, indice) => {
    const inicio = agora + indice * 0.16;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "triangle"; // Timbre mais encorpado para cozinha/balcão
    osc.frequency.setValueAtTime(freq, inicio);

    gain.gain.setValueAtTime(0.14, inicio);
    gain.gain.exponentialRampToValueAtTime(0.001, inicio + 0.35);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(inicio);
    osc.stop(inicio + 0.35);
  });
}

export function iniciarAlertaPedido5Minutos() {
  // Se já está tocando porque há pedido pendente, não reinicia o ciclo
  if (intervaloPedidoId !== null) return;

  executarToqueCampainhaPedido();

  // Repete a campainha a cada 4 segundos
  intervaloPedidoId = window.setInterval(() => {
    executarToqueCampainhaPedido();
  }, 4000);

  // Trava de segurança: para automaticamente após 5 minutos (300.000 ms)
  timeoutLimite5MinId = window.setTimeout(() => {
    pararAlertaPedido();
  }, 5 * 60 * 1000);
}

export function pararAlertaPedido() {
  if (intervaloPedidoId !== null) {
    window.clearInterval(intervaloPedidoId);
    intervaloPedidoId = null;
  }
  if (timeoutLimite5MinId !== null) {
    window.clearTimeout(timeoutLimite5MinId);
    timeoutLimite5MinId = null;
  }
}