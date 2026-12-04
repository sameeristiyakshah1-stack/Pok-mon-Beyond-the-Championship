import type {
  AbilityDef,
  AbilityId,
  AchievementDef,
  ChallengeDef,
  DifficultyLevel,
  GameSaveState,
  QuestDef,
  StoryChapterDef,
} from '../types/rpg';

export const ABILITIES_CATALOG: Record<AbilityId, AbilityDef> = {
  volt_surge: {
    id: 'volt_surge',
    name: 'Volt Surge',
    description: 'Boosts Volt move power by 30% when HP drops below 50%.',
  },
  solar_blaze: {
    id: 'solar_blaze',
    name: 'Solar Blaze',
    description: 'Boosts Pyro power by 25% (35% under clear or starlight skies).',
  },
  tidal_current: {
    id: 'tidal_current',
    name: 'Tidal Current',
    description: 'Boosts Hydro power by 25% and steadies defenses during Rain.',
  },
  verdant_bloom: {
    id: 'verdant_bloom',
    name: 'Verdant Bloom',
    description: 'Boosts Flora power by 20% and regenerates 8% HP at turn end.',
  },
  iron_carapace: {
    id: 'iron_carapace',
    name: 'Iron Carapace',
    description: 'Reduces incoming physical move damage by 18% and blunts crits.',
  },
  static_coat: {
    id: 'static_coat',
    name: 'Static Coat',
    description: '25% chance to paralyze attackers on physical contact moves.',
  },
  swift_gale: {
    id: 'swift_gale',
    name: 'Swift Gale',
    description: 'Grants +18% effective Speed in turn order and +20% Aero damage.',
  },
  frost_armor: {
    id: 'frost_armor',
    name: 'Frost Armor',
    description: 'Reduces incoming Pyro & Brawler damage by 18% and boosts Frost by 20%.',
  },
  shadow_veil: {
    id: 'shadow_veil',
    name: 'Shadow Veil',
    description: 'Raises critical hit chance by +10% and powers up Umbra/Astral moves.',
  },
  champion_spirit: {
    id: 'champion_spirit',
    name: 'Champion Spirit',
    description: 'Scales all move damage up to +25% and critical chance with Partner Bond.',
  },
};

export interface DifficultyConfig {
  id: DifficultyLevel;
  label: string;
  tagline: string;
  enemyLevelMult: number;
  enemyDamageMult: number;
  rewardMult: number;
  captureBonus: number;
  smartAi: boolean;
}

export const DIFFICULTY_CONFIGS: Record<DifficultyLevel, DifficultyConfig> = {
  story: {
    id: 'story',
    label: 'Story & Explore',
    tagline: 'Relaxed levels, +12% catch luck, approachable gym pace.',
    enemyLevelMult: 0.9,
    enemyDamageMult: 0.85,
    rewardMult: 0.9,
    captureBonus: 1.12,
    smartAi: false,
  },
  standard: {
    id: 'standard',
    label: 'League Standard',
    tagline: 'Balanced Gym progression, type-aware AI, 1.0× rewards.',
    enemyLevelMult: 1.0,
    enemyDamageMult: 1.0,
    rewardMult: 1.0,
    captureBonus: 1.0,
    smartAi: true,
  },
  master: {
    id: 'master',
    label: 'Grand Master',
    tagline: 'Lv.+15% rivals, tactical AI targeting, 1.45× Credits & XP.',
    enemyLevelMult: 1.15,
    enemyDamageMult: 1.15,
    rewardMult: 1.45,
    captureBonus: 0.96,
    smartAi: true,
  },
};

