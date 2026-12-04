import type { LanguageCode } from '../types/rpg';

const ttsCache = new Map<string, string>();
let currentAudio: HTMLAudioElement | null = null;
let audioCtx: AudioContext | null = null;
let musicMasterGain: GainNode | null = null;
let sfxMasterGain: GainNode | null = null;

export interface AudioPrefsState {
  musicEnabled: boolean;
  sfxEnabled: boolean;
  musicVolume: number;
  sfxVolume: number;
}

const audioPrefs: AudioPrefsState = {
  musicEnabled: true,
  sfxEnabled: true,
  musicVolume: 0.45,
  sfxVolume: 0.75,
};

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) {
      audioCtx = new Ctx();
      musicMasterGain = audioCtx.createGain();
      musicMasterGain.gain.value = audioPrefs.musicEnabled ? audioPrefs.musicVolume * 0.28 : 0;
      musicMasterGain.connect(audioCtx.destination);

      sfxMasterGain = audioCtx.createGain();
      sfxMasterGain.gain.value = audioPrefs.sfxEnabled ? audioPrefs.sfxVolume : 0;
      sfxMasterGain.connect(audioCtx.destination);
    }
  }
  return audioCtx;
}

export function unlockAudioContext(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

export function setAudioSettings(next: Partial<AudioPrefsState>): void {
  Object.assign(audioPrefs, next);
  const ctx = audioCtx;
  if (!ctx) return;
  const now = ctx.currentTime;
  if (musicMasterGain) {
    const target = audioPrefs.musicEnabled ? audioPrefs.musicVolume * 0.28 : 0;
    musicMasterGain.gain.setTargetAtTime(target, now, 0.08);
  }
  if (sfxMasterGain) {
    const target = audioPrefs.sfxEnabled ? audioPrefs.sfxVolume : 0;
    sfxMasterGain.gain.setTargetAtTime(target, now, 0.04);
  }
}

export type BgmTrack =
  | 'none'
  | 'town'
  | 'wild'
  | 'mysterious'
  | 'interior'
  | 'battle_wild'
  | 'battle_boss'
  | 'battle_legendary';

interface TrackSpec {
  tempoMs: number;
  leadWave: OscillatorType;
  bassWave: OscillatorType;
  leadNotes: number[];
  bassNotes: number[];
  padNotes: number[];
}

const BGM_TRACKS: Record<Exclude<BgmTrack, 'none'>, TrackSpec> = {
  town: {
    tempoMs: 420,
    leadWave: 'sine',
    bassWave: 'triangle',
    leadNotes: [523.25, 659.25, 783.99, 659.25, 587.33, 659.25, 523.25, 0, 587.33, 659.25, 783.99, 880, 783.99, 659.25, 587.33, 0],
    bassNotes: [261.63, 0, 196.0, 0, 220.0, 0, 196.0, 0, 174.61, 0, 196.0, 0, 261.63, 0, 196.0, 0],
    padNotes: [261.63, 329.63, 392.0],
  },
  interior: {
    tempoMs: 520,
    leadWave: 'sine',
    bassWave: 'sine',
    leadNotes: [440, 523.25, 659.25, 523.25, 392, 493.88, 587.33, 0],
    bassNotes: [174.61, 0, 220, 0, 196, 0, 146.83, 0],
    padNotes: [220, 261.63, 329.63],
  },
  wild: {
    tempoMs: 310,
    leadWave: 'triangle',
    bassWave: 'triangle',
    leadNotes: [440, 523.25, 587.33, 659.25, 587.33, 523.25, 440, 392, 440, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 0],
    bassNotes: [146.83, 146.83, 220, 146.83, 174.61, 174.61, 220, 174.61, 196, 196, 293.66, 196, 164.81, 164.81, 220, 0],
    padNotes: [220, 293.66, 349.23],
  },
  mysterious: {
    tempoMs: 490,
    leadWave: 'sine',
    bassWave: 'sine',
    leadNotes: [659.25, 0, 783.99, 987.77, 880, 0, 739.99, 659.25, 587.33, 0, 659.25, 783.99, 659.25, 0, 493.88, 0],
    bassNotes: [164.81, 0, 0, 196, 146.83, 0, 0, 164.81, 130.81, 0, 0, 146.83, 123.47, 0, 0, 0],
    padNotes: [164.81, 246.94, 329.63],
  },
  battle_wild: {
    tempoMs: 185,
    leadWave: 'square',
    bassWave: 'sawtooth',
    leadNotes: [523.25, 587.33, 659.25, 523.25, 783.99, 659.25, 587.33, 523.25, 659.25, 783.99, 880, 783.99, 659.25, 587.33, 523.25, 440],
    bassNotes: [130.81, 196, 130.81, 196, 146.83, 220, 146.83, 220, 164.81, 246.94, 164.81, 246.94, 146.83, 220, 130.81, 196],
    padNotes: [261.63, 329.63, 392],
  },
  battle_boss: {
    tempoMs: 165,
    leadWave: 'sawtooth',
    bassWave: 'sawtooth',
    leadNotes: [587.33, 659.25, 783.99, 880, 783.99, 698.46, 659.25, 587.33, 783.99, 880, 1046.5, 987.77, 880, 783.99, 698.46, 659.25],
    bassNotes: [146.83, 146.83, 220, 146.83, 174.61, 174.61, 261.63, 174.61, 196, 196, 293.66, 196, 164.81, 164.81, 246.94, 164.81],
    padNotes: [293.66, 349.23, 440],
  },
  battle_legendary: {
    tempoMs: 155,
    leadWave: 'sawtooth',
    bassWave: 'triangle',
    leadNotes: [659.25, 783.99, 987.77, 1174.66, 987.77, 880, 783.99, 987.77, 880, 1046.5, 1318.51, 1174.66, 1046.5, 987.77, 880, 783.99],
    bassNotes: [164.81, 164.81, 246.94, 164.81, 130.81, 130.81, 196, 130.81, 146.83, 146.83, 220, 146.83, 196, 196, 246.94, 164.81],
    padNotes: [164.81, 246.94, 329.63, 493.88],
  },
};

let activeTrack: BgmTrack = 'none';
let bgmInterval: number | null = null;
let bgmStep = 0;

function playBgmStep(): void {
  if (!audioPrefs.musicEnabled || activeTrack === 'none') return;
  const ctx = getAudioContext();
  if (!ctx || !musicMasterGain || ctx.state !== 'running') return;

  const spec = BGM_TRACKS[activeTrack];
  if (!spec) return;
  const now = ctx.currentTime;
  const idx = bgmStep % spec.leadNotes.length;
  const durSec = (spec.tempoMs / 1000) * 0.86;

  const leadFreq = spec.leadNotes[idx];
  if (leadFreq > 0) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = activeTrack.startsWith('battle') ? 1900 : 1250;
    osc.type = spec.leadWave;
    osc.frequency.setValueAtTime(leadFreq, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(activeTrack.startsWith('battle') ? 0.16 : 0.12, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.001, now + durSec);
    osc.connect(filter);
    filter.connect(g);
    g.connect(musicMasterGain);
    osc.start(now);
    osc.stop(now + durSec + 0.02);
  }

  const bassFreq = spec.bassNotes[idx % spec.bassNotes.length];
  if (bassFreq > 0) {
    const bOsc = ctx.createOscillator();
    const bGain = ctx.createGain();
    bOsc.type = spec.bassWave;
    bOsc.frequency.setValueAtTime(bassFreq, now);
    bGain.gain.setValueAtTime(0.001, now);
    bGain.gain.linearRampToValueAtTime(0.18, now + 0.02);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + durSec * 0.95);
    bOsc.connect(bGain);
    bGain.connect(musicMasterGain);
    bOsc.start(now);
    bOsc.stop(now + durSec + 0.02);
  }

  if (idx % 4 === 0) {
    spec.padNotes.forEach((pFreq) => {
      const pOsc = ctx.createOscillator();
      const pGain = ctx.createGain();
      pOsc.type = 'sine';
      pOsc.frequency.setValueAtTime(pFreq, now);
      pGain.gain.setValueAtTime(0.001, now);
      pGain.gain.linearRampToValueAtTime(0.045, now + 0.12);
      pGain.gain.exponentialRampToValueAtTime(0.001, now + durSec * 3.6);
      pOsc.connect(pGain);
      pGain.connect(musicMasterGain!);
      pOsc.start(now);
      pOsc.stop(now + durSec * 3.7);
    });
  }

  bgmStep += 1;
}

