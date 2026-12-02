'use client';

let sharedAudioCtx: AudioContext | null = null;
let keepAliveOscillator: OscillatorNode | null = null;
let keepAliveGain: GainNode | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Unlock browser AudioContext, SpeechSynthesis, and Notification permission
 * inside a direct user click gesture ("Start Workout") so later milestone
 * voice alerts & chimes work reliably on mobile browsers.
 */
export function unlockWorkoutAlerts(): void {
  if (typeof window === 'undefined') return;

  try {
    const ctx = getAudioContext();
    if (ctx) {
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
    }
  } catch {
    // AudioContext unavailable
  }

  try {
    if ('speechSynthesis' in window) {
      // Speak an empty utterance to unlock TTS queue on iOS/Android
      const primer = new SpeechSynthesisUtterance('');
      primer.volume = 0;
      window.speechSynthesis.speak(primer);
    }
  } catch {
    // SpeechSynthesis unavailable
  }

  try {
    if ('Notification' in window && Notification.permission === 'default') {
      void Notification.requestPermission().catch(() => {});
    }
  } catch {
    // Notification API unavailable
  }
}

/**
 * Start a near-silent background audio heartbeat + Media Session metadata
 * while a workout is active so mobile browsers keep the audio pipeline alive.
 */
export function startBackgroundKeepAlive(subtitle = 'Tracking your route & footsteps'): void {
  if (typeof window === 'undefined') return;

  try {
    const ctx = getAudioContext();
    if (ctx && !keepAliveOscillator) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 1; // Inaudible sub-audible frequency
      gain.gain.value = 0.0001;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      keepAliveOscillator = osc;
      keepAliveGain = gain;
    }
  } catch {
    // Keep-alive optional
  }

  try {
    if ('mediaSession' in navigator && typeof MediaMetadata !== 'undefined') {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: 'StepClaim Workout Active',
        artist: subtitle,
        album: 'Live Territory Tracker',
      });
      navigator.mediaSession.playbackState = 'playing';
    }
  } catch {
    // MediaSession optional
  }
}

export function updateMediaSessionSummary(distanceKm: number, steps: number): void {
  if (typeof navigator === 'undefined') return;
  try {
    if ('mediaSession' in navigator && typeof MediaMetadata !== 'undefined') {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `${distanceKm.toFixed(2)} km • ${steps.toLocaleString('en-US')} steps`,
        artist: 'StepClaim Active Workout',
        album: 'Live Territory Tracker',
      });
    }
  } catch {
    // Ignore
  }
}

export function stopBackgroundKeepAlive(): void {
  try {
    if (keepAliveOscillator) {
      keepAliveOscillator.stop();
      keepAliveOscillator.disconnect();
      keepAliveOscillator = null;
    }
    if (keepAliveGain) {
      keepAliveGain.disconnect();
      keepAliveGain = null;
    }
  } catch {
    keepAliveOscillator = null;
    keepAliveGain = null;
  }

  try {
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      navigator.mediaSession.playbackState = 'none';
    }
  } catch {
    // Ignore
  }
}

export function playMilestoneChime(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [587.33, 880]; // D5 -> A5 uplifting chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);

      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.22, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.35);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.38);
    });
  } catch {
    // Ignore audio chime failure
  }
}

export function triggerMilestoneVibration(): void {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([300, 120, 300, 120, 450]);
    }
  } catch {
    // Ignore vibration unsupported
  }
}

export function speakMilestoneMessage(message: string): void {
  if (typeof window === 'undefined') return;
  try {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(message);
      utterance.lang = 'en-US';
      utterance.rate = 1.0;
      utterance.pitch = 1.0;
      utterance.volume = 1.0;
      window.speechSynthesis.speak(utterance);
    }
  } catch {
    // Ignore TTS failure
  }
}

export async function showMilestoneNotification(title: string, body: string): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, {
          body,
          icon: '/icon-192x192.png',
          tag: 'stepclaim-milestone',
        });
        return;
      }
    }
    new Notification(title, { body });
  } catch {
    // Ignore notification fallback failure
  }
}

export function announceWorkoutMilestone({
  title,
  spokenText,
  voiceEnabled,
}: {
  title: string;
  spokenText: string;
  voiceEnabled: boolean;
}): void {
  triggerMilestoneVibration();
  if (voiceEnabled) {
    playMilestoneChime();
    // Slight delay so the chime finishes before the spoken voice begins
    setTimeout(() => {
      speakMilestoneMessage(spokenText);
    }, 420);
  }
  void showMilestoneNotification(title, spokenText);
}
