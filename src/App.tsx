import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Cloud,
  Globe,
  LogIn,
  LogOut,
  Moon,
  Music,
  Settings,
  Sparkles,
  Sun,
  Trophy,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { BADGE_DETAILS, GYM_BADGE_IDS, REGION_ZONES, WEATHER_CYCLE } from './data/aureliaWorld';
import { CREATURE_SPECIES, createCreatureInstance } from './data/creatures';
import {
  ACHIEVEMENTS_CATALOG,
  DIFFICULTY_CONFIGS,
  getAchievementProgress,
} from './data/progression';
import { TRANSLATIONS } from './i18n/translations';
import type {
  CloudSaveRecord,
  DifficultyLevel,
  GameSaveState,
  LanguageCode,
  LocalSaveSlotMeta,
  MentorPhilosophy,
  MentorStyle,
  RegionZoneDef,
  RegionZoneId,
  StaticEncounterDef,
  TelemetryEventRecord,
  TrainerNotificationRecord,
  VaultAssetRecord,
  ZoneItemPodDef,
  ZoneNpcDef,
  ZonePortalDef,
} from './types/rpg';
import {
  deleteCloudSlot,
  deleteVaultAsset,
  logTelemetryEvent,
  markCloudNotificationRead,
  pushCloudNotification,
  saveEncryptedCloudSlot,
  signInWithGoogle,
  signOutUser,
  subscribeAuth,
  subscribeCloudSaves,
  subscribeNotifications,
  subscribeTelemetryEvents,
  subscribeVaultAssets,
  testConnection,
  upsertUserProfile,
  createVaultAsset,
} from './services/firebase';
import { decryptPayload, encryptPayload, getOrCreateDevicePassphrase } from './services/crypto';
import {
  playSfx,
  setAudioSettings,
  speakCharacterLine,
  stopBgm,
  unlockAudioContext,
  type SpeakerRole,
} from './services/voiceEngine';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PWAInstallButton } from './components/PWAInstallButton';
import { StarterOnboarding } from './components/StarterOnboarding';
import { Overworld3DViewport } from './three/Overworld3DViewport';
import { Battle3DViewport, type ActiveBattleRequest } from './three/Battle3DViewport';
import { PauseMenuModal, type AppPreferences, type PauseTab } from './components/PauseMenuModal';

const LOCAL_SAVE_KEY = 'pgmj_aurelia_save_v2';
const LOCAL_SLOTS_KEY = 'pgmj_aurelia_slots_v2';
const PREFS_KEY = 'pgmj_aurelia_prefs_v2';

const DEFAULT_PREFS: AppPreferences = {
  darkMode: true,
  language: 'en',
  voiceEnabled: true,
  musicEnabled: true,
  sfxEnabled: true,
  musicVolume: 0.45,
  sfxVolume: 0.75,
};

function mapPhilosophyToFirestore(p: MentorPhilosophy): MentorStyle {
  if (p === 'tactics') return 'tactical';
  if (p === 'harmony') return 'bond';
  return 'instinct';
}

function computeMaxCaptureLevel(badges: string[]): number {
  if (badges.includes('grand_master_crown') || badges.includes('skycrown_badge')) return 100;
  if (badges.includes('eclipse_badge')) return 62;
  if (badges.includes('glacier_badge')) return 52;
  if (badges.includes('embercrest_badge')) return 45;
  if (badges.includes('tidecrest_badge')) return 38;
  if (badges.includes('dynamo_badge')) return 32;
  if (badges.includes('monolith_badge')) return 26;
  if (badges.includes('verdant_badge')) return 20;
  return 14;
}

function normalizeSaveState(raw: GameSaveState): GameSaveState {
  const badges = Array.isArray(raw.badges) ? raw.badges : [];
  const validZone = raw.currentZone && REGION_ZONES[raw.currentZone] ? raw.currentZone : 'dawnleaf_village';
  return {
    ...raw,
    currentZone: validZone,
    badges,
    difficulty: raw.difficulty ?? 'standard',
    storyFlags: Array.isArray(raw.storyFlags) ? raw.storyFlags : [],
    collectedPods: Array.isArray(raw.collectedPods) ? raw.collectedPods : [],
    defeatedTrainers: Array.isArray(raw.defeatedTrainers) ? raw.defeatedTrainers : [],
    visitedZones:
      Array.isArray(raw.visitedZones) && raw.visitedZones.length > 0 ? raw.visitedZones : [validZone],
    unlockedAchievements: Array.isArray(raw.unlockedAchievements) ? raw.unlockedAchievements : [],
    claimedAchievements: Array.isArray(raw.claimedAchievements) ? raw.claimedAchievements : [],
    claimedQuests: Array.isArray(raw.claimedQuests) ? raw.claimedQuests : [],
    claimedChallenges: Array.isArray(raw.claimedChallenges) ? raw.claimedChallenges : [],
    noItemWins: raw.noItemWins ?? 0,
    superEffectiveHits: raw.superEffectiveHits ?? 0,
    catchStreak: raw.catchStreak ?? 0,
    bestCatchStreak: raw.bestCatchStreak ?? 0,
    masterWins: raw.masterWins ?? 0,
    partnerMilestones: Array.isArray(raw.partnerMilestones) ? raw.partnerMilestones : [],
    maxCaptureLevel: computeMaxCaptureLevel(badges),
  };
}