export function startBgm(track: BgmTrack): void {
  if (track === activeTrack && bgmInterval !== null) return;
  if (bgmInterval !== null) {
    window.clearInterval(bgmInterval);
    bgmInterval = null;
  }
  activeTrack = track;
  bgmStep = 0;
  if (track === 'none') return;
  const spec = BGM_TRACKS[track];
  bgmInterval = window.setInterval(playBgmStep, spec.tempoMs);
}

export function stopBgm(): void {
  if (bgmInterval !== null) {
    window.clearInterval(bgmInterval);
    bgmInterval = null;
  }
  activeTrack = 'none';
}

export type SfxType =
  | 'click'
  | 'attack'
  | 'super_hit'
  | 'crit'
  | 'status'
  | 'switch'
  | 'faint'
  | 'door'
  | 'catch'
  | 'heal'
  | 'badge'
  | 'encounter'
  | 'evolve'
  | 'quest'
  | 'achievement';

export function playSfx(type: SfxType, enabledOverride?: boolean): void {
  const sfxActive = enabledOverride !== undefined ? enabledOverride && audioPrefs.sfxEnabled : audioPrefs.sfxEnabled;
  if (!sfxActive) return;
  const ctx = getAudioContext();
  if (!ctx || !sfxMasterGain) return;

  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(sfxMasterGain);

  if (type === 'click') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.05);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.start(now);
    osc.stop(now + 0.06);
  } else if (type === 'door') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.12);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.start(now);
    osc.stop(now + 0.14);
  } else if (type === 'switch') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.13);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.start(now);
    osc.stop(now + 0.15);
  } else if (type === 'status') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.22);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.start(now);
    osc.stop(now + 0.24);
  } else if (type === 'faint') {
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(310, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.35);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.start(now);
    osc.stop(now + 0.36);
  } else if (type === 'attack') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.16);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.start(now);
    osc.stop(now + 0.18);
  } else if (type === 'super_hit' || type === 'crit') {
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(type === 'crit' ? 540 : 420, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.25);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
    osc.start(now);
    osc.stop(now + 0.27);
  } else if (type === 'catch') {
    osc.type = 'sine';
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      osc.frequency.setValueAtTime(freq, now + idx * 0.085);
    });
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc.start(now);
    osc.stop(now + 0.4);
  } else if (type === 'heal') {
    osc.type = 'sine';
    [440, 554.37, 659.25, 880].forEach((freq, idx) => {
      osc.frequency.setValueAtTime(freq, now + idx * 0.075);
    });
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.start(now);
    osc.stop(now + 0.35);
  } else if (type === 'badge' || type === 'evolve' || type === 'achievement' || type === 'quest') {
    osc.type = 'triangle';
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, idx) => {
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
    });
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    osc.start(now);
    osc.stop(now + 0.58);
  } else if (type === 'encounter') {
    osc.type = 'square';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.setValueAtTime(480, now + 0.07);
    osc.frequency.setValueAtTime(640, now + 0.14);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.start(now);
    osc.stop(now + 0.24);
  }
}

