import React, { useMemo, useState } from 'react';
import {
  Archive,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Cloud,
  Compass,
  HardDrive,
  Map as MapIcon,
  Search,
  Settings,
  ShoppingBag,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { BADGE_DETAILS, GYM_BADGE_IDS, REGION_ZONES } from '../data/aureliaWorld';
import {
  CREATURE_SPECIES,
  ELEMENT_COLORS,
  MOVES_CATALOG,
  SHOP_CATALOG,
  evolveCreature,
  getSpeciesAbility,
} from '../data/creatures';
import {
  ACHIEVEMENTS_CATALOG,
  CHALLENGES_CATALOG,
  DIFFICULTY_CONFIGS,
  QUESTS_CATALOG,
  STORY_CHAPTERS,
  getAchievementProgress,
  getChallengeProgress,
  getCurrentStoryChapter,
  getQuestProgress,
} from '../data/progression';
import { playSfx } from '../services/voiceEngine';
import type {
  BagInventory,
  CloudSaveRecord,
  CreatureInstance,
  DifficultyLevel,
  GameSaveState,
  LanguageCode,
  LocalSaveSlotMeta,
  RegionZoneId,
  StoneItemKey,
  TelemetryEventRecord,
  VaultAssetRecord,
} from '../types/rpg';
import { CreaturePortrait } from './CreaturePortrait';
import { AnalyticsDashboard } from './AnalyticsDashboard';
import { EncryptedCloudVault } from './EncryptedCloudVault';

export type PauseTab =
  | 'party'
  | 'quests'
  | 'rewards'
  | 'box'
  | 'shop'
  | 'pedia'
  | 'map'
  | 'settings'
  | 'analytics'
  | 'vault';

export interface AppPreferences {
  darkMode: boolean;
  language: LanguageCode;
  voiceEnabled: boolean;
  musicEnabled: boolean;
  sfxEnabled: boolean;
  musicVolume: number;
  sfxVolume: number;
}

interface PauseMenuModalProps {
  initialTab?: PauseTab;
  saveState: GameSaveState;
  prefs: AppPreferences;
  localSlots: LocalSaveSlotMeta[];
  user: User | null;
  isOnline: boolean;
  cloudSaves: CloudSaveRecord[];
  vaultAssets: VaultAssetRecord[];
  telemetryEvents: TelemetryEventRecord[];
  onClose: () => void;
  onUpdateState: (updater: (prev: GameSaveState) => GameSaveState) => void;
  onUpdatePrefs: (updater: (prev: AppPreferences) => AppPreferences) => void;
  onSaveLocalSlot: (slotIndex: number) => void;
  onLoadLocalSlot: (slot: LocalSaveSlotMeta) => void;
  onDeleteLocalSlot: (slotId: string) => void;
  onReturnToTitle: () => void;
  onTravelZone: (zoneId: RegionZoneId, x: number, z: number) => void;
  onSignIn: () => void;
  onSaveToCloud: (slotName: string) => Promise<void>;
  onLoadCloudSave: (slot: CloudSaveRecord) => Promise<void>;
  onDeleteCloudSave: (saveId: string) => Promise<void>;
  onUploadVaultFile: (
    fileName: string,
    mimeType: string,
    content: string,
    category: VaultAssetRecord['category']
  ) => Promise<void>;
  onDeleteVaultAsset: (assetId: string) => Promise<void>;
  onExportEncryptedBackup: () => Promise<void>;
  onLogReportExport: (fileName: string, content: string, category: 'export_report') => void;
}

function formatRewardBag(bag?: Partial<BagInventory>): string {
  if (!bag) return '';
  return Object.entries(bag)
    .filter(([, count]) => Boolean(count))
    .map(([key, count]) => `+${count} ${key.replace(/([A-Z])/g, ' $1').trim()}`)
    .join(' · ');
}

export const PauseMenuModal: React.FC<PauseMenuModalProps> = ({
  initialTab = 'party',
  saveState,
  prefs,
  localSlots,
  user,
  isOnline,
  cloudSaves,
  vaultAssets,
  telemetryEvents,
  onClose,
  onUpdateState,
  onUpdatePrefs,
  onSaveLocalSlot,
  onLoadLocalSlot,
  onDeleteLocalSlot,
  onReturnToTitle,
  onTravelZone,
  onSignIn,
  onSaveToCloud,
  onLoadCloudSave,
  onDeleteCloudSave,
  onUploadVaultFile,
  onDeleteVaultAsset,
  onExportEncryptedBackup,
  onLogReportExport,
}) => {
  const [tab, setTab] = useState<PauseTab>(initialTab);
  const [search, setSearch] = useState('');
  const [elementFilter, setElementFilter] = useState('ALL');
  const [feedback, setFeedback] = useState<string | null>(null);

  const speciesList = useMemo(() => Object.values(CREATURE_SPECIES), []);
  const filteredSpecies = useMemo(() => {
    const q = search.trim().toLowerCase();
    return speciesList.filter((sp) => {
      const mText = !q || sp.name.toLowerCase().includes(q) || sp.entry.toLowerCase().includes(q);
      const mEl = elementFilter === 'ALL' || sp.elements.includes(elementFilter as never);
      return mText && mEl;
    });
  }, [speciesList, search, elementFilter]);

  const grantBagAndCredits = (
    prev: GameSaveState,
    credits: number,
    bagBonus?: Partial<BagInventory>
  ): GameSaveState => {
    const nextBag = { ...prev.bag };
    if (bagBonus) {
      (Object.entries(bagBonus) as [keyof BagInventory, number][]).forEach(([k, val]) => {
        if (val) nextBag[k] = (nextBag[k] ?? 0) + val;
      });
    }
    return {
      ...prev,
      credits: prev.credits + credits,
      bag: nextBag,
    };
  };

  const setLeadCreature = (idx: number) => {
    if (idx === 0) return;
    playSfx('switch');
    onUpdateState((prev) => {
      const next = [...prev.party];
      const [picked] = next.splice(idx, 1);
      next.unshift(picked);
      return { ...prev, party: next };
    });
    setFeedback('Updated Lead Party Creature!');
  };

  const usePotionInMenu = (idx: number, key: 'vitaPotion' | 'superVita' | 'hyperVita') => {
    if (saveState.bag[key] <= 0) return;
    playSfx('heal');
    const heal = key === 'hyperVita' ? 160 : key === 'superVita' ? 75 : 35;
    onUpdateState((prev) => {
      const nextParty = prev.party.map((m, i) =>
        i === idx ? { ...m, currentHp: Math.min(m.maxHp, m.currentHp + heal), status: 'none' as const } : m
      );
      return {
        ...prev,
        party: nextParty,
        bag: { ...prev.bag, [key]: prev.bag[key] - 1 },
      };
    });
    setFeedback('Restored creature HP!');
  };

  const triggerStoneEvolution = (idx: number, stoneId: StoneItemKey, targetKey: string) => {
    if (saveState.bag[stoneId] <= 0) return;
    playSfx('evolve');
    const fromName = CREATURE_SPECIES[saveState.party[idx].speciesKey]?.name;
    const toName = CREATURE_SPECIES[targetKey]?.name;
    onUpdateState((prev) => {
      const nextParty = prev.party.map((m, i) => (i === idx ? evolveCreature(m, targetKey) : m));
      const seen = prev.seenSpecies.includes(targetKey) ? prev.seenSpecies : [...prev.seenSpecies, targetKey];
      const caught = prev.caughtSpecies.includes(targetKey) ? prev.caughtSpecies : [...prev.caughtSpecies, targetKey];
      return {
        ...prev,
        party: nextParty,
        seenSpecies: seen,
        caughtSpecies: caught,
        bag: { ...prev.bag, [stoneId]: prev.bag[stoneId] - 1 },
      };
    });
    setFeedback(`Evolution triggered! ${fromName} evolved into ${toName}!`);
  };

  const triggerBondEvolution = (idx: number, targetKey: string) => {
    playSfx('evolve');
    const fromName = CREATURE_SPECIES[saveState.party[idx].speciesKey]?.name;
    const toName = CREATURE_SPECIES[targetKey]?.name;
    onUpdateState((prev) => {
      const nextParty = prev.party.map((m, i) => (i === idx ? evolveCreature(m, targetKey) : m));
      const seen = prev.seenSpecies.includes(targetKey) ? prev.seenSpecies : [...prev.seenSpecies, targetKey];
      const caught = prev.caughtSpecies.includes(targetKey) ? prev.caughtSpecies : [...prev.caughtSpecies, targetKey];
      return { ...prev, party: nextParty, seenSpecies: seen, caughtSpecies: caught };
    });
    setFeedback(`Bond Evolution complete! ${fromName} evolved into ${toName}!`);
  };

  const movePartyToBox = (idx: number) => {
    if (saveState.party.length <= 1) {
      setFeedback('You must keep at least 1 creature in your active party!');
      return;
    }
    playSfx('click');
    onUpdateState((prev) => {
      const nextParty = [...prev.party];
      const [removed] = nextParty.splice(idx, 1);
      return { ...prev, party: nextParty, storageBox: [...prev.storageBox, removed] };
    });
    setFeedback('Transferred creature to Storage Box.');
  };

  const moveBoxToParty = (uid: string) => {
    if (saveState.party.length >= 6) {
      setFeedback('Active party is full (6/6)! Transfer someone to the Box first.');
      return;
    }
    playSfx('switch');
    onUpdateState((prev) => {
      const target = prev.storageBox.find((m) => m.uid === uid);
      if (!target) return prev;
      return {
        ...prev,
        party: [...prev.party, target],
        storageBox: prev.storageBox.filter((m) => m.uid !== uid),
      };
    });
    setFeedback('Added creature to active party!');
  };

  const buyShopItem = (key: keyof BagInventory, price: number, label: string) => {
    if (saveState.credits < price) {
      setFeedback('Insufficient Credits!');
      return;
    }
    playSfx('click');
    onUpdateState((prev) => ({
      ...prev,
      credits: prev.credits - price,
      bag: { ...prev.bag, [key]: prev.bag[key] + 1 },
    }));
    setFeedback(`Purchased 1× ${label}!`);
  };

  const claimQuestReward = (qId: string) => {
    const q = QUESTS_CATALOG.find((item) => item.id === qId);
    if (!q || saveState.claimedQuests.includes(qId)) return;
    if (getQuestProgress(qId, saveState) < q.targetCount) return;
    playSfx('quest');
    onUpdateState((prev) => {
      if (prev.claimedQuests.includes(qId)) return prev;
      const rewarded = grantBagAndCredits(prev, q.rewardCredits, q.rewardBag);
      return { ...rewarded, claimedQuests: [...rewarded.claimedQuests, qId] };
    });
    setFeedback(`Quest Reward Claimed: +${q.rewardCredits} Cr ${formatRewardBag(q.rewardBag)}`);
  };

  const claimChallengeReward = (cId: string) => {
    const c = CHALLENGES_CATALOG.find((item) => item.id === cId);
    if (!c || saveState.claimedChallenges.includes(cId)) return;
    if (getChallengeProgress(cId, saveState) < c.target) return;
    playSfx('achievement');
    onUpdateState((prev) => {
      if (prev.claimedChallenges.includes(cId)) return prev;
      const rewarded = grantBagAndCredits(prev, c.rewardCredits, c.rewardBag);
      return { ...rewarded, claimedChallenges: [...rewarded.claimedChallenges, cId] };
    });
    setFeedback(`Challenge Reward Claimed: +${c.rewardCredits} Cr ${formatRewardBag(c.rewardBag)}`);
  };

  const claimAchievementReward = (aId: string) => {
    const a = ACHIEVEMENTS_CATALOG.find((item) => item.id === aId);
    if (!a || saveState.claimedAchievements.includes(aId)) return;
    if (getAchievementProgress(aId, saveState) < a.target) return;
    playSfx('achievement');
    onUpdateState((prev) => {
      if (prev.claimedAchievements.includes(aId)) return prev;
      const rewarded = grantBagAndCredits(prev, a.rewardCredits, a.rewardBag);
      return {
        ...rewarded,
        unlockedAchievements: rewarded.unlockedAchievements.includes(aId)
          ? rewarded.unlockedAchievements
          : [...rewarded.unlockedAchievements, aId],
        claimedAchievements: [...rewarded.claimedAchievements, aId],
      };
    });
    setFeedback(`Achievement Unlocked & Claimed: +${a.rewardCredits} Cr ${formatRewardBag(a.rewardBag)}`);
  };

  const gymBadgeCount = GYM_BADGE_IDS.filter((id) => saveState.badges.includes(id)).length;
  const activeChapter = getCurrentStoryChapter(saveState);

  const claimableCount =
    QUESTS_CATALOG.filter((q) => !saveState.claimedQuests.includes(q.id) && getQuestProgress(q.id, saveState) >= q.targetCount)
      .length +
    CHALLENGES_CATALOG.filter(
      (c) => !saveState.claimedChallenges.includes(c.id) && getChallengeProgress(c.id, saveState) >= c.target
    ).length +
    ACHIEVEMENTS_CATALOG.filter(
      (a) => !saveState.claimedAchievements.includes(a.id) && getAchievementProgress(a.id, saveState) >= a.target
    ).length;

  const TABS: { id: PauseTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'party', label: 'Party', icon: Users },
    { id: 'quests', label: 'Story & Quests', icon: Compass },
    { id: 'rewards', label: claimableCount > 0 ? `Rewards (${claimableCount})` : 'Rewards', icon: Trophy },
    { id: 'box', label: `Box (${saveState.storageBox.length})`, icon: Archive },
    { id: 'shop', label: 'Shop & Bag', icon: ShoppingBag },
    { id: 'pedia', label: `Index (${saveState.caughtSpecies.length}/${speciesList.length})`, icon: BookOpen },
    { id: 'map', label: 'World Map', icon: MapIcon },
    { id: 'settings', label: 'Settings & Save', icon: Settings },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'vault', label: 'Cloud Vault', icon: Cloud },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-end sm:items-center justify-center p-0 sm:p-5 compact-landscape:p-2">
      <div className="w-full max-w-6xl h-[94dvh] sm:h-auto sm:max-h-[92dvh] compact-landscape:h-[96dvh] rounded-t-3xl sm:rounded-3xl compact-landscape:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl flex flex-col overflow-hidden pb-safe">
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-2.5 mb-1 sm:hidden compact-landscape:hidden shrink-0" />
        {/* Header */}
        <div className="px-4 sm:px-5 py-3 compact-landscape:py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Award className="w-5 h-5 text-amber-500 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                {saveState.trainerName}&apos;s Adventure Menu
              </h2>
              <p className="text-[11px] font-mono text-slate-500 truncate">
                {saveState.credits.toLocaleString()} Credits · {gymBadgeCount}/8 Badges · Cap Lv.
                {saveState.maxCaptureLevel} · {DIFFICULTY_CONFIGS[saveState.difficulty]?.label}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Menu"
            className="min-h-[44px] min-w-[44px] compact-landscape:min-h-[38px] compact-landscape:min-w-[38px] flex items-center justify-center rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-white hover:opacity-80 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Single-line Swipeable Tab Bar */}
        <div className="px-3 sm:px-4 py-2 compact-landscape:py-1.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto bg-white dark:bg-slate-900 shrink-0">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  playSfx('click');
                  setTab(t.id);
                }}
                className={`min-h-[44px] compact-landscape:min-h-[36px] px-3.5 py-2 compact-landscape:px-3 compact-landscape:py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-red-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {feedback && (
          <div className="mx-5 mt-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-500/40 px-4 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
            {feedback}
          </div>
        )}

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-5 compact-landscape:p-3 space-y-5 compact-landscape:space-y-3">
          {tab === 'party' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {saveState.party.map((mon: CreatureInstance, idx) => {
                const sp = CREATURE_SPECIES[mon.speciesKey];
                const ability = getSpeciesAbility(mon.speciesKey);
                const evo = sp.evolution;
                const canStoneEvo =
                  evo?.trigger === 'stone' && evo.stoneId && saveState.bag[evo.stoneId] > 0;
                const canBondEvo =
                  evo?.trigger === 'bond' && evo.minBond !== undefined && mon.bond >= evo.minBond;

                return (
                  <div
                    key={mon.uid}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3"
                  >
                    <div className="flex items-center gap-3">
                      <CreaturePortrait speciesKey={mon.speciesKey} size={56} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <h3 className="font-extrabold text-sm text-slate-900 dark:text-white truncate">
                            {idx === 0 ? '★ ' : ''}
                            {sp.name}
                          </h3>
                          <span className="text-xs font-mono font-bold text-amber-500">Lv.{mon.level}</span>
                        </div>
                        <p className="text-[11px] font-mono text-slate-500">
                          {sp.elements.join(' · ')} · Bond {mon.bond}/100
                        </p>
                        <div className="mt-1.5 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-emerald-500"
                            style={{ width: `${Math.round((mon.currentHp / Math.max(1, mon.maxHp)) * 100)}%` }}
                          />
                        </div>
                        <p className="text-[10px] font-mono text-slate-500 mt-1">
                          HP {mon.currentHp}/{mon.maxHp} · ATK {mon.atk} · DEF {mon.def} · SPD {mon.spd}
                        </p>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                      <p className="text-[11px] font-bold text-slate-800 dark:text-slate-200">
                        Ability · {ability.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{ability.description}</p>
                      <p className="text-[10px] font-mono text-slate-500 mt-1.5 truncate">
                        Moves: {mon.moves.map((m) => MOVES_CATALOG[m.moveId]?.name ?? m.moveId).join(' · ')}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => setLeadCreature(idx)}
                          className="min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-bold"
                        >
                          Make Lead
                        </button>
                      )}
                      {mon.currentHp < mon.maxHp && saveState.bag.vitaPotion > 0 && (
                        <button
                          type="button"
                          onClick={() => usePotionInMenu(idx, 'vitaPotion')}
                          className="min-h-[36px] px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold"
                        >
                          Vita Potion ({saveState.bag.vitaPotion})
                        </button>
                      )}
                      {mon.currentHp < mon.maxHp && saveState.bag.superVita > 0 && (
                        <button
                          type="button"
                          onClick={() => usePotionInMenu(idx, 'superVita')}
                          className="min-h-[36px] px-2.5 py-1 rounded-lg bg-emerald-700 text-white text-[11px] font-bold"
                        >
                          Super Vita ({saveState.bag.superVita})
                        </button>
                      )}
                      {canStoneEvo && evo.stoneId && (
                        <button
                          type="button"
                          onClick={() => triggerStoneEvolution(idx, evo.stoneId!, evo.targetKey)}
                          className="min-h-[36px] px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-[11px] font-extrabold flex items-center gap-1"
                        >
                          <Sparkles className="w-3 h-3" />
                          Evolve ({evo.stoneId.replace('Stone', ' Stone')})
                        </button>
                      )}
                      {canBondEvo && (
                        <button
                          type="button"
                          onClick={() => triggerBondEvolution(idx, evo.targetKey)}
                          className="min-h-[36px] px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-extrabold flex items-center gap-1"
                        >
                          <Sparkles className="w-3 h-3" />
                          Bond Evolution Ready!
                        </button>
                      )}
                      {saveState.party.length > 1 && (
                        <button
                          type="button"
                          onClick={() => movePartyToBox(idx)}
                          className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                        >
                          Store in Box
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'quests' && (
            <div className="space-y-6">
              {/* World Champion Epilogue Story Arc */}
              <div className="rounded-2xl border border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-950/25 p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                      Champion Chronicle · Active Story Arc
                    </p>
                    <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                      {activeChapter.title}
                    </h3>
                    <p className="text-xs font-mono text-slate-500">{activeChapter.subtitle}</p>
                  </div>
                  <span className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-300">
                    Chapter {activeChapter.chapter} of {STORY_CHAPTERS.length}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {activeChapter.summary}
                </p>
                <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                  Partner Growth Focus: {activeChapter.partnerGrowthNote}
                </p>
                <div className="grid grid-cols-5 gap-2 pt-1">
                  {STORY_CHAPTERS.map((ch) => (
                    <div
                      key={ch.chapter}
                      className={`h-2 rounded-full ${
                        ch.chapter <= activeChapter.chapter ? 'bg-indigo-600' : 'bg-slate-200 dark:bg-slate-800'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Side & Partner Quests */}
              <div className="space-y-3">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Aurelia Side & Partner Quests
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {QUESTS_CATALOG.map((q) => {
                    const prog = Math.min(q.targetCount, getQuestProgress(q.id, saveState));
                    const claimed = saveState.claimedQuests.includes(q.id);
                    const ready = prog >= q.targetCount && !claimed;
                    return (
                      <div
                        key={q.id}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{q.title}</h4>
                            <span className="text-xs font-mono font-bold text-slate-500">
                              {prog}/{q.targetCount}
                            </span>
                          </div>
                          <p className="text-[11px] font-mono text-slate-500">
                            Giver: {q.giver} · {q.recommendedRegion}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-400">{q.description}</p>
                          <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full ${claimed ? 'bg-emerald-500' : 'bg-amber-500'}`}
                              style={{ width: `${Math.round((prog / Math.max(1, q.targetCount)) * 100)}%` }}
                            />
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                          <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 truncate">
                            +{q.rewardCredits} Cr {formatRewardBag(q.rewardBag)}
                          </span>
                          <button
                            type="button"
                            disabled={!ready}
                            onClick={() => claimQuestReward(q.id)}
                            className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0 ${
                              claimed
                                ? 'bg-emerald-600/20 text-emerald-600 dark:text-emerald-400'
                                : ready
                                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                  : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                            }`}
                          >
                            {claimed ? 'Claimed' : ready ? 'Claim Reward' : 'In Progress'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'rewards' && (
            <div className="space-y-6">
              {/* Tactical Challenges */}
              <div className="space-y-3">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Tactical Battle Challenges
                  </h3>
                  <p className="text-xs text-slate-500">
                    Prove mastery with no-item victories, catch streaks, super-effective combos, and Master difficulty runs.
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {CHALLENGES_CATALOG.map((c) => {
                    const prog = Math.min(c.target, getChallengeProgress(c.id, saveState));
                    const claimed = saveState.claimedChallenges.includes(c.id);
                    const ready = prog >= c.target && !claimed;
                    return (
                      <div
                        key={c.id}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{c.title}</h4>
                            <span className="text-xs font-mono font-bold text-amber-500">
                              {prog}/{c.target}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{c.description}</p>
                        </div>
                        <div className="space-y-2">
                          <p className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                            Reward: +{c.rewardCredits} Cr {formatRewardBag(c.rewardBag)}
                          </p>
                          <button
                            type="button"
                            disabled={!ready}
                            onClick={() => claimChallengeReward(c.id)}
                            className={`w-full min-h-[40px] rounded-xl text-xs font-extrabold ${
                              claimed
                                ? 'bg-emerald-600/20 text-emerald-600 dark:text-emerald-400'
                                : ready
                                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                  : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                            }`}
                          >
                            {claimed ? 'Completed & Claimed' : ready ? 'Claim Challenge Reward' : 'In Progress'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Achievements */}
              <div className="space-y-3">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Grand Master Achievements
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {ACHIEVEMENTS_CATALOG.map((a) => {
                    const prog = Math.min(a.target, getAchievementProgress(a.id, saveState));
                    const claimed = saveState.claimedAchievements.includes(a.id);
                    const ready = prog >= a.target && !claimed;
                    return (
                      <div
                        key={a.id}
                        className={`rounded-2xl border p-4 flex items-center justify-between gap-3 ${
                          claimed
                            ? 'border-emerald-500/40 bg-emerald-50/40 dark:bg-emerald-950/20'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-1.5">
                            {claimed && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
                            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                              {a.title}
                            </h4>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400">{a.description}</p>
                          <p className="text-[11px] font-mono text-slate-500">
                            Progress {prog}/{a.target} · +{a.rewardCredits} Cr {formatRewardBag(a.rewardBag)}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={!ready}
                          onClick={() => claimAchievementReward(a.id)}
                          className={`min-h-[40px] px-3.5 rounded-xl text-xs font-extrabold shrink-0 ${
                            claimed
                              ? 'bg-emerald-600/20 text-emerald-600 dark:text-emerald-400'
                              : ready
                                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                          }`}
                        >
                          {claimed ? 'Claimed' : ready ? 'Claim' : 'Locked'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'box' && (
            <div className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Active Party ({saveState.party.length}/6) · Storage Box ({saveState.storageBox.length} stored). Click any Box creature to swap into your active party.
              </p>
              {saveState.storageBox.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-xs text-slate-500">
                  Your Storage Box is currently empty. Catch wild creatures in Tall Grass or Emerald Wildlands!
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  {saveState.storageBox.map((mon) => {
                    const sp = CREATURE_SPECIES[mon.speciesKey];
                    return (
                      <div
                        key={mon.uid}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex flex-col justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5">
                          <CreaturePortrait speciesKey={mon.speciesKey} size={44} />
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">{sp.name}</p>
                            <p className="text-[11px] font-mono text-amber-500">Lv.{mon.level}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => moveBoxToParty(mon.uid)}
                          className="w-full min-h-[38px] py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-bold"
                        >
                          Add to Party
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'shop' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {SHOP_CATALOG.map((item) => (
                <div
                  key={item.key}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{item.name}</h4>
                      <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
                        Owned: {saveState.bag[item.key]}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{item.desc}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => buyShopItem(item.key, item.price, item.name)}
                    disabled={saveState.credits < item.price}
                    className="w-full min-h-[42px] py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 text-xs font-extrabold"
                  >
                    Buy 1 · {item.price} Cr
                  </button>
                </div>
              ))}
            </div>
          )}

          {tab === 'pedia' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-3">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={`Search ${speciesList.length} original Aurelia species...`}
                    className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <select
                  aria-label="Filter by Element"
                  value={elementFilter}
                  onChange={(e) => setElementFilter(e.target.value)}
                  className="h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                >
                  <option value="ALL">All Elements</option>
                  {Object.keys(ELEMENT_COLORS).map((el) => (
                    <option key={el} value={el}>
                      {el}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredSpecies.map((sp) => {
                  const caught = saveState.caughtSpecies.includes(sp.key);
                  const seen = caught || saveState.seenSpecies.includes(sp.key);
                  const ab = getSpeciesAbility(sp.key);
                  return (
                    <div
                      key={sp.key}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 flex gap-3"
                    >
                      <CreaturePortrait speciesKey={sp.key} size={52} className={seen ? '' : 'opacity-40 grayscale'} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                            #{String(sp.id).padStart(2, '0')} {sp.name}
                          </span>
                          <span
                            className={`text-[10px] font-mono font-bold ${
                              caught ? 'text-emerald-500' : seen ? 'text-sky-500' : 'text-slate-400'
                            }`}
                          >
                            {caught ? 'CAUGHT' : seen ? 'SEEN' : 'UNSEEN'}
                          </span>
                        </div>
                        <p className="text-[10px] font-mono text-slate-500 mt-0.5 truncate">
                          {sp.elements.join(' · ')} · {ab.name}
                          {sp.rarity ? ` · ${sp.rarity.toUpperCase()}` : ''}
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">{sp.entry}</p>
                        {sp.evolution && (
                          <p className="text-[10px] font-mono text-amber-600 dark:text-amber-400 mt-1">
                            Evo:{' '}
                            {sp.evolution.trigger === 'level'
                              ? `Lv.${sp.evolution.level}`
                              : sp.evolution.trigger === 'stone'
                                ? sp.evolution.stoneId
                                : `Bond ${sp.evolution.minBond}+`}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'map' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {Object.entries(BADGE_DETAILS).map(([id, badge]) => {
                  const earned = saveState.badges.includes(id);
                  return (
                    <div
                      key={id}
                      className={`rounded-2xl border p-3.5 ${
                        earned
                          ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/30'
                          : 'border-slate-200 dark:border-slate-800 opacity-65'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-3.5 h-3.5 rounded-full shrink-0" style={{ backgroundColor: badge.color }} />
                        <p className="text-xs font-extrabold text-slate-900 dark:text-white">{badge.name}</p>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">{badge.unlockText}</p>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {Object.values(REGION_ZONES)
                  .filter((z) => !z.isInterior)
                  .map((z) => {
                    const current = saveState.currentZone === z.id;
                    const lockChecks: Record<string, string | undefined> = {
                      ironpeak_city: 'verdant_badge',
                      whispering_grotto: 'verdant_badge',
                      voltspire_city: 'monolith_badge',
                      tidecrest_port: 'dynamo_badge',
                      abyssal_cavern: 'tidecrest_badge',
                      cinderforge_town: 'tidecrest_badge',
                      frostveil_village: 'embercrest_badge',
                      sunlit_altar: 'embercrest_badge',
                      duskvale_city: 'glacier_badge',
                      starlight_hollow: 'glacier_badge',
                      skycrown_citadel: 'eclipse_badge',
                      astral_summit: 'skycrown_badge',
                    };
                    const reqBadge = lockChecks[z.id];
                    const locked = Boolean(reqBadge && !saveState.badges.includes(reqBadge));
                    return (
                      <div
                        key={z.id}
                        className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                          current
                            ? 'border-red-500 bg-red-50/40 dark:bg-red-950/20'
                            : z.isMysterious
                              ? 'border-violet-500/50 bg-violet-950/10 dark:bg-violet-950/25'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'
                        }`}
                      >
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wider text-amber-500">
                            {z.isMysterious
                              ? 'Mysterious Place'
                              : z.isWildArea
                                ? 'Wild Area'
                                : 'Town / City / Route'}
                            {z.recommendedLv ? ` · ${z.recommendedLv}` : ''}
                          </p>
                          <h4 className="text-sm font-extrabold text-slate-900 dark:text-white mt-0.5">{z.name}</h4>
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{z.subtitle}</p>
                        </div>
                        <button
                          type="button"
                          disabled={current || locked}
                          onClick={() => {
                            onTravelZone(z.id, 0, z.isMysterious ? 15 : z.isWildArea ? 26 : 12);
                            onClose();
                          }}
                          className="w-full min-h-[42px] py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold disabled:opacity-40"
                        >
                          {current
                            ? 'Current Location'
                            : locked && reqBadge
                              ? `Needs ${BADGE_DETAILS[reqBadge]?.name ?? reqBadge}`
                              : 'Fast Travel'}
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Difficulty & Audio Settings */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-4">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Difficulty & Gameplay Balance
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Adjust rival AI tactics, damage balance, and reward multipliers anytime.
                  </p>
                  <div className="grid grid-cols-3 gap-2 mt-2.5">
                    {(['story', 'standard', 'master'] as DifficultyLevel[]).map((dKey) => {
                      const cfg = DIFFICULTY_CONFIGS[dKey];
                      const active = saveState.difficulty === dKey;
                      return (
                        <button
                          key={dKey}
                          type="button"
                          onClick={() => {
                            playSfx('click');
                            onUpdateState((prev) => ({ ...prev, difficulty: dKey }));
                            setFeedback(`Difficulty switched to ${cfg.label}!`);
                          }}
                          className={`min-h-[44px] p-2.5 rounded-xl border text-left ${
                            active
                              ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/35 text-slate-900 dark:text-white'
                              : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          <p className="text-xs font-extrabold">{cfg.label}</p>
                          <p className="text-[10px] leading-tight mt-0.5">{cfg.rewardMult}× Rewards</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Audio · Music, Sound Effects & Voice
                  </h3>

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Background Music (Overworld & Battles)
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdatePrefs((p) => ({ ...p, musicEnabled: !p.musicEnabled }))}
                      className={`min-h-[38px] px-3 rounded-xl text-xs font-bold ${
                        prefs.musicEnabled
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {prefs.musicEnabled ? 'Music On' : 'Muted'}
                    </button>
                  </div>
                  <input
                    type="range"
                    aria-label="Music Volume"
                    min={0}
                    max={1}
                    step={0.05}
                    value={prefs.musicVolume}
                    onChange={(e) => onUpdatePrefs((p) => ({ ...p, musicVolume: Number(e.target.value) }))}
                    className="w-full accent-amber-500"
                  />

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Battle & Menu Sound Effects
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdatePrefs((p) => ({ ...p, sfxEnabled: !p.sfxEnabled }))}
                      className={`min-h-[38px] px-3 rounded-xl text-xs font-bold ${
                        prefs.sfxEnabled
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {prefs.sfxEnabled ? 'SFX On' : 'Muted'}
                    </button>
                  </div>
                  <input
                    type="range"
                    aria-label="Sound Effects Volume"
                    min={0}
                    max={1}
                    step={0.05}
                    value={prefs.sfxVolume}
                    onChange={(e) => onUpdatePrefs((p) => ({ ...p, sfxVolume: Number(e.target.value) }))}
                    className="w-full accent-amber-500"
                  />

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Character Voice Acting
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdatePrefs((p) => ({ ...p, voiceEnabled: !p.voiceEnabled }))}
                      className={`min-h-[38px] px-3 rounded-xl text-xs font-bold ${
                        prefs.voiceEnabled
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {prefs.voiceEnabled ? 'Voice On' : 'Voice Off'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Local Save/Load Slots + Session Controls */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <HardDrive className="w-4 h-4 text-sky-500" />
                      <span>Local Save & Load Slots</span>
                    </h3>
                    <p className="text-xs text-slate-500">
                      Auto-save updates continuously. Store up to 3 manual snapshots here or use Cloud Vault.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('vault')}
                    className="min-h-[38px] px-3 rounded-xl bg-sky-600 text-white text-xs font-bold shrink-0"
                  >
                    Cloud Vault
                  </button>
                </div>

                <div className="space-y-2.5">
                  {[1, 2, 3].map((slotIdx) => {
                    const slotId = `local_slot_${slotIdx}`;
                    const existing = localSlots.find((s) => s.slotId === slotId);
                    return (
                      <div
                        key={slotId}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                            Slot {slotIdx} {existing ? `· ${existing.zoneName}` : '· Empty'}
                          </p>
                          <p className="text-[11px] font-mono text-slate-500">
                            {existing
                              ? `${existing.badgesCount}/8 Badges · ${Math.floor(existing.playTimeSec / 60)}m · ${
                                  DIFFICULTY_CONFIGS[existing.difficulty]?.label
                                }`
                              : 'No snapshot stored'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onSaveLocalSlot(slotIdx);
                              setFeedback(`Saved Snapshot to Slot ${slotIdx}!`);
                            }}
                            className="min-h-[36px] px-3 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold"
                          >
                            Save
                          </button>
                          {existing && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  onLoadLocalSlot(existing);
                                  onClose();
                                }}
                                className="min-h-[36px] px-3 rounded-lg bg-amber-500 text-slate-950 text-xs font-extrabold"
                              >
                                Load
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteLocalSlot(existing.slotId)}
                                className="min-h-[36px] px-2.5 rounded-lg border border-red-400/50 text-red-500 text-xs font-bold"
                              >
                                Clear
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onUpdatePrefs((p) => ({ ...p, darkMode: !p.darkMode }))}
                    className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold"
                  >
                    Theme: {prefs.darkMode ? 'Dark Mode' : 'Light Mode'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onReturnToTitle();
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl bg-red-600/15 text-red-600 dark:text-red-400 border border-red-500/30 text-xs font-bold"
                  >
                    Return to Title Screen
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'analytics' && (
            <AnalyticsDashboard
              saveState={saveState}
              events={telemetryEvents}
              onLogReportExport={onLogReportExport}
            />
          )}

          {tab === 'vault' && (
            <EncryptedCloudVault
              user={user}
              isOnline={isOnline}
              cloudSaves={cloudSaves}
              vaultAssets={vaultAssets}
              trainerName={saveState.trainerName}
              onSignIn={onSignIn}
              onSaveToCloud={onSaveToCloud}
              onLoadCloudSave={onLoadCloudSave}
              onDeleteCloudSave={onDeleteCloudSave}
              onUploadVaultFile={onUploadVaultFile}
              onDeleteVaultAsset={onDeleteVaultAsset}
              onExportEncryptedBackup={onExportEncryptedBackup}
            />
          )}
        </div>
      </div>
    </div>
  );
};