export default function App() {
  const [prefs, setPrefs] = useState<AppPreferences>(() => {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (raw) return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
    } catch {
      // default
    }
    return DEFAULT_PREFS;
  });

  const [saveState, setSaveState] = useState<GameSaveState | null>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_SAVE_KEY);
      if (raw) return normalizeSaveState(JSON.parse(raw) as GameSaveState);
    } catch {
      // none
    }
    return null;
  });

  const [localSlots, setLocalSlots] = useState<LocalSaveSlotMeta[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_SLOTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [started, setStarted] = useState<boolean>(false);
  const [activeBattle, setActiveBattle] = useState<ActiveBattleRequest | null>(null);
  const [pauseTab, setPauseTab] = useState<PauseTab | null>(null);
  const [interiorReturn, setInteriorReturn] = useState<{ zone: RegionZoneId; x: number; z: number } | null>(null);
  const [npcDialogue, setNpcDialogue] = useState<{
    npc?: ZoneNpcDef;
    title: string;
    line: string;
    choices?: { label: string; style: MentorPhilosophy }[];
    pendingBattleNpc?: ZoneNpcDef;
    pendingStaticEncounter?: StaticEncounterDef;
  } | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [user, setUser] = useState<User | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [cloudSaves, setCloudSaves] = useState<CloudSaveRecord[]>([]);
  const [vaultAssets, setVaultAssets] = useState<VaultAssetRecord[]>([]);
  const [telemetryEvents, setTelemetryEvents] = useState<TelemetryEventRecord[]>([]);
  const [notifications, setNotifications] = useState<TrainerNotificationRecord[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);

  const t = TRANSLATIONS[prefs.language] ?? TRANSLATIONS.en;

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? null : cur));
    }, 3400);
  }, []);

  // Dark Mode & Web Audio Settings Sync
  useEffect(() => {
    document.documentElement.classList.toggle('dark', prefs.darkMode);
    setAudioSettings({
      musicEnabled: prefs.musicEnabled,
      sfxEnabled: prefs.sfxEnabled,
      musicVolume: prefs.musicVolume,
      sfxVolume: prefs.sfxVolume,
    });
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }, [prefs]);

  // Global first-gesture audio unlock
  useEffect(() => {
    const unlock = () => {
      unlockAudioContext();
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Stop BGM cleanly when returning to Title Screen
  useEffect(() => {
    if (!started) stopBgm();
  }, [started]);

  // Network listeners
  useEffect(() => {
    const onUp = () => setIsOnline(true);
    const onDown = () => setIsOnline(false);
    window.addEventListener('online', onUp);
    window.addEventListener('offline', onDown);
    return () => {
      window.removeEventListener('online', onUp);
      window.removeEventListener('offline', onDown);
    };
  }, []);

  // Firebase Auth & Subscriptions
  useEffect(() => {
    testConnection().catch(() => {});
    const unsub = subscribeAuth((u) => {
      setUser(u);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) {
      setCloudSaves([]);
      setVaultAssets([]);
      setTelemetryEvents([]);
      setNotifications([]);
      return;
    }
    const u1 = subscribeCloudSaves(user.uid, setCloudSaves);
    const u2 = subscribeVaultAssets(user.uid, setVaultAssets);
    const u3 = subscribeTelemetryEvents(user.uid, setTelemetryEvents);
    const u4 = subscribeNotifications(user.uid, setNotifications);
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, [user]);

  // Persist local auto-save & named local slots
  useEffect(() => {
    if (!saveState) return;
    try {
      localStorage.setItem(LOCAL_SAVE_KEY, JSON.stringify(saveState));
    } catch {
      // ignore quota
    }
  }, [saveState]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_SLOTS_KEY, JSON.stringify(localSlots));
    } catch {
      // ignore quota
    }
  }, [localSlots]);

  // Playtime ticker
  useEffect(() => {
    if (!started || !saveState) return;
    const timer = window.setInterval(() => {
      setSaveState((prev) => (prev ? { ...prev, playTimeSec: prev.playTimeSec + 5 } : prev));
    }, 5000);
    return () => clearInterval(timer);
  }, [started, Boolean(saveState)]);

  const emitTelemetry = useCallback(
    async (
      eventType: TelemetryEventRecord['eventType'],
      zoneId: string,
      elementType: string,
      xpGained: number
    ) => {
      if (!user || !isOnline || !saveState) return;
      try {
        await logTelemetryEvent(user.uid, {
          eventId: `ev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          eventType,
          zoneId,
          pokemonType: elementType,
          mentorStyle: mapPhilosophyToFirestore(saveState.philosophy),
          xpGained,
          durationSec: 30,
        });
      } catch {
        // offline safe
      }
    },
    [user, isOnline, saveState]
  );

  const handleSaveLocalSlot = (slotIndex: number) => {
    if (!saveState) return;
    const stamped = { ...saveState, lastSavedAt: new Date().toISOString() };
    const slotId = `local_slot_${slotIndex}`;
    const nextMeta: LocalSaveSlotMeta = {
      slotId,
      slotName: `Slot ${slotIndex}`,
      zoneName: REGION_ZONES[stamped.currentZone]?.name ?? 'Aurelia',
      badgesCount: GYM_BADGE_IDS.filter((id) => stamped.badges.includes(id)).length,
      playTimeSec: stamped.playTimeSec,
      difficulty: stamped.difficulty,
      updatedAt: stamped.lastSavedAt,
      state: stamped,
    };
    setSaveState(stamped);
    setLocalSlots((prev) => {
      const filtered = prev.filter((s) => s.slotId !== slotId);
      return [...filtered, nextMeta].sort((a, b) => a.slotId.localeCompare(b.slotId));
    });
    playSfx('quest');
    showToast(`Saved progress to Local Slot ${slotIndex}!`);
  };

  const handleLoadLocalSlot = (slot: LocalSaveSlotMeta) => {
    setSaveState(normalizeSaveState(slot.state));
    setInteriorReturn(null);
    setPauseTab(null);
    setStarted(true);
    playSfx('heal');
    showToast(`Loaded ${slot.slotName} (${slot.zoneName})!`);
  };

  const handleDeleteLocalSlot = (slotId: string) => {
    setLocalSlots((prev) => prev.filter((s) => s.slotId !== slotId));
    playSfx('click');
    showToast('Cleared local save slot.');
  };

  const handleStartNewGame = (cfg: {
    trainerName: string;
    jacketColor: string;
    hairColor: string;
    starterKey: string;
    philosophy: MentorPhilosophy;
    difficulty: DifficultyLevel;
  }) => {
    unlockAudioContext();
    const starter = createCreatureInstance(cfg.starterKey, 5, 'dawnleaf_village');
    const fresh: GameSaveState = {
      version: 2,
      trainerName: cfg.trainerName,
      jacketColor: cfg.jacketColor,
      hairColor: cfg.hairColor,
      starterKey: cfg.starterKey,
      philosophy: cfg.philosophy,
      difficulty: cfg.difficulty,
      philosophyScores: {
        instinct: cfg.philosophy === 'instinct' ? 10 : 4,
        tactics: cfg.philosophy === 'tactics' ? 10 : 4,
        harmony: cfg.philosophy === 'harmony' ? 10 : 4,
      },
      currentZone: 'dawnleaf_village',
      playerX: 0,
      playerZ: 4,
      weather: 'clear',
      badges: [],
      maxCaptureLevel: 14,
      roadCycleUnlocked: false,
      aquaCycleUnlocked: false,
      defeatedTrainers: [],
      collectedPods: [],
      storyFlags: [],
      visitedZones: ['dawnleaf_village'],
      unlockedAchievements: [],
      claimedAchievements: [],
      claimedQuests: [],
      claimedChallenges: [],
      noItemWins: 0,
      superEffectiveHits: 0,
      catchStreak: 0,
      bestCatchStreak: 0,
      masterWins: 0,
      partnerMilestones: [],
      seenSpecies: [cfg.starterKey],
      caughtSpecies: [cfg.starterKey],
      party: [starter],
      storageBox: [],
      bag: {
        captureOrb: 10,
        greatOrb: 2,
        ultraOrb: 0,
        wildOrb: 2,
        vitaPotion: 5,
        superVita: 1,
        hyperVita: 0,
        cureAll: 2,
        emberStone: 0,
        tideStone: 0,
        voltStone: 0,
        terraStone: 0,
      },
      credits: 1200,
      battlesWon: 0,
      battlesLost: 0,
      playTimeSec: 0,
      lastSavedAt: new Date().toISOString(),
    };
    setInteriorReturn(null);
    setSaveState(fresh);
    setStarted(true);
    playSfx('heal', prefs.voiceEnabled);
    speakCharacterLine({
      text: `Welcome to Aurelia, ${cfg.trainerName}! I'm Grand Master Kael. Let's forge an unstoppable bond with ${CREATURE_SPECIES[cfg.starterKey].name}!`,
      speakerRole: 'kael',
      language: prefs.language,
      voiceEnabled: prefs.voiceEnabled,
      isOnline,
    });
  };

  const handleSaveToCloud = async (slotName: string) => {
    if (!saveState) return;
    if (!user) {
      showToast('Sign in with Google first to sync encrypted cloud saves.');
      return;
    }
    const stamped = { ...saveState, lastSavedAt: new Date().toISOString() };
    setSaveState(stamped);

    const pass = getOrCreateDevicePassphrase(user.uid);
    const enc = await encryptPayload(JSON.stringify(stamped), pass);
    const saveId = `slot_${slotName.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 32) || 'main'}`;
    const existing = cloudSaves.some((s) => s.saveId === saveId);

    await upsertUserProfile(
      user.uid,
      {
        trainerName: stamped.trainerName,
        archetype: stamped.philosophy === 'tactics' ? 'aura_scholar' : 'ace_striker',
        mentorStyle: mapPhilosophyToFirestore(stamped.philosophy),
        language: prefs.language,
        darkMode: prefs.darkMode,
        badgesCount: stamped.badges.length,
        pokedexCaught: stamped.caughtSpecies.length,
      },
      false
    );

    await saveEncryptedCloudSlot(
      user.uid,
      {
        saveId,
        slotName,
        zoneName: REGION_ZONES[stamped.currentZone].name,
        badgesCount: stamped.badges.length,
        playTimeSec: stamped.playTimeSec,
        isEncrypted: true,
        encryptedPayload: enc.ciphertext,
        iv: enc.iv,
        salt: enc.salt,
        checksum: enc.checksum,
      },
      existing
    );

    await pushCloudNotification(user.uid, {
      notifId: `notif_${Date.now()}`,
      title: 'Encrypted Cloud Sync Complete',
      message: `Saved "${slotName}" at ${REGION_ZONES[stamped.currentZone].name} with AES-GCM-256.`,
      severity: 'info',
      read: false,
    });
    showToast(`Encrypted save "${slotName}" synced to Cloud!`);
  };

  const handleLoadCloudSave = async (slot: CloudSaveRecord) => {
    try {
      const pass = getOrCreateDevicePassphrase(user?.uid);
      const plain = await decryptPayload(slot.encryptedPayload, slot.iv, slot.salt, pass);
      const parsed = JSON.parse(plain) as GameSaveState;
      if (parsed.version === 2) {
        setSaveState(normalizeSaveState(parsed));
        setInteriorReturn(null);
        setStarted(true);
        setPauseTab(null);
        showToast(`Loaded "${slot.slotName}"!`);
      } else {
        showToast('Cloud slot belongs to an older format.');
      }
    } catch {
      showToast('Decryption failed—verify your E2E passphrase in Vault.');
    }
  };

  const launchNpcBattle = (npc: ZoneNpcDef) => {
    if (!saveState || !npc.team || npc.team.length === 0) return;
    const z = REGION_ZONES[saveState.currentZone];
    const diffMult = DIFFICULTY_CONFIGS[saveState.difficulty]?.enemyLevelMult ?? 1.0;
    playSfx('encounter', prefs.voiceEnabled);
    setActiveBattle({
      kind: 'trainer',
      zoneId: z.id,
      zoneName: z.name,
      isWildArea: z.isWildArea,
      isMysterious: z.isMysterious,
      weather: saveState.weather,
      isStadium: npc.role === 'gym_leader',
      npc,
      enemies: npc.team.map((tm) =>
        createCreatureInstance(tm.speciesKey, Math.max(2, Math.round(tm.level * diffMult)), z.id)
      ),
    });
  };

  const launchStaticBattle = (enc: StaticEncounterDef) => {
    if (!saveState) return;
    const z = REGION_ZONES[saveState.currentZone];
    const diffMult = DIFFICULTY_CONFIGS[saveState.difficulty]?.enemyLevelMult ?? 1.0;
    const scaledLv = Math.max(5, Math.round(enc.level * diffMult));
    const enemy = createCreatureInstance(enc.speciesKey, scaledLv, z.id);
    setSaveState((prev) =>
      prev && !prev.seenSpecies.includes(enc.speciesKey)
        ? { ...prev, seenSpecies: [...prev.seenSpecies, enc.speciesKey] }
        : prev
    );
    playSfx('encounter', prefs.voiceEnabled);
    setActiveBattle({
      kind: 'wild',
      zoneId: z.id,
      zoneName: z.name,
      isWildArea: z.isWildArea,
      isMysterious: z.isMysterious ?? true,
      weather: saveState.weather,
      isStadium: false,
      staticEncounterId: enc.id,
      enemies: [enemy],
    });
  };

  const handleInteractNpc = async (npc: ZoneNpcDef) => {
    if (!saveState) return;
    const speakerRole: SpeakerRole =
      npc.role === 'mentor'
        ? 'kael'
        : npc.id.includes('tarrin')
          ? 'tarrin'
          : npc.id.includes('marina')
            ? 'marina'
            : npc.id.includes('zephyr')
              ? 'zephyr'
              : 'alder';

    // One-time NPC gift handling (Mom, Prof. Alder, Residents)
    let giftSuffix = '';
    const giftFlag = `npc_gift_${npc.id}`;
    if ((npc.giftItem || npc.giftCredits) && !saveState.storyFlags.includes(giftFlag)) {
      setSaveState((prev) => {
        if (!prev || prev.storyFlags.includes(giftFlag)) return prev;
        const nextBag = { ...prev.bag };
        if (npc.giftItem) {
          (Object.entries(npc.giftItem) as [keyof typeof nextBag, number][]).forEach(([k, val]) => {
            if (val) nextBag[k] += val;
          });
        }
        return {
          ...prev,
          bag: nextBag,
          credits: prev.credits + (npc.giftCredits ?? 0),
          storyFlags: [...prev.storyFlags, giftFlag],
        };
      });
      giftSuffix = ' (Received Gift Supplies!)';
    }

    if (npc.role === 'healer') {
      playSfx('heal', prefs.voiceEnabled);
      setSaveState((prev) =>
        prev
          ? {
              ...prev,
              party: prev.party.map((m) => ({
                ...m,
                currentHp: m.maxHp,
                status: 'none',
                moves: m.moves.map((mv) => ({ ...mv, pp: mv.maxPp })),
              })),
            }
          : prev
      );
      showToast(`${npc.name}: ${npc.dialogue}${giftSuffix}`);
      speakCharacterLine({
        text: npc.dialogue,
        speakerRole: 'alder',
        language: prefs.language,
        voiceEnabled: prefs.voiceEnabled,
        isOnline,
      });
      return;
    }

    if (npc.role === 'shopkeeper') {
      setPauseTab('shop');
      speakCharacterLine({
        text: npc.dialogue,
        speakerRole: 'alder',
        language: prefs.language,
        voiceEnabled: prefs.voiceEnabled,
        isOnline,
      });
      return;
    }

    if (npc.team && npc.team.length > 0 && !saveState.defeatedTrainers.includes(npc.id)) {
      if (npc.requiresBadge && !saveState.badges.includes(npc.requiresBadge)) {
        const reqName = BADGE_DETAILS[npc.requiresBadge]?.name ?? npc.requiresBadge;
        showToast(`${npc.name}: Earn the ${reqName} first before challenging me!`);
        return;
      }
      if (npc.requiresBadgesCount) {
        const earnedGyms = GYM_BADGE_IDS.filter((id) => saveState.badges.includes(id)).length;
        if (earnedGyms < npc.requiresBadgesCount) {
          showToast(`${npc.name}: Collect ${npc.requiresBadgesCount} Gym Badges first (${earnedGyms}/${npc.requiresBadgesCount})!`);
          return;
        }
      }
      speakCharacterLine({
        text: npc.dialogue,
        speakerRole,
        language: prefs.language,
        voiceEnabled: prefs.voiceEnabled,
        isOnline,
      });
      setNpcDialogue({
        npc,
        title: npc.name,
        line: npc.dialogue,
        pendingBattleNpc: npc,
      });
      return;
    }

    // Mentor or Villager or Post-Victory Gym Leader dialogue
    let line = `${npc.dialogue}${giftSuffix}`;
    let choices: { label: string; style: MentorPhilosophy }[] | undefined;
    if (npc.role === 'mentor') {
      choices = [
        { label: 'Focus on bold Instinct tempo', style: 'instinct' },
        { label: 'Refine elemental Tactics', style: 'tactics' },
        { label: 'Deepen partner Harmony & Bond', style: 'harmony' },
      ];
      if (isOnline) {
        try {
          const lead = saveState.party[0];
          const res = await fetch('/api/mentor-dialogue', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              trainerName: saveState.trainerName,
              zoneName: REGION_ZONES[saveState.currentZone].name,
              mentorStyle: saveState.philosophy,
              badgesCount: saveState.badges.length,
              activeCreature: lead ? CREATURE_SPECIES[lead.speciesKey]?.name : 'Sparkit',
              language: prefs.language,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as {
              kaelLine?: string;
              choices?: { label: string; style: string }[];
            };
            if (data.kaelLine) line = data.kaelLine;
            if (Array.isArray(data.choices) && data.choices.length > 0) {
              choices = data.choices.slice(0, 3).map((c) => ({
                label: c.label,
                style:
                  c.style === 'instinct' || c.style === 'tactics' || c.style === 'harmony'
                    ? c.style
                    : 'harmony',
              }));
            }
          }
        } catch {
          // fallback static dialogue
        }
      }
    }

    setNpcDialogue({ npc, title: npc.name, line, choices });
    speakCharacterLine({
      text: line,
      speakerRole,
      language: prefs.language,
      voiceEnabled: prefs.voiceEnabled,
      isOnline,
    });
  };

  const handleCollectPod = (pod: ZoneItemPodDef) => {
    setSaveState((prev) => {
      if (!prev || prev.collectedPods.includes(pod.id)) return prev;
      const nextBag = { ...prev.bag };
      (Object.entries(pod.reward) as [keyof typeof nextBag, number][]).forEach(([k, val]) => {
        if (val) nextBag[k] += val;
      });
      return {
        ...prev,
        collectedPods: [...prev.collectedPods, pod.id],
        bag: nextBag,
        credits: prev.credits + (pod.credits ?? 0),
      };
    });
    playSfx('catch', prefs.voiceEnabled);
    showToast(`Found ${pod.label}!`);
  };

  const handleTriggerWildBattle = (speciesKey: string, level: number, fromRoaming: boolean) => {
    if (!saveState) return;
    const z = REGION_ZONES[saveState.currentZone];
    const diffMult = DIFFICULTY_CONFIGS[saveState.difficulty]?.enemyLevelMult ?? 1.0;
    const scaledLv = Math.max(2, Math.round(level * diffMult));
    const enemy = createCreatureInstance(speciesKey, scaledLv, z.id);
    setSaveState((prev) =>
      prev && !prev.seenSpecies.includes(speciesKey)
        ? { ...prev, seenSpecies: [...prev.seenSpecies, speciesKey] }
        : prev
    );
    playSfx('encounter', prefs.voiceEnabled);
    if (fromRoaming) {
      showToast(`Ambush! Engaged roaming ${CREATURE_SPECIES[speciesKey].name}!`);
    }
    setActiveBattle({
      kind: 'wild',
      zoneId: z.id,
      zoneName: z.name,
      isWildArea: z.isWildArea,
      isMysterious: z.isMysterious,
      weather: saveState.weather,
      isStadium: false,
      enemies: [enemy],
    });
  };

  const handleTriggerStaticEncounter = (enc: StaticEncounterDef) => {
    if (!saveState) return;
    if (saveState.storyFlags.includes(`static_caught_${enc.id}`)) return;
    setNpcDialogue({
      title: enc.title,
      line: enc.battleCry,
      pendingStaticEncounter: enc,
    });
  };

  const handleEnterBuildingDoor = (building: RegionZoneDef['buildings'][number]) => {
    if (!saveState || !building.interiorZone) return;
    const target = REGION_ZONES[building.interiorZone];
    if (!target) return;
    setInteriorReturn({
      zone: saveState.currentZone,
      x: building.x,
      z: building.z + building.d / 2 + 2.8,
    });
    setSaveState((prev) =>
      prev
        ? {
            ...prev,
            currentZone: target.id,
            playerX: 0,
            playerZ: Math.max(4, target.halfSize - 3.6),
            visitedZones: prev.visitedZones.includes(target.id)
              ? prev.visitedZones
              : [...prev.visitedZones, target.id],
          }
        : prev
    );
    showToast(`Entered ${building.name}`);
  };

  const handleFinishBattle = (res: {
    outcome: 'win' | 'loss' | 'flee';
    updatedParty: GameSaveState['party'];
    updatedBag: GameSaveState['bag'];
    capturedCreature?: GameSaveState['party'][number];
    staticEncounterId?: string;
    xpEarned: number;
    creditsEarned: number;
    badgeAwarded?: string;
    defeatedNpcId?: string;
    usedHealingItem?: boolean;
    superEffectiveCount?: number;
  }) => {
    if (!saveState) return;
    setActiveBattle(null);

    if (res.outcome === 'loss') {
      setInteriorReturn(null);
    }

    let partnerMilestoneUnlocked: number | null = null;
    let newlyUnlockedAchievementTitle: string | null = null;

    setSaveState((prev) => {
      if (!prev) return prev;
      let nextParty = res.updatedParty;
      const nextBox = [...prev.storageBox];
      const nextSeen = new Set(prev.seenSpecies);
      const nextCaught = new Set(prev.caughtSpecies);

      nextParty.forEach((m) => {
        nextSeen.add(m.speciesKey);
        nextCaught.add(m.speciesKey);
      });

      if (res.capturedCreature) {
        nextSeen.add(res.capturedCreature.speciesKey);
        nextCaught.add(res.capturedCreature.speciesKey);
        if (nextParty.length < 6) {
          nextParty = [...nextParty, res.capturedCreature];
        } else {
          nextBox.push(res.capturedCreature);
        }
      }

      const nextBadges =
        res.badgeAwarded && !prev.badges.includes(res.badgeAwarded)
          ? [...prev.badges, res.badgeAwarded]
          : prev.badges;

      const roadCycleUnlocked = prev.roadCycleUnlocked || nextBadges.includes('monolith_badge');
      const aquaCycleUnlocked = prev.aquaCycleUnlocked || nextBadges.includes('tidecrest_badge');
      const maxCaptureLevel = computeMaxCaptureLevel(nextBadges);

      const defeated =
        res.defeatedNpcId && res.outcome === 'win' && !prev.defeatedTrainers.includes(res.defeatedNpcId)
          ? [...prev.defeatedTrainers, res.defeatedNpcId]
          : prev.defeatedTrainers;

      const nextFlags =
        res.capturedCreature && res.staticEncounterId && !prev.storyFlags.includes(`static_caught_${res.staticEncounterId}`)
          ? [...prev.storyFlags, `static_caught_${res.staticEncounterId}`]
          : prev.storyFlags;

      const nextNoItemWins =
        res.outcome === 'win' && !res.usedHealingItem ? prev.noItemWins + 1 : prev.noItemWins;
      const nextSuperHits = prev.superEffectiveHits + (res.superEffectiveCount ?? 0);
      const nextMasterWins =
        res.outcome === 'win' && prev.difficulty === 'master' ? prev.masterWins + 1 : prev.masterWins;
      const nextCatchStreak = res.capturedCreature ? prev.catchStreak + 1 : 0;
      const nextBestCatchStreak = Math.max(prev.bestCatchStreak, nextCatchStreak);

      // Partner Bond resonance milestones (40 / 70 / 95)
      const nextMilestones = [...prev.partnerMilestones];
      const leadMon = nextParty[0];
      if (leadMon) {
        for (const threshold of [40, 70, 95]) {
          if (leadMon.bond >= threshold && !nextMilestones.includes(threshold)) {
            nextMilestones.push(threshold);
            partnerMilestoneUnlocked = threshold;
            nextParty = nextParty.map((m, idx) =>
              idx === 0
                ? {
                    ...m,
                    maxHp: m.maxHp + 12,
                    currentHp: Math.min(m.maxHp + 12, m.currentHp + 12),
                    atk: m.atk + 4,
                    spd: m.spd + 4,
                  }
                : m
            );
          }
        }
      }

      const baseCandidate: GameSaveState =
        res.outcome === 'loss'
          ? {
              ...prev,
              currentZone: 'dawnleaf_village',
              playerX: 0,
              playerZ: 4,
              party: nextParty.map((m) => ({ ...m, currentHp: m.maxHp, status: 'none' })),
              storageBox: nextBox,
              bag: res.updatedBag,
              battlesLost: prev.battlesLost + 1,
              superEffectiveHits: nextSuperHits,
              catchStreak: 0,
              bestCatchStreak: nextBestCatchStreak,
              partnerMilestones: nextMilestones,
              seenSpecies: Array.from(nextSeen),
              caughtSpecies: Array.from(nextCaught),
            }
          : {
              ...prev,
              party: nextParty,
              storageBox: nextBox,
              bag: res.updatedBag,
              credits: prev.credits + res.creditsEarned,
              badges: nextBadges,
              roadCycleUnlocked,
              aquaCycleUnlocked,
              maxCaptureLevel,
              defeatedTrainers: defeated,
              storyFlags: nextFlags,
              battlesWon: res.outcome === 'win' ? prev.battlesWon + 1 : prev.battlesWon,
              noItemWins: nextNoItemWins,
              superEffectiveHits: nextSuperHits,
              catchStreak: nextCatchStreak,
              bestCatchStreak: nextBestCatchStreak,
              masterWins: nextMasterWins,
              partnerMilestones: nextMilestones,
              seenSpecies: Array.from(nextSeen),
              caughtSpecies: Array.from(nextCaught),
            };

      const nextUnlocked = [...baseCandidate.unlockedAchievements];
      for (const ach of ACHIEVEMENTS_CATALOG) {
        if (!nextUnlocked.includes(ach.id) && getAchievementProgress(ach.id, baseCandidate) >= ach.target) {
          nextUnlocked.push(ach.id);
          newlyUnlockedAchievementTitle = ach.title;
        }
      }

      return {
        ...baseCandidate,
        unlockedAchievements: nextUnlocked,
      };
    });

    if (res.badgeAwarded && BADGE_DETAILS[res.badgeAwarded]) {
      const b = BADGE_DETAILS[res.badgeAwarded];
      showToast(`Earned ${b.name}! ${b.unlockText}`);
      emitTelemetry('gym_badge', saveState.currentZone, 'Drake', res.xpEarned + 150);
    } else if (res.capturedCreature) {
      showToast(
        `${CREATURE_SPECIES[res.capturedCreature.speciesKey].name} sent to ${
          res.updatedParty.length < 6 ? 'Party' : 'Storage Box'
        }!`
      );
      emitTelemetry('catch', saveState.currentZone, CREATURE_SPECIES[res.capturedCreature.speciesKey].elements[0], res.xpEarned);
    } else if (res.outcome === 'win') {
      emitTelemetry('battle_win', saveState.currentZone, 'Pyro', res.xpEarned);
    }

    if (partnerMilestoneUnlocked) {
      playSfx('evolve');
      showToast(`Partner Bond ${partnerMilestoneUnlocked}+ Resonance! Lead stats boosted!`);
    } else if (newlyUnlockedAchievementTitle) {
      playSfx('achievement');
      showToast(`Achievement Unlocked: ${newlyUnlockedAchievementTitle}! Claim in Rewards.`);
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <ErrorBoundary>
      <div
        className={`bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col px-safe ${
          started && saveState ? 'h-[100dvh] overflow-hidden' : 'min-h-[100dvh] overflow-y-auto'
        }`}
      >
        {/* Top Utility Header (52px, 44px in compact mobile landscape) */}
        <header className="h-13 compact-landscape:h-11 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 sm:px-5 flex items-center justify-between gap-2 shrink-0 z-30">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-red-600 flex items-center justify-center text-white font-black text-sm shadow">
              GM
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-black tracking-tight truncate">{t.appTitle}</p>
              <p className="text-[10px] font-mono text-slate-500 truncate">
                {started && saveState ? REGION_ZONES[saveState.currentZone].name : 'Aurelia 3D Adventure RPG'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {started && saveState && !activeBattle && (
              <>
                <button
                  type="button"
                  onClick={() => setPauseTab('rewards')}
                  aria-label="Rewards & Achievements"
                  className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-600 dark:text-amber-400 text-xs font-bold hover:bg-amber-500/25"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  <span>Rewards</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPauseTab('vault')}
                  className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-slate-700"
                >
                  <Cloud className="w-3.5 h-3.5 text-sky-500" />
                  <span>Vault</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPauseTab('settings')}
                  aria-label="Settings & Save"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Settings className="w-4 h-4" />
                </button>
              </>
            )}

            <button
              type="button"
              aria-label="Cycle Language"
              onClick={() => {
                const order: LanguageCode[] = ['en', 'ja', 'es', 'fr'];
                const next = order[(order.indexOf(prefs.language) + 1) % order.length];
                setPrefs((p) => ({ ...p, language: next }));
              }}
              className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold flex items-center gap-1"
            >
              <Globe className="w-3.5 h-3.5" />
              <span className="uppercase">{prefs.language}</span>
            </button>

            <button
              type="button"
              aria-label="Toggle Music"
              onClick={() => {
                unlockAudioContext();
                setPrefs((p) => ({ ...p, musicEnabled: !p.musicEnabled }));
              }}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
            >
              <Music className={`w-4 h-4 ${prefs.musicEnabled ? 'text-indigo-500' : 'text-slate-400'}`} />
            </button>

            <button
              type="button"
              aria-label="Toggle Voice & SFX"
              onClick={() => {
                unlockAudioContext();
                setPrefs((p) => ({ ...p, voiceEnabled: !p.voiceEnabled, sfxEnabled: !p.voiceEnabled }));
              }}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
            >
              {prefs.voiceEnabled ? <Volume2 className="w-4 h-4 text-emerald-500" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
            </button>

            <button
              type="button"
              aria-label="Toggle Dark Mode"
              onClick={() => setPrefs((p) => ({ ...p, darkMode: !p.darkMode }))}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
            >
              {prefs.darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
            </button>

            <div className="relative">
              <button
                type="button"
                aria-label="Notifications"
                onClick={() => setNotifOpen((o) => !o)}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 relative"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-600 text-[10px] text-white font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-3 z-50 space-y-2">
                  <p className="text-xs font-extrabold">Real-Time Alerts</p>
                  {notifications.length === 0 ? (
                    <p className="text-[11px] text-slate-500">No urgent alerts yet.</p>
                  ) : (
                    notifications.slice(0, 5).map((n) => (
                      <button
                        key={n.notifId}
                        type="button"
                        onClick={() => user && markCloudNotificationRead(user.uid, n.notifId)}
                        className="w-full text-left p-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                      >
                        <p className="text-xs font-bold">{n.title}</p>
                        <p className="text-[11px] text-slate-500">{n.message}</p>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <PWAInstallButton />

            {user ? (
              <button
                type="button"
                onClick={() => signOutUser()}
                className="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-xs font-bold flex items-center gap-1"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t.signOut}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => signInWithGoogle().catch(() => showToast('Google sign-in canceled.'))}
                className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t.signInGoogle}</span>
              </button>
            )}
          </div>
        </header>

        {!isOnline && (
          <div className="bg-amber-600 text-white text-xs font-semibold px-4 py-1.5 flex items-center justify-center gap-2">
            <WifiOff className="w-3.5 h-3.5" />
            <span>{t.offlineBanner}</span>
          </div>
        )}

        {toastMsg && (
          <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 rounded-xl bg-slate-900 border border-amber-400 text-white px-4 py-2 text-xs font-bold shadow-2xl">
            {toastMsg}
          </div>
        )}

        {/* Main Viewport */}
        <main className={started && saveState ? 'flex-1 min-h-0 flex flex-col overflow-hidden' : 'flex-1'}>
          {!started || !saveState ? (
            <StarterOnboarding
              hasLocalSave={Boolean(saveState)}
              localSlots={localSlots}
              onContinueLocal={() => setStarted(true)}
              onLoadLocalSlot={handleLoadLocalSlot}
              onStartNewGame={handleStartNewGame}
            />
          ) : (
            <>
              <div className={activeBattle ? 'hidden' : 'flex-1 min-h-0 flex flex-col'}>
                <Overworld3DViewport
                  saveState={saveState}
                  paused={Boolean(pauseTab || npcDialogue || activeBattle)}
                  suspended={Boolean(activeBattle)}
                  onUpdatePosition={(x, z) =>
                    setSaveState((prev) => (prev ? { ...prev, playerX: x, playerZ: z } : prev))
                  }
                  onEnterPortal={(portal: ZonePortalDef) => {
                    const curZoneDef = REGION_ZONES[saveState.currentZone];
                    const useReturn = curZoneDef.isInterior && portal.id.startsWith('exit_') && interiorReturn;
                    const destZone = useReturn ? interiorReturn.zone : portal.targetZone;
                    const destX = useReturn ? interiorReturn.x : portal.targetX;
                    const destZ = useReturn ? interiorReturn.z : portal.targetZ;
                    if (useReturn) setInteriorReturn(null);
                    setSaveState((prev) =>
                      prev
                        ? {
                            ...prev,
                            currentZone: destZone,
                            playerX: destX,
                            playerZ: destZ,
                            visitedZones: prev.visitedZones.includes(destZone)
                              ? prev.visitedZones
                              : [...prev.visitedZones, destZone],
                          }
                        : prev
                    );
                    emitTelemetry('zone_visit', destZone, 'Neutral', 20);
                    showToast(`Entered ${REGION_ZONES[destZone].name}`);
                  }}
                  onEnterBuildingDoor={handleEnterBuildingDoor}
                  onInteractNpc={handleInteractNpc}
                  onCollectPod={handleCollectPod}
                  onTriggerWildBattle={handleTriggerWildBattle}
                  onTriggerStaticEncounter={handleTriggerStaticEncounter}
                  onCycleWeather={() => {
                    setSaveState((prev) => {
                      if (!prev) return prev;
                      const nextW = WEATHER_CYCLE[(WEATHER_CYCLE.indexOf(prev.weather) + 1) % WEATHER_CYCLE.length];
                      showToast(`Wildlands Weather shifted to ${nextW.toUpperCase()}`);
                      return { ...prev, weather: nextW };
                    });
                  }}
                  onOpenMenu={() => setPauseTab('party')}
                />
              </div>
              {activeBattle && (
                <Battle3DViewport
                  battle={activeBattle}
                  party={saveState.party}
                  bag={saveState.bag}
                  maxCaptureLevel={saveState.maxCaptureLevel}
                  trainerName={saveState.trainerName}
                  jacketColor={saveState.jacketColor}
                  hairColor={saveState.hairColor}
                  mentorStyle={saveState.philosophy}
                  difficulty={saveState.difficulty}
                  badgesCount={saveState.badges.length}
                  language={prefs.language}
                  voiceEnabled={prefs.voiceEnabled}
                  isOnline={isOnline}
                  onFinishBattle={handleFinishBattle}
                />
              )}
            </>
          )}
        </main>

        {/* Classic RPG NPC & Mentor Dialogue Frame */}
        {npcDialogue && saveState && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-end justify-center p-3 sm:p-6 compact-landscape:p-2">
            <div className="relative w-full max-w-2xl max-h-[85dvh] overflow-y-auto rounded-2xl border-2 border-slate-500 bg-slate-900 text-white p-4 sm:p-5 compact-landscape:p-3.5 space-y-3 compact-landscape:space-y-2 shadow-2xl">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-700">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-amber-500 text-slate-950">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <h3 className="text-xs sm:text-sm font-black uppercase tracking-wide">{npcDialogue.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setNpcDialogue(null)}
                  className="text-xs font-semibold text-slate-400 hover:text-white px-2 py-1 rounded-lg hover:bg-slate-800"
                >
                  Close
                </button>
              </div>
              <p className="text-sm sm:text-base compact-landscape:text-xs text-slate-100 leading-relaxed font-medium">
                {npcDialogue.line}
              </p>

              {npcDialogue.choices ? (
                <div className="space-y-2 pt-1">
                  <p className="text-[11px] uppercase tracking-wider font-bold text-amber-400">
                    Choose Your Response
                  </p>
                  {npcDialogue.choices.map((ch) => (
                    <button
                      key={ch.label}
                      type="button"
                      onClick={() => {
                        setSaveState((prev) =>
                          prev
                            ? {
                                ...prev,
                                philosophy: ch.style,
                                philosophyScores: {
                                  ...prev.philosophyScores,
                                  [ch.style]: prev.philosophyScores[ch.style] + 3,
                                },
                                party: prev.party.map((m, i) =>
                                  i === 0 ? { ...m, bond: Math.min(100, m.bond + 6) } : m
                                ),
                              }
                            : prev
                        );
                        emitTelemetry('mentor_choice', saveState.currentZone, 'Volt', 40);
                        showToast(`Trained ${ch.style.toUpperCase()} focus (+6 Partner Bond)!`);
                        setNpcDialogue(null);
                      }}
                      className="w-full text-left px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-indigo-700 border border-slate-600 text-xs font-bold"
                    >
                      {ch.label}
                    </button>
                  ))}
                </div>
              ) : npcDialogue.pendingBattleNpc || npcDialogue.pendingStaticEncounter ? (
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setNpcDialogue(null)}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold"
                  >
                    Step Back
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const bNpc = npcDialogue.pendingBattleNpc;
                      const bEnc = npcDialogue.pendingStaticEncounter;
                      setNpcDialogue(null);
                      if (bNpc) launchNpcBattle(bNpc);
                      else if (bEnc) launchStaticBattle(bEnc);
                    }}
                    className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold"
                  >
                    Start Battle!
                  </button>
                </div>
              ) : (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => setNpcDialogue(null)}
                    className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold"
                  >
                    Continue ▼
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Unified Pause Menu Modal */}
        {pauseTab && saveState && (
          <PauseMenuModal
            initialTab={pauseTab}
            saveState={saveState}
            prefs={prefs}
            localSlots={localSlots}
            user={user}
            isOnline={isOnline}
            cloudSaves={cloudSaves}
            vaultAssets={vaultAssets}
            telemetryEvents={telemetryEvents}
            onClose={() => setPauseTab(null)}
            onUpdateState={(updater) => setSaveState((prev) => (prev ? updater(prev) : prev))}
            onUpdatePrefs={(updater) => setPrefs((prev) => updater(prev))}
            onSaveLocalSlot={handleSaveLocalSlot}
            onLoadLocalSlot={handleLoadLocalSlot}
            onDeleteLocalSlot={handleDeleteLocalSlot}
            onReturnToTitle={() => {
              setPauseTab(null);
              setStarted(false);
            }}
            onTravelZone={(zoneId: RegionZoneId, x: number, z: number) => {
              setInteriorReturn(null);
              setSaveState((prev) =>
                prev
                  ? {
                      ...prev,
                      currentZone: zoneId,
                      playerX: x,
                      playerZ: z,
                      visitedZones: prev.visitedZones.includes(zoneId)
                        ? prev.visitedZones
                        : [...prev.visitedZones, zoneId],
                    }
                  : prev
              );
              showToast(`Fast-traveled to ${REGION_ZONES[zoneId].name}`);
            }}
            onSignIn={() => signInWithGoogle().catch(() => showToast('Google sign-in canceled.'))}
            onSaveToCloud={handleSaveToCloud}
            onLoadCloudSave={handleLoadCloudSave}
            onDeleteCloudSave={(id) => (user ? deleteCloudSlot(user.uid, id) : Promise.resolve())}
            onUploadVaultFile={async (fileName, mimeType, content, category) => {
              if (!user) {
                showToast('Sign in with Google to upload to Encrypted Vault.');
                return;
              }
              const pass = getOrCreateDevicePassphrase(user.uid);
              const enc = await encryptPayload(content, pass);
              await createVaultAsset(user.uid, {
                assetId: `asset_${Date.now()}`,
                fileName,
                mimeType,
                category,
                byteSize: content.length,
                encryptedContent: enc.ciphertext,
                iv: enc.iv,
                salt: enc.salt,
              });
            }}
            onDeleteVaultAsset={(id) => (user ? deleteVaultAsset(user.uid, id) : Promise.resolve())}
            onExportEncryptedBackup={async () => {
              const pass = getOrCreateDevicePassphrase(user?.uid);
              const enc = await encryptPayload(JSON.stringify(saveState), pass);
              const blob = new Blob([JSON.stringify({ app: 'GrandMasterJourney3D', ...enc }, null, 2)], {
                type: 'application/json',
              });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `aurelia_encrypted_save_${new Date().toISOString().slice(0, 10)}.json`;
              a.click();
              URL.revokeObjectURL(url);
            }}
            onLogReportExport={async (fileName, content, category) => {
              if (!user || !isOnline) return;
              const pass = getOrCreateDevicePassphrase(user.uid);
              const enc = await encryptPayload(content, pass);
              await createVaultAsset(user.uid, {
                assetId: `report_${Date.now()}`,
                fileName,
                mimeType: 'text/csv',
                category,
                byteSize: content.length,
                encryptedContent: enc.ciphertext,
                iv: enc.iv,
                salt: enc.salt,
              });
            }}
          />
        )}
      </div>
    </ErrorBoundary>
  );
}