export function stopVoicePlayback(): void {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

const LANG_LOCALE: Record<LanguageCode, string> = {
  en: 'en-US',
  ja: 'ja-JP',
  es: 'es-ES',
  fr: 'fr-FR',
};

function speakWebFallback(text: string, speakerRole: string, lang: LanguageCode, onDone?: () => void): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onDone?.();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = LANG_LOCALE[lang] || 'en-US';
    utter.pitch = speakerRole === 'kael' ? 1.06 : speakerRole === 'marina' ? 1.18 : 0.96;
    utter.rate = 1.02;
    utter.onend = () => onDone?.();
    utter.onerror = () => onDone?.();
    window.speechSynthesis.speak(utter);
  } catch {
    onDone?.();
  }
}

export type SpeakerRole = 'kael' | 'alder' | 'tarrin' | 'marina' | 'zephyr' | 'narrator';

export async function speakCharacterLine(params: {
  text: string;
  speakerRole: SpeakerRole;
  language: LanguageCode;
  voiceEnabled: boolean;
  isOnline: boolean;
  onStart?: () => void;
  onEnd?: () => void;
}): Promise<'gemini' | 'webspeech' | 'muted'> {
  const { text, speakerRole, language, voiceEnabled, isOnline, onStart, onEnd } = params;
  if (!voiceEnabled || !text.trim()) return 'muted';

  stopVoicePlayback();
  onStart?.();

  const cacheKey = `${language}:${speakerRole}:${text}`;
  const cachedDataUrl = ttsCache.get(cacheKey);
  if (cachedDataUrl) {
    try {
      const audio = new Audio(cachedDataUrl);
      currentAudio = audio;
      audio.onended = () => onEnd?.();
      audio.onerror = () => onEnd?.();
      await audio.play();
      return 'gemini';
    } catch {
      // fallback
    }
  }

  if (isOnline) {
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, speakerRole, language }),
      });
      if (res.ok) {
        const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
        if (data.audioBase64) {
          const dataUrl = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
          ttsCache.set(cacheKey, dataUrl);
          const audio = new Audio(dataUrl);
          currentAudio = audio;
          audio.onended = () => onEnd?.();
          audio.onerror = () => onEnd?.();
          await audio.play();
          return 'gemini';
        }
      }
    } catch {
      // fall back to Web Speech API gracefully
    }
  }

  speakWebFallback(text, speakerRole, language, onEnd);
  return 'webspeech';
}
