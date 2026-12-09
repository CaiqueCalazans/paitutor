export type SoundEffectKind = 'correct' | 'powerup' | 'partial' | 'wrong' | 'finish';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedAudioCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
  }
  if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => undefined);
  }
  return sharedAudioCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startTime: number,
  duration: number,
  type: OscillatorType = 'triangle',
  volume = 0.14,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startTime);
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startTime);
  osc.stop(startTime + duration + 0.03);
}

export function playSoundEffect(kind: SoundEffectKind, combo = 1): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const boost = Math.min(1.25, 1 + (Math.max(1, combo) - 1) * 0.04);

  if (kind === 'correct') {
    playTone(ctx, 523.25 * boost, now, 0.13, 'triangle', 0.16);
    playTone(ctx, 659.25 * boost, now + 0.1, 0.14, 'triangle', 0.16);
    playTone(ctx, 783.99 * boost, now + 0.2, 0.26, 'triangle', 0.18);
  } else if (kind === 'powerup') {
    playTone(ctx, 587.33, now, 0.09, 'triangle', 0.15);
    playTone(ctx, 880.0, now + 0.08, 0.2, 'triangle', 0.17);
  } else if (kind === 'partial') {
    playTone(ctx, 440.0, now, 0.14, 'triangle', 0.14);
    playTone(ctx, 554.37, now + 0.12, 0.22, 'triangle', 0.14);
  } else if (kind === 'wrong') {
    playTone(ctx, 329.63, now, 0.17, 'sine', 0.13);
    playTone(ctx, 261.63, now + 0.15, 0.28, 'sine', 0.13);
  } else if (kind === 'finish') {
    playTone(ctx, 523.25, now, 0.12, 'triangle', 0.16);
    playTone(ctx, 659.25, now + 0.11, 0.12, 'triangle', 0.16);
    playTone(ctx, 783.99, now + 0.22, 0.14, 'triangle', 0.17);
    playTone(ctx, 1046.5, now + 0.35, 0.42, 'triangle', 0.2);
  }
}

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vRot: number;
  shape: 'rect' | 'circle';
  alpha: number;
}

let confettiParticles: ConfettiParticle[] = [];
let confettiAnimId: number | null = null;

export function launchConfetti(
  canvas: HTMLCanvasElement | null,
  intensity: 'normal' | 'grand' = 'normal',
): void {
  if (!canvas || typeof window === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const colors = ['#4f46e5', '#f59e0b', '#10b981', '#ec4899', '#0ea5e9', '#8b5cf6', '#f97316'];
  const count = intensity === 'grand' ? 140 : 70;

  for (let i = 0; i < count; i++) {
    confettiParticles.push({
      x: canvas.width * (0.2 + Math.random() * 0.6),
      y: canvas.height * 0.35,
      vx: (Math.random() - 0.5) * 14,
      vy: -Math.random() * 11 - 4,
      size: Math.random() * 7 + 5,
      color: colors[Math.floor(Math.random() * colors.length)],
      rotation: Math.random() * 360,
      vRot: (Math.random() - 0.5) * 12,
      shape: Math.random() > 0.35 ? 'rect' : 'circle',
      alpha: 1,
    });
  }

  if (!confettiAnimId) {
    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of confettiParticles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.35;
        p.vx *= 0.99;
        p.rotation += p.vRot;
        if (p.y > canvas.height * 0.85) p.alpha -= 0.025;

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rotation * Math.PI) / 180);
        ctx.fillStyle = p.color;
        if (p.shape === 'rect') {
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      confettiParticles = confettiParticles.filter((p) => p.alpha > 0 && p.y < canvas.height + 40);
      if (confettiParticles.length > 0) {
        confettiAnimId = requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        confettiAnimId = null;
      }
    };
    confettiAnimId = requestAnimationFrame(render);
  }
}