export const STORY_CHAPTERS: StoryChapterDef[] = [
  {
    chapter: 1,
    title: 'Chapter 1 · Echoes of the World Crown',
    subtitle: 'Dawnleaf Village → Petalwind Gym',
    summary:
      'Having earned recognition across the World Coronation circuit, you step into Aurelia alongside mentor Grand Master Kael to raise a fresh squad from scratch.',
    partnerGrowthNote: 'Build early trust with your lead partner and earn your first Verdant Badge.',
  },
  {
    chapter: 2,
    title: 'Chapter 2 · New Rivals & Rising Tempo',
    subtitle: 'Emerald Wildlands → Monolith & Dynamo Gyms',
    summary:
      'Rival Vex pushes your tactical instincts to the limit while Ironpeak and Voltspire test whether speed or steel carries the day.',
    partnerGrowthNote: 'Reaching Bond 40 awakens Partner Resonance and unlocks advanced evolutions.',
  },
  {
    chapter: 3,
    title: 'Chapter 3 · Shrines Beneath Storm & Tide',
    subtitle: 'Tidecrest & Cinderforge → Hidden Grottos',
    summary:
      'Mastering the Aqua-Cycle unveils sunken Abyssal chambers, Whispering Grotto, and the volcanic Sunlit Altar where ancient guardians stir.',
    partnerGrowthNote: 'Your lead partner learns to channel weather currents and hidden ability surges.',
  },
  {
    chapter: 4,
    title: 'Chapter 4 · Eclipse Before the Summit',
    subtitle: 'Frostveil & Duskvale → Starlight Hollow',
    summary:
      'Subzero blizzards and twilight illusions stand between you and the final eight-badge threshold at Skycrown Citadel.',
    partnerGrowthNote: 'Partner Bond 70+ amplifies Champion Spirit critical strikes in clutch matches.',
  },
  {
    chapter: 5,
    title: 'Chapter 5 · Life After the World Crown',
    subtitle: 'Grand Master Finals & Post-Crown Trials',
    summary:
      'The title is only the beginning. Defend your Aurelia Crown against Champion Challenger Lyra, Rival Vex’s final rematch, and Legendary Aetherion.',
    partnerGrowthNote: 'Bond 95+ unlocks Master Resonance—peak synergy with your lifelong partner.',
  },
];

export const QUESTS_CATALOG: QuestDef[] = [
  {
    id: 'quest_alder_survey',
    title: "Alder's Field Index",
    giver: 'Professor Alder',
    category: 'side',
    description: 'Survey Aurelia’s ecosystems by catching at least 5 distinct creature species.',
    goalLabel: 'Distinct Species Caught',
    targetCount: 5,
    rewardCredits: 900,
    rewardBag: { greatOrb: 4, superVita: 2 },
    recommendedRegion: 'Dawnleaf · Sunpath Route 1',
  },
  {
    id: 'quest_route_challengers',
    title: 'Road to Readiness',
    giver: 'Grand Master Kael',
    category: 'story',
    description: 'Win 5 battles across Aurelia routes and gyms to sharpen your battle tempo.',
    goalLabel: 'Battles Won',
    targetCount: 5,
    rewardCredits: 1000,
    rewardBag: { captureOrb: 5, hyperVita: 1 },
    recommendedRegion: 'Sunpath Route · Petalwind',
  },
  {
    id: 'quest_partner_bond_40',
    title: 'Partner Resonance Trial',
    giver: 'Grand Master Kael',
    category: 'partner',
    description: 'Grow your lead partner’s Bond to 40+ through victories, leveling, and mentorship talks.',
    goalLabel: 'Lead Partner Bond',
    targetCount: 40,
    rewardCredits: 1400,
    rewardBag: { ultraOrb: 2, voltStone: 1 },
    recommendedRegion: 'Any Region',
  },
  {
    id: 'quest_sanctuary_collector',
    title: 'Aurelia Supply Scout',
    giver: 'Quartermaster Sol',
    category: 'side',
    description: 'Locate and open 5 supply pods tucked behind cottages, lakes, and mountain cliffs.',
    goalLabel: 'Supply Pods Collected',
    targetCount: 5,
    rewardCredits: 1200,
    rewardBag: { wildOrb: 4, cureAll: 3 },
    recommendedRegion: 'Towns & Emerald Wildlands',
  },
  {
    id: 'quest_hidden_grottos',
    title: 'Echoes in the Mist',
    giver: 'Research Aide Maya',
    category: 'side',
    description: 'Discover both hidden mythical sanctuaries: Whispering Grotto and Starlight Hollow.',
    goalLabel: 'Hidden Sanctuaries Visited',
    targetCount: 2,
    rewardCredits: 2400,
    rewardBag: { ultraOrb: 4, hyperVita: 3 },
    recommendedRegion: 'Wildlands SW · Duskvale SW',
  },
  {
    id: 'quest_elemental_dex',
    title: 'Regional Collector',
    giver: 'Professor Alder',
    category: 'side',
    description: 'Register 18 distinct Aurelia creatures in your Creaturepedia.',
    goalLabel: 'Species Caught',
    targetCount: 18,
    rewardCredits: 2800,
    rewardBag: { emberStone: 1, tideStone: 1, ultraOrb: 3 },
    recommendedRegion: 'All Aurelia Zones',
  },
  {
    id: 'quest_legendary_awakening',
    title: 'Shrine Guardian Accord',
    giver: 'Oracle Vesper',
    category: 'story',
    description: 'Capture at least one Legendary Guardian (Solaryx, Abyssion, or Aetherion).',
    goalLabel: 'Legendary Guardians Caught',
    targetCount: 1,
    rewardCredits: 4500,
    rewardBag: { ultraOrb: 6, hyperVita: 4 },
    recommendedRegion: 'Sunlit Altar · Abyssal Cavern · Astral Summit',
  },
  {
    id: 'quest_world_crown_epilogue',
    title: 'Beyond the World Crown',
    giver: 'Grand Master Kael',
    category: 'partner',
    description: 'Claim the Grand Master Crown and elevate your lead partner’s Bond to 85+.',
    goalLabel: 'Crown + Partner Bond 85',
    targetCount: 2,
    rewardCredits: 8000,
    rewardBag: { ultraOrb: 8, hyperVita: 5, terraStone: 1 },
    recommendedRegion: 'Skycrown Citadel',
  },
];

