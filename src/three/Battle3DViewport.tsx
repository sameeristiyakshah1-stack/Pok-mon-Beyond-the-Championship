import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Backpack, MessageSquareHeart, Shield, Sparkles, Swords, Users, Wind } from 'lucide-react';
import {
  CREATURE_SPECIES,
  ELEMENT_COLORS,
  MOVES_CATALOG,
  chooseEnemyAiMove,
  computeBattleDamage,
  computeCaptureProbability,
  getElementEffectiveness,
  getSpeciesAbility,
  grantCreatureXp,
} from '../data/creatures';
import { DIFFICULTY_CONFIGS } from '../data/progression';
import type {
  BagInventory,
  CreatureInstance,
  DifficultyLevel,
  LanguageCode,
  MoveDef,
  WeatherType,
  ZoneNpcDef,
} from '../types/rpg';
import { playSfx, speakCharacterLine, startBgm } from '../services/voiceEngine';
import {
  animateCreatureRig,
  buildBattleEnvironment,
  buildCaptureOrbMesh,
  buildCreatureMesh,
  buildSkyDome,
  buildTrainerMesh,
  detectSoftwareGl,
  scheduleNextFrame,
} from './proceduralBuilders';
import { CreaturePortrait } from '../components/CreaturePortrait';

export interface ActiveBattleRequest {
  kind: 'wild' | 'trainer';
  zoneId: string;
  zoneName: string;
  isWildArea: boolean;
  isMysterious?: boolean;
  weather: WeatherType;
  isStadium: boolean;
  npc?: ZoneNpcDef;
  staticEncounterId?: string;
  enemies: CreatureInstance[];
}

interface Battle3DViewportProps {
  battle: ActiveBattleRequest;
  party: CreatureInstance[];
  bag: BagInventory;
  maxCaptureLevel: number;
  trainerName: string;
  jacketColor?: string;
  hairColor?: string;
  mentorStyle: string;
  difficulty: DifficultyLevel;
  badgesCount: number;
  language: LanguageCode;
  voiceEnabled: boolean;
  isOnline: boolean;
  onFinishBattle: (result: {
    outcome: 'win' | 'loss' | 'flee';
    updatedParty: CreatureInstance[];
    updatedBag: BagInventory;
    capturedCreature?: CreatureInstance;
    staticEncounterId?: string;
    xpEarned: number;
    creditsEarned: number;
    badgeAwarded?: string;
    defeatedNpcId?: string;
    usedHealingItem?: boolean;
    superEffectiveCount?: number;
  }) => void;
}

type BattleMenuTab = 'root' | 'moves' | 'bag' | 'switch';

interface AnimTrigger {
  type: 'idle' | 'player_attack' | 'enemy_attack' | 'orb_throw' | 'evolve';
  colorHex?: string;
  startTime: number;
  caught?: boolean;
  evolveToKey?: string;
}

