import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Compass, Shield, Sparkles, Swords } from 'lucide-react';
import { CREATURE_SPECIES, ELEMENT_COLORS } from '../data/creatures';
import { DIFFICULTY_CONFIGS } from '../data/progression';
import { unlockAudioContext } from '../services/voiceEngine';
import type { DifficultyLevel, LocalSaveSlotMeta, MentorPhilosophy } from '../types/rpg';
import { CreaturePortrait } from './CreaturePortrait';
import {
  animateCreatureRig,
  buildCreatureMesh,
  buildTrainerMesh,
  detectSoftwareGl,
  scheduleNextFrame,
} from '../three/proceduralBuilders';

interface StarterOnboardingProps {
  hasLocalSave: boolean;
  localSlots?: LocalSaveSlotMeta[];
  onContinueLocal: () => void;
  onLoadLocalSlot?: (slot: LocalSaveSlotMeta) => void;
  onStartNewGame: (cfg: {
    trainerName: string;
    jacketColor: string;
    hairColor: string;
    starterKey: string;
    philosophy: MentorPhilosophy;
    difficulty: DifficultyLevel;
  }) => void;
}

const JACKET_COLORS = [
  { label: 'Champion Crimson', hex: '#DC2626' },
  { label: 'Cobalt Ace', hex: '#2563EB' },
  { label: 'Emerald Ranger', hex: '#059669' },
  { label: 'Solar Amber', hex: '#D97706' },
  { label: 'Void Violet', hex: '#7C3AED' },
];

const HAIR_COLORS = ['#0F172A', '#78350F', '#D97706', '#DC2626', '#4338CA'];

const STARTERS = ['sproutix', 'kindrel', 'rivulet'];

