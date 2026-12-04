import type {
  AbilityDef,
  AbilityId,
  BagInventory,
  CreatureInstance,
  CreatureSpecies,
  DifficultyLevel,
  ElementType,
  MoveDef,
  StatusCondition,
} from '../types/rpg';
import { ABILITIES_CATALOG, DIFFICULTY_CONFIGS } from './progression';

export const ELEMENT_COLORS: Record<ElementType, { hex: string; text: string }> = {
  Flora: { hex: '#16A34A', text: 'text-emerald-600 dark:text-emerald-400' },
  Pyro: { hex: '#EA580C', text: 'text-orange-600 dark:text-orange-400' },
  Hydro: { hex: '#0284C7', text: 'text-sky-600 dark:text-sky-400' },
  Volt: { hex: '#EAB308', text: 'text-amber-500 dark:text-amber-300' },
  Terra: { hex: '#A16207', text: 'text-yellow-700 dark:text-yellow-400' },
  Iron: { hex: '#64748B', text: 'text-slate-600 dark:text-slate-300' },
  Aero: { hex: '#6366F1', text: 'text-indigo-500 dark:text-indigo-300' },
  Frost: { hex: '#06B6D4', text: 'text-cyan-600 dark:text-cyan-300' },
  Umbra: { hex: '#7C3AED', text: 'text-violet-600 dark:text-violet-400' },
  Astral: { hex: '#E11D48', text: 'text-rose-600 dark:text-rose-400' },
  Drake: { hex: '#4338CA', text: 'text-indigo-700 dark:text-indigo-300' },
  Brawler: { hex: '#DC2626', text: 'text-red-600 dark:text-red-400' },
  Neutral: { hex: '#78716C', text: 'text-stone-600 dark:text-stone-300' },
};

const ELEMENT_CHART: Partial<Record<ElementType, Partial<Record<ElementType, number>>>> = {
  Flora: { Hydro: 2, Terra: 2, Pyro: 0.5, Aero: 0.5, Frost: 0.5, Iron: 0.5, Drake: 0.5 },
  Pyro: { Flora: 2, Frost: 2, Iron: 2, Hydro: 0.5, Pyro: 0.5, Terra: 0.5, Drake: 0.5 },
  Hydro: { Pyro: 2, Terra: 2, Hydro: 0.5, Flora: 0.5, Drake: 0.5 },
  Volt: { Hydro: 2, Aero: 2, Flora: 0.5, Volt: 0.5, Drake: 0.5, Terra: 0 },
  Terra: { Pyro: 2, Volt: 2, Iron: 2, Flora: 0.5, Aero: 0 },
  Iron: { Frost: 2, Terra: 2, Pyro: 0.5, Hydro: 0.5, Volt: 0.5, Iron: 0.5 },
  Aero: { Flora: 2, Brawler: 2, Volt: 0.5, Iron: 0.5 },
  Frost: { Flora: 2, Aero: 2, Terra: 2, Drake: 2, Pyro: 0.5, Hydro: 0.5, Iron: 0.5, Frost: 0.5 },
  Umbra: { Astral: 2, Umbra: 2, Neutral: 0, Brawler: 0.5 },
  Astral: { Brawler: 2, Umbra: 0.5, Iron: 0.5, Astral: 0.5 },
  Drake: { Drake: 2, Iron: 0.5 },
  Brawler: { Neutral: 2, Iron: 2, Frost: 2, Umbra: 2, Aero: 0.5, Astral: 0.5 },
  Neutral: { Iron: 0.5, Umbra: 0 },
};

export function getElementEffectiveness(moveEl: ElementType, defenderEls: ElementType[]): number {
  return defenderEls.reduce((acc, el) => {
    const mod = ELEMENT_CHART[moveEl]?.[el];
    return acc * (mod !== undefined ? mod : 1);
  }, 1);
}

export const MOVES_CATALOG: Record<string, MoveDef> = {
  quick_dash: { id: 'quick_dash', name: 'Quick Dash', element: 'Neutral', category: 'physical', power: 45, accuracy: 100, maxPp: 30, description: 'Swift dash strike.', vfx: 'lunge' },
  feral_claw: { id: 'feral_claw', name: 'Feral Claw', element: 'Neutral', category: 'physical', power: 65, accuracy: 100, maxPp: 20, description: 'Sharp rending slash.', vfx: 'lunge' },
  titan_slam: { id: 'titan_slam', name: 'Titan Slam', element: 'Neutral', category: 'physical', power: 90, accuracy: 95, maxPp: 12, description: 'Heavy full-body impact.', vfx: 'lunge' },
  leaf_dart: { id: 'leaf_dart', name: 'Leaf Dart', element: 'Flora', category: 'physical', power: 50, accuracy: 100, maxPp: 25, description: 'Fires razor foliage needles.', vfx: 'projectile' },
  briar_lash: { id: 'briar_lash', name: 'Briar Lash', element: 'Flora', category: 'physical', power: 75, accuracy: 95, maxPp: 15, description: 'Strikes with thorny vines.', vfx: 'lunge' },
  canopy_surge: { id: 'canopy_surge', name: 'Canopy Surge', element: 'Flora', category: 'special', power: 105, accuracy: 95, maxPp: 8, description: 'Erupts emerald solar energy.', vfx: 'burst' },
  cinder_bolt: { id: 'cinder_bolt', name: 'Cinder Bolt', element: 'Pyro', category: 'special', power: 50, accuracy: 100, maxPp: 25, description: 'Hurls hot embers.', vfx: 'projectile', statusInflict: { condition: 'burned', chance: 0.15 } },
  flare_rush: { id: 'flare_rush', name: 'Flare Rush', element: 'Pyro', category: 'physical', power: 78, accuracy: 95, maxPp: 15, description: 'Flame-cloaked charge.', vfx: 'lunge', statusInflict: { condition: 'burned', chance: 0.15 } },
  solar_nova: { id: 'solar_nova', name: 'Solar Nova', element: 'Pyro', category: 'special', power: 108, accuracy: 90, maxPp: 8, description: 'Incandescent plasma burst.', vfx: 'burst', statusInflict: { condition: 'burned', chance: 0.2 } },
  aqua_pulse: { id: 'aqua_pulse', name: 'Aqua Pulse', element: 'Hydro', category: 'special', power: 50, accuracy: 100, maxPp: 25, description: 'Pressurized water ring.', vfx: 'projectile' },
  riptide_fang: { id: 'riptide_fang', name: 'Riptide Fang', element: 'Hydro', category: 'physical', power: 78, accuracy: 95, maxPp: 15, description: 'Crushing wave bite.', vfx: 'lunge' },
  abyssal_tide: { id: 'abyssal_tide', name: 'Abyssal Tide', element: 'Hydro', category: 'special', power: 106, accuracy: 90, maxPp: 8, description: 'Summons an oceanic torrent.', vfx: 'burst' },
  spark_arc: { id: 'spark_arc', name: 'Spark Arc', element: 'Volt', category: 'special', power: 52, accuracy: 100, maxPp: 25, description: 'Snapping electric arc.', vfx: 'projectile', statusInflict: { condition: 'paralyzed', chance: 0.15 } },
  volt_lance: { id: 'volt_lance', name: 'Volt Lance', element: 'Volt', category: 'special', power: 88, accuracy: 100, maxPp: 15, description: 'Piercing lightning spear.', vfx: 'burst', statusInflict: { condition: 'paralyzed', chance: 0.2 } },
  monarch_tempest: { id: 'monarch_tempest', name: 'Monarch Tempest', element: 'Volt', category: 'special', power: 112, accuracy: 95, maxPp: 5, description: 'Grand Master signature storm.', vfx: 'burst' },
  stone_shard: { id: 'stone_shard', name: 'Stone Shard', element: 'Terra', category: 'physical', power: 55, accuracy: 95, maxPp: 20, description: 'Hurls jagged basalt shards.', vfx: 'projectile' },
  tectonic_crush: { id: 'tectonic_crush', name: 'Tectonic Crush', element: 'Terra', category: 'physical', power: 96, accuracy: 95, maxPp: 10, description: 'Shakes the earth violently.', vfx: 'burst' },
  chrome_edge: { id: 'chrome_edge', name: 'Chrome Edge', element: 'Iron', category: 'physical', power: 72, accuracy: 100, maxPp: 15, description: 'Hardened metallic blade strike.', vfx: 'lunge' },
  aegis_cannon: { id: 'aegis_cannon', name: 'Aegis Cannon', element: 'Iron', category: 'special', power: 95, accuracy: 95, maxPp: 10, description: 'Fires focused alloy beam.', vfx: 'projectile' },
  gale_slash: { id: 'gale_slash', name: 'Gale Slash', element: 'Aero', category: 'special', power: 65, accuracy: 100, maxPp: 20, description: 'Slices with compressed wind.', vfx: 'projectile' },
  sky_dive: { id: 'sky_dive', name: 'Sky Dive', element: 'Aero', category: 'physical', power: 92, accuracy: 95, maxPp: 12, description: 'High-altitude diving impact.', vfx: 'lunge' },
  rime_beam: { id: 'rime_beam', name: 'Rime Beam', element: 'Frost', category: 'special', power: 82, accuracy: 100, maxPp: 12, description: 'Freezing crystalline beam.', vfx: 'projectile' },
  glacier_burst: { id: 'glacier_burst', name: 'Glacier Burst', element: 'Frost', category: 'special', power: 105, accuracy: 90, maxPp: 8, description: 'Subzero shockwave.', vfx: 'burst' },
  dusk_orb: { id: 'dusk_orb', name: 'Dusk Orb', element: 'Umbra', category: 'special', power: 82, accuracy: 100, maxPp: 15, description: 'Concentrated shadow sphere.', vfx: 'projectile' },
  lullaby_mist: { id: 'lullaby_mist', name: 'Lullaby Mist', element: 'Astral', category: 'status', power: 0, accuracy: 85, maxPp: 15, description: 'Puts target to sleep.', vfx: 'buff', statusInflict: { condition: 'asleep', chance: 1 } },
  star_pulse: { id: 'star_pulse', name: 'Star Pulse', element: 'Astral', category: 'special', power: 86, accuracy: 100, maxPp: 12, description: 'Telekinetic cosmic wave.', vfx: 'burst' },
  drake_fang: { id: 'drake_fang', name: 'Drake Fang', element: 'Drake', category: 'physical', power: 84, accuracy: 100, maxPp: 15, description: 'Ancient dragon claw/bite.', vfx: 'lunge' },
  astral_meteor: { id: 'astral_meteor', name: 'Astral Meteor', element: 'Drake', category: 'special', power: 115, accuracy: 90, maxPp: 5, description: 'Calls down blazing sky meteors.', vfx: 'burst' },
  aura_knuckle: { id: 'aura_knuckle', name: 'Aura Knuckle', element: 'Brawler', category: 'physical', power: 80, accuracy: 100, maxPp: 15, description: 'Focused martial aura strike.', vfx: 'lunge' },
  battle_stance: { id: 'battle_stance', name: 'Battle Stance', element: 'Neutral', category: 'status', power: 0, accuracy: 100, maxPp: 20, description: 'Raises Attack power.', vfx: 'buff', statBoost: { stat: 'atk', stages: 1 } },
  iron_guard: { id: 'iron_guard', name: 'Iron Guard', element: 'Iron', category: 'status', power: 0, accuracy: 100, maxPp: 20, description: 'Raises Defense.', vfx: 'buff', statBoost: { stat: 'def', stages: 1 } },
  sun_corona: { id: 'sun_corona', name: 'Sun Corona', element: 'Pyro', category: 'special', power: 122, accuracy: 95, maxPp: 5, description: 'Sacred solar flare of the Sun Guardian.', vfx: 'burst', statusInflict: { condition: 'burned', chance: 0.3 } },
  abyss_maelstrom: { id: 'abyss_maelstrom', name: 'Abyss Maelstrom', element: 'Hydro', category: 'special', power: 122, accuracy: 95, maxPp: 5, description: 'Crushing oceanic vortex of the Deep Sovereign.', vfx: 'burst' },
  celestial_rift: { id: 'celestial_rift', name: 'Celestial Rift', element: 'Astral', category: 'special', power: 125, accuracy: 95, maxPp: 5, description: 'Starlight tempest unleashed from above.', vfx: 'burst', statusInflict: { condition: 'paralyzed', chance: 0.25 } },
};

