import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Bike,
  CloudRain,
  Compass,
  Hand,
  Menu,
  Sparkles,
  Sun,
  Waves,
  Wind,
  Zap,
} from 'lucide-react';
import { BADGE_DETAILS, GYM_BADGE_IDS, REGION_ZONES } from '../data/aureliaWorld';
import { CREATURE_SPECIES } from '../data/creatures';
import { DIFFICULTY_CONFIGS, QUESTS_CATALOG, getCurrentStoryChapter, getQuestProgress } from '../data/progression';
import { playSfx, startBgm } from '../services/voiceEngine';
import { CreaturePortrait } from '../components/CreaturePortrait';
import type {
  GameSaveState,
  MovementMode,
  RegionZoneDef,
  RegionZoneId,
  StaticEncounterDef,
  WeatherType,
  ZoneItemPodDef,
  ZoneNpcDef,
  ZonePortalDef,
} from '../types/rpg';
import {
  animateCreatureRig,
  buildCreatureMesh,
  buildEnvironmentGroup,
  buildSkyDome,
  buildTrainerMesh,
  detectSoftwareGl,
  scheduleNextFrame,
  type BuiltEnvironment,
} from './proceduralBuilders';

interface RoamingMob {
  id: string;
  speciesKey: string;
  level: number;
  mesh: THREE.Group;
  homeX: number;
  homeZ: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  angle: number;
  speed: number;
}

interface Overworld3DViewportProps {
  saveState: GameSaveState;
  paused: boolean;
  suspended?: boolean;
  onUpdatePosition: (x: number, z: number) => void;
  onEnterPortal: (portal: ZonePortalDef) => void;
  onEnterBuildingDoor: (building: RegionZoneDef['buildings'][number]) => void;
  onInteractNpc: (npc: ZoneNpcDef) => void;
  onCollectPod: (pod: ZoneItemPodDef) => void;
  onTriggerWildBattle: (speciesKey: string, level: number, fromRoaming: boolean) => void;
  onTriggerStaticEncounter: (enc: StaticEncounterDef) => void;
  onCycleWeather: () => void;
  onOpenMenu: () => void;
}

const WEATHER_ICON: Record<WeatherType, React.ReactNode> = {
  clear: <Sun className="w-3.5 h-3.5 text-amber-400" />,
  breeze: <Wind className="w-3.5 h-3.5 text-emerald-400" />,
  rain: <CloudRain className="w-3.5 h-3.5 text-sky-400" />,
  storm: <Zap className="w-3.5 h-3.5 text-yellow-300" />,
  starlight: <Sparkles className="w-3.5 h-3.5 text-violet-300" />,
};

