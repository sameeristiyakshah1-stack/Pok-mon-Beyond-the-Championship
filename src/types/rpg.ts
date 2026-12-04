export type LanguageCode = 'en' | 'ja' | 'es' | 'fr';

export type ElementType =
  | 'Flora'
  | 'Pyro'
  | 'Hydro'
  | 'Volt'
  | 'Terra'
  | 'Iron'
  | 'Aero'
  | 'Frost'
  | 'Umbra'
  | 'Astral'
  | 'Drake'
  | 'Brawler'
  | 'Neutral';

export type BodyShape =
  | 'biped'
  | 'quadruped'
  | 'avian'
  | 'serpent'
  | 'armored'
  | 'floating'
  | 'drake'
  | 'flora';

export type StatusCondition = 'none' | 'paralyzed' | 'burned' | 'poisoned' | 'asleep';

export type MoveCategory = 'physical' | 'special' | 'status';

export interface MoveDef {
  id: string;
  name: string;
  element: ElementType;
  category: MoveCategory;
  power: number;
  accuracy: number;
  maxPp: number;
  description: string;
  vfx: 'lunge' | 'projectile' | 'burst' | 'buff';
  statBoost?: { stat: 'atk' | 'def' | 'spd'; stages: number };
  statusInflict?: { condition: StatusCondition; chance: number };
}

export interface CreatureMoveSlot {
  moveId: string;
  pp: number;
  maxPp: number;
}

export type StoneItemKey = 'emberStone' | 'tideStone' | 'voltStone' | 'terraStone';

export interface EvolutionRule {
  trigger: 'level' | 'stone' | 'bond';
  level?: number;
  stoneId?: StoneItemKey;
  minBond?: number;
  targetKey: string;
}

export type CreatureRarity = 'common' | 'uncommon' | 'rare' | 'mythical' | 'legendary';

export type DifficultyLevel = 'story' | 'standard' | 'master';

export type AbilityId =
  | 'volt_surge'
  | 'solar_blaze'
  | 'tidal_current'
  | 'verdant_bloom'
  | 'iron_carapace'
  | 'static_coat'
  | 'swift_gale'
  | 'frost_armor'
  | 'shadow_veil'
  | 'champion_spirit';

export interface AbilityDef {
  id: AbilityId;
  name: string;
  description: string;
}

export interface QuestDef {
  id: string;
  title: string;
  giver: string;
  category: 'story' | 'side' | 'partner';
  description: string;
  goalLabel: string;
  targetCount: number;
  rewardCredits: number;
  rewardBag?: Partial<BagInventory>;
  recommendedRegion: string;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  category: 'exploration' | 'battle' | 'collection' | 'bond';
  target: number;
  rewardCredits: number;
  rewardBag?: Partial<BagInventory>;
}

export interface ChallengeDef {
  id: string;
  title: string;
  description: string;
  target: number;
  rewardCredits: number;
  rewardBag?: Partial<BagInventory>;
}

export interface StoryChapterDef {
  chapter: number;
  title: string;
  subtitle: string;
  summary: string;
  partnerGrowthNote: string;
}

export interface LocalSaveSlotMeta {
  slotId: string;
  slotName: string;
  zoneName: string;
  badgesCount: number;
  playTimeSec: number;
  difficulty: DifficultyLevel;
  updatedAt: string;
  state: GameSaveState;
}

export interface CreatureSpecies {
  id: number;
  key: string;
  name: string;
  rarity?: CreatureRarity;
  abilityId?: AbilityId;
  elements: ElementType[];
  bodyShape: BodyShape;
  scale: number;
  palette: {
    primary: string;
    secondary: string;
    accent: string;
    eye: string;
  };
  baseStats: {
    hp: number;
    atk: number;
    def: number;
    spAtk: number;
    spDef: number;
    spd: number;
  };
  catchRate: number;
  evolution?: EvolutionRule;
  learnset: { level: number; moveId: string }[];
  entry: string;
}

export interface CreatureInstance {
  uid: string;
  speciesKey: string;
  nickname?: string;
  level: number;
  xp: number;
  nextLevelXp: number;
  currentHp: number;
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
  status: StatusCondition;
  bond: number;
  moves: CreatureMoveSlot[];
  caughtZone: string;
  caughtAt: string;
}

export interface BagInventory {
  captureOrb: number;
  greatOrb: number;
  ultraOrb: number;
  wildOrb: number;
  vitaPotion: number;
  superVita: number;
  hyperVita: number;
  cureAll: number;
  emberStone: number;
  tideStone: number;
  voltStone: number;
  terraStone: number;
}

export type RegionZoneId =
  | 'dawnleaf_village'
  | 'sunpath_route'
  | 'petalwind_town'
  | 'emerald_wildlands'
  | 'ironpeak_city'
  | 'voltspire_city'
  | 'tidecrest_port'
  | 'cinderforge_town'
  | 'frostveil_village'
  | 'duskvale_city'
  | 'skycrown_citadel'
  | 'whispering_grotto'
  | 'starlight_hollow'
  | 'sunlit_altar'
  | 'abyssal_cavern'
  | 'astral_summit'
  | 'house_player'
  | 'house_alder_lab'
  | 'house_cottage'
  | 'interior_sanctuary'
  | 'gym_verdant'
  | 'gym_monolith'
  | 'gym_dynamo'
  | 'gym_tidecrest'
  | 'gym_embercrest'
  | 'gym_glacier'
  | 'gym_eclipse'
  | 'gym_skycrown';