export const Battle3DViewport: React.FC<Battle3DViewportProps> = ({
  battle,
  party: initialParty,
  bag: initialBag,
  maxCaptureLevel,
  trainerName,
  jacketColor = '#2563EB',
  hairColor = '#0F172A',
  mentorStyle,
  difficulty,
  badgesCount,
  language,
  voiceEnabled,
  isOnline,
  onFinishBattle,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [party, setParty] = useState<CreatureInstance[]>(() =>
    initialParty.map((m) => ({ ...m, moves: m.moves.map((mv) => ({ ...mv })) }))
  );
  const [activeIdx, setActiveIdx] = useState<number>(() => {
    const idx = initialParty.findIndex((m) => m.currentHp > 0);
    return idx >= 0 ? idx : 0;
  });
  const [enemies, setEnemies] = useState<CreatureInstance[]>(() =>
    battle.enemies.map((m) => ({ ...m, moves: m.moves.map((mv) => ({ ...mv })) }))
  );
  const [enemyIdx, setEnemyIdx] = useState(0);
  const [bag, setBag] = useState<BagInventory>({ ...initialBag });
  const [tab, setTab] = useState<BattleMenuTab>('root');
  const [busy, setBusy] = useState(false);
  const [battleLog, setBattleLog] = useState<string>(() =>
    battle.kind === 'trainer' && battle.npc
      ? `${battle.npc.name} challenges you to a ${battle.isStadium ? 'Stadium Match' : 'Trainer Battle'}!`
      : `A wild ${CREATURE_SPECIES[battle.enemies[0].speciesKey]?.name ?? 'Creature'} appeared!`
  );
  const [mentorTip, setMentorTip] = useState<string | null>(null);
  const [xpAccum, setXpAccum] = useState(0);
  const [playerBoost, setPlayerBoost] = useState({ atk: 1, def: 1 });
  const [enemyBoost, setEnemyBoost] = useState({ atk: 1, def: 1 });
  const [evolutionBanner, setEvolutionBanner] = useState<{ from: string; to: string } | null>(null);

  const playerMon = party[activeIdx] ?? party[0];
  const enemyMon = enemies[enemyIdx] ?? enemies[0];
  const playerSp = CREATURE_SPECIES[playerMon.speciesKey];
  const enemySp = CREATURE_SPECIES[enemyMon.speciesKey];
  const playerAbility = getSpeciesAbility(playerMon.speciesKey);
  const enemyAbility = getSpeciesAbility(enemyMon.speciesKey);
  const diffCfg = DIFFICULTY_CONFIGS[difficulty] ?? DIFFICULTY_CONFIGS.standard;

  // Ref-mirrors prevent stale closures during multi-step async battle resolution
  const mountedRef = useRef(true);
  const bagRef = useRef(bag);
  bagRef.current = bag;
  const xpRef = useRef(xpAccum);
  xpRef.current = xpAccum;
  const enemiesRef = useRef(enemies);
  enemiesRef.current = enemies;
  const enemyIdxRef = useRef(enemyIdx);
  enemyIdxRef.current = enemyIdx;
  const usedHealingItemRef = useRef(false);
  const superEffRef = useRef(0);

  const animRef = useRef<AnimTrigger>({ type: 'idle', startTime: 0 });
  const enemyCaughtHideRef = useRef(false);
  const speciesPairRef = useRef({ pKey: playerMon.speciesKey, eKey: enemyMon.speciesKey });
  speciesPairRef.current = { pKey: playerMon.speciesKey, eKey: enemyMon.speciesKey };

  // Battle BGM lifecycle & safe unmount marker
  useEffect(() => {
    mountedRef.current = true;
    const isMythicOrLegend = battle.enemies.some((e) => {
      const rar = CREATURE_SPECIES[e.speciesKey]?.rarity;
      return rar === 'legendary' || rar === 'mythical';
    });
    if (isMythicOrLegend) {
      startBgm('battle_legendary');
    } else if (battle.isStadium || battle.npc?.role === 'rival') {
      startBgm('battle_boss');
    } else {
      startBgm('battle_wild');
    }
    return () => {
      mountedRef.current = false;
    };
  }, [battle]);

  // Build & manage 3D Battle Scene
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 420);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    renderer.shadowMap.enabled = !isSoftwareGl;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const bgHex = battle.isStadium
      ? '#1E293B'
      : battle.isMysterious || battle.weather === 'starlight'
        ? '#1E1B4B'
        : battle.weather === 'storm'
          ? '#334155'
          : '#87CEEB';
    scene.fog = new THREE.FogExp2(bgHex, battle.isStadium ? 0.007 : 0.006);

    const skyDome = buildSkyDome(bgHex);
    skyDome.update(battle.isStadium || battle.isMysterious ? 'starlight' : battle.weather, bgHex, 0);
    scene.add(skyDome.mesh);

    const initW = container.clientWidth || 800;
    const initH = Math.max(1, container.clientHeight || 420);
    const initAspect = initW / initH;
    const camera = new THREE.PerspectiveCamera(
      initAspect < 1 ? 54 : 44,
      initAspect,
      0.1,
      240
    );
    camera.position.set(-5.6, 3.8, 7.8);
    camera.lookAt(0.4, 1.1, -0.4);

    // Matte Natural Outdoor / Stadium Lighting (no RoomEnvironment studio glare)
    const hemi = new THREE.HemisphereLight('#DCEEFF', '#263829', 0.68);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFF5E4', 1.2);
    keyLight.position.set(8, 16, 10);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -14;
    keyLight.shadow.camera.right = 14;
    keyLight.shadow.camera.top = 14;
    keyLight.shadow.camera.bottom = -14;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(battle.isStadium ? '#93C5FD' : '#FEF3C7', 0.28);
    rimLight.position.set(-8, 7, -11);
    scene.add(rimLight);

    // Full 360-Degree 3D Battle Environment (Stadium Colosseum OR Forest Clearing)
    const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const battleEnv = buildBattleEnvironment({
      isStadium: battle.isStadium,
      weather: battle.weather,
      maxAnisotropy: maxAniso,
    });
    scene.add(battleEnv.group);

    // Trainers Standing Behind Their Creatures on the Battle Field
    const playerTrainer = buildTrainerMesh({ jacketColor, hairColor });
    playerTrainer.group.position.set(-5.4, 0.16, 4.1);
    playerTrainer.group.rotation.y = Math.PI * 0.72;
    scene.add(playerTrainer.group);

    let enemyTrainer: ReturnType<typeof buildTrainerMesh> | null = null;
    if (battle.kind === 'trainer' && battle.npc) {
      enemyTrainer = buildTrainerMesh({
        jacketColor: battle.npc.jacketColor,
        hairColor: battle.npc.role === 'mentor' ? '#0F172A' : '#475569',
        role: battle.npc.role,
      });
      enemyTrainer.group.position.set(5.4, 0.16, -4.1);
      enemyTrainer.group.rotation.y = -Math.PI * 0.28;
      scene.add(enemyTrainer.group);
    }

    // Creature Holders
    const playerSlot = new THREE.Group();
    playerSlot.position.set(-2.9, 0.16, 2.0);
    playerSlot.rotation.y = Math.PI * 0.72;
    scene.add(playerSlot);

    const enemySlot = new THREE.Group();
    enemySlot.position.set(2.9, 0.16, -2.0);
    enemySlot.rotation.y = -Math.PI * 0.28;
    scene.add(enemySlot);

    let loadedPKey = '';
    let loadedEKey = '';

    const disposeSlot = (slot: THREE.Group) => {
      slot.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (!m.isMesh) return;
        m.geometry?.dispose();
        const disposeMt = (mt: THREE.Material) => {
          const std = mt as THREE.MeshStandardMaterial;
          if (std.map && !std.map.userData?.shared) std.map.dispose();
          if (std.bumpMap && !std.bumpMap.userData?.shared) std.bumpMap.dispose();
          mt.dispose();
        };
        if (Array.isArray(m.material)) m.material.forEach(disposeMt);
        else if (m.material) disposeMt(m.material);
      });
      slot.clear();
    };

    const syncCreatureModels = () => {
      if (loadedPKey !== speciesPairRef.current.pKey) {
        loadedPKey = speciesPairRef.current.pKey;
        disposeSlot(playerSlot);
        playerSlot.add(buildCreatureMesh(loadedPKey));
      }
      if (loadedEKey !== speciesPairRef.current.eKey) {
        loadedEKey = speciesPairRef.current.eKey;
        disposeSlot(enemySlot);
        enemySlot.add(buildCreatureMesh(loadedEKey));
      }
    };
    syncCreatureModels();

    // Authentic Pokéball-Style Capture Orb Mesh
    const orbGroup = buildCaptureOrbMesh(0.28, '#DC2626');
    orbGroup.visible = false;
    scene.add(orbGroup);

    // Move Projectile / Burst Sphere + Expanding Shockwave Ring + Evolution Helix Ring
    const fxMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 16, 14),
      new THREE.MeshStandardMaterial({ color: '#FACC15', emissive: '#F59E0B', emissiveIntensity: 1.2, transparent: true, opacity: 0.9 })
    );
    fxMesh.visible = false;
    scene.add(fxMesh);

    const shockRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.1, 0.09, 10, 32),
      new THREE.MeshBasicMaterial({ color: '#FACC15', transparent: true, opacity: 0.85 })
    );
    shockRing.rotation.x = Math.PI / 2;
    shockRing.visible = false;
    scene.add(shockRing);

    const evoRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.4, 0.08, 8, 28),
      new THREE.MeshStandardMaterial({ color: '#38BDF8', emissive: '#38BDF8', emissiveIntensity: 1.0 })
    );
    evoRing.rotation.x = Math.PI / 2;
    evoRing.visible = false;
    scene.add(evoRing);

    const syncViewportSize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 800;
      const h = Math.max(1, container.clientHeight || 420);
      const aspect = w / h;
      camera.aspect = aspect;
      camera.fov = aspect < 1 ? 54 : 44;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(syncViewportSize);
    resizeObserver.observe(container);
    let orientTimer: number | null = null;
    const handleOrientationChange = () => {
      if (orientTimer !== null) window.clearTimeout(orientTimer);
      orientTimer = window.setTimeout(syncViewportSize, 120);
    };
    window.addEventListener('orientationchange', handleOrientationChange);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let disposed = false;
    let contextLost = false;
    let frameHandle: { cancel: () => void } | null = null;
    let prevTime = performance.now();

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      frameHandle?.cancel();
    };
    const handleContextRestored = () => {
      contextLost = false;
      frameHandle = scheduleNextFrame(renderer, isSoftwareGl, tick);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const tick = () => {
      if (disposed || contextLost) return;
      syncCreatureModels();
      const now = performance.now();
      const dt = Math.min(0.06, Math.max(0.008, (now - prevTime) / 1000));
      prevTime = now;
      const elapsed = (now - animRef.current.startTime) / 1000;

      // Sky drift, Stadium floodlight sway & floating arena energy motes
      skyDome.update(battle.isStadium ? 'starlight' : battle.weather, bgHex, now * 0.001);
      battleEnv.motes.rotation.y += dt * 0.08;
      battleEnv.spotlightBeams.forEach((b, idx) => {
        b.rotation.z = Math.sin(now * 0.0012 + idx) * 0.14;
      });

      // Live creature animations & trainer breathing
      if (playerSlot.children[0]) animateCreatureRig(playerSlot.children[0], now * 0.001, 0, 1.15);
      if (enemySlot.children[0]) animateCreatureRig(enemySlot.children[0], now * 0.001, 1.7, 1.15);
      playerTrainer.bodyPivot.position.y = Math.sin(now * 0.003) * 0.02;
      playerTrainer.rightArm.rotation.x = THREE.MathUtils.damp(playerTrainer.rightArm.rotation.x, -0.15, 8, dt);
      if (enemyTrainer) {
        enemyTrainer.bodyPivot.position.y = Math.sin(now * 0.003 + 1.2) * 0.02;
        enemyTrainer.rightArm.rotation.x = THREE.MathUtils.damp(enemyTrainer.rightArm.rotation.x, -0.15, 8, dt);
      }

      // Default idle stances
      playerSlot.position.set(-2.9, 0.16 + Math.sin(now * 0.004) * 0.05, 2.0);
      enemySlot.position.set(2.9, 0.16 + Math.sin(now * 0.004 + 1.5) * 0.05, -2.0);
      enemySlot.visible = !enemyCaughtHideRef.current;
      orbGroup.visible = false;
      fxMesh.visible = false;
      shockRing.visible = false;
      evoRing.visible = false;
      playerSlot.scale.setScalar(1);

      let camTargetX = -5.8 + Math.sin(now * 0.0007) * 0.85;
      let camTargetY = 3.8 + Math.sin(now * 0.001) * 0.25;
      let camTargetZ = 8.1 + Math.cos(now * 0.0007) * 0.55;

      if (animRef.current.type === 'player_attack' && elapsed < 0.75) {
        const t = elapsed / 0.75;
        const lunge = Math.sin(t * Math.PI);
        playerTrainer.rightArm.rotation.x = -1.75 * Math.sin(Math.min(1, t * 2) * Math.PI);
        playerSlot.position.x = -2.9 + lunge * 1.45;
        playerSlot.position.z = 2.0 - lunge * 1.05;
        camTargetX = -4.2;
        camTargetY = 3.2;
        camTargetZ = 6.2;
        fxMesh.visible = true;
        const fxCol = animRef.current.colorHex || '#F59E0B';
        (fxMesh.material as THREE.MeshStandardMaterial).color.set(fxCol);
        (fxMesh.material as THREE.MeshStandardMaterial).emissive.set(fxCol);
        fxMesh.position.set(
          THREE.MathUtils.lerp(-2.2, 2.9, Math.min(1, t * 1.3)),
          1.05 + Math.sin(t * Math.PI) * 0.65,
          THREE.MathUtils.lerp(1.4, -2.0, Math.min(1, t * 1.3))
        );
        fxMesh.scale.setScalar(0.85 + Math.sin(t * Math.PI) * 0.8);
        if (t > 0.45) {
          enemySlot.position.x = 2.9 + Math.sin(t * 40) * 0.25;
          shockRing.visible = true;
          shockRing.position.set(2.9, 0.75, -2.0);
          shockRing.scale.setScalar(0.5 + (t - 0.45) * 3.4);
          (shockRing.material as THREE.MeshBasicMaterial).color.set(fxCol);
          (shockRing.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - (t - 0.45) * 1.9);
        }
      } else if (animRef.current.type === 'enemy_attack' && elapsed < 0.75) {
        const t = elapsed / 0.75;
        const lunge = Math.sin(t * Math.PI);
        if (enemyTrainer) {
          enemyTrainer.rightArm.rotation.x = -1.75 * Math.sin(Math.min(1, t * 2) * Math.PI);
        }
        enemySlot.position.x = 2.9 - lunge * 1.45;
        enemySlot.position.z = -2.0 + lunge * 1.05;
        camTargetX = -6.8;
        camTargetY = 4.1;
        camTargetZ = 8.4;
        fxMesh.visible = true;
        const fxCol = animRef.current.colorHex || '#EF4444';
        (fxMesh.material as THREE.MeshStandardMaterial).color.set(fxCol);
        (fxMesh.material as THREE.MeshStandardMaterial).emissive.set(fxCol);
        fxMesh.position.set(
          THREE.MathUtils.lerp(2.2, -2.9, Math.min(1, t * 1.3)),
          1.05 + Math.sin(t * Math.PI) * 0.65,
          THREE.MathUtils.lerp(-1.4, 2.0, Math.min(1, t * 1.3))
        );
        if (t > 0.45) {
          playerSlot.position.x = -2.9 + Math.sin(t * 40) * 0.25;
          shockRing.visible = true;
          shockRing.position.set(-2.9, 0.75, 2.0);
          shockRing.scale.setScalar(0.5 + (t - 0.45) * 3.4);
          (shockRing.material as THREE.MeshBasicMaterial).color.set(fxCol);
          (shockRing.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - (t - 0.45) * 1.9);
        }
      } else if (animRef.current.type === 'orb_throw' && elapsed < 1.8) {
        orbGroup.visible = true;
        playerTrainer.rightArm.rotation.x = elapsed < 0.55 ? -2.2 : -0.4;
        camTargetX = -2.8;
        camTargetY = 3.1;
        camTargetZ = 5.4;
        if (elapsed < 0.55) {
          const t = elapsed / 0.55;
          orbGroup.position.set(
            THREE.MathUtils.lerp(-4.8, 2.9, t),
            1.4 + Math.sin(t * Math.PI) * 2.5,
            THREE.MathUtils.lerp(3.6, -2.0, t)
          );
          orbGroup.rotation.x += 0.25;
        } else {
          enemySlot.visible = false;
          orbGroup.position.set(2.9, 0.44, -2.0);
          orbGroup.rotation.z = Math.sin((elapsed - 0.55) * 14) * 0.42;
        }
      } else if (animRef.current.type === 'evolve' && elapsed < 2.2) {
        const t = elapsed / 2.2;
        evoRing.visible = true;
        evoRing.position.set(-2.9, 0.45 + t * 2.2, 2.0);
        evoRing.rotation.z += 0.14;
        const pulse = 1 + Math.sin(t * Math.PI * 6) * 0.25;
        playerSlot.scale.setScalar(pulse);
        camTargetX = -4.2;
        camTargetY = 3.0;
        camTargetZ = 5.6;
      }

      camera.position.x = THREE.MathUtils.damp(camera.position.x, camTargetX, 5, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, camTargetY, 5, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, camTargetZ, 5, dt);
      camera.lookAt(0.2, 1.2, -0.2);

      renderer.render(scene, camera);
      frameHandle = scheduleNextFrame(renderer, isSoftwareGl, tick);
    };

    frameHandle = scheduleNextFrame(renderer, isSoftwareGl, tick);

    return () => {
      disposed = true;
      frameHandle?.cancel();
      if (orientTimer !== null) window.clearTimeout(orientTimer);
      window.removeEventListener('orientationchange', handleOrientationChange);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      resizeObserver.disconnect();
      battleEnv.disposables.textures.forEach((t) => t.dispose());
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          const disposeMat = (mt: THREE.Material) => {
            const std = mt as THREE.MeshStandardMaterial;
            if (std.map && !std.map.userData?.shared) std.map.dispose();
            if (std.bumpMap && !std.bumpMap.userData?.shared) std.bumpMap.dispose();
            mt.dispose();
          };
          if (Array.isArray(m.material)) m.material.forEach(disposeMat);
          else if (m.material) disposeMat(m.material);
        }
      });
      renderer.dispose();
    };
  }, [battle.isStadium, battle.weather]);

  const delay = (ms: number) => new Promise((res) => setTimeout(res, ms));

  const handleEnemyDefeated = async (
    currParty: CreatureInstance[],
    currActiveIdx: number,
    defeatedEnemy: CreatureInstance
  ): Promise<void> => {
    playSfx('faint', voiceEnabled);
    await delay(240);
    if (!mountedRef.current) return;

    const rawXp = defeatedEnemy.level * 18 + (battle.kind === 'trainer' ? 35 : 15);
    const gainXp = Math.round(rawXp * diffCfg.rewardMult);
    const shareXp = Math.max(1, Math.round(gainXp * 0.45));
    const totalXp = xpRef.current + gainXp;
    xpRef.current = totalXp;
    setXpAccum(totalXp);

    const activeXpRes = grantCreatureXp(currParty[currActiveIdx], gainXp);
    const nextParty = currParty.map((m, idx) => {
      if (idx === currActiveIdx) return activeXpRes.updated;
      if (m.currentHp > 0) return grantCreatureXp(m, shareXp).updated;
      return m;
    });
    setParty(nextParty);

    const defeatedName = CREATURE_SPECIES[defeatedEnemy.speciesKey]?.name ?? defeatedEnemy.speciesKey;
    const activeName = CREATURE_SPECIES[currParty[currActiveIdx].speciesKey]?.name ?? 'Partner';
    let msg = `${defeatedName} fainted! ${activeName} gained +${gainXp} XP (Party +${shareXp} XP).`;
    if (activeXpRes.leveledUp) msg += ` Reached Lv.${activeXpRes.updated.level}!`;
    if (activeXpRes.learnedMoveName) msg += ` Learned ${activeXpRes.learnedMoveName}!`;
    setBattleLog(msg);

    if (activeXpRes.evolvedFromName && activeXpRes.evolvedToKey) {
      const evoName = CREATURE_SPECIES[activeXpRes.evolvedToKey]?.name ?? activeXpRes.evolvedToKey;
      setEvolutionBanner({ from: activeXpRes.evolvedFromName, to: evoName });
      animRef.current = { type: 'evolve', startTime: performance.now(), evolveToKey: activeXpRes.evolvedToKey };
      playSfx('evolve', voiceEnabled);
      setBattleLog(`Evolution! ${activeXpRes.evolvedFromName} evolved into ${evoName}!`);
      await delay(960);
      if (!mountedRef.current) return;
      setEvolutionBanner(null);
    } else {
      await delay(260);
      if (!mountedRef.current) return;
    }

    const curEnemyIdx = enemyIdxRef.current;
    const curEnemies = enemiesRef.current;
    if (curEnemyIdx + 1 < curEnemies.length) {
      const nextE = curEnemyIdx + 1;
      enemyCaughtHideRef.current = false;
      enemyIdxRef.current = nextE;
      setEnemyIdx(nextE);
      setEnemyBoost({ atk: 1, def: 1 });
      playSfx('switch', voiceEnabled);
      setBattleLog(`${battle.npc?.name || 'Challenger'} sent out ${CREATURE_SPECIES[curEnemies[nextE].speciesKey].name}!`);
      setBusy(false);
      return;
    }

    const baseCredits =
      battle.kind === 'trainer'
        ? battle.npc?.rewardCredits ?? 600
        : Math.round(defeatedEnemy.level * 22);
    const creditsEarned = Math.round(baseCredits * diffCfg.rewardMult);
    const badgeAwarded = battle.npc?.badgeId;
    if (badgeAwarded) playSfx('badge', voiceEnabled);

    onFinishBattle({
      outcome: 'win',
      updatedParty: nextParty,
      updatedBag: bagRef.current,
      xpEarned: totalXp,
      creditsEarned,
      badgeAwarded,
      defeatedNpcId: battle.npc?.id,
      usedHealingItem: usedHealingItemRef.current,
      superEffectiveCount: superEffRef.current,
    });
  };

  const executeEnemyMove = async (
    currentParty: CreatureInstance[],
    currentActiveIdx: number,
    currentEnemy: CreatureInstance,
    pBoost = playerBoost,
    eBoost = enemyBoost,
    forcedMove?: MoveDef
  ): Promise<{
    party: CreatureInstance[];
    activeIdx: number;
    enemy: CreatureInstance;
    battleEnded: boolean;
  }> => {
    const pTarget = currentParty[currentActiveIdx];
    let updatedEnemy = currentEnemy;
    if (!pTarget || pTarget.currentHp <= 0 || currentEnemy.currentHp <= 0 || !mountedRef.current) {
      return { party: currentParty, activeIdx: currentActiveIdx, enemy: updatedEnemy, battleEnded: false };
    }

    const enemyName = CREATURE_SPECIES[currentEnemy.speciesKey].name;
    const eIdx = enemyIdxRef.current;

    if (currentEnemy.status === 'asleep') {
      if (Math.random() < 0.35) {
        updatedEnemy = { ...currentEnemy, status: 'none' };
        setEnemies((prev) => prev.map((e, idx) => (idx === eIdx ? updatedEnemy : e)));
        setBattleLog(`Opponent ${enemyName} woke up!`);
        await delay(340);
        if (!mountedRef.current) return { party: currentParty, activeIdx: currentActiveIdx, enemy: updatedEnemy, battleEnded: true };
      } else {
        setBattleLog(`Opponent ${enemyName} is fast asleep!`);
        await delay(420);
        return { party: currentParty, activeIdx: currentActiveIdx, enemy: updatedEnemy, battleEnded: false };
      }
    }
    if (updatedEnemy.status === 'paralyzed' && Math.random() < 0.28) {
      setBattleLog(`Opponent ${enemyName} is paralyzed and couldn't move!`);
      await delay(420);
      return { party: currentParty, activeIdx: currentActiveIdx, enemy: updatedEnemy, battleEnded: false };
    }

    const eMove: MoveDef = forcedMove ?? chooseEnemyAiMove(updatedEnemy, pTarget, difficulty);

    animRef.current = {
      type: 'enemy_attack',
      colorHex: ELEMENT_COLORS[eMove.element].hex,
      startTime: performance.now(),
    };
    playSfx('attack', voiceEnabled);

    if (eMove.category === 'status') {
      await delay(420);
      if (!mountedRef.current) return { party: currentParty, activeIdx: currentActiveIdx, enemy: updatedEnemy, battleEnded: true };
      let nextParty = currentParty;
      if (eMove.statBoost?.stat === 'atk') eBoost.atk = Math.min(2.2, eBoost.atk + 0.35);
      if (eMove.statBoost?.stat === 'def') eBoost.def = Math.min(2.2, eBoost.def + 0.35);
      setEnemyBoost({ ...eBoost });
      if (eMove.statusInflict && pTarget.status === 'none' && Math.random() < eMove.statusInflict.chance) {
        playSfx('status', voiceEnabled);
        nextParty = currentParty.map((m, idx) =>
          idx === currentActiveIdx ? { ...m, status: eMove.statusInflict!.condition } : m
        );
        setParty(nextParty);
      }
      setBattleLog(`Opponent ${enemyName} used ${eMove.name}!`);
      return { party: nextParty, activeIdx: currentActiveIdx, enemy: updatedEnemy, battleEnded: false };
    }

    const res = computeBattleDamage({
      attacker: updatedEnemy,
      defender: pTarget,
      move: eMove,
      atkMod: eBoost.atk,
      defMod: pBoost.def,
      weather: battle.weather,
      damageScale: diffCfg.enemyDamageMult,
    });

    await delay(440);
    if (!mountedRef.current) return { party: currentParty, activeIdx: currentActiveIdx, enemy: updatedEnemy, battleEnded: true };
    if (res.missed) {
      setBattleLog(`Opponent ${enemyName}'s ${eMove.name} missed!`);
      return { party: currentParty, activeIdx: currentActiveIdx, enemy: updatedEnemy, battleEnded: false };
    }

    if (res.isCrit) playSfx('crit', voiceEnabled);

    const newHp = Math.max(0, pTarget.currentHp - res.damage);
    let pStatus = pTarget.status;
    if (newHp > 0 && eMove.statusInflict && pStatus === 'none' && Math.random() < eMove.statusInflict.chance) {
      pStatus = eMove.statusInflict.condition;
      playSfx('status', voiceEnabled);
    }

    // Defender Passive Ability: Static Coat contact paralysis
    let staticNote = '';
    const defAb = getSpeciesAbility(pTarget.speciesKey);
    if (
      defAb.id === 'static_coat' &&
      eMove.category === 'physical' &&
      updatedEnemy.status === 'none' &&
      Math.random() < 0.25
    ) {
      updatedEnemy = { ...updatedEnemy, status: 'paralyzed' };
      setEnemies((prev) => prev.map((e, idx) => (idx === eIdx ? updatedEnemy : e)));
      playSfx('status', voiceEnabled);
      staticNote = ` ${CREATURE_SPECIES[pTarget.speciesKey].name}'s Static Coat paralyzed ${enemyName}!`;
    }

    const updatedParty = currentParty.map((m, idx) =>
      idx === currentActiveIdx ? { ...m, currentHp: newHp, status: pStatus } : m
    );
    setParty(updatedParty);

    const effNote =
      res.effectiveness > 1 ? " It's super effective!" : res.effectiveness < 1 && res.effectiveness > 0 ? ' Not very effective.' : '';
    setBattleLog(
      `Opponent ${enemyName} used ${eMove.name} (-${res.damage} HP).${res.isCrit ? ' Critical hit!' : ''}${effNote}${staticNote}`
    );

    if (newHp <= 0) {
      playSfx('faint', voiceEnabled);
      await delay(300);
      if (!mountedRef.current) return { party: updatedParty, activeIdx: currentActiveIdx, enemy: updatedEnemy, battleEnded: true };
      const nextHealthy = updatedParty.findIndex((m) => m.currentHp > 0);
      if (nextHealthy === -1) {
        setBattleLog('All party creatures fainted — returning to Sanctuary...');
        await delay(320);
        if (!mountedRef.current) return { party: updatedParty, activeIdx: currentActiveIdx, enemy: updatedEnemy, battleEnded: true };
        onFinishBattle({
          outcome: 'loss',
          updatedParty,
          updatedBag: bagRef.current,
          xpEarned: xpRef.current,
          creditsEarned: 0,
        });
        return { party: updatedParty, activeIdx: currentActiveIdx, enemy: updatedEnemy, battleEnded: true };
      }
      setActiveIdx(nextHealthy);
      setPlayerBoost({ atk: 1, def: 1 });
      playSfx('switch', voiceEnabled);
      setBattleLog(`Sent out ${CREATURE_SPECIES[updatedParty[nextHealthy].speciesKey].name}!`);
      return { party: updatedParty, activeIdx: nextHealthy, enemy: updatedEnemy, battleEnded: false };
    }

    return { party: updatedParty, activeIdx: currentActiveIdx, enemy: updatedEnemy, battleEnded: false };
  };

  const applyEndOfTurnStatus = async (
    currParty: CreatureInstance[],
    currActiveIdx: number,
    currEnemy: CreatureInstance
  ): Promise<boolean> => {
    let nextParty = currParty;
    let nextActiveIdx = currActiveIdx;
    let nextEnemy = currEnemy;
    const eIdx = enemyIdxRef.current;

    const pMon = nextParty[nextActiveIdx];
    // Verdant Bloom passive gentle regen
    if (pMon && pMon.currentHp > 0 && pMon.currentHp < pMon.maxHp && getSpeciesAbility(pMon.speciesKey).id === 'verdant_bloom') {
      const healHp = Math.max(1, Math.floor(pMon.maxHp * 0.08));
      const newHp = Math.min(pMon.maxHp, pMon.currentHp + healHp);
      nextParty = nextParty.map((m, idx) => (idx === nextActiveIdx ? { ...m, currentHp: newHp } : m));
      setParty(nextParty);
      setBattleLog(`${CREATURE_SPECIES[pMon.speciesKey].name}'s Verdant Bloom restored +${healHp} HP.`);
      await delay(320);
      if (!mountedRef.current) return true;
    }

    const pMonAfterRegen = nextParty[nextActiveIdx];
    if (pMonAfterRegen && pMonAfterRegen.currentHp > 0 && (pMonAfterRegen.status === 'burned' || pMonAfterRegen.status === 'poisoned')) {
      const tickDmg = Math.max(1, Math.floor(pMonAfterRegen.maxHp / 8));
      const newHp = Math.max(0, pMonAfterRegen.currentHp - tickDmg);
      nextParty = nextParty.map((m, idx) => (idx === nextActiveIdx ? { ...m, currentHp: newHp } : m));
      setParty(nextParty);
      setBattleLog(
        `${CREATURE_SPECIES[pMonAfterRegen.speciesKey].name} took ${tickDmg} damage from ${
          pMonAfterRegen.status === 'burned' ? 'its burn' : 'poison'
        }!`
      );
      await delay(360);
      if (!mountedRef.current) return true;
      if (newHp <= 0) {
        playSfx('faint', voiceEnabled);
        const nextHealthy = nextParty.findIndex((m) => m.currentHp > 0);
        if (nextHealthy === -1) {
          setBattleLog('All party creatures fainted — returning to Sanctuary...');
          await delay(300);
          if (!mountedRef.current) return true;
          onFinishBattle({
            outcome: 'loss',
            updatedParty: nextParty,
            updatedBag: bagRef.current,
            xpEarned: xpRef.current,
            creditsEarned: 0,
          });
          return true;
        }
        nextActiveIdx = nextHealthy;
        setActiveIdx(nextHealthy);
        setPlayerBoost({ atk: 1, def: 1 });
        playSfx('switch', voiceEnabled);
        setBattleLog(`Go, ${CREATURE_SPECIES[nextParty[nextHealthy].speciesKey].name}!`);
        await delay(280);
        if (!mountedRef.current) return true;
      }
    }

    if (nextEnemy.currentHp > 0 && (nextEnemy.status === 'burned' || nextEnemy.status === 'poisoned')) {
      const eTick = Math.max(1, Math.floor(nextEnemy.maxHp / 8));
      const eNewHp = Math.max(0, nextEnemy.currentHp - eTick);
      nextEnemy = { ...nextEnemy, currentHp: eNewHp };
      setEnemies((prev) => prev.map((e, idx) => (idx === eIdx ? nextEnemy : e)));
      setBattleLog(
        `Opponent ${CREATURE_SPECIES[nextEnemy.speciesKey].name} took ${eTick} damage from ${
          nextEnemy.status === 'burned' ? 'its burn' : 'poison'
        }!`
      );
      await delay(360);
      if (!mountedRef.current) return true;
      if (eNewHp <= 0) {
        await handleEnemyDefeated(nextParty, nextActiveIdx, nextEnemy);
        return true;
      }
    }

    return false;
  };

  const handleUseMove = async (moveSlotIdx: number) => {
    if (busy || playerMon.currentHp <= 0) return;
    const slot = playerMon.moves[moveSlotIdx];
    const move = MOVES_CATALOG[slot?.moveId];
    if (!slot || !move || slot.pp <= 0) return;

    setBusy(true);
    setTab('root');

    const eMove: MoveDef = chooseEnemyAiMove(enemyMon, playerMon, difficulty);

    const pPriority = move.id === 'quick_dash' ? 1 : 0;
    const ePriority = eMove.id === 'quick_dash' ? 1 : 0;
    const pSwift = getSpeciesAbility(playerMon.speciesKey).id === 'swift_gale' ? 1.18 : 1;
    const eSwift = getSpeciesAbility(enemyMon.speciesKey).id === 'swift_gale' ? 1.18 : 1;
    const pEffSpeed = playerMon.spd * pSwift * (playerMon.status === 'paralyzed' ? 0.5 : 1);
    const eEffSpeed = enemyMon.spd * eSwift * (enemyMon.status === 'paralyzed' ? 0.5 : 1);
    const enemyGoesFirst = ePriority > pPriority || (ePriority === pPriority && eEffSpeed > pEffSpeed);

    let curParty = party;
    let curActiveIdx = activeIdx;
    let curEnemy = enemyMon;
    const curPBoost = { ...playerBoost };
    const curEBoost = { ...enemyBoost };
    const eIdx = enemyIdxRef.current;

    const executePlayerMoveStep = async () => {
      if (!mountedRef.current) return true;
      let activeMon = curParty[curActiveIdx];
      const activeName = CREATURE_SPECIES[activeMon.speciesKey].name;

      if (activeMon.status === 'asleep') {
        if (Math.random() < 0.35) {
          curParty = curParty.map((m, i) => (i === curActiveIdx ? { ...m, status: 'none' } : m));
          setParty(curParty);
          activeMon = curParty[curActiveIdx];
          setBattleLog(`${activeName} woke up!`);
          await delay(340);
          if (!mountedRef.current) return true;
        } else {
          setBattleLog(`${activeName} is fast asleep!`);
          await delay(420);
          return false;
        }
      }
      if (activeMon.status === 'paralyzed' && Math.random() < 0.25) {
        setBattleLog(`${activeName} is paralyzed and couldn't move!`);
        await delay(420);
        return false;
      }

      curParty = curParty.map((m, i) =>
        i === curActiveIdx
          ? {
              ...m,
              moves: m.moves.map((mv, mi) => (mi === moveSlotIdx ? { ...mv, pp: mv.pp - 1 } : mv)),
            }
          : m
      );
      setParty(curParty);

      if (move.category === 'status') {
        animRef.current = {
          type: 'player_attack',
          colorHex: ELEMENT_COLORS[move.element].hex,
          startTime: performance.now(),
        };
        if (move.statBoost?.stat === 'atk') curPBoost.atk = Math.min(2.2, curPBoost.atk + 0.35);
        if (move.statBoost?.stat === 'def') curPBoost.def = Math.min(2.2, curPBoost.def + 0.35);
        if (move.statusInflict) {
          curEnemy = { ...curEnemy, status: move.statusInflict.condition };
          playSfx('status', voiceEnabled);
        } else {
          playSfx('heal', voiceEnabled);
        }
        setPlayerBoost({ ...curPBoost });
        setEnemies((prev) => prev.map((e, idx) => (idx === eIdx ? curEnemy : e)));
        setBattleLog(`${activeName} used ${move.name}!`);
        await delay(420);
      } else {
        animRef.current = {
          type: 'player_attack',
          colorHex: ELEMENT_COLORS[move.element].hex,
          startTime: performance.now(),
        };
        const res = computeBattleDamage({
          attacker: curParty[curActiveIdx],
          defender: curEnemy,
          move,
          atkMod: curPBoost.atk,
          defMod: curEBoost.def,
          weather: battle.weather,
        });
        if (res.effectiveness > 1) {
          superEffRef.current += 1;
          playSfx(res.isCrit ? 'crit' : 'super_hit', voiceEnabled);
        } else {
          playSfx(res.isCrit ? 'crit' : 'attack', voiceEnabled);
        }
        await delay(440);
        if (!mountedRef.current) return true;

        if (res.missed) {
          setBattleLog(`${activeName}'s ${move.name} missed!`);
        } else {
          const eNewHp = Math.max(0, curEnemy.currentHp - res.damage);
          let newStatus = curEnemy.status;
          if (eNewHp > 0 && move.statusInflict && newStatus === 'none' && Math.random() < move.statusInflict.chance) {
            newStatus = move.statusInflict.condition;
            playSfx('status', voiceEnabled);
          }

          // Check opponent Static Coat contact paralysis
          let eStaticMsg = '';
          const eAb = getSpeciesAbility(curEnemy.speciesKey);
          if (
            eAb.id === 'static_coat' &&
            move.category === 'physical' &&
            curParty[curActiveIdx].status === 'none' &&
            Math.random() < 0.25
          ) {
            curParty = curParty.map((m, i) => (i === curActiveIdx ? { ...m, status: 'paralyzed' } : m));
            setParty(curParty);
            playSfx('status', voiceEnabled);
            eStaticMsg = ` ${enemySp.name}'s Static Coat paralyzed ${activeName}!`;
          }

          curEnemy = { ...curEnemy, currentHp: eNewHp, status: newStatus };
          setEnemies((prev) => prev.map((e, idx) => (idx === eIdx ? curEnemy : e)));
          const effStr =
            res.effectiveness > 1
              ? " It's super effective!"
              : res.effectiveness < 1 && res.effectiveness > 0
                ? ' Not very effective...'
                : res.effectiveness === 0
                  ? ' No effect!'
                  : '';
          const abNote = res.abilityNote ? ` (${res.abilityNote})` : '';
          setBattleLog(
            `${activeName} used ${move.name} (-${res.damage} HP).${res.isCrit ? ' Critical hit!' : ''}${effStr}${abNote}${eStaticMsg}`
          );
        }
      }

      if (curEnemy.currentHp <= 0) {
        await handleEnemyDefeated(curParty, curActiveIdx, curEnemy);
        return true;
      }
      return false;
    };

    if (enemyGoesFirst) {
      const eRes = await executeEnemyMove(curParty, curActiveIdx, curEnemy, curPBoost, curEBoost, eMove);
      curParty = eRes.party;
      curEnemy = eRes.enemy;
      if (eRes.battleEnded) return;
      if (eRes.activeIdx === curActiveIdx) {
        await delay(180);
        const pEnded = await executePlayerMoveStep();
        if (pEnded) return;
      } else {
        curActiveIdx = eRes.activeIdx;
        curPBoost.atk = 1;
        curPBoost.def = 1;
      }
    } else {
      const pEnded = await executePlayerMoveStep();
      if (pEnded) return;
      await delay(180);
      const eRes = await executeEnemyMove(curParty, curActiveIdx, curEnemy, curPBoost, curEBoost, eMove);
      curParty = eRes.party;
      curActiveIdx = eRes.activeIdx;
      curEnemy = eRes.enemy;
      if (eRes.battleEnded) return;
    }

    const statusEnded = await applyEndOfTurnStatus(curParty, curActiveIdx, curEnemy);
    if (!statusEnded && mountedRef.current) setBusy(false);
  };

  const handleThrowOrb = async (orbKey: 'captureOrb' | 'greatOrb' | 'ultraOrb' | 'wildOrb') => {
    const curBag = bagRef.current;
    if (busy || battle.kind !== 'wild' || curBag[orbKey] <= 0) return;
    if (enemyMon.level > maxCaptureLevel) {
      setBattleLog(
        `${enemySp.name} is Lv.${enemyMon.level} (above your Lv.${maxCaptureLevel} Badge Cap)! Earn more Stadium Badges to capture stronger creatures.`
      );
      return;
    }

    setBusy(true);
    setTab('root');
    const nextBag = { ...curBag, [orbKey]: curBag[orbKey] - 1 };
    bagRef.current = nextBag;
    setBag(nextBag);

    const prob = computeCaptureProbability(enemyMon, orbKey, battle.isWildArea, difficulty);
    const caught = Math.random() < prob;

    animRef.current = { type: 'orb_throw', startTime: performance.now(), caught };
    setBattleLog(`You threw a ${orbKey.replace('Orb', ' Orb')}!`);
    await delay(860);
    if (!mountedRef.current) return;

    if (caught) {
      enemyCaughtHideRef.current = true;
      playSfx('catch', voiceEnabled);
      const captured = {
        ...enemyMon,
        caughtZone: battle.zoneId,
        caughtAt: new Date().toISOString(),
      };
      const xpBonus = Math.round(enemyMon.level * 14 * diffCfg.rewardMult);
      const xpRes = grantCreatureXp(party[activeIdx], xpBonus);
      const updatedParty = party.map((m, idx) => (idx === activeIdx ? xpRes.updated : m));
      setBattleLog(`The Capture Orb wobbled... Gotcha! ${enemySp.name} was caught! (+${xpBonus} XP)`);
      await delay(280);
      if (!mountedRef.current) return;
      onFinishBattle({
        outcome: 'win',
        updatedParty,
        updatedBag: bagRef.current,
        capturedCreature: captured,
        staticEncounterId: battle.staticEncounterId,
        xpEarned: xpRef.current + xpBonus,
        creditsEarned: Math.round(120 * diffCfg.rewardMult),
        usedHealingItem: usedHealingItemRef.current,
        superEffectiveCount: superEffRef.current,
      });
      return;
    }

    setBattleLog(`Oh no! The wild ${enemySp.name} broke free!`);
    await delay(380);
    if (!mountedRef.current) return;
    const eRes = await executeEnemyMove(party, activeIdx, enemyMon);
    if (eRes.battleEnded) return;
    const statusEnded = await applyEndOfTurnStatus(eRes.party, eRes.activeIdx, eRes.enemy);
    if (!statusEnded && mountedRef.current) setBusy(false);
  };

  const handleUseHealItem = async (itemKey: 'vitaPotion' | 'superVita' | 'hyperVita' | 'cureAll') => {
    const curBag = bagRef.current;
    if (busy || curBag[itemKey] <= 0) return;
    setBusy(true);
    setTab('root');
    usedHealingItemRef.current = true;

    const healAmount = itemKey === 'hyperVita' ? 160 : itemKey === 'superVita' ? 75 : itemKey === 'vitaPotion' ? 35 : 0;
    const nextBag = { ...curBag, [itemKey]: curBag[itemKey] - 1 };
    bagRef.current = nextBag;
    setBag(nextBag);
    playSfx('heal', voiceEnabled);

    const nextParty = party.map((m, idx) =>
      idx === activeIdx
        ? {
            ...m,
            currentHp: itemKey === 'cureAll' ? m.currentHp : Math.min(m.maxHp, m.currentHp + healAmount),
            status: itemKey === 'cureAll' ? 'none' : m.status,
          }
        : m
    );
    setParty(nextParty);
    setBattleLog(`Used ${itemKey === 'cureAll' ? 'Cure Tonic' : 'Vita Restorative'} on ${playerSp.name}!`);
    await delay(420);
    if (!mountedRef.current) return;
    const eRes = await executeEnemyMove(nextParty, activeIdx, enemyMon);
    if (eRes.battleEnded) return;
    const statusEnded = await applyEndOfTurnStatus(eRes.party, eRes.activeIdx, eRes.enemy);
    if (!statusEnded && mountedRef.current) setBusy(false);
  };

  const handleSwitchCreature = async (newIdx: number) => {
    if (busy || newIdx === activeIdx || party[newIdx].currentHp <= 0) return;
    setBusy(true);
    setTab('root');
    playSfx('switch', voiceEnabled);
    setActiveIdx(newIdx);
    setPlayerBoost({ atk: 1, def: 1 });
    setBattleLog(`Come back ${playerSp.name}! Go, ${CREATURE_SPECIES[party[newIdx].speciesKey].name}!`);
    await delay(400);
    if (!mountedRef.current) return;
    const eRes = await executeEnemyMove(party, newIdx, enemyMon, { atk: 1, def: 1 }, enemyBoost);
    if (eRes.battleEnded) return;
    const statusEnded = await applyEndOfTurnStatus(eRes.party, eRes.activeIdx, eRes.enemy);
    if (!statusEnded && mountedRef.current) setBusy(false);
  };

  const handleAskMentorKael = async () => {
    setMentorTip('Grand Master Kael is analyzing the matchup...');
    let quote = `Watch ${enemySp.name}'s ${enemySp.elements.join('/')} typing—use super-effective moves and weaken wild targets before throwing a Capture Orb!`;

    if (isOnline) {
      try {
        const res = await fetch('/api/mentor-dialogue', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            trainerName,
            zoneName: battle.zoneName,
            mentorStyle,
            badgesCount,
            activeCreature: playerSp.name,
            enemyCreature: enemySp.name,
            language,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { kaelLine?: string; tacticalAdvice?: string };
          if (data.kaelLine) {
            quote = `${data.kaelLine} ${data.tacticalAdvice || ''}`.trim();
          }
        }
      } catch {
        // offline / fallback tip
      }
    }

    setMentorTip(quote);
    speakCharacterLine({
      text: quote,
      speakerRole: 'kael',
      language,
      voiceEnabled,
      isOnline,
    });
  };

  const hpBarColor = (cur: number, max: number) => {
    const pct = cur / Math.max(1, max);
    if (pct > 0.5) return 'bg-emerald-500';
    if (pct > 0.22) return 'bg-amber-400';
    return 'bg-red-500';
  };

  return (
    <div className="flex flex-col compact-landscape:flex-row flex-1 w-full h-full min-h-0 overflow-hidden bg-slate-950 text-white select-none">
      {/* 3D Arena Canvas Area */}
      <div className="relative flex-1 min-w-0 min-h-0 overflow-hidden">
        <div ref={mountRef} className="w-full h-full" />

        {/* Enemy Status HUD (Top-Right, authentic RPG nameplate + Pokéball team dots) */}
        <div className="absolute top-3 right-3 compact-landscape:top-2 compact-landscape:right-2 w-56 sm:w-72 compact-landscape:w-48 rounded-xl bg-slate-900/95 border border-slate-700 p-3 compact-landscape:p-2 shadow-lg">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <CreaturePortrait speciesKey={enemyMon.speciesKey} size={34} className="shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-extrabold truncate">{enemySp.name}</p>
                  {enemySp.rarity && (enemySp.rarity === 'legendary' || enemySp.rarity === 'mythical' || enemySp.rarity === 'rare') && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase shrink-0 ${
                        enemySp.rarity === 'legendary'
                          ? 'bg-amber-500 text-slate-950'
                          : enemySp.rarity === 'mythical'
                            ? 'bg-fuchsia-600 text-white'
                            : 'bg-sky-600 text-white'
                      }`}
                    >
                      {enemySp.rarity}
                    </span>
                  )}
                  {enemyMon.status !== 'none' && (
                    <span className="px-1 py-0.5 rounded bg-amber-600 text-[9px] font-black text-white uppercase shrink-0">
                      {enemyMon.status === 'burned' ? 'BRN' : enemyMon.status === 'poisoned' ? 'PSN' : enemyMon.status === 'paralyzed' ? 'PAR' : 'SLP'}
                    </span>
                  )}
                </div>
                <p className="text-[10px] font-mono text-slate-400 truncate">
                  {enemySp.elements.join(' · ')} · {enemyAbility.name}
                </p>
              </div>
            </div>
            <span className="text-xs font-mono font-bold text-amber-400 shrink-0">Lv.{enemyMon.level}</span>
          </div>
          <div className="mt-2 compact-landscape:mt-1.5 h-2.5 compact-landscape:h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${hpBarColor(enemyMon.currentHp, enemyMon.maxHp)}`}
              style={{ width: `${Math.round((enemyMon.currentHp / Math.max(1, enemyMon.maxHp)) * 100)}%` }}
            />
          </div>
          {battle.kind === 'trainer' && (
            <div className="mt-1.5 flex items-center justify-end gap-1" aria-label="Opponent Party">
              {enemies.map((e, i) => (
                <span
                  key={e.uid || i}
                  className={`w-2.5 h-2.5 rounded-full border ${
                    e.currentHp > 0 ? 'bg-red-500 border-white/80' : 'bg-slate-800 border-slate-600'
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        {/* Player Status HUD (Bottom-Left above controls, with XP bar & Party Dots) */}
        <div className="absolute bottom-3 left-3 compact-landscape:bottom-2 compact-landscape:left-2 w-56 sm:w-72 compact-landscape:w-48 rounded-xl bg-slate-900/95 border border-slate-700 p-3 compact-landscape:p-2 shadow-lg">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <CreaturePortrait speciesKey={playerMon.speciesKey} size={34} className="shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-extrabold truncate">{playerSp.name}</p>
                  {playerMon.status !== 'none' && (
                    <span className="px-1 py-0.5 rounded bg-amber-600 text-[9px] font-black text-white uppercase shrink-0">
                      {playerMon.status === 'burned' ? 'BRN' : playerMon.status === 'poisoned' ? 'PSN' : playerMon.status === 'paralyzed' ? 'PAR' : 'SLP'}
                    </span>
                  )}
                </div>
                <p className="text-[10px] font-mono text-slate-400 truncate">
                  {playerAbility.name} · Bond {playerMon.bond}
                </p>
              </div>
            </div>
            <span className="text-xs font-mono font-bold text-sky-400 shrink-0">Lv.{playerMon.level}</span>
          </div>
          <div className="mt-2 compact-landscape:mt-1.5 h-2.5 compact-landscape:h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${hpBarColor(playerMon.currentHp, playerMon.maxHp)}`}
              style={{ width: `${Math.round((playerMon.currentHp / Math.max(1, playerMon.maxHp)) * 100)}%` }}
            />
          </div>
          <div className="mt-1 h-1 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-sky-500 transition-all duration-300"
              style={{ width: `${Math.min(100, Math.round((playerMon.xp / Math.max(1, playerMon.nextLevelXp)) * 100))}%` }}
            />
          </div>
          <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-slate-300">
            <span>
              HP {playerMon.currentHp}/{playerMon.maxHp}
            </span>
            <div className="flex items-center gap-1">
              {party.map((pm, idx) => (
                <span
                  key={pm.uid || idx}
                  className={`w-2 h-2 rounded-full border ${
                    pm.currentHp > 0
                      ? idx === activeIdx
                        ? 'bg-emerald-400 border-white'
                        : 'bg-red-500 border-white/70'
                      : 'bg-slate-800 border-slate-600'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Evolution Cutscene Overlay Banner */}
        {evolutionBanner && (
          <div className="absolute inset-x-3 sm:inset-x-0 top-1/3 mx-auto max-w-md rounded-2xl bg-slate-900/95 border-2 border-amber-400 p-4 text-center shadow-2xl">
            <Sparkles className="w-7 h-7 text-amber-400 mx-auto mb-1 animate-spin" />
            <p className="text-xs uppercase tracking-widest text-amber-300 font-bold">Evolution Cutscene</p>
            <p className="text-lg font-extrabold mt-0.5">
              {evolutionBanner.from} → {evolutionBanner.to}!
            </p>
          </div>
        )}
      </div>

      {/* Battle Command Deck (Stacks bottom in portrait/desktop; docks as scrollable right rail in mobile landscape) */}
      <div className="border-t compact-landscape:border-t-0 compact-landscape:border-l border-slate-800 bg-slate-900 p-3 sm:p-4 pb-safe compact-landscape:w-72 sm:compact-landscape:w-80 compact-landscape:p-2.5 compact-landscape:overflow-y-auto compact-landscape:shrink-0 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs sm:text-sm compact-landscape:text-xs font-semibold text-slate-100 leading-snug">{battleLog}</p>
          <button
            type="button"
            onClick={handleAskMentorKael}
            className="min-h-[42px] px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform"
          >
            <MessageSquareHeart className="w-3.5 h-3.5" />
            <span>Ask Mentor Kael</span>
          </button>
        </div>

        {mentorTip && (
          <div className="rounded-xl bg-indigo-950/80 border border-indigo-500/50 px-3 py-2 text-xs text-indigo-100">
            <span className="font-bold text-amber-300">Grand Master Kael: </span>
            {mentorTip}
          </div>
        )}

        {tab === 'root' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 compact-landscape:grid-cols-2 gap-2.5 compact-landscape:gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setTab('moves')}
              className="min-h-[48px] compact-landscape:min-h-[44px] py-3 compact-landscape:py-2 px-4 compact-landscape:px-2.5 rounded-2xl bg-red-600 hover:bg-red-500 disabled:opacity-50 font-extrabold text-sm compact-landscape:text-xs flex items-center justify-center gap-2 active:scale-95 transition-transform"
            >
              <Swords className="w-4 h-4 shrink-0" />
              <span>Fight</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setTab('bag')}
              className="min-h-[48px] compact-landscape:min-h-[44px] py-3 compact-landscape:py-2 px-4 compact-landscape:px-2.5 rounded-2xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 font-extrabold text-sm compact-landscape:text-xs flex items-center justify-center gap-2 active:scale-95 transition-transform"
            >
              <Backpack className="w-4 h-4 shrink-0" />
              <span>Bag & Orbs</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setTab('switch')}
              className="min-h-[48px] compact-landscape:min-h-[44px] py-3 compact-landscape:py-2 px-4 compact-landscape:px-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 font-extrabold text-sm compact-landscape:text-xs flex items-center justify-center gap-2 active:scale-95 transition-transform"
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>Switch ({party.filter((p) => p.currentHp > 0).length})</span>
            </button>
            <button
              type="button"
              disabled={busy || battle.kind === 'trainer'}
              onClick={() =>
                onFinishBattle({
                  outcome: 'flee',
                  updatedParty: party,
                  updatedBag: bag,
                  xpEarned: xpAccum,
                  creditsEarned: 0,
                })
              }
              className="min-h-[48px] compact-landscape:min-h-[44px] py-3 compact-landscape:py-2 px-4 compact-landscape:px-2.5 rounded-2xl bg-slate-700 hover:bg-slate-600 disabled:opacity-40 font-extrabold text-sm compact-landscape:text-xs flex items-center justify-center gap-2 active:scale-95 transition-transform"
            >
              <Wind className="w-4 h-4 shrink-0" />
              <span>{battle.kind === 'trainer' ? 'Trainer Lock' : 'Escape'}</span>
            </button>
          </div>
        )}

        {tab === 'moves' && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 sm:grid-cols-4 compact-landscape:grid-cols-1 gap-2">
              {playerMon.moves.map((slot, idx) => {
                const mv = MOVES_CATALOG[slot.moveId];
                if (!mv) return null;
                const eff = mv.category === 'status' ? 1 : getElementEffectiveness(mv.element, enemySp.elements);
                return (
                  <button
                    key={slot.moveId}
                    type="button"
                    disabled={busy || slot.pp <= 0}
                    onClick={() => handleUseMove(idx)}
                    className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-left disabled:opacity-40"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-extrabold truncate">{mv.name}</span>
                      <span
                        className="text-[10px] font-mono px-1.5 py-0.5 rounded font-bold text-white"
                        style={{ backgroundColor: ELEMENT_COLORS[mv.element].hex }}
                      >
                        {mv.element}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-300 mt-1">
                      <span>
                        Pwr {mv.power || '—'} · PP {slot.pp}/{slot.maxPp}
                      </span>
                      {mv.category !== 'status' && eff !== 1 && (
                        <span
                          className={
                            eff > 1
                              ? 'text-emerald-400 font-bold'
                              : eff === 0
                                ? 'text-slate-400 font-bold'
                                : 'text-rose-400 font-bold'
                          }
                        >
                          {eff > 1 ? 'Super Effective' : eff === 0 ? 'No Effect' : 'Not Very Effective'}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setTab('root')}
              className="text-xs text-slate-400 hover:text-white underline py-1"
            >
              ← Back to Battle Commands
            </button>
          </div>
        )}

        {tab === 'bag' && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 sm:grid-cols-4 compact-landscape:grid-cols-2 gap-2">
              {battle.kind === 'wild' &&
                (['captureOrb', 'greatOrb', 'ultraOrb', 'wildOrb'] as const).map((orb) => (
                  <button
                    key={orb}
                    type="button"
                    disabled={busy || bag[orb] <= 0}
                    onClick={() => handleThrowOrb(orb)}
                    className="p-2 rounded-xl bg-sky-900/60 hover:bg-sky-800/80 border border-sky-500/40 text-left disabled:opacity-40"
                  >
                    <p className="text-xs font-bold capitalize">{orb.replace('Orb', ' Orb')}</p>
                    <p className="text-[10px] font-mono text-sky-300">Qty: {bag[orb]}</p>
                  </button>
                ))}
              {(['vitaPotion', 'superVita', 'hyperVita', 'cureAll'] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  disabled={busy || bag[item] <= 0}
                  onClick={() => handleUseHealItem(item)}
                  className="p-2 rounded-xl bg-emerald-900/50 hover:bg-emerald-800/70 border border-emerald-500/40 text-left disabled:opacity-40"
                >
                  <p className="text-xs font-bold">
                    {item === 'cureAll' ? 'Cure Tonic' : item === 'vitaPotion' ? 'Vita Potion' : item === 'superVita' ? 'Super Vita' : 'Hyper Vita'}
                  </p>
                  <p className="text-[10px] font-mono text-emerald-300">Qty: {bag[item]}</p>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setTab('root')}
              className="text-xs text-slate-400 hover:text-white underline py-1"
            >
              ← Back
            </button>
          </div>
        )}

        {tab === 'switch' && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 sm:grid-cols-3 compact-landscape:grid-cols-1 gap-2">
              {party.map((mon, idx) => {
                const sp = CREATURE_SPECIES[mon.speciesKey];
                return (
                  <button
                    key={mon.uid}
                    type="button"
                    disabled={busy || idx === activeIdx || mon.currentHp <= 0}
                    onClick={() => handleSwitchCreature(idx)}
                    className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 flex items-center gap-2 text-left disabled:opacity-40"
                  >
                    <CreaturePortrait speciesKey={mon.speciesKey} size={32} />
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">
                        {sp.name} Lv.{mon.level}
                      </p>
                      <p className="text-[10px] font-mono text-slate-300">
                        HP {mon.currentHp}/{mon.maxHp}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setTab('root')}
              className="text-xs text-slate-400 hover:text-white underline py-1"
            >
              ← Back
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