export const Overworld3DViewport: React.FC<Overworld3DViewportProps> = ({
  saveState,
  paused,
  suspended = false,
  onUpdatePosition,
  onEnterPortal,
  onEnterBuildingDoor,
  onInteractNpc,
  onCollectPod,
  onTriggerWildBattle,
  onTriggerStaticEncounter,
  onCycleWeather,
  onOpenMenu,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [movementMode, setMovementMode] = useState<MovementMode>('walk');
  const [nearbyPrompt, setNearbyPrompt] = useState<{ label: string; kind: 'npc' | 'portal' | 'pod' } | null>(null);
  const [blockedNotice, setBlockedNotice] = useState<string | null>(null);
  const [zoneBanner, setZoneBanner] = useState<string | null>(null);

  const [stickOffset, setStickOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const stickBaseRef = useRef<HTMLDivElement | null>(null);
  const stickPointerId = useRef<number | null>(null);

  const keysRef = useRef<Record<string, boolean>>({});
  const joyVecRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 });
  const sprintToggleRef = useRef(false);
  const cycleToggleRef = useRef(false);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const suspendedRef = useRef(suspended);
  suspendedRef.current = suspended;
  const builtEnvRef = useRef<BuiltEnvironment | null>(null);
  const resumeLoopRef = useRef<(() => void) | null>(null);
  const lastModeRef = useRef<MovementMode>('walk');
  const lastPromptKeyRef = useRef<string>('');
  const lastBlockedRef = useRef<string | null>(null);

  const vibrate = (ms = 12) => {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  };

  const updateStickFromPointer = (clientX: number, clientY: number) => {
    const el = stickBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.42;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const angle = Math.atan2(dy, dx);
    const ox = Math.cos(angle) * clamped;
    const oy = Math.sin(angle) * clamped;
    setStickOffset({ x: ox, y: oy });
    const norm = dist > 4 ? clamped / maxR : 0;
    joyVecRef.current = {
      x: Math.cos(angle) * norm,
      z: Math.sin(angle) * norm,
    };
  };

  const callbacksRef = useRef({
    onUpdatePosition,
    onEnterPortal,
    onEnterBuildingDoor,
    onInteractNpc,
    onCollectPod,
    onTriggerWildBattle,
    onTriggerStaticEncounter,
  });
  callbacksRef.current = {
    onUpdatePosition,
    onEnterPortal,
    onEnterBuildingDoor,
    onInteractNpc,
    onCollectPod,
    onTriggerWildBattle,
    onTriggerStaticEncounter,
  };

  const stateRef = useRef(saveState);
  stateRef.current = saveState;

  const zone = REGION_ZONES[saveState.currentZone];

  const getPortalLockReason = (portal: ZonePortalDef): string | null => {
    if (portal.requiresBadge && !stateRef.current.badges.includes(portal.requiresBadge)) {
      return `Requires ${BADGE_DETAILS[portal.requiresBadge]?.name ?? portal.requiresBadge}`;
    }
    if (portal.requiresBadgesCount) {
      const earnedGyms = GYM_BADGE_IDS.filter((id) => stateRef.current.badges.includes(id)).length;
      if (earnedGyms < portal.requiresBadgesCount) {
        return `Requires ${portal.requiresBadgesCount} Gym Badges`;
      }
    }
    return null;
  };

  const handleInteractAction = () => {
    const curZone = REGION_ZONES[stateRef.current.currentZone];
    const px = playerPosRef.current.x;
    const pz = playerPosRef.current.z;

    for (const pod of curZone.itemPods) {
      if (!stateRef.current.collectedPods.includes(pod.id) && Math.hypot(pod.x - px, pod.z - pz) < 3.2) {
        callbacksRef.current.onCollectPod(pod);
        return;
      }
    }
    for (const enc of curZone.staticEncounters ?? []) {
      const caught = stateRef.current.storyFlags.includes(`static_caught_${enc.id}`);
      if (!caught && Math.hypot(enc.x - px, enc.z - pz) < 3.8) {
        callbacksRef.current.onTriggerStaticEncounter(enc);
        return;
      }
    }
    for (const npc of curZone.npcs) {
      if (Math.hypot(npc.x - px, npc.z - pz) < 3.8) {
        callbacksRef.current.onInteractNpc(npc);
        return;
      }
    }
    for (const b of curZone.buildings) {
      if (!b.interiorZone) continue;
      const doorX = b.x;
      const doorZ = b.z + b.d / 2 + 1.35;
      if (Math.hypot(doorX - px, doorZ - pz) < 3.2) {
        callbacksRef.current.onEnterBuildingDoor(b);
        return;
      }
    }
    for (const portal of curZone.portals) {
      if (Math.hypot(portal.x - px, portal.z - pz) < 3.6) {
        const lockReason = getPortalLockReason(portal);
        if (lockReason) {
          setBlockedNotice(`${lockReason} to enter ${portal.label}`);
          setTimeout(() => setBlockedNotice(null), 2600);
        } else {
          callbacksRef.current.onEnterPortal(portal);
        }
        return;
      }
    }
  };

  const playerPosRef = useRef({ x: saveState.playerX, z: saveState.playerZ });
  const prevZoneRef = useRef<RegionZoneId>(saveState.currentZone);
  const interactRef = useRef(handleInteractAction);
  interactRef.current = handleInteractAction;
  const npcSightCooldownsRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    const zoneChanged = prevZoneRef.current !== saveState.currentZone;
    prevZoneRef.current = saveState.currentZone;
    const dist = Math.hypot(
      playerPosRef.current.x - saveState.playerX,
      playerPosRef.current.z - saveState.playerZ
    );
    if (zoneChanged || dist > 2.5) {
      playerPosRef.current = { x: saveState.playerX, z: saveState.playerZ };
    }
  }, [saveState.currentZone, saveState.playerX, saveState.playerZ]);

  // Ambient BGM switching when exploring overworld (suspended when battle owns BGM)
  useEffect(() => {
    if (suspended) return;
    if (zone.isMysterious) startBgm('mysterious');
    else if (zone.isInterior) startBgm('interior');
    else if (zone.isWildArea || zone.id === 'sunpath_route') startBgm('wild');
    else startBgm('town');
  }, [zone.id, zone.isMysterious, zone.isInterior, zone.isWildArea, suspended]);

  useEffect(() => {
    const zName = REGION_ZONES[saveState.currentZone]?.name;
    if (!zName) return;
    setZoneBanner(zName);
    const timer = window.setTimeout(() => setZoneBanner(null), 2600);
    return () => window.clearTimeout(timer);
  }, [saveState.currentZone]);

  // Suspend/resume overworld Three.js loop without tearing down WebGL state during battles
  useEffect(() => {
    if (suspended) {
      keysRef.current = {};
      joyVecRef.current = { x: 0, z: 0 };
      setStickOffset({ x: 0, y: 0 });
    } else {
      resumeLoopRef.current?.();
    }
  }, [suspended]);

  // Toggle collected pods, defeated trainer beacons, and caught static shrines without rebuilding 3D scene
  useEffect(() => {
    const env = builtEnvRef.current;
    if (!env) return;
    env.podMeshes.forEach((mesh, id) => {
      mesh.visible = !saveState.collectedPods.includes(id);
    });
    env.npcBeacons.forEach((beacon, id) => {
      beacon.visible = !saveState.defeatedTrainers.includes(id);
    });
    env.staticMeshes.forEach((mesh, id) => {
      mesh.visible = !saveState.storyFlags.includes(`static_caught_${id}`);
    });
  }, [saveState.collectedPods, saveState.defeatedTrainers, saveState.storyFlags]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (pausedRef.current) return;
      const k = e.key.toLowerCase();
      keysRef.current[k] = true;
      if (k === 'b' && stateRef.current.roadCycleUnlocked) {
        cycleToggleRef.current = !cycleToggleRef.current;
      }
      if (k === 'e' || k === ' ') {
        e.preventDefault();
        interactRef.current();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.key.toLowerCase()] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Main Three.js Scene Effect
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 500);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.92;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const initW = container.clientWidth || 800;
    const initH = Math.max(1, container.clientHeight || 500);
    const initAspect = initW / initH;
    const camera = new THREE.PerspectiveCamera(
      initAspect < 1 ? 62 : 50,
      initAspect,
      0.1,
      220
    );

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = zone.isInterior ? 4.2 : 5.5;
    controls.maxDistance = zone.isInterior ? 12.0 : 20;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;
    controls.minPolarAngle = 0.25;
    controls.enabled = true;

    // 3-Point Outdoor / Cozy Interior Lighting + Sky Dome
    const sceneFog = zone.isInterior ? null : new THREE.FogExp2(zone.skyColor, Math.min(0.006, zone.fogDensity));
    scene.fog = sceneFog;
    if (zone.isInterior) {
      scene.background = new THREE.Color(zone.skyColor);
    }
    const skyDome = buildSkyDome(zone.skyColor);
    skyDome.mesh.visible = !zone.isInterior;
    scene.add(skyDome.mesh);

    const hemiLight = new THREE.HemisphereLight('#DCEEFF', zone.isInterior ? '#475569' : '#3A5A40', zone.isInterior ? 0.85 : 0.65);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF5E4', zone.isInterior ? 0.95 : 1.18);
    keyLight.position.set(22, 34, 18);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 95;
    keyLight.shadow.camera.left = -28;
    keyLight.shadow.camera.right = 28;
    keyLight.shadow.camera.top = 28;
    keyLight.shadow.camera.bottom = -28;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);
    scene.add(keyLight.target);

    const rimLight = new THREE.DirectionalLight('#93C5FD', 0.22);
    rimLight.position.set(-22, 14, -24);
    scene.add(rimLight);

    // Environment
    const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const caughtStaticIds = stateRef.current.storyFlags
      .filter((f) => f.startsWith('static_caught_'))
      .map((f) => f.replace('static_caught_', ''));
    const builtEnv = buildEnvironmentGroup(
      zone,
      stateRef.current.collectedPods,
      stateRef.current.defeatedTrainers,
      maxAniso,
      caughtStaticIds
    );
    builtEnvRef.current = builtEnv;
    scene.add(builtEnv.group);

    // Player Rig
    const trainerRig = buildTrainerMesh({
      jacketColor: saveState.jacketColor,
      hairColor: saveState.hairColor,
    });
    trainerRig.group.position.set(playerPosRef.current.x, 0, playerPosRef.current.z);
    scene.add(trainerRig.group);

    camera.position.set(
      playerPosRef.current.x,
      zone.isInterior ? 4.4 : 4.9,
      playerPosRef.current.z + (zone.isInterior ? 7.2 : 9.2)
    );
    controls.target.set(playerPosRef.current.x, 1.45, playerPosRef.current.z);
    controls.update();

    // Active Lead Companion Follower Rig
    let companionKey = stateRef.current.party[0]?.speciesKey ?? '';
    let companionMesh: THREE.Group | null = companionKey ? buildCreatureMesh(companionKey) : null;
    const companionPos = new THREE.Vector3(playerPosRef.current.x - 1.35, 0, playerPosRef.current.z + 1.25);
    if (companionMesh) {
      companionMesh.scale.setScalar(0.86);
      companionMesh.position.copy(companionPos);
      scene.add(companionMesh);
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Roaming 3D Wild Creatures (Strictly bounded inside Wild Area Tall Grass patches — never clipping into towns/roads!)
    const roamingMobs: RoamingMob[] = [];
    if (zone.isWildArea && zone.grassZones.length > 0 && zone.wildPool.length > 0) {
      const roamCount = Math.min(6, Math.max(3, zone.grassZones.length * 2));
      for (let i = 0; i < roamCount; i++) {
        const gz = zone.grassZones[i % zone.grassZones.length];
        const matchingPool =
          gz.minLv !== undefined && gz.maxLv !== undefined
            ? zone.wildPool.filter((w) => w.maxLv >= gz.minLv! && w.minLv <= gz.maxLv!)
            : zone.wildPool;
        const pool = matchingPool.length > 0 ? matchingPool : zone.wildPool;
        const entry = pool[i % pool.length];
        if (!entry) continue;
        const baseX = (gz.minX + gz.maxX) / 2 + ((i % 2) * 2.2 - 1.1);
        const baseZ = (gz.minZ + gz.maxZ) / 2;
        const minLv = Math.max(entry.minLv, gz.minLv ?? entry.minLv);
        const maxLv = Math.min(entry.maxLv, gz.maxLv ?? entry.maxLv);
        const lv = Math.round((minLv + maxLv) / 2);
        const mobMesh = buildCreatureMesh(entry.speciesKey);
        mobMesh.position.set(baseX, 0, baseZ);
        scene.add(mobMesh);
        roamingMobs.push({
          id: `roam_${i}`,
          speciesKey: entry.speciesKey,
          level: lv,
          mesh: mobMesh,
          homeX: baseX,
          homeZ: baseZ,
          bounds: { minX: gz.minX + 0.8, maxX: gz.maxX - 0.8, minZ: gz.minZ + 0.8, maxZ: gz.maxZ - 0.8 },
          angle: i * 1.4,
          speed: 1.3 + (i % 3) * 0.3,
        });
      }
    }

    // Dynamic Weather Particles (THREE.Points — hidden indoors)
    const particleCount = isSoftwareGl ? 120 : 280;
    const pPositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      pPositions[i * 3] = (Math.random() - 0.5) * 60;
      pPositions[i * 3 + 1] = Math.random() * 18;
      pPositions[i * 3 + 2] = (Math.random() - 0.5) * 60;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const pMat = new THREE.PointsMaterial({
      size: 0.22,
      color: '#BAE6FD',
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const weatherPoints = new THREE.Points(pGeo, pMat);
    weatherPoints.visible = !zone.isInterior;
    scene.add(weatherPoints);

    // Pre-allocated helpers for animation loop
    const _camGoal = new THREE.Vector3();
    const _targetGoal = new THREE.Vector3();
    let prevTime = performance.now();
    let walkPhase = 0;
    let grassStepAccum = 0;
    let syncPosTimer = 0;
    let encounterCooldown = 1.4;
    let portalCooldown = 1.25;
    let contextLost = false;
    let scheduledFrame: { cancel: () => void } | null = null;
    let disposed = false;
    let loopActive = false;

    const scheduleLoop = () => {
      if (disposed || contextLost || suspendedRef.current || loopActive) return;
      loopActive = true;
      scheduledFrame = scheduleNextFrame(renderer, isSoftwareGl, () => {
        loopActive = false;
        tick();
      });
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      loopActive = false;
      scheduledFrame?.cancel();
    };
    const handleContextRestored = () => {
      contextLost = false;
      scheduleLoop();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const syncViewportSize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 800;
      const h = Math.max(1, container.clientHeight || 500);
      const aspect = w / h;
      camera.aspect = aspect;
      camera.fov = aspect < 1 ? 62 : 50;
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

    const isInsideRect = (x: number, z: number, r: { minX: number; maxX: number; minZ: number; maxZ: number }, pad = 0) =>
      x >= r.minX - pad && x <= r.maxX + pad && z >= r.minZ - pad && z <= r.maxZ + pad;

    const canStandAt = (x: number, z: number) => {
      if (zone.buildings.some((b) => Math.abs(x - b.x) < b.w / 2 + 0.6 && Math.abs(z - b.z) < b.d / 2 + 0.6)) {
        return false;
      }
      if (zone.npcs.some((npc) => Math.hypot(x - npc.x, z - npc.z) < 0.85)) {
        return false;
      }
      if (
        (zone.staticEncounters ?? []).some(
          (enc) => !stateRef.current.storyFlags.includes(`static_caught_${enc.id}`) && Math.hypot(x - enc.x, z - enc.z) < 1.35
        )
      ) {
        return false;
      }
      if (!zone.isInterior && !zone.isWildArea && !zone.isMysterious && zone.id !== 'sunpath_route') {
        if (Math.hypot(x + 4.3, z - 4.3) < 1.65) return false;
      }
      if (zone.waterRects.some((wr) => isInsideRect(x, z, wr)) && !stateRef.current.aquaCycleUnlocked) {
        return false;
      }
      return true;
    };

    // Unstuck spawn guard so loading inside an obstacle or water edge nudges cleanly to nearest safe tile
    if (!canStandAt(playerPosRef.current.x, playerPosRef.current.z)) {
      const boundLim = zone.halfSize - (zone.isInterior ? 1.2 : 2.4);
      let resolved = false;
      for (let r = 0.8; r <= 10 && !resolved; r += 0.9) {
        for (let a = 0; a < 12; a++) {
          const ang = (a / 12) * Math.PI * 2;
          const cx = THREE.MathUtils.clamp(playerPosRef.current.x + Math.cos(ang) * r, -boundLim, boundLim);
          const cz = THREE.MathUtils.clamp(playerPosRef.current.z + Math.sin(ang) * r, -boundLim, boundLim);
          if (canStandAt(cx, cz)) {
            playerPosRef.current = { x: cx, z: cz };
            trainerRig.group.position.set(cx, 0, cz);
            resolved = true;
            break;
          }
        }
      }
    }

    const tick = () => {
      if (disposed || contextLost || suspendedRef.current) return;
      const now = performance.now();
      const dt = Math.min(0.06, Math.max(0.008, (now - prevTime) / 1000));
      prevTime = now;

      // Update Sky Dome, Atmosphere & Weather (outdoors only)
      const wType = stateRef.current.weather;
      if (!zone.isInterior) {
        const targetSky =
          wType === 'storm'
            ? '#334155'
            : wType === 'rain'
              ? '#64748B'
              : wType === 'starlight'
                ? '#1E1B4B'
                : wType === 'breeze'
                  ? '#A7F3D0'
                  : zone.skyColor;
        skyDome.update(wType, zone.skyColor, now * 0.001);
        skyDome.mesh.position.set(playerPosRef.current.x, 0, playerPosRef.current.z);
        if (sceneFog) {
          sceneFog.color.set(targetSky);
          sceneFog.density = wType === 'storm' ? 0.011 : Math.min(0.006, zone.fogDensity);
        }

        if (wType === 'clear') {
          weatherPoints.visible = false;
        } else {
          weatherPoints.visible = true;
          pMat.color.set(
            wType === 'starlight'
              ? '#FDE047'
              : wType === 'breeze'
                ? '#86EFAC'
                : '#BAE6FD'
          );
          pMat.size = wType === 'starlight' ? 0.32 : 0.2;
          const posAttr = pGeo.getAttribute('position') as THREE.BufferAttribute;
          for (let i = 0; i < particleCount; i++) {
            let py = posAttr.getY(i);
            let px = posAttr.getX(i);
            if (wType === 'rain' || wType === 'storm') {
              py -= dt * (wType === 'storm' ? 24 : 15);
              if (py < 0) py = 18;
            } else if (wType === 'breeze') {
              px += dt * 4.5;
              py -= dt * 1.2;
              if (px > 30) px = -30;
              if (py < 0) py = 16;
            } else {
              py += Math.sin(now * 0.002 + i) * dt * 0.8;
            }
            posAttr.setXY(i, px, py);
          }
          posAttr.needsUpdate = true;
          weatherPoints.position.set(playerPosRef.current.x, 0, playerPosRef.current.z);
        }
      }

      // Water wave UV scroll & swaying grass uniform
      if (builtEnv.grassTimeUniform) {
        builtEnv.grassTimeUniform.value = now * 0.001;
      }
      builtEnv.waterMeshList.forEach((wm) => {
        const mat = wm.material as THREE.MeshStandardMaterial;
        if (mat.map) {
          mat.map.offset.x = (now * 0.00008) % 1;
          mat.map.offset.y = (now * 0.00005) % 1;
        }
      });

      // Animate static shrine Legendaries / Mythicals
      builtEnv.staticMeshes.forEach((mesh) => {
        if (mesh.visible) animateCreatureRig(mesh, now * 0.001, 0, 1.05);
      });

      if (!pausedRef.current) {
        encounterCooldown = Math.max(0, encounterCooldown - dt);
        portalCooldown = Math.max(0, portalCooldown - dt);

        // Input Vector (WASD / Arrows + Mobile Joystick)
        const ks = keysRef.current;
        let dx = joyVecRef.current.x;
        let dz = joyVecRef.current.z;
        if (ks['w'] || ks['arrowup']) dz -= 1;
        if (ks['s'] || ks['arrowdown']) dz += 1;
        if (ks['a'] || ks['arrowleft']) dx -= 1;
        if (ks['d'] || ks['arrowright']) dx += 1;

        const len = Math.hypot(dx, dz);
        const isMoving = len > 0.08;
        if (len > 1) {
          dx /= len;
          dz /= len;
        }

        // Move relative to camera horizontal yaw across every 3D zone
        if (isMoving) {
          const yaw = Math.atan2(
            camera.position.x - controls.target.x,
            camera.position.z - controls.target.z
          );
          const forwardX = -Math.sin(yaw);
          const forwardZ = -Math.cos(yaw);
          const rightX = Math.cos(yaw);
          const rightZ = -Math.sin(yaw);
          const worldDx = dx * rightX + -dz * forwardX;
          const worldDz = dx * rightZ + -dz * forwardZ;
          dx = worldDx;
          dz = worldDz;
        }

        const isCycling = !zone.isInterior && cycleToggleRef.current && stateRef.current.roadCycleUnlocked;
        const isSprinting = Boolean(ks['shift'] || sprintToggleRef.current);
        const curWater = zone.waterRects.some((wr) => isInsideRect(playerPosRef.current.x, playerPosRef.current.z, wr));
        const mode: MovementMode =
          curWater && stateRef.current.aquaCycleUnlocked
            ? 'aqua_cycle'
            : isCycling
              ? 'cycle'
              : isSprinting
                ? 'sprint'
                : 'walk';
        if (lastModeRef.current !== mode) {
          lastModeRef.current = mode;
          setMovementMode(mode);
        }

        trainerRig.bikeGroup.visible = mode === 'cycle' || mode === 'aqua_cycle';
        trainerRig.aquaFloaters.visible = mode === 'aqua_cycle';

        const speed = mode === 'cycle' || mode === 'aqua_cycle' ? 16.5 : mode === 'sprint' ? 12.2 : 7.6;

        if (isMoving) {
          const boundMargin = zone.isInterior ? 1.15 : 2.2;
          const rawNextX = THREE.MathUtils.clamp(
            playerPosRef.current.x + dx * speed * dt,
            -zone.halfSize + boundMargin,
            zone.halfSize - boundMargin
          );
          const rawNextZ = THREE.MathUtils.clamp(
            playerPosRef.current.z + dz * speed * dt,
            -zone.halfSize + boundMargin,
            zone.halfSize - boundMargin
          );

          const hitsWater = zone.waterRects.some((wr) => isInsideRect(rawNextX, rawNextZ, wr));
          if (hitsWater && !stateRef.current.aquaCycleUnlocked) {
            const msg = 'Deep water! Defeat Marina (Gym 4) at Tidecrest Port for the Aqua-Cycle.';
            if (lastBlockedRef.current !== msg) {
              lastBlockedRef.current = msg;
              setBlockedNotice(msg);
            }
          } else {
            if (canStandAt(rawNextX, playerPosRef.current.z)) {
              playerPosRef.current.x = rawNextX;
            }
            if (canStandAt(playerPosRef.current.x, rawNextZ)) {
              playerPosRef.current.z = rawNextZ;
            }
            if (lastBlockedRef.current !== null) {
              lastBlockedRef.current = null;
              setBlockedNotice(null);
            }
          }

          const targetRot = Math.atan2(dx, dz);
          let rotDiff = targetRot - trainerRig.group.rotation.y;
          while (rotDiff > Math.PI) rotDiff -= Math.PI * 2;
          while (rotDiff < -Math.PI) rotDiff += Math.PI * 2;
          trainerRig.group.rotation.y += rotDiff * Math.min(1, dt * 14);

          walkPhase += dt * (mode === 'sprint' ? 14 : 9);
          const onBike = mode === 'cycle' || mode === 'aqua_cycle';
          trainerRig.leftLeg.rotation.x = onBike ? 0.45 + Math.sin(walkPhase) * 0.28 : Math.sin(walkPhase) * 0.65;
          trainerRig.rightLeg.rotation.x = onBike ? 0.45 - Math.sin(walkPhase) * 0.28 : -Math.sin(walkPhase) * 0.65;
          trainerRig.leftArm.rotation.x = onBike ? -0.68 : -Math.sin(walkPhase) * 0.5;
          trainerRig.rightArm.rotation.x = onBike ? -0.68 : Math.sin(walkPhase) * 0.5;
          trainerRig.bodyPivot.position.y = onBike ? 0.04 + Math.sin(walkPhase * 2) * 0.015 : Math.abs(Math.sin(walkPhase)) * 0.065;
          trainerRig.coatHem.rotation.x = -0.14 - (mode === 'sprint' ? 0.12 : 0) - Math.abs(Math.sin(walkPhase)) * 0.12;

          // Tiered Tall Grass Wild Encounter Check (respects lower / middle / higher patch levels!)
          const hitGrass = zone.grassZones.find((gz) =>
            isInsideRect(playerPosRef.current.x, playerPosRef.current.z, gz)
          );
          if (hitGrass && encounterCooldown <= 0) {
            grassStepAccum += speed * dt;
            if (grassStepAccum > 5.2) {
              grassStepAccum = 0;
              if (Math.random() < 0.48 && zone.wildPool.length > 0) {
                encounterCooldown = 3.0;
                const patchPool =
                  hitGrass.minLv !== undefined && hitGrass.maxLv !== undefined
                    ? zone.wildPool.filter((w) => w.maxLv >= hitGrass.minLv! && w.minLv <= hitGrass.maxLv!)
                    : zone.wildPool;
                const candidatePool = patchPool.length > 0 ? patchPool : zone.wildPool;
                const boosted = candidatePool.filter((w) => w.weatherBoost === stateRef.current.weather);
                const pool = boosted.length > 0 && Math.random() < 0.45 ? boosted : candidatePool;

                const totalWeight = pool.reduce((sum, w) => sum + (w.weight ?? 2), 0);
                let r = Math.random() * totalWeight;
                let pick = pool[0];
                for (const w of pool) {
                  r -= w.weight ?? 2;
                  if (r <= 0) {
                    pick = w;
                    break;
                  }
                }
                const low = Math.max(pick.minLv, hitGrass.minLv ?? pick.minLv);
                const high = Math.min(pick.maxLv, hitGrass.maxLv ?? pick.maxLv);
                const minL = Math.min(low, high);
                const maxL = Math.max(low, high);
                const lv = Math.floor(minL + Math.random() * (maxL - minL + 1));
                callbacksRef.current.onTriggerWildBattle(pick.speciesKey, lv, false);
              }
            }
          }
        } else {
          const onBikeIdle = mode === 'cycle' || mode === 'aqua_cycle';
          trainerRig.leftLeg.rotation.x = THREE.MathUtils.damp(trainerRig.leftLeg.rotation.x, onBikeIdle ? 0.35 : 0, 8, dt);
          trainerRig.rightLeg.rotation.x = THREE.MathUtils.damp(trainerRig.rightLeg.rotation.x, onBikeIdle ? -0.15 : 0, 8, dt);
          trainerRig.leftArm.rotation.x = THREE.MathUtils.damp(trainerRig.leftArm.rotation.x, onBikeIdle ? -0.68 : 0, 8, dt);
          trainerRig.rightArm.rotation.x = THREE.MathUtils.damp(trainerRig.rightArm.rotation.x, onBikeIdle ? -0.68 : 0, 8, dt);
          trainerRig.coatHem.rotation.x = THREE.MathUtils.damp(trainerRig.coatHem.rotation.x, 0, 8, dt);
          trainerRig.bodyPivot.position.y = THREE.MathUtils.damp(
            trainerRig.bodyPivot.position.y,
            (onBikeIdle ? 0.04 : 0) + Math.sin(now * 0.003) * 0.025,
            8,
            dt
          );
        }

        trainerRig.group.position.set(
          playerPosRef.current.x,
          mode === 'aqua_cycle' ? 0.12 : 0,
          playerPosRef.current.z
        );

        // Active Lead Companion Creature Follower
        const desiredCompKey = stateRef.current.party[0]?.speciesKey ?? '';
        if (desiredCompKey !== companionKey) {
          companionKey = desiredCompKey;
          if (companionMesh) {
            companionMesh.traverse((obj) => {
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
            scene.remove(companionMesh);
            companionMesh = null;
          }
          if (companionKey) {
            companionMesh = buildCreatureMesh(companionKey);
            companionMesh.scale.setScalar(0.86);
            companionMesh.position.copy(companionPos);
            scene.add(companionMesh);
          }
        }
        if (companionMesh) {
          const backAngle = trainerRig.group.rotation.y + Math.PI * 0.85;
          const targetCompX = playerPosRef.current.x + Math.sin(backAngle) * 1.55;
          const targetCompZ = playerPosRef.current.z + Math.cos(backAngle) * 1.55;
          const stepDx = targetCompX - companionPos.x;
          const stepDz = targetCompZ - companionPos.z;
          const compDist = Math.hypot(stepDx, stepDz);
          if (compDist > 0.12) {
            companionPos.x += stepDx * Math.min(1, dt * 5.2);
            companionPos.z += stepDz * Math.min(1, dt * 5.2);
            const compTargetRot = Math.atan2(stepDx, stepDz);
            let cd = compTargetRot - companionMesh.rotation.y;
            while (cd > Math.PI) cd -= Math.PI * 2;
            while (cd < -Math.PI) cd += Math.PI * 2;
            companionMesh.rotation.y += cd * Math.min(1, dt * 10);
          }
          const trotHop = compDist > 0.25 ? Math.abs(Math.sin(now * 0.012)) * 0.14 : 0;
          companionMesh.position.set(companionPos.x, trotHop, companionPos.z);
          animateCreatureRig(companionMesh, now * 0.001, 0.4, compDist > 0.25 ? 1.35 : 0.9);
        }

        // Roaming 3D Creatures Patrol (Strictly clamped inside assigned tall grass patch!)
        for (let mi = 0; mi < roamingMobs.length; mi++) {
          const mob = roamingMobs[mi];
          mob.angle += dt * 0.55;
          const mx = THREE.MathUtils.clamp(mob.homeX + Math.cos(mob.angle) * 2.8, mob.bounds.minX, mob.bounds.maxX);
          const mz = THREE.MathUtils.clamp(mob.homeZ + Math.sin(mob.angle * 0.8) * 2.6, mob.bounds.minZ, mob.bounds.maxZ);
          const prevX = mob.mesh.position.x;
          const prevZ = mob.mesh.position.z;
          mob.mesh.position.set(mx, Math.abs(Math.sin(now * 0.005 + mob.angle)) * 0.14, mz);
          if (Math.hypot(mx - prevX, mz - prevZ) > 0.001) {
            mob.mesh.rotation.y = Math.atan2(mx - prevX, mz - prevZ);
          }
          animateCreatureRig(mob.mesh, now * 0.001, mi * 1.3, 1.1);

          if (
            encounterCooldown <= 0 &&
            Math.hypot(mx - playerPosRef.current.x, mz - playerPosRef.current.z) < 1.65
          ) {
            encounterCooldown = 3.2;
            callbacksRef.current.onTriggerWildBattle(mob.speciesKey, mob.level, true);
            break;
          }
        }

        // Nearby Interaction Prompt + Static Encounter Prompt + Door Entry + Auto Portal Stepping
        let foundPrompt: { label: string; kind: 'npc' | 'portal' | 'pod' } | null = null;
        for (const pod of zone.itemPods) {
          if (!stateRef.current.collectedPods.includes(pod.id)) {
            const dist = Math.hypot(pod.x - playerPosRef.current.x, pod.z - playerPosRef.current.z);
            if (dist < 1.55) {
              callbacksRef.current.onCollectPod(pod);
            } else if (dist < 3.2) {
              foundPrompt = { label: `Pick up ${pod.label} (E)`, kind: 'pod' };
            }
          }
        }
        if (!foundPrompt) {
          for (const enc of zone.staticEncounters ?? []) {
            const caught = stateRef.current.storyFlags.includes(`static_caught_${enc.id}`);
            if (!caught && Math.hypot(enc.x - playerPosRef.current.x, enc.z - playerPosRef.current.z) < 3.6) {
              foundPrompt = { label: `Challenge ${enc.title} (E)`, kind: 'npc' };
              break;
            }
          }
        }
        if (!foundPrompt) {
          for (const npc of zone.npcs) {
            const npcDist = Math.hypot(npc.x - playerPosRef.current.x, npc.z - playerPosRef.current.z);
            const gymBadgesEarned = GYM_BADGE_IDS.filter((id) => stateRef.current.badges.includes(id)).length;
            const meetsReqs =
              (!npc.requiresBadge || stateRef.current.badges.includes(npc.requiresBadge)) &&
              (!npc.requiresBadgesCount || gymBadgesEarned >= npc.requiresBadgesCount);
            const sightCooldownUntil = npcSightCooldownsRef.current.get(npc.id) ?? 0;
            const canChallengeSight =
              (npc.role === 'trainer' || npc.role === 'rival') &&
              !stateRef.current.defeatedTrainers.includes(npc.id) &&
              meetsReqs &&
              now > sightCooldownUntil;
            if (canChallengeSight && encounterCooldown <= 0 && npcDist < 2.8) {
              encounterCooldown = 3.4;
              npcSightCooldownsRef.current.set(npc.id, now + 10000);
              callbacksRef.current.onInteractNpc(npc);
              break;
            }
            if (npcDist < 3.6) {
              foundPrompt = {
                label:
                  npc.role === 'healer'
                    ? `Heal Party: ${npc.name} (E)`
                    : npc.role === 'shopkeeper'
                      ? `Mart: ${npc.name} (E)`
                      : npc.role === 'gym_leader' && !stateRef.current.defeatedTrainers.includes(npc.id)
                        ? `Challenge ${npc.name} (E)`
                        : `Talk: ${npc.name} (E)`,
                kind: 'npc',
              };
              break;
            }
          }
        }
        if (!foundPrompt) {
          for (const b of zone.buildings) {
            if (!b.interiorZone) continue;
            const doorX = b.x;
            const doorZ = b.z + b.d / 2 + 1.35;
            const d = Math.hypot(doorX - playerPosRef.current.x, doorZ - playerPosRef.current.z);
            if (d < 1.3 && portalCooldown <= 0) {
              portalCooldown = 1.25;
              playSfx('door');
              callbacksRef.current.onEnterBuildingDoor(b);
              break;
            } else if (d < 3.1) {
              foundPrompt = { label: `Enter ${b.name} (E)`, kind: 'portal' };
              break;
            }
          }
        }
        if (!foundPrompt) {
          for (const portal of zone.portals) {
            const d = Math.hypot(portal.x - playerPosRef.current.x, portal.z - playerPosRef.current.z);
            const lockReason = getPortalLockReason(portal);
            if (d < 1.75 && portalCooldown <= 0) {
              if (lockReason) {
                foundPrompt = { label: `Locked (${lockReason})`, kind: 'portal' };
              } else {
                portalCooldown = 1.25;
                playSfx('door');
                callbacksRef.current.onEnterPortal(portal);
                break;
              }
            } else if (d < 3.6) {
              foundPrompt = {
                label: lockReason ? `Locked (${lockReason})` : `Enter ${portal.label} (E)`,
                kind: 'portal',
              };
            }
          }
        }
        const promptKey = foundPrompt ? `${foundPrompt.kind}:${foundPrompt.label}` : '';
        if (lastPromptKeyRef.current !== promptKey) {
          lastPromptKeyRef.current = promptKey;
          setNearbyPrompt(foundPrompt);
        }

        // Sync position back periodically
        syncPosTimer += dt;
        if (syncPosTimer > 0.35) {
          syncPosTimer = 0;
          callbacksRef.current.onUpdatePosition(playerPosRef.current.x, playerPosRef.current.z);
        }
      }

      // Follow Player Shadows & 3rd-Person Free-Orbit Chase Camera across all zones
      keyLight.position.set(playerPosRef.current.x + 22, 34, playerPosRef.current.z + 18);
      keyLight.target.position.set(playerPosRef.current.x, 0, playerPosRef.current.z);
      keyLight.target.updateMatrixWorld();

      _targetGoal.set(playerPosRef.current.x, 1.45, playerPosRef.current.z);
      const dxCam = _targetGoal.x - controls.target.x;
      const dzCam = _targetGoal.z - controls.target.z;
      controls.target.x += dxCam * Math.min(1, dt * 8);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetGoal.y, 8, dt);
      controls.target.z += dzCam * Math.min(1, dt * 8);
      camera.position.x += dxCam * Math.min(1, dt * 8);
      camera.position.z += dzCam * Math.min(1, dt * 8);
      controls.update();

      renderer.render(scene, camera);
      scheduleLoop();
    };

    resumeLoopRef.current = () => {
      if (disposed || contextLost || suspendedRef.current) return;
      encounterCooldown = Math.max(encounterCooldown, 2.8);
      portalCooldown = Math.max(portalCooldown, 1.15);
      // Push any close roaming mob away so battle return never re-collides
      roamingMobs.forEach((mob) => {
        if (Math.hypot(mob.mesh.position.x - playerPosRef.current.x, mob.mesh.position.z - playerPosRef.current.z) < 3.4) {
          mob.angle += Math.PI;
        }
      });
      prevTime = performance.now();
      syncViewportSize();
      renderer.render(scene, camera);
      scheduleLoop();
    };

    if (!suspendedRef.current) {
      scheduleLoop();
    }

    return () => {
      disposed = true;
      loopActive = false;
      builtEnvRef.current = null;
      resumeLoopRef.current = null;
      scheduledFrame?.cancel();
      if (orientTimer !== null) window.clearTimeout(orientTimer);
      window.removeEventListener('orientationchange', handleOrientationChange);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();
      builtEnv.disposables.textures.forEach((t) => t.dispose());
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
  }, [zone, saveState.jacketColor, saveState.hairColor]);

  const activeLead = saveState.party[0];
  const leadSp = activeLead ? CREATURE_SPECIES[activeLead.speciesKey] : null;
  const gymBadgeCount = GYM_BADGE_IDS.filter((id) => saveState.badges.includes(id)).length;
  const isChampion = saveState.badges.includes('grand_master_crown');
  const storyChap = getCurrentStoryChapter(saveState);
  const nextQuest = QUESTS_CATALOG.find((q) => !saveState.claimedQuests.includes(q.id));
  const nextQuestProg = nextQuest ? Math.min(nextQuest.targetCount, getQuestProgress(nextQuest.id, saveState)) : 0;
  const diffLabel = DIFFICULTY_CONFIGS[saveState.difficulty]?.label.split(' ')[0] ?? 'Standard';

  return (
    <div className="relative flex-1 w-full h-full min-h-0 overflow-hidden bg-slate-950 select-none">
      {/* Full-Bleed 3D WebGL Canvas */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Classic RPG Zone Arrival Plaque */}
      {zoneBanner && (
        <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20 rounded-xl bg-slate-900/95 border-2 border-amber-400 px-5 py-2 compact-landscape:py-1 text-center shadow-xl">
          <p className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
            {zone.isInterior ? 'Indoor Area' : zone.isMysterious ? 'Mysterious Place' : zone.isWildArea ? 'Aurelia Wildlands' : 'Aurelia Region'}
          </p>
          <p className="text-sm sm:text-base compact-landscape:text-xs font-black text-white">{zoneBanner}</p>
        </div>
      )}

      {/* Unobstructed Top-Left Zone & Partner HUD (solid crisp dark surface, zero backdrop-blur) */}
      <div className="pointer-events-none absolute top-3 left-3 compact-landscape:top-2 compact-landscape:left-2.5 flex flex-col gap-2 compact-landscape:gap-1 max-w-[265px] sm:max-w-sm compact-landscape:max-w-[240px]">
        <div className="pointer-events-auto rounded-xl bg-slate-900/94 border border-slate-700 px-3.5 py-2 compact-landscape:px-2.5 compact-landscape:py-1.5 text-white shadow-lg">
          <div className="flex items-center justify-between gap-2.5">
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-wider font-bold text-amber-400 truncate">
                {zone.isInterior ? 'Interior' : zone.isMysterious ? 'Mysterious Zone' : zone.isWildArea ? 'Wild Area' : 'Town / Route'}
                {zone.recommendedLv ? ` · ${zone.recommendedLv}` : ''}
                {` · ${diffLabel}`}
              </p>
              <h2 className="text-sm sm:text-base compact-landscape:text-xs font-bold leading-tight truncate">{zone.name}</h2>
            </div>
            {zone.isWildArea ? (
              <button
                type="button"
                onClick={onCycleWeather}
                className="px-2.5 py-1.5 compact-landscape:px-2 compact-landscape:py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-semibold flex items-center gap-1.5 shrink-0"
              >
                {WEATHER_ICON[saveState.weather]}
                <span className="capitalize">{saveState.weather}</span>
              </button>
            ) : (
              <div className="px-2 py-1 rounded-lg bg-slate-800 text-[11px] compact-landscape:text-[10px] font-mono text-slate-300 flex items-center gap-1 shrink-0">
                <Compass className="w-3.5 h-3.5 text-sky-400" />
                <span>{zone.npcs.length}</span>
              </div>
            )}
          </div>
          <p className="text-[10px] text-slate-400 mt-1 compact-landscape:hidden">
            Ch.{storyChap.chapter} · {nextQuest ? `${nextQuest.title} (${nextQuestProg}/${nextQuest.targetCount})` : 'All Quests Complete'}
          </p>
        </div>

        {/* Lead Partner HP & Badges Strip */}
        <div className="pointer-events-auto rounded-xl bg-slate-900/94 border border-slate-700 px-3 py-1.5 compact-landscape:px-2 compact-landscape:py-1 text-[11px] compact-landscape:text-[10px] text-slate-200 shadow space-y-1">
          <div className="flex items-center justify-between gap-2 font-mono">
            <span className="font-bold text-amber-400">
              {gymBadgeCount}/8 Badges{isChampion ? ' · Crown' : ''}
            </span>
            <span className="text-emerald-400">{saveState.credits.toLocaleString()} Cr</span>
          </div>
          {leadSp && activeLead && (
            <div className="flex items-center gap-2 pt-0.5 border-t border-slate-800">
              <CreaturePortrait speciesKey={activeLead.speciesKey} size={26} className="shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1 text-[10px] font-bold">
                  <span className="truncate">{leadSp.name}</span>
                  <span className="font-mono text-sky-400 shrink-0">Lv.{activeLead.level} · Bond {activeLead.bond}</span>
                </div>
                <div className="mt-0.5 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full ${
                      activeLead.currentHp / Math.max(1, activeLead.maxHp) > 0.5
                        ? 'bg-emerald-500'
                        : activeLead.currentHp / Math.max(1, activeLead.maxHp) > 0.22
                          ? 'bg-amber-400'
                          : 'bg-red-500'
                    }`}
                    style={{
                      width: `${Math.round((activeLead.currentHp / Math.max(1, activeLead.maxHp)) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Notices / Prompts */}
      {(nearbyPrompt || blockedNotice) && (
        <div className="absolute top-3 right-3 compact-landscape:top-2 compact-landscape:right-2.5 left-3 sm:left-auto flex flex-col items-end gap-2 pointer-events-none">
          {blockedNotice && (
            <div className="rounded-xl bg-red-900/95 border border-red-500 text-white px-3.5 py-2 text-xs font-semibold shadow-lg">
              {blockedNotice}
            </div>
          )}
          {nearbyPrompt && (
            <button
              type="button"
              onClick={handleInteractAction}
              className="pointer-events-auto min-h-[42px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 px-3.5 py-2 text-xs font-extrabold shadow-lg flex items-center gap-2"
            >
              <Hand className="w-4 h-4" />
              <span>{nearbyPrompt.label}</span>
            </button>
          )}
        </div>
      )}

      {/* 360-Degree Analog Virtual Thumbstick (Bottom-Left Thumb Zone) */}
      <div
        ref={stickBaseRef}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          stickPointerId.current = e.pointerId;
          vibrate(8);
          updateStickFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (stickPointerId.current !== e.pointerId) return;
          e.stopPropagation();
          updateStickFromPointer(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (stickPointerId.current !== e.pointerId) return;
          stickPointerId.current = null;
          joyVecRef.current = { x: 0, z: 0 };
          setStickOffset({ x: 0, y: 0 });
        }}
        onPointerCancel={() => {
          stickPointerId.current = null;
          joyVecRef.current = { x: 0, z: 0 };
          setStickOffset({ x: 0, y: 0 });
        }}
        role="slider"
        aria-label="Virtual Analog Movement Stick"
        aria-valuetext="Move trainer"
        className="absolute bottom-5 left-3.5 compact-landscape:bottom-2.5 compact-landscape:left-3 w-32 h-32 compact-landscape:w-24 compact-landscape:h-24 rounded-full bg-slate-900/75 border-2 border-slate-600/80 touch-none flex items-center justify-center shadow-xl"
      >
        <div
          className="w-13 h-13 compact-landscape:w-10 compact-landscape:h-10 rounded-full bg-amber-400 border-2 border-white shadow-lg flex items-center justify-center text-[10px] compact-landscape:text-[9px] font-black text-slate-950 pointer-events-none"
          style={{ transform: `translate(${stickOffset.x}px, ${stickOffset.y}px)` }}
        >
          MOVE
        </div>
      </div>

      {/* Natural Thumb Zone Action Controls (Bottom-Right, >=44px touch targets) */}
      <div className="absolute bottom-5 right-3 compact-landscape:bottom-2.5 compact-landscape:right-3 pb-safe flex flex-wrap items-center justify-end gap-2 compact-landscape:gap-1.5 max-w-[60%]">
        <button
          type="button"
          onClick={() => {
            vibrate(12);
            sprintToggleRef.current = !sprintToggleRef.current;
          }}
          className={`min-h-[44px] min-w-[44px] compact-landscape:min-h-[42px] px-3.5 py-2.5 compact-landscape:px-3 compact-landscape:py-2 rounded-2xl border text-xs font-extrabold shadow-lg active:scale-95 transition-transform ${
            movementMode === 'sprint'
              ? 'bg-amber-500 border-amber-300 text-slate-950'
              : 'bg-slate-900/92 border-slate-700 text-white'
          }`}
        >
          Sprint
        </button>

        {saveState.roadCycleUnlocked && (
          <button
            type="button"
            onClick={() => {
              vibrate(14);
              cycleToggleRef.current = !cycleToggleRef.current;
            }}
            className={`min-h-[44px] min-w-[44px] compact-landscape:min-h-[42px] px-3.5 py-2.5 compact-landscape:px-3 compact-landscape:py-2 rounded-2xl border text-xs font-extrabold shadow-lg flex items-center gap-1.5 active:scale-95 transition-transform ${
              movementMode === 'cycle' || movementMode === 'aqua_cycle'
                ? 'bg-sky-500 border-sky-300 text-slate-950'
                : 'bg-slate-900/92 border-slate-700 text-white'
            }`}
          >
            {saveState.aquaCycleUnlocked ? <Waves className="w-4 h-4" /> : <Bike className="w-4 h-4" />}
            <span>{saveState.aquaCycleUnlocked ? 'Aqua' : 'Cycle'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            vibrate(15);
            handleInteractAction();
          }}
          className="min-h-[46px] min-w-[46px] compact-landscape:min-h-[42px] px-4 py-2.5 compact-landscape:px-3.5 compact-landscape:py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-500 border border-emerald-400 text-white text-xs font-extrabold shadow-lg active:scale-95 transition-transform"
        >
          Action
        </button>

        <button
          type="button"
          onClick={() => {
            vibrate(12);
            onOpenMenu();
          }}
          className="min-h-[46px] min-w-[46px] compact-landscape:min-h-[42px] px-4 py-2.5 compact-landscape:px-3.5 compact-landscape:py-2 rounded-2xl bg-slate-900/95 hover:bg-slate-800 border border-slate-600 text-white text-xs font-extrabold shadow-lg flex items-center gap-1.5 active:scale-95 transition-transform"
        >
          <Menu className="w-4 h-4" />
          <span>Menu</span>
        </button>
      </div>
    </div>
  );
};