// 45 Original Creatures (3 Starter Trios + 36 Regional Multi-Stage Lines)
export const CREATURE_SPECIES: Record<string, CreatureSpecies> = {
  // --- STARTER TRIO 1: FLORA ---
  sproutix: {
    id: 1, key: 'sproutix', name: 'Sproutix', elements: ['Flora'], bodyShape: 'flora', scale: 0.85,
    palette: { primary: '#22C55E', secondary: '#BBF7D0', accent: '#15803D', eye: '#DC2626' },
    baseStats: { hp: 58, atk: 54, def: 58, spAtk: 64, spDef: 64, spd: 52 }, catchRate: 0.55,
    evolution: { trigger: 'level', level: 14, targetKey: 'fernlynx' },
    learnset: [{ level: 1, moveId: 'quick_dash' }, { level: 1, moveId: 'leaf_dart' }, { level: 8, moveId: 'battle_stance' }, { level: 12, moveId: 'briar_lash' }],
    entry: 'A nimble forest sprout creature whose leaf crest senses shifting weather across Aurelia.',
  },
  fernlynx: {
    id: 2, key: 'fernlynx', name: 'Fernlynx', elements: ['Flora', 'Brawler'], bodyShape: 'quadruped', scale: 1.05,
    palette: { primary: '#16A34A', secondary: '#DCFCE7', accent: '#CA8A04', eye: '#F59E0B' },
    baseStats: { hp: 74, atk: 76, def: 70, spAtk: 82, spDef: 76, spd: 78 }, catchRate: 0.3,
    evolution: { trigger: 'level', level: 28, targetKey: 'verdantaur' },
    learnset: [{ level: 1, moveId: 'leaf_dart' }, { level: 14, moveId: 'briar_lash' }, { level: 20, moveId: 'aura_knuckle' }, { level: 26, moveId: 'canopy_surge' }],
    entry: 'Leaps silently between emerald canopies, striking rivals with razor-edged vine gauntlets.',
  },
  verdantaur: {
    id: 3, key: 'verdantaur', name: 'Verdantaur', elements: ['Flora', 'Brawler'], bodyShape: 'biped', scale: 1.35,
    palette: { primary: '#15803D', secondary: '#86EFAC', accent: '#EAB308', eye: '#FACC15' },
    baseStats: { hp: 94, atk: 102, def: 88, spAtk: 98, spDef: 90, spd: 92 }, catchRate: 0.18,
    learnset: [{ level: 1, moveId: 'briar_lash' }, { level: 20, moveId: 'aura_knuckle' }, { level: 28, moveId: 'canopy_surge' }, { level: 32, moveId: 'titan_slam' }],
    entry: 'Guardian of ancient groves; channels sunlit pollen into unstoppable martial strikes.',
  },

  // --- STARTER TRIO 2: PYRO ---
  kindrel: {
    id: 4, key: 'kindrel', name: 'Kindrel', elements: ['Pyro'], bodyShape: 'quadruped', scale: 0.85,
    palette: { primary: '#F97316', secondary: '#FED7AA', accent: '#EAB308', eye: '#0EA5E9' },
    baseStats: { hp: 54, atk: 60, def: 48, spAtk: 68, spDef: 54, spd: 68 }, catchRate: 0.55,
    evolution: { trigger: 'level', level: 14, targetKey: 'pyrofox' },
    learnset: [{ level: 1, moveId: 'quick_dash' }, { level: 1, moveId: 'cinder_bolt' }, { level: 9, moveId: 'battle_stance' }, { level: 12, moveId: 'flare_rush' }],
    entry: 'Its ember-tipped tail warms travelers during misty mornings in Dawnleaf Village.',
  },
  pyrofox: {
    id: 5, key: 'pyrofox', name: 'Pyrofox', elements: ['Pyro', 'Aero'], bodyShape: 'quadruped', scale: 1.05,
    palette: { primary: '#EA580C', secondary: '#FEF08A', accent: '#DC2626', eye: '#38BDF8' },
    baseStats: { hp: 70, atk: 78, def: 62, spAtk: 90, spDef: 70, spd: 88 }, catchRate: 0.3,
    evolution: { trigger: 'level', level: 28, targetKey: 'solardrake' },
    learnset: [{ level: 1, moveId: 'cinder_bolt' }, { level: 14, moveId: 'flare_rush' }, { level: 19, moveId: 'gale_slash' }, { level: 26, moveId: 'solar_nova' }],
    entry: 'Blazes across highland trails leaving shimmering trails of golden sparks.',
  },
  solardrake: {
    id: 6, key: 'solardrake', name: 'Solardrake', elements: ['Pyro', 'Drake'], bodyShape: 'drake', scale: 1.38,
    palette: { primary: '#DC2626', secondary: '#FDE047', accent: '#1E293B', eye: '#38BDF8' },
    baseStats: { hp: 90, atk: 96, def: 80, spAtk: 115, spDef: 86, spd: 102 }, catchRate: 0.18,
    learnset: [{ level: 1, moveId: 'flare_rush' }, { level: 24, moveId: 'drake_fang' }, { level: 28, moveId: 'solar_nova' }, { level: 34, moveId: 'sky_dive' }],
    entry: 'Spreads radiant thermal wings above Skycrown Citadel, revered by Grand Masters.',
  },

  // --- STARTER TRIO 3: HYDRO ---
  rivulet: {
    id: 7, key: 'rivulet', name: 'Rivulet', elements: ['Hydro'], bodyShape: 'biped', scale: 0.85,
    palette: { primary: '#0EA5E9', secondary: '#BAE6FD', accent: '#0369A1', eye: '#F59E0B' },
    baseStats: { hp: 60, atk: 52, def: 64, spAtk: 64, spDef: 66, spd: 54 }, catchRate: 0.55,
    evolution: { trigger: 'level', level: 14, targetKey: 'coralkin' },
    learnset: [{ level: 1, moveId: 'quick_dash' }, { level: 1, moveId: 'aqua_pulse' }, { level: 9, moveId: 'iron_guard' }, { level: 12, moveId: 'riptide_fang' }],
    entry: 'Glides effortlessly over river currents using hydro-fins along its wrists.',
  },
  coralkin: {
    id: 8, key: 'coralkin', name: 'Coralkin', elements: ['Hydro', 'Frost'], bodyShape: 'biped', scale: 1.08,
    palette: { primary: '#0284C7', secondary: '#A5F3FC', accent: '#EC4899', eye: '#FACC15' },
    baseStats: { hp: 78, atk: 70, def: 82, spAtk: 84, spDef: 84, spd: 72 }, catchRate: 0.3,
    evolution: { trigger: 'level', level: 28, targetKey: 'thalassaur' },
    learnset: [{ level: 1, moveId: 'aqua_pulse' }, { level: 14, moveId: 'riptide_fang' }, { level: 20, moveId: 'rime_beam' }, { level: 26, moveId: 'abyssal_tide' }],
    entry: 'Freezes sea spray into crystalline armor shields during turbulent storms.',
  },
  thalassaur: {
    id: 9, key: 'thalassaur', name: 'Thalassaur', elements: ['Hydro', 'Frost'], bodyShape: 'armored', scale: 1.38,
    palette: { primary: '#1D4ED8', secondary: '#67E8F9', accent: '#F43F5E', eye: '#FDE047' },
    baseStats: { hp: 98, atk: 88, def: 102, spAtk: 104, spDef: 102, spd: 80 }, catchRate: 0.18,
    learnset: [{ level: 1, moveId: 'riptide_fang' }, { level: 22, moveId: 'rime_beam' }, { level: 28, moveId: 'abyssal_tide' }, { level: 34, moveId: 'glacier_burst' }],
    entry: 'Commands tidal glaciers at Tidecrest Port; its crest glows before ocean squalls.',
  },

  // --- REGIONAL BIRDS (3-STAGE) ---
  breezeling: {
    id: 10, key: 'breezeling', name: 'Breezeling', elements: ['Aero', 'Neutral'], bodyShape: 'avian', scale: 0.78,
    palette: { primary: '#94A3B8', secondary: '#F8FAFC', accent: '#6366F1', eye: '#0F172A' },
    baseStats: { hp: 48, atk: 54, def: 44, spAtk: 46, spDef: 44, spd: 72 }, catchRate: 0.8,
    evolution: { trigger: 'level', level: 12, targetKey: 'galefalcon' },
    learnset: [{ level: 1, moveId: 'quick_dash' }, { level: 5, moveId: 'gale_slash' }, { level: 10, moveId: 'feral_claw' }],
    entry: 'Common songbird of Sunpath Route; rides thermal updrafts at dawn.',
  },
  galefalcon: {
    id: 11, key: 'galefalcon', name: 'Galefalcon', elements: ['Aero'], bodyShape: 'avian', scale: 1.05,
    palette: { primary: '#4F46E5', secondary: '#E0E7FF', accent: '#F59E0B', eye: '#FACC15' },
    baseStats: { hp: 68, atk: 78, def: 60, spAtk: 68, spDef: 60, spd: 96 }, catchRate: 0.45,
    evolution: { trigger: 'level', level: 24, targetKey: 'tempestwing' },
    learnset: [{ level: 1, moveId: 'gale_slash' }, { level: 14, moveId: 'feral_claw' }, { level: 20, moveId: 'sky_dive' }],
    entry: 'Hunts swiftly across Emerald Wildlands, diving faster than a speeding cycle.',
  },
  tempestwing: {
    id: 12, key: 'tempestwing', name: 'Tempestwing', elements: ['Aero', 'Volt'], bodyShape: 'avian', scale: 1.32,
    palette: { primary: '#312E81', secondary: '#FDE047', accent: '#06B6D4', eye: '#FDE047' },
    baseStats: { hp: 84, atk: 98, def: 74, spAtk: 92, spDef: 78, spd: 120 }, catchRate: 0.22,
    learnset: [{ level: 1, moveId: 'sky_dive' }, { level: 24, moveId: 'volt_lance' }, { level: 30, moveId: 'monarch_tempest' }],
    entry: 'Generates thunderheads with each wingbeat; prized ace of Stadium Champion Zephyr.',
  },

  // --- VOLT LINE (BOND + VOLT STONE) ---
  sparkit: {
    id: 13, key: 'sparkit', name: 'Sparkit', elements: ['Volt'], bodyShape: 'quadruped', scale: 0.82,
    palette: { primary: '#FACC15', secondary: '#FEF9C3', accent: '#DC2626', eye: '#0F172A' },
    baseStats: { hp: 56, atk: 62, def: 48, spAtk: 74, spDef: 56, spd: 96 }, catchRate: 0.68,
    evolution: { trigger: 'stone', stoneId: 'voltStone', targetKey: 'raivolt' },
    learnset: [{ level: 1, moveId: 'quick_dash' }, { level: 1, moveId: 'spark_arc' }, { level: 12, moveId: 'volt_lance' }, { level: 22, moveId: 'monarch_tempest' }],
    entry: 'Stores static in twin cheek nodes; evolves rapidly when exposed to a Volt Stone.',
  },
  raivolt: {
    id: 14, key: 'raivolt', name: 'Raivolt', elements: ['Volt', 'Brawler'], bodyShape: 'biped', scale: 1.15,
    palette: { primary: '#F59E0B', secondary: '#FEF3C7', accent: '#1E293B', eye: '#EF4444' },
    baseStats: { hp: 78, atk: 94, def: 68, spAtk: 100, spDef: 80, spd: 114 }, catchRate: 0.25,
    learnset: [{ level: 1, moveId: 'volt_lance' }, { level: 1, moveId: 'aura_knuckle' }, { level: 25, moveId: 'monarch_tempest' }],
    entry: 'Discharges crackling lightning kicks that illuminate storm-swept stadiums.',
  },

  // --- TERRA / IRON LINES ---
  pebblor: {
    id: 15, key: 'pebblor', name: 'Pebblor', elements: ['Terra'], bodyShape: 'armored', scale: 0.85,
    palette: { primary: '#78716C', secondary: '#D6D3D1', accent: '#B45309', eye: '#F59E0B' },
    baseStats: { hp: 62, atk: 72, def: 90, spAtk: 38, spDef: 52, spd: 32 }, catchRate: 0.72,
    evolution: { trigger: 'level', level: 16, targetKey: 'basaltor' },
    learnset: [{ level: 1, moveId: 'quick_dash' }, { level: 6, moveId: 'stone_shard' }, { level: 12, moveId: 'iron_guard' }],
    entry: 'Rolls down rocky embankments in Ironpeak Foothills disguised as an ordinary boulder.',
  },
  basaltor: {
    id: 16, key: 'basaltor', name: 'Basaltor', elements: ['Terra', 'Iron'], bodyShape: 'armored', scale: 1.25,
    palette: { primary: '#475569', secondary: '#CBD5E1', accent: '#D97706', eye: '#FACC15' },
    baseStats: { hp: 86, atk: 104, def: 122, spAtk: 55, spDef: 76, spd: 48 }, catchRate: 0.3,
    evolution: { trigger: 'stone', stoneId: 'terraStone', targetKey: 'monolithon' },
    learnset: [{ level: 1, moveId: 'stone_shard' }, { level: 16, moveId: 'chrome_edge' }, { level: 22, moveId: 'tectonic_crush' }],
    entry: 'Forge-tempered stone plates deflect incoming blasts with metallic resonance.',
  },
  monolithon: {
    id: 17, key: 'monolithon', name: 'Monolithon', elements: ['Terra', 'Iron'], bodyShape: 'armored', scale: 1.48,
    palette: { primary: '#334155', secondary: '#94A3B8', accent: '#F59E0B', eye: '#EF4444' },
    baseStats: { hp: 108, atk: 120, def: 138, spAtk: 68, spDef: 92, spd: 52 }, catchRate: 0.15,
    learnset: [{ level: 1, moveId: 'chrome_edge' }, { level: 1, moveId: 'tectonic_crush' }, { level: 28, moveId: 'aegis_cannon' }],
    entry: 'Colossal bastion awakened by a Terra Stone; anchors Ironpeak Stadium foundations.',
  },

  // --- BOND / FRIENDSHIP LINE ---
  aurapup: {
    id: 18, key: 'aurapup', name: 'Aurapup', elements: ['Neutral'], bodyShape: 'quadruped', scale: 0.85,
    palette: { primary: '#B45309', secondary: '#FDE68A', accent: '#F8FAFC', eye: '#2563EB' },
    baseStats: { hp: 62, atk: 64, def: 58, spAtk: 64, spDef: 66, spd: 72 }, catchRate: 0.65,
    evolution: { trigger: 'bond', minBond: 40, targetKey: 'auraknight' },
    learnset: [{ level: 1, moveId: 'quick_dash' }, { level: 8, moveId: 'feral_claw' }, { level: 15, moveId: 'titan_slam' }],
    entry: 'Adapts to its trainer’s heart; evolves into an Aura Knight once Bond reaches 40.',
  },
  auraknight: {
    id: 19, key: 'auraknight', name: 'Auraknight', rarity: 'rare', elements: ['Brawler', 'Iron'], bodyShape: 'biped', scale: 1.2,
    palette: { primary: '#2563EB', secondary: '#1E293B', accent: '#FACC15', eye: '#EF4444' },
    baseStats: { hp: 86, atk: 108, def: 82, spAtk: 106, spDef: 82, spd: 102 }, catchRate: 0.2,
    learnset: [{ level: 1, moveId: 'aura_knuckle' }, { level: 1, moveId: 'chrome_edge' }, { level: 24, moveId: 'aegis_cannon' }, { level: 30, moveId: 'star_pulse' }],
    entry: 'Reads opponent intentions through pure aura waves—signature partner of Grand Masters.',
  },

  // --- REMAINING 26 ORIGINAL WILD AREA & ROUTE SPECIES (IDs 20–45) ---
  mosshell: {
    id: 20, key: 'mosshell', name: 'Mosshell', elements: ['Flora', 'Terra'], bodyShape: 'armored', scale: 0.9,
    palette: { primary: '#4D7C0F', secondary: '#BEF264', accent: '#78350F', eye: '#FACC15' },
    baseStats: { hp: 68, atk: 62, def: 84, spAtk: 56, spDef: 72, spd: 38 }, catchRate: 0.65,
    evolution: { trigger: 'level', level: 18, targetKey: 'groveback' },
    learnset: [{ level: 1, moveId: 'leaf_dart' }, { level: 10, moveId: 'stone_shard' }, { level: 16, moveId: 'briar_lash' }],
    entry: 'Carries miniature wildflower gardens atop its mossy carapace.',
  },
  groveback: {
    id: 21, key: 'groveback', name: 'Groveback', elements: ['Flora', 'Terra'], bodyShape: 'armored', scale: 1.35,
    palette: { primary: '#365314', secondary: '#84CC16', accent: '#A16207', eye: '#F59E0B' },
    baseStats: { hp: 98, atk: 92, def: 112, spAtk: 78, spDef: 94, spd: 46 }, catchRate: 0.25,
    learnset: [{ level: 1, moveId: 'briar_lash' }, { level: 18, moveId: 'tectonic_crush' }, { level: 26, moveId: 'canopy_surge' }],
    entry: 'Ancient tortoise whose back supports whole sunlit clearings in Emerald Wildlands.',
  },
  cinderhare: {
    id: 22, key: 'cinderhare', name: 'Cinderhare', elements: ['Pyro'], bodyShape: 'biped', scale: 0.85,
    palette: { primary: '#FB7185', secondary: '#FFF1F2', accent: '#EA580C', eye: '#FACC15' },
    baseStats: { hp: 56, atk: 70, def: 50, spAtk: 60, spDef: 52, spd: 88 }, catchRate: 0.65,
    evolution: { trigger: 'stone', stoneId: 'emberStone', targetKey: 'blazehare' },
    learnset: [{ level: 1, moveId: 'quick_dash' }, { level: 7, moveId: 'cinder_bolt' }, { level: 15, moveId: 'flare_rush' }],
    entry: 'Sprints through dry meadows igniting warm embers beneath its heels.',
  },
  blazehare: {
    id: 23, key: 'blazehare', name: 'Blazehare', elements: ['Pyro', 'Brawler'], bodyShape: 'biped', scale: 1.15,
    palette: { primary: '#E11D48', secondary: '#FEF08A', accent: '#1E293B', eye: '#38BDF8' },
    baseStats: { hp: 80, atk: 106, def: 72, spAtk: 82, spDef: 74, spd: 116 }, catchRate: 0.28,
    learnset: [{ level: 1, moveId: 'flare_rush' }, { level: 1, moveId: 'aura_knuckle' }, { level: 24, moveId: 'solar_nova' }],
    entry: 'Strikes blazing aerial volleys honed through Ember Stone resonance.',
  },
  tidalfin: {
    id: 24, key: 'tidalfin', name: 'Tidalfin', elements: ['Hydro'], bodyShape: 'serpent', scale: 0.95,
    palette: { primary: '#06B6D4', secondary: '#CFFAFE', accent: '#1D4ED8', eye: '#FDE047' },
    baseStats: { hp: 64, atk: 58, def: 58, spAtk: 74, spDef: 68, spd: 78 }, catchRate: 0.62,
    evolution: { trigger: 'stone', stoneId: 'tideStone', targetKey: 'leviathide' },
    learnset: [{ level: 1, moveId: 'aqua_pulse' }, { level: 10, moveId: 'riptide_fang' }, { level: 18, moveId: 'rime_beam' }],
    entry: 'Surfs across lake wakes during rainstorms in the Emerald Wildlands.',
  },
  leviathide: {
    id: 25, key: 'leviathide', name: 'Leviathide', elements: ['Hydro', 'Drake'], bodyShape: 'serpent', scale: 1.42,
    palette: { primary: '#0369A1', secondary: '#67E8F9', accent: '#DC2626', eye: '#FACC15' },
    baseStats: { hp: 96, atk: 104, def: 86, spAtk: 108, spDef: 96, spd: 92 }, catchRate: 0.2,
    learnset: [{ level: 1, moveId: 'riptide_fang' }, { level: 1, moveId: 'drake_fang' }, { level: 25, moveId: 'abyssal_tide' }],
    entry: 'Majestic sea serpent awakened by a Tide Stone; rules Tidecrest deep currents.',
  },
  glimmermoth: {
    id: 26, key: 'glimmermoth', name: 'Glimmermoth', elements: ['Flora', 'Aero'], bodyShape: 'floating', scale: 0.88,
    palette: { primary: '#A855F7', secondary: '#E9D5FF', accent: '#10B981', eye: '#FACC15' },
    baseStats: { hp: 62, atk: 46, def: 54, spAtk: 86, spDef: 82, spd: 86 }, catchRate: 0.58,
    learnset: [{ level: 1, moveId: 'leaf_dart' }, { level: 8, moveId: 'lullaby_mist' }, { level: 14, moveId: 'gale_slash' }, { level: 22, moveId: 'star_pulse' }],
    entry: 'Scatters luminescent spores during starlight weather to lull wild predators.',
  },
  umbracrow: {
    id: 27, key: 'umbracrow', name: 'Umbracrow', elements: ['Umbra', 'Aero'], bodyShape: 'avian', scale: 0.96,
    palette: { primary: '#3B0764', secondary: '#A855F7', accent: '#F59E0B', eye: '#EF4444' },
    baseStats: { hp: 64, atk: 84, def: 58, spAtk: 82, spDef: 58, spd: 94 }, catchRate: 0.45,
    evolution: { trigger: 'level', level: 22, targetKey: 'nocturnix' },
    learnset: [{ level: 1, moveId: 'gale_slash' }, { level: 10, moveId: 'dusk_orb' }, { level: 18, moveId: 'sky_dive' }],
    entry: 'Scouts high ridges at dusk, collecting shiny bottlecaps and hidden relics.',
  },
  nocturnix: {
    id: 28, key: 'nocturnix', name: 'Nocturnix', elements: ['Umbra', 'Aero'], bodyShape: 'avian', scale: 1.28,
    palette: { primary: '#1E1B4B', secondary: '#7C3AED', accent: '#F43F5E', eye: '#FACC15' },
    baseStats: { hp: 86, atk: 106, def: 76, spAtk: 102, spDef: 78, spd: 112 }, catchRate: 0.22,
    learnset: [{ level: 1, moveId: 'dusk_orb' }, { level: 22, moveId: 'sky_dive' }, { level: 28, moveId: 'star_pulse' }],
    entry: 'Silent night sovereign of Skycrown peaks; commands flocks of dusk scouts.',
  },
  wispshade: {
    id: 29, key: 'wispshade', name: 'Wispshade', elements: ['Umbra'], bodyShape: 'floating', scale: 0.84,
    palette: { primary: '#5B21B6', secondary: '#C4B5FD', accent: '#F43F5E', eye: '#FDE047' },
    baseStats: { hp: 52, atk: 42, def: 46, spAtk: 92, spDef: 72, spd: 84 }, catchRate: 0.55,
    evolution: { trigger: 'level', level: 20, targetKey: 'phantasmor' },
    learnset: [{ level: 1, moveId: 'dusk_orb' }, { level: 10, moveId: 'lullaby_mist' }, { level: 16, moveId: 'star_pulse' }],
    entry: 'Playful lantern spirit drawn to starlight mist in the Emerald Wildlands.',
  },
  phantasmor: {
    id: 30, key: 'phantasmor', name: 'Phantasmor', rarity: 'rare', elements: ['Umbra', 'Astral'], bodyShape: 'floating', scale: 1.22,
    palette: { primary: '#4C1D95', secondary: '#A78BFA', accent: '#EC4899', eye: '#38BDF8' },
    baseStats: { hp: 78, atk: 65, def: 72, spAtk: 122, spDef: 94, spd: 110 }, catchRate: 0.22,
    learnset: [{ level: 1, moveId: 'dusk_orb' }, { level: 20, moveId: 'star_pulse' }, { level: 28, moveId: 'astral_meteor' }],
    entry: 'Folds spatial shadows to phase past strikes and unleash astral shockwaves.',
  },
  frostlynx: {
    id: 31, key: 'frostlynx', name: 'Frostlynx', elements: ['Frost'], bodyShape: 'quadruped', scale: 0.95,
    palette: { primary: '#06B6D4', secondary: '#ECFEFF', accent: '#3B82F6', eye: '#0F172A' },
    baseStats: { hp: 66, atk: 76, def: 62, spAtk: 84, spDef: 70, spd: 92 }, catchRate: 0.5,
    evolution: { trigger: 'level', level: 22, targetKey: 'glacipard' },
    learnset: [{ level: 1, moveId: 'feral_claw' }, { level: 10, moveId: 'rime_beam' }, { level: 18, moveId: 'glacier_burst' }],
    entry: 'Bounds silently across frozen coastal rocks near Tidecrest Port.',
  },
  glacipard: {
    id: 32, key: 'glacipard', name: 'Glacipard', elements: ['Frost', 'Iron'], bodyShape: 'quadruped', scale: 1.25,
    palette: { primary: '#0891B2', secondary: '#E2E8F0', accent: '#1D4ED8', eye: '#FACC15' },
    baseStats: { hp: 86, atk: 102, def: 86, spAtk: 106, spDef: 88, spd: 112 }, catchRate: 0.24,
    learnset: [{ level: 1, moveId: 'rime_beam' }, { level: 22, moveId: 'chrome_edge' }, { level: 26, moveId: 'glacier_burst' }],
    entry: 'Forges razor icicle fangs harder than tempered steel.',
  },
  steelbug: {
    id: 33, key: 'steelbug', name: 'Steelbug', elements: ['Iron'], bodyShape: 'armored', scale: 0.85,
    palette: { primary: '#64748B', secondary: '#E2E8F0', accent: '#EF4444', eye: '#38BDF8' },
    baseStats: { hp: 60, atk: 74, def: 96, spAtk: 48, spDef: 74, spd: 58 }, catchRate: 0.55,
    evolution: { trigger: 'level', level: 20, targetKey: 'mechawing' },
    learnset: [{ level: 1, moveId: 'quick_dash' }, { level: 8, moveId: 'chrome_edge' }, { level: 15, moveId: 'iron_guard' }],
    entry: 'Scuttles near Ironpeak rails, polishing its shell against quartz veins.',
  },
  mechawing: {
    id: 34, key: 'mechawing', name: 'Mechawing', elements: ['Iron', 'Aero'], bodyShape: 'avian', scale: 1.24,
    palette: { primary: '#475569', secondary: '#F8FAFC', accent: '#DC2626', eye: '#FACC15' },
    baseStats: { hp: 84, atk: 104, def: 108, spAtk: 78, spDef: 86, spd: 96 }, catchRate: 0.24,
    learnset: [{ level: 1, moveId: 'chrome_edge' }, { level: 20, moveId: 'sky_dive' }, { level: 26, moveId: 'aegis_cannon' }],
    entry: 'Supersonic alloy wings slice through crosswinds with precision.',
  },
  coilvolt: {
    id: 35, key: 'coilvolt', name: 'Coilvolt', elements: ['Volt', 'Iron'], bodyShape: 'floating', scale: 0.92,
    palette: { primary: '#94A3B8', secondary: '#FACC15', accent: '#0EA5E9', eye: '#DC2626' },
    baseStats: { hp: 60, atk: 58, def: 86, spAtk: 96, spDef: 76, spd: 74 }, catchRate: 0.5,
    evolution: { trigger: 'level', level: 22, targetKey: 'magnetron' },
    learnset: [{ level: 1, moveId: 'spark_arc' }, { level: 12, moveId: 'chrome_edge' }, { level: 18, moveId: 'volt_lance' }],
    entry: 'Hovers smoothly above electric conduits around Ironpeak Power Spire.',
  },
  magnetron: {
    id: 36, key: 'magnetron', name: 'Magnetron', elements: ['Volt', 'Iron'], bodyShape: 'floating', scale: 1.26,
    palette: { primary: '#475569', secondary: '#FDE047', accent: '#2563EB', eye: '#EF4444' },
    baseStats: { hp: 82, atk: 74, def: 112, spAtk: 122, spDef: 94, spd: 82 }, catchRate: 0.22,
    learnset: [{ level: 1, moveId: 'volt_lance' }, { level: 22, moveId: 'aegis_cannon' }, { level: 29, moveId: 'monarch_tempest' }],
    entry: 'Tri-core electromagnetic sentinel capable of powering entire city grids.',
  },
  starwisp: {
    id: 37, key: 'starwisp', name: 'Starwisp', elements: ['Astral'], bodyShape: 'floating', scale: 0.86,
    palette: { primary: '#F43F5E', secondary: '#FFE4E6', accent: '#FACC15', eye: '#312E81' },
    baseStats: { hp: 62, atk: 48, def: 58, spAtk: 92, spDef: 84, spd: 78 }, catchRate: 0.5,
    evolution: { trigger: 'level', level: 22, targetKey: 'cosmoval' },
    learnset: [{ level: 1, moveId: 'lullaby_mist' }, { level: 9, moveId: 'star_pulse' }, { level: 16, moveId: 'battle_stance' }],
    entry: 'Orbits quiet shrines in Aurelia, humming soft chimes before sunrise.',
  },
  cosmoval: {
    id: 38, key: 'cosmoval', name: 'Cosmoval', elements: ['Astral', 'Hydro'], bodyShape: 'floating', scale: 1.22,
    palette: { primary: '#E11D48', secondary: '#BAE6FD', accent: '#F59E0B', eye: '#FDE047' },
    baseStats: { hp: 88, atk: 68, def: 82, spAtk: 118, spDef: 108, spd: 96 }, catchRate: 0.22,
    learnset: [{ level: 1, moveId: 'star_pulse' }, { level: 22, moveId: 'abyssal_tide' }, { level: 28, moveId: 'astral_meteor' }],
    entry: 'Reflects starlight off ocean waves to bend gravity around its foes.',
  },
  duneviper: {
    id: 39, key: 'duneviper', name: 'Duneviper', elements: ['Terra', 'Pyro'], bodyShape: 'serpent', scale: 1.0,
    palette: { primary: '#D97706', secondary: '#FEF3C7', accent: '#DC2626', eye: '#0F172A' },
    baseStats: { hp: 68, atk: 88, def: 72, spAtk: 74, spDef: 66, spd: 86 }, catchRate: 0.48,
    evolution: { trigger: 'level', level: 24, targetKey: 'magmawyrm' },
    learnset: [{ level: 1, moveId: 'stone_shard' }, { level: 10, moveId: 'flare_rush' }, { level: 18, moveId: 'tectonic_crush' }],
    entry: 'Coils inside sun-baked canyon crags along Sunpath and Ironpeak trails.',
  },
  magmawyrm: {
    id: 40, key: 'magmawyrm', name: 'Magmawyrm', elements: ['Terra', 'Drake'], bodyShape: 'serpent', scale: 1.38,
    palette: { primary: '#991B1B', secondary: '#F97316', accent: '#FACC15', eye: '#FDE047' },
    baseStats: { hp: 96, atk: 114, def: 94, spAtk: 102, spDef: 84, spd: 94 }, catchRate: 0.2,
    learnset: [{ level: 1, moveId: 'tectonic_crush' }, { level: 24, moveId: 'drake_fang' }, { level: 30, moveId: 'solar_nova' }],
    entry: 'Molten earth wyrm that carves subterranean tunnels beneath Stadium arenas.',
  },
  boulderjaw: {
    id: 41, key: 'boulderjaw', name: 'Boulderjaw', elements: ['Brawler', 'Terra'], bodyShape: 'biped', scale: 1.15,
    palette: { primary: '#B91C1C', secondary: '#D6D3D1', accent: '#F59E0B', eye: '#FACC15' },
    baseStats: { hp: 88, atk: 112, def: 96, spAtk: 52, spDef: 70, spd: 72 }, catchRate: 0.35,
    learnset: [{ level: 1, moveId: 'aura_knuckle' }, { level: 12, moveId: 'stone_shard' }, { level: 22, moveId: 'tectonic_crush' }],
    entry: 'Trains by shattering iron boulders near Ironpeak Stadium.',
  },
  scalewing: {
    id: 42, key: 'scalewing', name: 'Scalewing', rarity: 'rare', elements: ['Drake'], bodyShape: 'drake', scale: 0.92,
    palette: { primary: '#4F46E5', secondary: '#C7D2FE', accent: '#10B981', eye: '#FACC15' },
    baseStats: { hp: 64, atk: 78, def: 64, spAtk: 74, spDef: 64, spd: 74 }, catchRate: 0.35,
    evolution: { trigger: 'level', level: 25, targetKey: 'skysovereign' },
    learnset: [{ level: 1, moveId: 'feral_claw' }, { level: 10, moveId: 'drake_fang' }, { level: 20, moveId: 'sky_dive' }],
    entry: 'Young sky drake sighted patrolling high rocky cliffs in the Wildlands.',
  },
  skysovereign: {
    id: 43, key: 'skysovereign', name: 'Skysovereign', rarity: 'rare', elements: ['Drake', 'Aero'], bodyShape: 'drake', scale: 1.45,
    palette: { primary: '#3730A3', secondary: '#A5B4FC', accent: '#F59E0B', eye: '#38BDF8' },
    baseStats: { hp: 100, atk: 124, def: 94, spAtk: 112, spDef: 96, spd: 104 }, catchRate: 0.14,
    learnset: [{ level: 1, moveId: 'drake_fang' }, { level: 25, moveId: 'sky_dive' }, { level: 32, moveId: 'astral_meteor' }],
    entry: 'Apex dragon of Skycrown Citadel; only experienced trainers can tame its spirit.',
  },
  slumberbear: {
    id: 44, key: 'slumberbear', name: 'Slumberbear', rarity: 'rare', elements: ['Neutral'], bodyShape: 'armored', scale: 1.4,
    palette: { primary: '#1E293B', secondary: '#FEF3C7', accent: '#0D9488', eye: '#0F172A' },
    baseStats: { hp: 130, atk: 106, def: 88, spAtk: 68, spDef: 102, spd: 40 }, catchRate: 0.25,
    learnset: [{ level: 1, moveId: 'titan_slam' }, { level: 14, moveId: 'battle_stance' }, { level: 22, moveId: 'tectonic_crush' }],
    entry: 'Gentle giant blocking sunlit shortcuts until roused by a confident challenger.',
  },
  chronolux: {
    id: 45, key: 'chronolux', name: 'Chronolux', rarity: 'mythical', elements: ['Astral', 'Drake'], bodyShape: 'drake', scale: 1.48,
    palette: { primary: '#0F172A', secondary: '#F59E0B', accent: '#06B6D4', eye: '#FDE047' },
    baseStats: { hp: 106, atk: 108, def: 98, spAtk: 128, spDef: 108, spd: 112 }, catchRate: 0.16,
    learnset: [{ level: 1, moveId: 'star_pulse' }, { level: 1, moveId: 'drake_fang' }, { level: 26, moveId: 'monarch_tempest' }, { level: 30, moveId: 'astral_meteor' }],
    entry: 'Mythical star-drake sighted only around Astral Pillar Summit and Grand Master arenas.',
  },

  // --- RARE, MYTHICAL & LEGENDARY SPECIES (IDs 46–53) ---
  voltiger: {
    id: 46, key: 'voltiger', name: 'Voltiger', rarity: 'rare', elements: ['Volt', 'Brawler'], bodyShape: 'quadruped', scale: 1.24,
    palette: { primary: '#F59E0B', secondary: '#FEF3C7', accent: '#1D4ED8', eye: '#38BDF8' },
    baseStats: { hp: 86, atk: 116, def: 78, spAtk: 96, spDef: 76, spd: 118 }, catchRate: 0.24,
    learnset: [{ level: 1, moveId: 'spark_arc' }, { level: 14, moveId: 'aura_knuckle' }, { level: 22, moveId: 'volt_lance' }, { level: 30, moveId: 'monarch_tempest' }],
    entry: 'Rare storm-striped feline lurking near Voltspire’s high-voltage ridge.',
  },
  crystalfin: {
    id: 47, key: 'crystalfin', name: 'Crystalfin', rarity: 'rare', elements: ['Frost', 'Astral'], bodyShape: 'serpent', scale: 1.18,
    palette: { primary: '#22D3EE', secondary: '#ECFEFF', accent: '#6366F1', eye: '#F43F5E' },
    baseStats: { hp: 88, atk: 74, def: 92, spAtk: 114, spDef: 104, spd: 96 }, catchRate: 0.24,
    learnset: [{ level: 1, moveId: 'aqua_pulse' }, { level: 18, moveId: 'rime_beam' }, { level: 26, moveId: 'glacier_burst' }, { level: 32, moveId: 'star_pulse' }],
    entry: 'Rare prism sea-wyrm refracting aurora light across Frostveil glacier pools.',
  },
  aegisaur: {
    id: 48, key: 'aegisaur', name: 'Aegisaur', rarity: 'rare', elements: ['Iron', 'Drake'], bodyShape: 'armored', scale: 1.38,
    palette: { primary: '#475569', secondary: '#E2E8F0', accent: '#10B981', eye: '#F59E0B' },
    baseStats: { hp: 104, atk: 112, def: 128, spAtk: 82, spDef: 104, spd: 66 }, catchRate: 0.22,
    learnset: [{ level: 1, moveId: 'chrome_edge' }, { level: 16, moveId: 'drake_fang' }, { level: 24, moveId: 'aegis_cannon' }, { level: 32, moveId: 'tectonic_crush' }],
    entry: 'Rare relic dragon armored in emerald-veined steel; hides in Whispering Grotto.',
  },
  sylphora: {
    id: 49, key: 'sylphora', name: 'Sylphora', rarity: 'mythical', elements: ['Flora', 'Astral'], bodyShape: 'floating', scale: 1.08,
    palette: { primary: '#10B981', secondary: '#D1FAE5', accent: '#F472B6', eye: '#6366F1' },
    baseStats: { hp: 100, atk: 88, def: 96, spAtk: 124, spDef: 116, spd: 112 }, catchRate: 0.16,
    learnset: [{ level: 1, moveId: 'briar_lash' }, { level: 16, moveId: 'lullaby_mist' }, { level: 22, moveId: 'canopy_surge' }, { level: 28, moveId: 'star_pulse' }],
    entry: 'Mythical spirit of ancient blossoms; appears only inside the hidden Whispering Grotto.',
  },
  luminyx: {
    id: 50, key: 'luminyx', name: 'Luminyx', rarity: 'mythical', elements: ['Umbra', 'Astral'], bodyShape: 'quadruped', scale: 1.15,
    palette: { primary: '#312E81', secondary: '#E0E7FF', accent: '#EC4899', eye: '#FDE047' },
    baseStats: { hp: 96, atk: 98, def: 92, spAtk: 128, spDef: 108, spd: 120 }, catchRate: 0.16,
    learnset: [{ level: 1, moveId: 'dusk_orb' }, { level: 20, moveId: 'star_pulse' }, { level: 30, moveId: 'astral_meteor' }, { level: 36, moveId: 'celestial_rift' }],
    entry: 'Mythical eclipse guardian fox seen only in the hidden Starlight Hollow beyond Duskvale.',
  },
  solaryx: {
    id: 51, key: 'solaryx', name: 'Solaryx', rarity: 'legendary', elements: ['Pyro', 'Astral'], bodyShape: 'avian', scale: 1.52,
    palette: { primary: '#DC2626', secondary: '#FEF08A', accent: '#F59E0B', eye: '#38BDF8' },
    baseStats: { hp: 116, atk: 118, def: 102, spAtk: 138, spDef: 112, spd: 116 }, catchRate: 0.12,
    learnset: [{ level: 1, moveId: 'flare_rush' }, { level: 30, moveId: 'solar_nova' }, { level: 38, moveId: 'sky_dive' }, { level: 44, moveId: 'sun_corona' }],
    entry: 'Legendary Sun Phoenix sleeping atop the mysterious Ancient Sunlit Altar.',
  },
  abyssion: {
    id: 52, key: 'abyssion', name: 'Abyssion', rarity: 'legendary', elements: ['Hydro', 'Drake'], bodyShape: 'serpent', scale: 1.56,
    palette: { primary: '#0C4A6E', secondary: '#38BDF8', accent: '#FDE047', eye: '#F43F5E' },
    baseStats: { hp: 124, atk: 122, def: 114, spAtk: 134, spDef: 118, spd: 98 }, catchRate: 0.12,
    learnset: [{ level: 1, moveId: 'riptide_fang' }, { level: 32, moveId: 'drake_fang' }, { level: 40, moveId: 'abyssal_tide' }, { level: 46, moveId: 'abyss_maelstrom' }],
    entry: 'Legendary Leviathan Sovereign slumbering inside the Abyssal Moon Cavern.',
  },
  aetherion: {
    id: 53, key: 'aetherion', name: 'Aetherion', rarity: 'legendary', elements: ['Astral', 'Volt'], bodyShape: 'drake', scale: 1.6,
    palette: { primary: '#1E1B4B', secondary: '#BAE6FD', accent: '#FACC15', eye: '#F43F5E' },
    baseStats: { hp: 120, atk: 126, def: 112, spAtk: 142, spDef: 120, spd: 124 }, catchRate: 0.1,
    learnset: [{ level: 1, moveId: 'volt_lance' }, { level: 36, moveId: 'monarch_tempest' }, { level: 44, moveId: 'astral_meteor' }, { level: 50, moveId: 'celestial_rift' }],
    entry: 'Legendary Celestial Storm Dragon waiting on the sacred Astral Pillar Summit.',
  },
};

