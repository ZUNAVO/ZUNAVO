// Short two-tone notification "ping", synthesized with Web Audio so there is
// no external audio asset to fetch. Only ever called for INCOMING messages.
let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext {
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    audioCtx = new Ctx();
  }
  return audioCtx;
}

export function playIncomingSound() {
  try {
    const ctx = getCtx();
    if (ctx.state === 'suspended') void ctx.resume();
    const now = ctx.currentTime;

    const tones = [
      { freq: 880, start: 0, dur: 0.09 },
      { freq: 1174.66, start: 0.09, dur: 0.14 },
    ];

    tones.forEach(({ freq, start, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, now + start);
      gain.gain.linearRampToValueAtTime(0.18, now + start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    });
  } catch {
    // Browser blocked audio (autoplay policy) — fail silently, never break the app.
  }
}

export function canRequestBrowserNotifications(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!canRequestBrowserNotifications()) return 'denied';
  if (Notification.permission !== 'default') return Notification.permission;
  return Notification.requestPermission();
}

export function showBrowserNotification(title: string, body: string) {
  if (!canRequestBrowserNotifications()) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, { body, icon: '/favicon.svg' });
  } catch {
    // Some mobile browsers restrict this — never break the app.
  }
}