export const CHALLENGES_CATALOG: ChallengeDef[] = [
  {
    id: 'chal_no_item_wins',
    title: 'Clean Victory Tactician',
    description: 'Win 3 battles without using any healing potions in battle.',
    target: 3,
    rewardCredits: 1100,
    rewardBag: { greatOrb: 4, superVita: 2 },
  },
  {
    id: 'chal_super_effective',
    title: 'Elemental Exploitation',
    description: 'Land 12 Super Effective elemental strikes in combat.',
    target: 12,
    rewardCredits: 1300,
    rewardBag: { ultraOrb: 3, cureAll: 3 },
  },
  {
    id: 'chal_catch_streak',
    title: 'Precision Orb Streak',
    description: 'Achieve 3 successful catches in a row without a failed throw.',
    target: 3,
    rewardCredits: 1200,
    rewardBag: { wildOrb: 4, ultraOrb: 2 },
  },
  {
    id: 'chal_master_wins',
    title: 'Grand Master Contender',
    description: 'Win 3 battles on Grand Master difficulty mode.',
    target: 3,
    rewardCredits: 2200,
    rewardBag: { ultraOrb: 5, hyperVita: 3 },
  },
  {
    id: 'chal_four_badges',
    title: 'Halfway Sovereign',
    description: 'Collect 4 Stadium Gym Badges to unlock the Aqua-Cycle.',
    target: 4,
    rewardCredits: 2500,
    rewardBag: { tideStone: 1, ultraOrb: 4 },
  },
  {
    id: 'chal_eight_badges',
    title: 'Eight Stadium Conqueror',
    description: 'Collect all 8 Aurelia Gym Badges.',
    target: 8,
    rewardCredits: 6000,
    rewardBag: { ultraOrb: 6, hyperVita: 5 },
  },
];

export const ACHIEVEMENTS_CATALOG: AchievementDef[] = [
  {
    id: 'ach_first_catch',
    title: 'First Aurelia Companion',
    description: 'Catch your first wild creature beyond your starter.',
    category: 'collection',
    target: 2,
    rewardCredits: 500,
    rewardBag: { captureOrb: 5 },
  },
  {
    id: 'ach_first_badge',
    title: 'Stadium Debut',
    description: 'Earn your very first Aurelia Gym Badge.',
    category: 'battle',
    target: 1,
    rewardCredits: 800,
    rewardBag: { greatOrb: 3, superVita: 2 },
  },
  {
    id: 'ach_field_scout',
    title: 'Field Researcher',
    description: 'Catch 10 distinct species across Aurelia.',
    category: 'collection',
    target: 10,
    rewardCredits: 1500,
    rewardBag: { wildOrb: 4, ultraOrb: 2 },
  },
  {
    id: 'ach_explorer_12',
    title: 'Horizon Pathfinder',
    description: 'Visit 10 different Aurelia towns, routes, interiors, or shrines.',
    category: 'exploration',
    target: 10,
    rewardCredits: 1600,
    rewardBag: { ultraOrb: 3, cureAll: 3 },
  },
  {
    id: 'ach_collector_25',
    title: 'Master Naturalist',
    description: 'Register 25 distinct species in your Creaturepedia.',
    category: 'collection',
    target: 25,
    rewardCredits: 3200,
    rewardBag: { emberStone: 1, voltStone: 1, ultraOrb: 4 },
  },
  {
    id: 'ach_four_badges',
    title: 'Mid-League Ace',
    description: 'Collect 4 Gym Badges across the region.',
    category: 'battle',
    target: 4,
    rewardCredits: 2200,
    rewardBag: { ultraOrb: 3, hyperVita: 2 },
  },
  {
    id: 'ach_eight_badges',
    title: 'Finalist Qualifier',
    description: 'Conquer all 8 Aurelia Stadium Leaders.',
    category: 'battle',
    target: 8,
    rewardCredits: 5500,
    rewardBag: { ultraOrb: 6, hyperVita: 4 },
  },
  {
    id: 'ach_champion',
    title: 'Grand Master of Aurelia',
    description: 'Defeat Grand Master Kael and earn the Grand Master Crown.',
    category: 'battle',
    target: 1,
    rewardCredits: 10000,
    rewardBag: { ultraOrb: 10, hyperVita: 6 },
  },
  {
    id: 'ach_legendary_tamer',
    title: 'Myth & Legend Keeper',
    description: 'Capture a Mythical or Legendary guardian in its secret shrine.',
    category: 'collection',
    target: 1,
    rewardCredits: 4000,
    rewardBag: { ultraOrb: 5, hyperVita: 4 },
  },
  {
    id: 'ach_unbreakable_bond',
    title: 'Unbreakable Bond',
    description: 'Raise any party partner’s Bond level to 90+.',
    category: 'bond',
    target: 90,
    rewardCredits: 3500,
    rewardBag: { ultraOrb: 5, terraStone: 1 },
  },
];