export function createCreatureInstance(speciesKey: string, level: number, caughtZone: string): CreatureInstance {
  const sp = CREATURE_SPECIES[speciesKey] ?? CREATURE_SPECIES.sparkit;
  const maxHp = Math.floor(((sp.baseStats.hp * 2 * level) / 100) + level + 15);
  const atk = Math.floor(((Math.max(sp.baseStats.atk, sp.baseStats.spAtk) * 2 * level) / 100) + 8);
  const def = Math.floor(((Math.max(sp.baseStats.def, sp.baseStats.spDef) * 2 * level) / 100) + 7);
  const spd = Math.floor(((sp.baseStats.spd * 2 * level) / 100) + 6);

  const unlockedMoves = sp.learnset
    .filter((entry) => entry.level <= level)
    .slice(-4)
    .map((entry) => {
      const defMove = MOVES_CATALOG[entry.moveId] ?? MOVES_CATALOG.quick_dash;
      return { moveId: defMove.id, pp: defMove.maxPp, maxPp: defMove.maxPp };
    });

  if (unlockedMoves.length === 0) {
    unlockedMoves.push({ moveId: 'quick_dash', pp: 30, maxPp: 30 });
  }

  return {
    uid: `cr_${speciesKey}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    speciesKey: sp.key,
    level,
    xp: 0,
    nextLevelXp: level * level * 12 + 35,
    currentHp: maxHp,
    maxHp,
    atk,
    def,
    spd,
    status: 'none',
    bond: 12,
    moves: unlockedMoves,
    caughtZone,
    caughtAt: new Date().toISOString(),
  };
}

export function evolveCreature(mon: CreatureInstance, targetKey: string): CreatureInstance {
  const sp = CREATURE_SPECIES[targetKey] ?? CREATURE_SPECIES[mon.speciesKey];
  const newMaxHp = Math.floor(((sp.baseStats.hp * 2 * mon.level) / 100) + mon.level + 15);
  const hpGain = Math.max(4, newMaxHp - mon.maxHp);
  const existingIds = new Set(mon.moves.map((m) => m.moveId));
  const nextMoves = [...mon.moves];
  for (const entry of sp.learnset) {
    if (entry.level <= mon.level && !existingIds.has(entry.moveId)) {
      const md = MOVES_CATALOG[entry.moveId];
      if (md) {
        if (nextMoves.length < 4) nextMoves.push({ moveId: md.id, pp: md.maxPp, maxPp: md.maxPp });
        else nextMoves[0] = { moveId: md.id, pp: md.maxPp, maxPp: md.maxPp };
        existingIds.add(md.id);
      }
    }
  }
  return {
    ...mon,
    speciesKey: sp.key,
    maxHp: newMaxHp,
    currentHp: Math.min(newMaxHp, mon.currentHp + hpGain),
    atk: Math.floor(((Math.max(sp.baseStats.atk, sp.baseStats.spAtk) * 2 * mon.level) / 100) + 8),
    def: Math.floor(((Math.max(sp.baseStats.def, sp.baseStats.spDef) * 2 * mon.level) / 100) + 7),
    spd: Math.floor(((sp.baseStats.spd * 2 * mon.level) / 100) + 6),
    moves: nextMoves,
    bond: Math.min(100, mon.bond + 10),
  };
}

export function grantCreatureXp(
  mon: CreatureInstance,
  xpGain: number
): {
  updated: CreatureInstance;
  leveledUp: boolean;
  learnedMoveName?: string;
  evolvedFromName?: string;
  evolvedToKey?: string;
} {
  let current = { ...mon, xp: mon.xp + xpGain };
  let leveledUp = false;
  let learnedMoveName: string | undefined;
  let evolvedFromName: string | undefined;
  let evolvedToKey: string | undefined;

  while (current.xp >= current.nextLevelXp && current.level < 100) {
    current.xp -= current.nextLevelXp;
    current.level += 1;
    leveledUp = true;

    const sp = CREATURE_SPECIES[current.speciesKey];
    // Level-up move learning
    for (const entry of sp.learnset) {
      if (entry.level === current.level && !current.moves.some((m) => m.moveId === entry.moveId)) {
        const md = MOVES_CATALOG[entry.moveId];
        if (md) {
          learnedMoveName = md.name;
          if (current.moves.length < 4) {
            current.moves = [...current.moves, { moveId: md.id, pp: md.maxPp, maxPp: md.maxPp }];
          } else {
            current.moves = [...current.moves.slice(1), { moveId: md.id, pp: md.maxPp, maxPp: md.maxPp }];
          }
        }
      }
    }

    // Stat growth
    const newMaxHp = Math.floor(((sp.baseStats.hp * 2 * current.level) / 100) + current.level + 15);
    const hpDiff = Math.max(2, newMaxHp - current.maxHp);
    current.maxHp = newMaxHp;
    current.currentHp = Math.min(newMaxHp, current.currentHp + hpDiff);
    current.atk = Math.floor(((Math.max(sp.baseStats.atk, sp.baseStats.spAtk) * 2 * current.level) / 100) + 8);
    current.def = Math.floor(((Math.max(sp.baseStats.def, sp.baseStats.spDef) * 2 * current.level) / 100) + 7);
    current.spd = Math.floor(((sp.baseStats.spd * 2 * current.level) / 100) + 6);
    current.nextLevelXp = current.level * current.level * 12 + 35;
    current.bond = Math.min(100, current.bond + 4);

    // Check trigger-based evolution (level or bond)
    if (sp.evolution) {
      if (sp.evolution.trigger === 'level' && sp.evolution.level && current.level >= sp.evolution.level) {
        evolvedFromName = sp.name;
        evolvedToKey = sp.evolution.targetKey;
        current = evolveCreature(current, sp.evolution.targetKey);
      } else if (sp.evolution.trigger === 'bond' && sp.evolution.minBond && current.bond >= sp.evolution.minBond) {
        evolvedFromName = sp.name;
        evolvedToKey = sp.evolution.targetKey;
        current = evolveCreature(current, sp.evolution.targetKey);
      }
    }
  }

  return { updated: current, leveledUp, learnedMoveName, evolvedFromName, evolvedToKey };
}

export function getSpeciesAbility(speciesKey: string): AbilityDef {
  const sp = CREATURE_SPECIES[speciesKey];
  if (sp?.abilityId && ABILITIES_CATALOG[sp.abilityId]) {
    return ABILITIES_CATALOG[sp.abilityId];
  }
  const key = sp?.key ?? '';
  let id: AbilityId = 'champion_spirit';
  if (['sparkit', 'raivolt'].includes(key)) id = 'volt_surge';
  else if (['voltiger', 'coilvolt', 'magnetron'].includes(key)) id = 'static_coat';
  else if (['auraknight', 'aurapup', 'chronolux', 'aetherion'].includes(key)) id = 'champion_spirit';
  else if (sp) {
    const primary = sp.elements[0];
    if (primary === 'Pyro') id = 'solar_blaze';
    else if (primary === 'Hydro') id = 'tidal_current';
    else if (primary === 'Flora') id = 'verdant_bloom';
    else if (primary === 'Iron' || primary === 'Terra') id = 'iron_carapace';
    else if (primary === 'Aero') id = 'swift_gale';
    else if (primary === 'Frost') id = 'frost_armor';
    else if (primary === 'Umbra' || primary === 'Astral') id = 'shadow_veil';
    else if (primary === 'Volt') id = 'volt_surge';
    else if (primary === 'Drake' || primary === 'Brawler') id = 'champion_spirit';
  }
  return ABILITIES_CATALOG[id];
}

export function computeBattleDamage(params: {
  attacker: CreatureInstance;
  defender: CreatureInstance;
  move: MoveDef;
  atkMod?: number;
  defMod?: number;
  weather?: string;
  damageScale?: number;
}): { damage: number; effectiveness: number; isCrit: boolean; missed: boolean; abilityNote?: string } {
  const { attacker, defender, move, atkMod = 1, defMod = 1, weather = 'clear', damageScale = 1 } = params;
  if (Math.random() * 100 > move.accuracy) {
    return { damage: 0, effectiveness: 1, isCrit: false, missed: true };
  }
  if (move.category === 'status' || move.power === 0) {
    return { damage: 0, effectiveness: 1, isCrit: false, missed: false };
  }

  const atkSp = CREATURE_SPECIES[attacker.speciesKey];
  const defSp = CREATURE_SPECIES[defender.speciesKey];
  const atkAbility = getSpeciesAbility(attacker.speciesKey);
  const defAbility = getSpeciesAbility(defender.speciesKey);

  const effectiveness = getElementEffectiveness(move.element, defSp.elements);
  if (effectiveness === 0) {
    return { damage: 0, effectiveness: 0, isCrit: false, missed: false };
  }

  const stab = atkSp.elements.includes(move.element) ? 1.5 : 1;
  const critBonus =
    (atkAbility.id === 'shadow_veil' ? 0.1 : 0) +
    (atkAbility.id === 'champion_spirit' ? attacker.bond * 0.0012 : 0) +
    (defAbility.id === 'iron_carapace' ? -0.05 : 0);
  const isCrit = Math.random() < Math.max(0.02, 0.08 + attacker.bond * 0.0008 + critBonus);
  const critMult = isCrit ? 1.5 : 1;
  const burnPenalty = attacker.status === 'burned' && move.category === 'physical' ? 0.7 : 1;
  const weatherMult =
    weather === 'rain'
      ? move.element === 'Hydro'
        ? 1.3
        : move.element === 'Pyro'
          ? 0.78
          : 1
      : weather === 'storm'
        ? move.element === 'Volt'
          ? 1.25
          : 1
        : weather === 'starlight'
          ? move.element === 'Astral' || move.element === 'Umbra'
            ? 1.2
            : 1
          : weather === 'breeze'
            ? move.element === 'Aero'
              ? 1.2
              : 1
            : 1;

  let abilityMult = 1;
  let abilityNote: string | undefined;
  const lowHp = attacker.currentHp <= attacker.maxHp * 0.5;
  if (atkAbility.id === 'volt_surge' && lowHp && move.element === 'Volt') {
    abilityMult *= 1.3;
    abilityNote = 'Volt Surge powered up!';
  } else if (atkAbility.id === 'solar_blaze' && move.element === 'Pyro') {
    abilityMult *= weather === 'clear' || weather === 'starlight' ? 1.35 : 1.2;
    abilityNote = 'Solar Blaze ignited!';
  } else if (atkAbility.id === 'tidal_current' && move.element === 'Hydro') {
    abilityMult *= 1.25;
  } else if (atkAbility.id === 'verdant_bloom' && move.element === 'Flora') {
    abilityMult *= 1.2;
  } else if (atkAbility.id === 'swift_gale' && move.element === 'Aero') {
    abilityMult *= 1.2;
  } else if (atkAbility.id === 'shadow_veil' && (move.element === 'Umbra' || move.element === 'Astral')) {
    abilityMult *= 1.18;
  } else if (atkAbility.id === 'champion_spirit') {
    const bondBoost = 1 + Math.min(0.25, attacker.bond * 0.0025);
    abilityMult *= bondBoost;
    if (attacker.bond >= 40) abilityNote = 'Champion Spirit resonated!';
  }

  if (defAbility.id === 'iron_carapace' && move.category === 'physical') {
    abilityMult *= 0.82;
  } else if (defAbility.id === 'frost_armor' && (move.element === 'Pyro' || move.element === 'Brawler')) {
    abilityMult *= 0.82;
  } else if (defAbility.id === 'tidal_current' && weather === 'rain') {
    abilityMult *= 0.88;
  }

  const variance = 0.88 + Math.random() * 0.14;
  const base =
    (((2 * attacker.level) / 5 + 2) *
      move.power *
      ((attacker.atk * atkMod) / Math.max(1, defender.def * defMod))) /
      50 +
    2;

  return {
    damage: Math.max(
      1,
      Math.floor(base * stab * effectiveness * critMult * burnPenalty * weatherMult * abilityMult * damageScale * variance)
    ),
    effectiveness,
    isCrit,
    missed: false,
    abilityNote,
  };
}

export function chooseEnemyAiMove(
  enemy: CreatureInstance,
  player: CreatureInstance,
  difficulty: DifficultyLevel
): MoveDef {
  const cfg = DIFFICULTY_CONFIGS[difficulty] ?? DIFFICULTY_CONFIGS.standard;
  const available = enemy.moves
    .map((slot) => MOVES_CATALOG[slot.moveId])
    .filter((mv): mv is MoveDef => Boolean(mv));
  if (available.length === 0) return MOVES_CATALOG.quick_dash;
  if (!cfg.smartAi) {
    return available[Math.floor(Math.random() * available.length)];
  }
  const enemySp = CREATURE_SPECIES[enemy.speciesKey];
  const playerSp = CREATURE_SPECIES[player.speciesKey];
  const scored = available.map((mv) => {
    if (mv.category === 'status') {
      const wantStatus =
        mv.statusInflict && player.status === 'none'
          ? 52
          : mv.statBoost && enemy.currentHp > enemy.maxHp * 0.55
            ? 44
            : 10;
      return { mv, score: wantStatus + Math.random() * 14 };
    }
    const eff = getElementEffectiveness(mv.element, playerSp.elements);
    const stab = enemySp.elements.includes(mv.element) ? 1.45 : 1;
    const randJitter = difficulty === 'master' ? Math.random() * 8 : Math.random() * 24;
    return { mv, score: mv.power * eff * stab + randJitter };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0].mv;
}

export function computeCaptureProbability(
  target: CreatureInstance,
  orbType: 'captureOrb' | 'greatOrb' | 'ultraOrb' | 'wildOrb',
  isWildArea: boolean,
  difficulty: DifficultyLevel = 'standard'
): number {
  const sp = CREATURE_SPECIES[target.speciesKey];
  const orbBonus =
    orbType === 'ultraOrb'
      ? 2.25
      : orbType === 'wildOrb'
        ? isWildArea
          ? 2.4
          : 1.0
        : orbType === 'greatOrb'
          ? 1.6
          : 1.05;
  const statusBonus: Record<StatusCondition, number> = {
    none: 1.0,
    paralyzed: 1.35,
    burned: 1.3,
    poisoned: 1.3,
    asleep: 1.75,
  };
  const diffMult = DIFFICULTY_CONFIGS[difficulty]?.captureBonus ?? 1;
  const hpFactor = Math.max(0.25, (3 * target.maxHp - 2 * target.currentHp) / (3 * target.maxHp));
  return Math.min(0.96, sp.catchRate * orbBonus * statusBonus[target.status] * hpFactor * diffMult);
}

export const SHOP_CATALOG: {
  key: keyof BagInventory;
  name: string;
  price: number;
  desc: string;
}[] = [
  { key: 'captureOrb', name: 'Capture Orb', price: 150, desc: 'Standard device for catching wild creatures.' },
  { key: 'greatOrb', name: 'Great Orb', price: 400, desc: '1.6× capture multiplier for tougher species.' },
  { key: 'ultraOrb', name: 'Ultra Orb', price: 900, desc: '2.25× high-grade capture performance.' },
  { key: 'wildOrb', name: 'Wildlands Orb', price: 650, desc: '2.4× boost inside Emerald Wildlands.' },
  { key: 'vitaPotion', name: 'Vita Potion', price: 120, desc: 'Restores 35 HP to one creature.' },
  { key: 'superVita', name: 'Super Vita', price: 350, desc: 'Restores 75 HP to one creature.' },
  { key: 'hyperVita', name: 'Hyper Vita', price: 800, desc: 'Restores 160 HP to one creature.' },
  { key: 'cureAll', name: 'Cure Tonic', price: 250, desc: 'Clears Burn, Paralysis, Poison, and Sleep.' },
  { key: 'emberStone', name: 'Ember Stone', price: 1800, desc: 'Triggers Pyro stone evolutions.' },
  { key: 'tideStone', name: 'Tide Stone', price: 1800, desc: 'Triggers Hydro stone evolutions.' },
  { key: 'voltStone', name: 'Volt Stone', price: 1800, desc: 'Triggers Volt stone evolutions.' },
  { key: 'terraStone', name: 'Terra Stone', price: 1800, desc: 'Triggers Terra/Iron stone evolutions.' },
];