export type WeatherType = 'clear' | 'rain' | 'storm' | 'breeze' | 'starlight';

export type MovementMode = 'walk' | 'sprint' | 'cycle' | 'aqua_cycle';

export interface ZoneNpcDef {
  id: string;
  name: string;
  role: 'mentor' | 'rival' | 'gym_leader' | 'healer' | 'shopkeeper' | 'trainer' | 'villager';
  x: number;
  z: number;
  jacketColor: string;
  dialogue: string;
  badgeId?: string;
  requiresBadge?: string;
  requiresBadgesCount?: number;
  team?: { speciesKey: string; level: number }[];
  rewardCredits?: number;
  giftItem?: Partial<BagInventory>;
  giftCredits?: number;
}

export interface ZonePortalDef {
  id: string;
  label: string;
  x: number;
  z: number;
  targetZone: RegionZoneId;
  targetX: number;
  targetZ: number;
  requiresBadge?: string;
  requiresBadgesCount?: number;
}

export interface ZoneItemPodDef {
  id: string;
  x: number;
  z: number;
  label: string;
  reward: Partial<BagInventory>;
  credits?: number;
}

export interface StaticEncounterDef {
  id: string;
  speciesKey: string;
  level: number;
  x: number;
  z: number;
  title: string;
  battleCry: string;
  rarity: 'rare' | 'mythical' | 'legendary';
  requiresBadge?: string;
  requiresBadgesCount?: number;
}

export interface RegionZoneDef {
  id: RegionZoneId;
  name: string;
  subtitle: string;
  isWildArea: boolean;
  isInterior?: boolean;
  isMysterious?: boolean;
  recommendedLv?: string;
  halfSize: number;
  groundColor: string;
  pathColor: string;
  accentColor: string;
  skyColor: string;
  fogDensity: number;
  waterRects: { minX: number; maxX: number; minZ: number; maxZ: number }[];
  grassZones: { minX: number; maxX: number; minZ: number; maxZ: number; minLv?: number; maxLv?: number }[];
  buildings: {
    name: string;
    x: number;
    z: number;
    w: number;
    d: number;
    h: number;
    color: string;
    isStadium?: boolean;
    interiorZone?: RegionZoneId;
  }[];
  npcs: ZoneNpcDef[];
  portals: ZonePortalDef[];
  itemPods: ZoneItemPodDef[];
  staticEncounters?: StaticEncounterDef[];
  wildPool: { speciesKey: string; minLv: number; maxLv: number; weatherBoost?: WeatherType; weight?: number }[];
}

export type MentorPhilosophy = 'instinct' | 'tactics' | 'harmony';

export interface GameSaveState {
  version: 2;
  trainerName: string;
  jacketColor: string;
  hairColor: string;
  starterKey: string;
  philosophy: MentorPhilosophy;
  philosophyScores: Record<MentorPhilosophy, number>;
  difficulty: DifficultyLevel;
  currentZone: RegionZoneId;
  playerX: number;
  playerZ: number;
  weather: WeatherType;
  badges: string[];
  maxCaptureLevel: number;
  roadCycleUnlocked: boolean;
  aquaCycleUnlocked: boolean;
  defeatedTrainers: string[];
  collectedPods: string[];
  storyFlags: string[];
  seenSpecies: string[];
  caughtSpecies: string[];
  visitedZones: RegionZoneId[];
  unlockedAchievements: string[];
  claimedAchievements: string[];
  claimedQuests: string[];
  claimedChallenges: string[];
  noItemWins: number;
  superEffectiveHits: number;
  catchStreak: number;
  bestCatchStreak: number;
  masterWins: number;
  partnerMilestones: number[];
  party: CreatureInstance[];
  storageBox: CreatureInstance[];
  bag: BagInventory;
  credits: number;
  battlesWon: number;
  battlesLost: number;
  playTimeSec: number;
  lastSavedAt: string;
}

export type TrainerArchetype = 'ace_striker' | 'aura_scholar';
export type MentorStyle = 'instinct' | 'tactical' | 'bond';

export interface CloudSaveRecord {
  saveId: string;
  ownerId: string;
  slotName: string;
  zoneName: string;
  badgesCount: number;
  playTimeSec: number;
  isEncrypted: boolean;
  encryptedPayload: string;
  iv: string;
  salt: string;
  checksum: string;
  updatedAt?: string;
  createdAt?: string;
}

export interface VaultAssetRecord {
  assetId: string;
  ownerId: string;
  fileName: string;
  mimeType: string;
  category: 'save_backup' | 'battle_log' | 'strategy_note' | 'export_report';
  byteSize: number;
  encryptedContent: string;
  iv: string;
  salt: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface TelemetryEventRecord {
  eventId: string;
  ownerId: string;
  eventType: 'battle_win' | 'battle_loss' | 'catch' | 'mentor_choice' | 'gym_badge' | 'zone_visit';
  zoneId: string;
  pokemonType: string;
  mentorStyle: MentorStyle;
  xpGained: number;
  durationSec: number;
  createdAt?: string;
}

export interface TrainerNotificationRecord {
  notifId: string;
  ownerId: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'urgent';
  read: boolean;
  createdAt?: string;
}