const LEGENDARY_OR_MYTHICAL_KEYS = new Set(['sylphora', 'luminyx', 'solaryx', 'abyssion', 'aetherion', 'chronolux']);
const LEGENDARY_ONLY_KEYS = new Set(['solaryx', 'abyssion', 'aetherion']);
const GYM_BADGE_SET = new Set([
  'verdant_badge',
  'monolith_badge',
  'dynamo_badge',
  'tidecrest_badge',
  'embercrest_badge',
  'glacier_badge',
  'eclipse_badge',
  'skycrown_badge',
]);

export function getQuestProgress(qId: string, s: GameSaveState): number {
  const leadBond = s.party[0]?.bond ?? 0;
  const legendaryCaughtCount = s.caughtSpecies.filter((k) => LEGENDARY_ONLY_KEYS.has(k)).length;
  switch (qId) {
    case 'quest_alder_survey':
      return s.caughtSpecies.length;
    case 'quest_route_challengers':
      return s.battlesWon;
    case 'quest_partner_bond_40':
      return leadBond;
    case 'quest_sanctuary_collector':
      return s.collectedPods.length;
    case 'quest_hidden_grottos':
      return ['whispering_grotto', 'starlight_hollow'].filter((z) => s.visitedZones.includes(z as never)).length;
    case 'quest_elemental_dex':
      return s.caughtSpecies.length;
    case 'quest_legendary_awakening':
      return legendaryCaughtCount;
    case 'quest_world_crown_epilogue':
      return (s.badges.includes('grand_master_crown') ? 1 : 0) + (leadBond >= 85 ? 1 : 0);
    default:
      return 0;
  }
}

export function getChallengeProgress(cId: string, s: GameSaveState): number {
  const gymCount = s.badges.filter((b) => GYM_BADGE_SET.has(b)).length;
  switch (cId) {
    case 'chal_no_item_wins':
      return s.noItemWins;
    case 'chal_super_effective':
      return s.superEffectiveHits;
    case 'chal_catch_streak':
      return s.bestCatchStreak;
    case 'chal_master_wins':
      return s.masterWins;
    case 'chal_four_badges':
      return gymCount;
    case 'chal_eight_badges':
      return gymCount;
    default:
      return 0;
  }
}

export function getAchievementProgress(aId: string, s: GameSaveState): number {
  const gymCount = s.badges.filter((b) => GYM_BADGE_SET.has(b)).length;
  const maxBond = Math.max(0, ...s.party.map((p) => p.bond), ...s.storageBox.map((p) => p.bond));
  switch (aId) {
    case 'ach_first_catch':
      return s.caughtSpecies.length;
    case 'ach_first_badge':
      return gymCount;
    case 'ach_field_scout':
      return s.caughtSpecies.length;
    case 'ach_explorer_12':
      return s.visitedZones.length;
    case 'ach_collector_25':
      return s.caughtSpecies.length;
    case 'ach_four_badges':
      return gymCount;
    case 'ach_eight_badges':
      return gymCount;
    case 'ach_champion':
      return s.badges.includes('grand_master_crown') ? 1 : 0;
    case 'ach_legendary_tamer':
      return s.caughtSpecies.some((k) => LEGENDARY_OR_MYTHICAL_KEYS.has(k)) ? 1 : 0;
    case 'ach_unbreakable_bond':
      return maxBond;
    default:
      return 0;
  }
}

export function getCurrentStoryChapter(s: GameSaveState): StoryChapterDef {
  const gymCount = s.badges.filter((b) => GYM_BADGE_SET.has(b)).length;
  if (s.badges.includes('grand_master_crown') || gymCount >= 8) return STORY_CHAPTERS[4];
  if (gymCount >= 6) return STORY_CHAPTERS[3];
  if (gymCount >= 3) return STORY_CHAPTERS[2];
  if (gymCount >= 1) return STORY_CHAPTERS[1];
  return STORY_CHAPTERS[0];
}