export const StarterOnboarding: React.FC<StarterOnboardingProps> = ({
  hasLocalSave,
  localSlots = [],
  onContinueLocal,
  onLoadLocalSlot,
  onStartNewGame,
}) => {
  const [trainerName, setTrainerName] = useState('Aiden');
  const [jacketColor, setJacketColor] = useState('#2563EB');
  const [hairColor, setHairColor] = useState('#0F172A');
  const [starterKey, setStarterKey] = useState('kindrel');
  const [philosophy, setPhilosophy] = useState<MentorPhilosophy>('harmony');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('standard');
  const previewMountRef = useRef<HTMLDivElement | null>(null);

  // Live 3D Protagonist + Partner Turntable Showcase
  useEffect(() => {
    const container = previewMountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, alpha: true });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || 340, container.clientHeight || 220);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const w = container.clientWidth || 340;
    const h = Math.max(1, container.clientHeight || 220);
    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 40);
    camera.position.set(0, 1.85, 4.35);
    camera.lookAt(0, 0.92, 0);

    scene.add(new THREE.HemisphereLight('#DCEEFF', '#1E293B', 0.72));
    const key = new THREE.DirectionalLight('#FFF5E4', 1.2);
    key.position.set(3, 5, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#93C5FD', 0.3);
    rim.position.set(-4, 3, -3);
    scene.add(rim);

    const stage = new THREE.Group();
    scene.add(stage);

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.9, 0.22, 32),
      new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.4, metalness: 0.35 })
    );
    pedestal.position.y = -0.11;
    const pedRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.78, 0.05, 8, 36),
      new THREE.MeshStandardMaterial({
        color: ELEMENT_COLORS[CREATURE_SPECIES[starterKey]?.elements[0] ?? 'Pyro'].hex,
        emissive: ELEMENT_COLORS[CREATURE_SPECIES[starterKey]?.elements[0] ?? 'Pyro'].hex,
        emissiveIntensity: 0.8,
      })
    );
    pedRing.rotation.x = Math.PI / 2;
    pedRing.position.y = 0.01;
    stage.add(pedestal, pedRing);

    const trainerRig = buildTrainerMesh({ jacketColor, hairColor });
    trainerRig.group.position.set(-0.56, 0, 0.1);
    trainerRig.group.rotation.y = 0.28;
    stage.add(trainerRig.group);

    const starterMesh = buildCreatureMesh(starterKey);
    starterMesh.position.set(0.68, 0, 0.28);
    starterMesh.rotation.y = -0.35;
    stage.add(starterMesh);

    const ro = new ResizeObserver(() => {
      if (disposed || !container) return;
      const cw = container.clientWidth || 340;
      const ch = Math.max(1, container.clientHeight || 220);
      camera.aspect = cw / ch;
      camera.updateProjectionMatrix();
      renderer.setSize(cw, ch);
    });
    ro.observe(container);

    let disposed = false;
    let frameHandle: { cancel: () => void } | null = null;
    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      stage.rotation.y = Math.sin(now * 0.00055) * 0.42;
      trainerRig.bodyPivot.position.y = Math.sin(now * 0.003) * 0.02;
      animateCreatureRig(starterMesh, now * 0.001, 0, 1.1);
      renderer.render(scene, camera);
      frameHandle = scheduleNextFrame(renderer, isSoftwareGl, tick);
    };
    frameHandle = scheduleNextFrame(renderer, isSoftwareGl, tick);

    return () => {
      disposed = true;
      frameHandle?.cancel();
      ro.disconnect();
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
  }, [jacketColor, hairColor, starterKey]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    unlockAudioContext();
    onStartNewGame({
      trainerName: trainerName.trim() || 'Aiden',
      jacketColor,
      hairColor,
      starterKey,
      philosophy,
      difficulty,
    });
  };

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-4 py-4 sm:py-8 compact-landscape:py-2 pb-safe">
      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-4 sm:p-7 compact-landscape:p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-widest font-bold text-amber-400">
              3D Open-World Creature RPG · Aurelia Region
            </p>
            <h1 className="text-xl sm:text-3xl compact-landscape:text-lg font-black mt-0.5">
              Pokémon Grand Master Journey
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl compact-landscape:hidden">
              Explore 3D towns, enterable houses, hidden grottos, and 8 Gym Stadiums with abilities, challenges, music, and encrypted cloud saves.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {hasLocalSave && (
              <button
                type="button"
                onClick={() => {
                  unlockAudioContext();
                  onContinueLocal();
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs sm:text-sm shadow-lg"
              >
                Continue Auto-Save
              </button>
            )}
            {onLoadLocalSlot &&
              localSlots.map((sl) => (
                <button
                  key={sl.slotId}
                  type="button"
                  onClick={() => {
                    unlockAudioContext();
                    onLoadLocalSlot(sl);
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-bold text-xs"
                >
                  {sl.slotName} · {sl.badgesCount}/8
                </button>
              ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-7 compact-landscape:p-3.5 space-y-4 compact-landscape:space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 compact-landscape:gap-3">
            {/* Live 3D Protagonist & Partner Turntable */}
            <div className="md:col-span-5 flex flex-col gap-3">
              <div className="relative rounded-2xl bg-gradient-to-b from-slate-900 via-indigo-950 to-slate-950 border border-slate-800 overflow-hidden shadow-inner h-52 sm:h-64 compact-landscape:h-36">
                <div ref={previewMountRef} className="w-full h-full" />
                <div className="pointer-events-none absolute bottom-2 left-3 right-3 flex items-center justify-between text-[11px] font-bold text-slate-200">
                  <span>{trainerName.trim() || 'Aiden'}</span>
                  <span className="text-amber-400">{CREATURE_SPECIES[starterKey]?.name}</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                  Protagonist Name
                </label>
                <input
                  type="text"
                  maxLength={24}
                  value={trainerName}
                  onChange={(e) => setTrainerName(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-semibold text-slate-900 dark:text-white"
                  placeholder="Enter protagonist name..."
                />
              </div>
            </div>

            <div className="md:col-span-7 space-y-3.5 compact-landscape:space-y-2.5">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                  Trainer Jacket & Hair
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {JACKET_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => setJacketColor(c.hex)}
                      className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${
                        jacketColor === c.hex
                          ? 'border-slate-900 dark:border-white bg-slate-100 dark:bg-slate-800'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <span className="w-3 h-3 rounded-full" style={{ backgroundColor: c.hex }} />
                      <span className="text-slate-800 dark:text-slate-200">{c.label}</span>
                    </button>
                  ))}
                  <span className="text-slate-300 dark:text-slate-700">|</span>
                  {HAIR_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Select hair color ${hex}`}
                      onClick={() => setHairColor(hex)}
                      className={`w-7 h-7 rounded-full border-2 ${
                        hairColor === hex ? 'border-amber-500 scale-110' : 'border-slate-300 dark:border-slate-700'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                  Choose Your Original Aurelia Partner
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {STARTERS.map((key) => {
                    const sp = CREATURE_SPECIES[key];
                    const selected = starterKey === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setStarterKey(key)}
                        className={`p-2.5 compact-landscape:p-1.5 rounded-2xl border-2 text-center transition-all ${
                          selected
                            ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30 shadow-md'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'
                        }`}
                      >
                        <CreaturePortrait speciesKey={key} size={50} className="mx-auto" />
                        <p className="text-xs font-extrabold text-slate-900 dark:text-white mt-1">{sp.name}</p>
                        <span
                          className="inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-bold text-white"
                          style={{ backgroundColor: ELEMENT_COLORS[sp.elements[0]].hex }}
                        >
                          {sp.elements[0]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                  Grand Master Kael Mentorship Focus
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'instinct' as MentorPhilosophy, label: 'Instinct', icon: Swords },
                      { id: 'tactics' as MentorPhilosophy, label: 'Tactics', icon: Compass },
                      { id: 'harmony' as MentorPhilosophy, label: 'Harmony', icon: Sparkles },
                    ]
                  ).map((p) => {
                    const Icon = p.icon;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPhilosophy(p.id)}
                        className={`min-h-[44px] p-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 ${
                          philosophy === p.id
                            ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                            : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{p.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                  Challenge Difficulty Mode
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['story', 'standard', 'master'] as DifficultyLevel[]).map((dKey) => {
                    const cfg = DIFFICULTY_CONFIGS[dKey];
                    return (
                      <button
                        key={dKey}
                        type="button"
                        onClick={() => setDifficulty(dKey)}
                        className={`min-h-[44px] p-2 rounded-xl border text-left transition-colors ${
                          difficulty === dKey
                            ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30 text-slate-900 dark:text-white'
                            : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <p className="text-xs font-extrabold">{cfg.label}</p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5 line-clamp-2">
                          {cfg.tagline}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Shield className="w-4 h-4 text-emerald-500" />
              <span>53 Original Creatures · 8 Gym Badges · Enterable Houses & Legendary Shrines</span>
            </div>
            <button
              type="submit"
              className="px-6 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-sm shadow-lg"
            >
              Launch 3D Adventure
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
