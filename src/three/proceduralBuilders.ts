import * as THREE from 'three';
import { CREATURE_SPECIES } from '../data/creatures';
import type { CreatureSpecies, RegionZoneDef, StaticEncounterDef, WeatherType, ZoneNpcDef } from '../types/rpg';

export function detectSoftwareGl(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    const pgl = probe.getContext('webgl2') || probe.getContext('webgl');
    const dbg = pgl?.getExtension('WEBGL_debug_renderer_info');
    const renderer = dbg ? String(pgl?.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? '') : '';
    pgl?.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer);
  } catch {
    return false;
  }
}

export function scheduleNextFrame(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
  onTick: () => void
): { cancel: () => void } {
  let cancelled = false;
  let rafId = 0;
  let timerId = 0;

  if (!isSoftwareGl) {
    rafId = requestAnimationFrame(() => {
      if (!cancelled) onTick();
    });
  } else {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const sync = typeof gl.fenceSync === 'function' ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    if (sync) {
      gl.flush();
      const waitFence = () => {
        if (cancelled) {
          gl.deleteSync(sync);
          return;
        }
        const status = gl.clientWaitSync(sync, 0, 0);
        if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED || status === gl.WAIT_FAILED) {
          gl.deleteSync(sync);
          timerId = window.setTimeout(() => {
            if (!cancelled) onTick();
          }, 60);
        } else {
          timerId = window.setTimeout(waitFence, 8);
        }
      };
      timerId = window.setTimeout(waitFence, 8);
    } else {
      timerId = window.setTimeout(() => {
        if (!cancelled) onTick();
      }, 60);
    }
  }

  return {
    cancel: () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (timerId) clearTimeout(timerId);
    },
  };
}

// ---------- Realistic Stylized PBR Material & Texture Pipeline ----------

function makeCelMat(
  hex: string,
  opts?: {
    map?: THREE.Texture;
    bumpMap?: THREE.Texture;
    bumpScale?: number;
    emissiveHex?: string;
    emissiveIntensity?: number;
    rimStrength?: number;
    rimColor?: string;
    roughness?: number;
    metalness?: number;
    clearcoat?: number;
    sheen?: number;
    side?: THREE.Side;
    transparent?: boolean;
    opacity?: number;
  }
): THREE.MeshStandardMaterial {
  const isGlow = Boolean(opts?.emissiveHex);
  return new THREE.MeshStandardMaterial({
    color: opts?.map ? '#FFFFFF' : hex,
    map: opts?.map ?? null,
    bumpMap: opts?.bumpMap ?? null,
    bumpScale: opts?.bumpScale ?? 0.02,
    roughness: opts?.roughness ?? (isGlow ? 0.55 : 0.9),
    metalness: opts?.metalness ?? 0.0,
    envMapIntensity: 0.12,
    emissive: opts?.emissiveHex ? new THREE.Color(opts.emissiveHex) : new THREE.Color(0x000000),
    emissiveIntensity: opts?.emissiveIntensity ?? (opts?.emissiveHex ? 0.25 : 0),
    side: opts?.side ?? THREE.FrontSide,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
  });
}

let cachedGrassClusterTex: THREE.CanvasTexture | null = null;
function getGrassClusterTexture(): THREE.CanvasTexture {
  if (cachedGrassClusterTex) return cachedGrassClusterTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const blades = [
    { x: 34, h: 170, lean: -22, w: 18 },
    { x: 60, h: 215, lean: -14, w: 20 },
    { x: 88, h: 235, lean: -6, w: 22 },
    { x: 118, h: 248, lean: 4, w: 24 },
    { x: 148, h: 232, lean: 14, w: 21 },
    { x: 178, h: 205, lean: 20, w: 20 },
    { x: 208, h: 168, lean: 26, w: 18 },
  ];
  blades.forEach((b, idx) => {
    const grad = ctx.createLinearGradient(0, 256, 0, 256 - b.h);
    grad.addColorStop(0, idx % 2 === 0 ? '#14532D' : '#166534');
    grad.addColorStop(0.55, idx % 2 === 0 ? '#22C55E' : '#16A34A');
    grad.addColorStop(1, '#BEF264');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(b.x - b.w * 0.5, 256);
    ctx.quadraticCurveTo(b.x - b.w * 0.15 + b.lean * 0.4, 256 - b.h * 0.55, b.x + b.lean, 256 - b.h);
    ctx.quadraticCurveTo(b.x + b.w * 0.35 + b.lean * 0.4, 256 - b.h * 0.55, b.x + b.w * 0.5, 256);
    ctx.closePath();
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { shared: true };
  cachedGrassClusterTex = tex;
  return tex;
}

let cachedBarkTex: THREE.CanvasTexture | null = null;
function getBarkTexture(): THREE.CanvasTexture {
  if (cachedBarkTex) return cachedBarkTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#6D4C3D');
  grad.addColorStop(0.8, '#5C3A21');
  grad.addColorStop(1, '#3F4A2C');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 65; i++) {
    const x = (i * 29) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(20, 12, 6, 0.35)' : 'rgba(180, 145, 110, 0.14)';
    ctx.fillRect(x, 0, 2 + (i % 4), 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.userData = { shared: true };
  cachedBarkTex = tex;
  return tex;
}

let cachedWaterBumpTex: THREE.CanvasTexture | null = null;
function getWaterBumpTexture(): THREE.CanvasTexture {
  if (cachedWaterBumpTex) return cachedWaterBumpTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 42; i++) {
    const cx = (i * 67) % 256;
    const cy = (i * 97) % 256;
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 26);
    g.addColorStop(0, 'rgba(255,255,255,0.28)');
    g.addColorStop(0.5, 'rgba(90,90,90,0.2)');
    g.addColorStop(1, 'rgba(128,128,128,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 26, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.userData = { shared: true };
  cachedWaterBumpTex = tex;
  return tex;
}

function makeMat(
  hex: string,
  roughness: number,
  metalness = 0.02,
  emissiveHex?: string,
  _sheen = 0,
  map?: THREE.Texture
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: map ? '#FFFFFF' : hex,
    map: map ?? null,
    roughness: Math.max(0.45, roughness),
    metalness: Math.min(0.45, metalness),
    envMapIntensity: 0.18,
    emissive: emissiveHex ? new THREE.Color(emissiveHex) : new THREE.Color(0x000000),
    emissiveIntensity: emissiveHex ? 0.25 : 0,
  });
}

// ---------- Procedural High-Detail Textures ----------

export function createGroundTexture(baseHex: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Soft painterly organic terrain variation patches
  for (let i = 0; i < 90; i++) {
    const cx = (i * 173) % 512;
    const cy = (i * 251) % 512;
    const r = 18 + (i % 38);
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stylized grass brush strokes
  for (let i = 0; i < 1600; i++) {
    const x = (i * 73) % 512;
    const y = (i * 137) % 512;
    ctx.fillStyle =
      i % 8 === 0 ? accentHex : i % 3 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(x, y, 2, 5 + (i % 4));
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(24, 24);
  return tex;
}

export function createTerrainBumpTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1100; i++) {
    const x = (i * 59) % 256;
    const y = (i * 107) % 256;
    const v = 96 + ((i * 29) % 72);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 3 + (i % 4), 3 + (i % 3));
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(24, 24);
  return tex;
}

export function createPathTexture(pathHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = pathHex;
  ctx.fillRect(0, 0, 256, 256);

  // Matte organic compacted gravel & earth texture (zero bright white glare)
  for (let i = 0; i < 650; i++) {
    const x = (i * 89) % 256;
    const y = (i * 149) % 256;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(40, 28, 16, 0.10)' : 'rgba(255, 248, 235, 0.04)';
    ctx.fillRect(x, y, 3 + (i % 3), 2 + (i % 3));
  }

  const rows = 8;
  const cols = 6;
  const cw = 256 / cols;
  const ch = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : cw * 0.5;
    for (let c = -1; c <= cols; c++) {
      const px = c * cw + offset + 3;
      const py = r * ch + 3;
      ctx.fillStyle = (r + c) % 3 === 0 ? 'rgba(255,248,235,0.035)' : 'rgba(30,20,10,0.065)';
      ctx.beginPath();
      ctx.roundRect(px, py, cw - 6, ch - 6, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(30,20,10,0.12)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 14);
  return tex;
}

export function createWaterTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#0284C7');
  grad.addColorStop(0.5, '#0EA5E9');
  grad.addColorStop(1, '#0369A1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(224, 242, 254, 0.38)';
  ctx.lineWidth = 2.5;
  for (let y = 12; y < 256; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(64, y - 9, 192, y + 9, 256, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

function createArchitectureTextures(wallHex: string, roofHex: string) {
  const wCan = document.createElement('canvas');
  wCan.width = 256;
  wCan.height = 256;
  const wCtx = wCan.getContext('2d')!;
  wCtx.fillStyle = wallHex;
  wCtx.fillRect(0, 0, 256, 256);
  wCtx.fillStyle = 'rgba(15, 23, 42, 0.08)';
  wCtx.fillRect(0, 210, 256, 46); // stone lower wainscot
  for (let y = 0; y < 210; y += 34) {
    wCtx.fillRect(0, y, 256, 2);
  }
  for (let x = 0; x < 256; x += 64) {
    wCtx.fillRect(x, 0, 3, 210);
  }
  const wallTex = new THREE.CanvasTexture(wCan);
  wallTex.colorSpace = THREE.SRGBColorSpace;
  wallTex.wrapS = THREE.RepeatWrapping;
  wallTex.wrapT = THREE.RepeatWrapping;
  wallTex.repeat.set(2, 1);

  const rCan = document.createElement('canvas');
  rCan.width = 256;
  rCan.height = 256;
  const rCtx = rCan.getContext('2d')!;
  rCtx.fillStyle = roofHex;
  rCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 10; row++) {
    const sy = row * 25.6;
    rCtx.strokeStyle = 'rgba(0,0,0,0.26)';
    rCtx.lineWidth = 2;
    rCtx.beginPath();
    rCtx.moveTo(0, sy);
    rCtx.lineTo(256, sy);
    rCtx.stroke();
    for (let col = 0; col < 8; col++) {
      const sx = col * 32 + (row % 2) * 16;
      rCtx.fillStyle = (row + col) % 3 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.08)';
      rCtx.fillRect(sx + 2, sy + 2, 28, 21);
    }
  }
  const roofTex = new THREE.CanvasTexture(rCan);
  roofTex.colorSpace = THREE.SRGBColorSpace;
  roofTex.wrapS = THREE.RepeatWrapping;
  roofTex.wrapT = THREE.RepeatWrapping;
  roofTex.repeat.set(3, 3);

  return { wallTex, roofTex };
}

function createBattlePitchTexture(isStadium: boolean): THREE.CanvasTexture {
  const can = document.createElement('canvas');
  can.width = 1024;
  can.height = 1024;
  const ctx = can.getContext('2d')!;

  if (isStadium) {
    // Sleek dark slate & cobalt championship arena floor
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, 1024, 1024);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 1024; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 1024);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(1024, i);
      ctx.stroke();
    }
  } else {
    // Alternating manicured battle turf stripes
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#3F6212' : '#4D7C0F';
      ctx.fillRect(0, (i * 1024) / 12, 1024, 1024 / 12 + 1);
    }
  }

  // Painted Regulation Arena Field Markings + Center Capture Emblem
  ctx.strokeStyle = isStadium ? 'rgba(250, 204, 21, 0.85)' : 'rgba(248, 250, 252, 0.82)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(512, 512, 430, 0, Math.PI * 2);
  ctx.stroke();

  // Midfield dividing line
  ctx.beginPath();
  ctx.moveTo(82, 512);
  ctx.lineTo(942, 512);
  ctx.stroke();

  // Center Orb emblem
  ctx.fillStyle = isStadium ? 'rgba(239, 68, 68, 0.35)' : 'rgba(255, 255, 255, 0.22)';
  ctx.beginPath();
  ctx.arc(512, 512, 130, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = isStadium ? 'rgba(248, 250, 252, 0.22)' : 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.arc(512, 512, 130, 0, Math.PI);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(512, 512, 130, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(512, 512, 38, 0, Math.PI * 2);
  ctx.fillStyle = isStadium ? '#FACC15' : '#F8FAFC';
  ctx.fill();
  ctx.stroke();

  const tex = new THREE.CanvasTexture(can);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Painted 512x512 Anime/RPG Character Face UV Texture (u=0.5 front-center)
function createTrainerFaceTexture(skinHex: string, eyeHex: string, hairHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, 512, 512);

  // Soft anime jaw/forehead gradient shading
  const shadeGrad = ctx.createLinearGradient(0, 180, 0, 380);
  shadeGrad.addColorStop(0, 'rgba(0,0,0,0.08)');
  shadeGrad.addColorStop(0.35, 'rgba(0,0,0,0)');
  shadeGrad.addColorStop(1, 'rgba(180, 83, 9, 0.08)');
  ctx.fillStyle = shadeGrad;
  ctx.fillRect(0, 180, 512, 200);

  // Cheek blush
  const drawBlush = (cx: number, cy: number) => {
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 20);
    g.addColorStop(0, 'rgba(244, 114, 114, 0.34)');
    g.addColorStop(1, 'rgba(244, 114, 114, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 20, 0, Math.PI * 2);
    ctx.fill();
  };
  drawBlush(212, 304);
  drawBlush(300, 304);

  const drawEye = (cx: number, flip: number) => {
    // Crisp anime upper lash line
    ctx.strokeStyle = '#090D16';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 20 * flip, 260);
    ctx.quadraticCurveTo(cx, 243, cx + 18 * flip, 265);
    ctx.stroke();

    // Sclera
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(cx, 270, 15, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Iris
    const irisGrad = ctx.createLinearGradient(cx, 256, cx, 285);
    irisGrad.addColorStop(0, '#0F172A');
    irisGrad.addColorStop(0.45, eyeHex);
    irisGrad.addColorStop(1, '#93C5FD');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(cx - flip * 1.5, 270, 10.5, 13.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pupil + catchlights
    ctx.fillStyle = '#090D16';
    ctx.beginPath();
    ctx.ellipse(cx - flip * 1.5, 270, 5.2, 7.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx - 5, 263, 3.8, 0, Math.PI * 2);
    ctx.arc(cx + 4, 278, 1.9, 0, Math.PI * 2);
    ctx.fill();

    // Expressive eyebrow
    ctx.strokeStyle = hairHex;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(cx - 17 * flip, 241);
    ctx.quadraticCurveTo(cx, 234, cx + 15 * flip, 242);
    ctx.stroke();
  };

  drawEye(223, 1);
  drawEye(289, -1);

  // Subtle nose bridge + confident anime smile
  ctx.fillStyle = 'rgba(120, 53, 15, 0.25)';
  ctx.beginPath();
  ctx.ellipse(256, 294, 3, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(120, 53, 15, 0.72)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(245, 315);
  ctx.quadraticCurveTo(256, 322, 267, 315);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Painted Organic Skin/Fur/Scale Texture for Creatures
function createCreatureSkinTexture(sp: CreatureSpecies): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, sp.palette.primary);
  grad.addColorStop(0.58, sp.palette.primary);
  grad.addColorStop(1, sp.palette.secondary);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const isReptile = sp.bodyShape === 'drake' || sp.bodyShape === 'serpent' || sp.bodyShape === 'armored';
  if (isReptile) {
    ctx.strokeStyle = 'rgba(0,0,0,0.14)';
    ctx.lineWidth = 1.6;
    for (let r = 0; r < 16; r++) {
      for (let c = 0; c < 16; c++) {
        const sx = c * 16 + (r % 2) * 8;
        const sy = r * 16;
        ctx.beginPath();
        ctx.arc(sx, sy, 7, 0, Math.PI);
        ctx.stroke();
      }
    }
  } else {
    for (let i = 0; i < 420; i++) {
      const fx = (i * 67) % 256;
      const fy = (i * 113) % 256;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(fx, fy, 2, 7);
    }
  }

  // Stylized anime dorsal stripes / markings
  ctx.fillStyle = sp.palette.accent;
  ctx.globalAlpha = 0.22;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(28 + i * 48, 56 + (i % 2) * 30, 14, 6, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Painted Creature Eye Texture (Mapped onto curved spherical eye patches — ZERO flat stickers!)
function createCreatureEyeTexture(eyeHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  // Crisp almond anime eye
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.ellipse(64, 66, 54, 44, 0, 0, Math.PI * 2);
  ctx.fill();

  const ig = ctx.createRadialGradient(64, 62, 6, 64, 66, 38);
  ig.addColorStop(0, '#090D16');
  ig.addColorStop(0.52, eyeHex);
  ig.addColorStop(1, '#FFFFFF');
  ctx.fillStyle = ig;
  ctx.beginPath();
  ctx.ellipse(64, 66, 34, 36, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#090D16';
  ctx.beginPath();
  ctx.ellipse(64, 66, 15, 22, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(47, 49, 10, 0, Math.PI * 2);
  ctx.arc(78, 80, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#090D16';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.ellipse(64, 66, 54, 44, 0, Math.PI * 1.04, Math.PI * 1.96);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addContactShadow(group: THREE.Group, radius = 0.72) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.56)');
  grad.addColorStop(0.65, 'rgba(15, 23, 42, 0.22)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const shadowTex = new THREE.CanvasTexture(canvas);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2.2, radius * 2.2),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
  );
  shadow.userData.noOutline = true;
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  group.add(shadow);
}

// ---------- Atmospheric Procedural Sky Dome ----------

export interface BuiltSkyDome {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  update: (weather: WeatherType, baseSkyHex: string, elapsedSec: number) => void;
}

export function buildSkyDome(baseSkyHex: string): BuiltSkyDome {
  const uniforms = {
    uTopColor: { value: new THREE.Color('#1D4ED8') },
    uHorizonColor: { value: new THREE.Color(baseSkyHex) },
    uGroundColor: { value: new THREE.Color('#0F172A') },
    uSunDir: { value: new THREE.Vector3(0.45, 0.55, -0.7).normalize() },
    uSunColor: { value: new THREE.Color('#FEF08A') },
    uCloudIntensity: { value: 0.44 },
    uTime: { value: 0 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uCloudIntensity;
      uniform float uTime;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = dir.y;
        vec3 sky = h >= 0.0
          ? mix(uHorizonColor, uTopColor, pow(clamp(h, 0.0, 1.0), 0.55))
          : mix(uHorizonColor, uGroundColor, clamp(-h * 3.0, 0.0, 1.0));

        if (h > 0.02) {
          vec2 uv = dir.xz / (h + 0.18) * 1.4 + vec2(uTime * 0.015, uTime * 0.008);
          float n = noise(uv) * 0.6 + noise(uv * 2.3) * 0.4;
          float cloudMask = smoothstep(0.52, 0.82, n) * smoothstep(0.02, 0.24, h) * uCloudIntensity;
          sky = mix(sky, vec3(0.97, 0.99, 1.0), cloudMask);
        }

        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        sky += uSunColor * pow(sunAmt, 16.0) * 0.45;
        sky += uSunColor * smoothstep(0.995, 0.9994, sunAmt) * 1.15;

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 20), material);
  mesh.frustumCulled = false;

  const update = (weather: WeatherType, skyHex: string, elapsedSec: number) => {
    uniforms.uTime.value = elapsedSec;
    if (weather === 'starlight') {
      uniforms.uTopColor.value.set('#090D24');
      uniforms.uHorizonColor.value.set('#312E81');
      uniforms.uSunColor.value.set('#E0E7FF');
      uniforms.uCloudIntensity.value = 0.24;
    } else if (weather === 'storm') {
      uniforms.uTopColor.value.set('#1E293B');
      uniforms.uHorizonColor.value.set('#475569');
      uniforms.uSunColor.value.set('#94A3B8');
      uniforms.uCloudIntensity.value = 0.72;
    } else if (weather === 'rain') {
      uniforms.uTopColor.value.set('#334155');
      uniforms.uHorizonColor.value.set('#64748B');
      uniforms.uSunColor.value.set('#CBD5E1');
      uniforms.uCloudIntensity.value = 0.62;
    } else if (weather === 'breeze') {
      uniforms.uTopColor.value.set('#0284C7');
      uniforms.uHorizonColor.value.set('#A7F3D0');
      uniforms.uSunColor.value.set('#FEF08A');
      uniforms.uCloudIntensity.value = 0.36;
    } else {
      uniforms.uTopColor.value.set('#1D4ED8');
      uniforms.uHorizonColor.value.set(skyHex);
      uniforms.uSunColor.value.set('#FEF08A');
      uniforms.uCloudIntensity.value = 0.42;
    }
  };

  return { mesh, material, update };
}

export function groundHeightAt(x: number, z: number, halfSize: number): number {
  const edgeDist = Math.max(Math.abs(x), Math.abs(z)) - (halfSize + 1.5);
  if (edgeDist <= 0) return 0;
  const hill =
    Math.sin(x * 0.085) * Math.cos(z * 0.085) * 4.2 +
    Math.sin(x * 0.2 + z * 0.15) * 1.6 +
    Math.min(24, edgeDist * 0.38);
  return Math.max(0, hill * Math.min(1, edgeDist / 9));
}

// ---------- Organic Creature Anatomy & Live Animation System ----------

function makeFeatheredWingGeometry(span = 0.75, chord = 0.34): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(span * 0.35, chord * 0.85, span * 0.75, chord * 0.6, span, chord * 0.18);
  shape.bezierCurveTo(span * 0.86, -chord * 0.18, span * 0.72, -chord * 0.32, span * 0.56, -chord * 0.16);
  shape.bezierCurveTo(span * 0.42, -chord * 0.4, span * 0.2, -chord * 0.36, 0, -chord * 0.18);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.032,
    curveSegments: 14,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.016);
  return geo;
}

function makeDrakeWingGeometry(span = 0.94, height = 0.56): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(span * 0.42, height * 0.78, span * 0.5, height * 0.72);
  shape.quadraticCurveTo(span * 0.8, height * 0.55, span, height * 0.28);
  shape.quadraticCurveTo(span * 0.75, -height * 0.05, span * 0.62, -height * 0.38);
  shape.quadraticCurveTo(span * 0.38, -height * 0.08, span * 0.24, -height * 0.34);
  shape.quadraticCurveTo(span * 0.1, -height * 0.12, 0, -height * 0.16);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.028,
    curveSegments: 14,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  return geo;
}

function makeLightningBoltGeometry(length = 0.68): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(length * 0.35, length * 0.28);
  s.lineTo(length * 0.18, length * 0.32);
  s.lineTo(length * 0.65, length * 0.72);
  s.lineTo(length * 0.45, length * 0.75);
  s.lineTo(length * 1.0, length * 1.12);
  s.lineTo(length * 0.62, length * 0.58);
  s.lineTo(length * 0.78, length * 0.55);
  s.lineTo(length * 0.38, length * 0.18);
  s.lineTo(length * 0.5, length * 0.14);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
}

function applySkullDeform(
  pos: THREE.BufferAttribute,
  radius: number,
  snoutFactor: number,
  pushOut = 0
) {
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    if (y < 0) {
      const t = Math.min(1, -y / radius);
      x *= 1 - t * 0.28;
      if (z > 0) z += t * radius * snoutFactor * 0.6;
    }
    if (z > radius * 0.25 && y < radius * 0.15) {
      z += snoutFactor * radius * 0.55;
      x *= 0.88;
    }
    if (pushOut > 0) {
      v.set(x, y, z);
      if (v.lengthSq() > 0.00001) {
        v.normalize().multiplyScalar(pushOut);
        x += v.x;
        y += v.y;
        z += v.z;
      }
    }
    pos.setXYZ(i, x, y, z);
  }
}

function sculptOrganicSkull(radius = 0.26, snoutFactor = 0.28): THREE.SphereGeometry {
  const geo = new THREE.SphereGeometry(radius, 28, 22);
  applySkullDeform(geo.attributes.position as THREE.BufferAttribute, radius, snoutFactor, 0);
  geo.computeVertexNormals();
  return geo;
}

export interface CreatureAnimParts {
  rig: THREE.Group;
  head?: THREE.Object3D;
  tail?: THREE.Object3D;
  wings: THREE.Object3D[];
  halo?: THREE.Object3D;
  crest?: THREE.Object3D;
}

export function animateCreatureRig(root: THREE.Object3D, timeSec: number, phaseOffset = 0, intensity = 1) {
  const parts = root.userData.animParts as CreatureAnimParts | undefined;
  if (!parts) return;
  const t = timeSec + phaseOffset;

  // Breathing chest/body pulse
  const breathe = 1 + Math.sin(t * 3.1) * 0.032 * intensity;
  parts.rig.scale.y = (root.userData.baseScale ?? 1) * breathe;

  if (parts.head) {
    parts.head.rotation.x = Math.sin(t * 2.2) * 0.06 * intensity;
    parts.head.rotation.y = Math.sin(t * 1.1) * 0.08 * intensity;
  }
  if (parts.tail) {
    parts.tail.rotation.y = Math.sin(t * 5.2) * 0.24 * intensity;
    parts.tail.rotation.x = Math.sin(t * 2.6) * 0.08 * intensity;
  }
  if (parts.wings.length >= 2) {
    const flap = Math.sin(t * 7.5) * 0.36 * intensity;
    parts.wings[0].rotation.z = 0.26 + flap;
    parts.wings[1].rotation.z = -0.26 - flap;
  }
  if (parts.halo) {
    parts.halo.rotation.z = t * 1.15;
  }
  if (parts.crest) {
    const s = 1 + Math.sin(t * 9.0) * 0.12 * intensity;
    parts.crest.scale.set(1, s, 1);
  }
}

export function buildCreatureMesh(speciesKey: string): THREE.Group {
  const sp = CREATURE_SPECIES[speciesKey] ?? CREATURE_SPECIES.sparkit;
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  const skinTex = createCreatureSkinTexture(sp);
  const eyeTex = createCreatureEyeTexture(sp.palette.eye);

  const isScaledBody =
    sp.bodyShape === 'drake' ||
    sp.bodyShape === 'serpent' ||
    sp.bodyShape === 'armored' ||
    sp.elements.includes('Hydro') ||
    sp.elements.includes('Iron');
  const skinMat = makeCelMat(sp.palette.primary, {
    map: skinTex,
    bumpMap: skinTex,
    bumpScale: isScaledBody ? 0.028 : 0.016,
    roughness: isScaledBody ? 0.65 : 0.85,
  });
  const bellyMat = makeCelMat(sp.palette.secondary, {
    roughness: isScaledBody ? 0.68 : 0.86,
  });
  const isGlowingEl =
    sp.elements.includes('Volt') ||
    sp.elements.includes('Pyro') ||
    sp.elements.includes('Astral');
  const accentMat = makeCelMat(sp.palette.accent, {
    emissiveHex: isGlowingEl ? sp.palette.accent : undefined,
    emissiveIntensity: isGlowingEl ? 0.14 : 0,
    roughness: 0.72,
  });
  const darkMat = makeCelMat('#0F172A', { roughness: 0.78 });
  const eyeMat = new THREE.MeshPhysicalMaterial({
    map: eyeTex,
    roughness: 0.2,
    clearcoat: 0.65,
    clearcoatRoughness: 0.1,
    envMapIntensity: 0.35,
    transparent: true,
    alphaTest: 0.18,
    depthWrite: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  // Curved Spherical Eye Patches deformed identically to the skull so eyes never clip inside snouts!
  const addCurvedEyes = (
    skullMesh: THREE.Mesh,
    rHead: number,
    snoutFactor: number,
    spreadAngle = 0.44,
    scale = 1,
    thetaCenter = Math.PI * 0.44
  ) => {
    [-1, 1].forEach((side) => {
      const patchGeo = new THREE.SphereGeometry(
        rHead,
        14,
        10,
        Math.PI / 2 + side * spreadAngle - 0.24 * scale,
        0.48 * scale,
        thetaCenter - 0.14 * scale,
        0.28 * scale
      );
      applySkullDeform(patchGeo.attributes.position as THREE.BufferAttribute, rHead, snoutFactor, 0.012);
      patchGeo.computeVertexNormals();
      const eyeMesh = new THREE.Mesh(patchGeo, eyeMat);
      eyeMesh.userData.noOutline = true;
      eyeMesh.renderOrder = 2;
      skullMesh.add(eyeMesh);
    });
  };

  const animParts: CreatureAnimParts = { rig, wings: [] };

  let headRef: THREE.Group | undefined;
  let tailGroup: THREE.Group | undefined;

  if (sp.bodyShape === 'quadruped') {
    const torsoPts = [
      new THREE.Vector2(0.01, -0.46),
      new THREE.Vector2(0.24, -0.34),
      new THREE.Vector2(0.29, -0.05),
      new THREE.Vector2(0.35, 0.26),
      new THREE.Vector2(0.23, 0.45),
      new THREE.Vector2(0.01, 0.48),
    ];
    const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 24), skinMat);
    torso.rotation.x = Math.PI / 2;
    torso.position.set(0, 0.56, 0);
    torso.castShadow = true;
    rig.add(torso);

    const chestFluff = new THREE.Mesh(new THREE.SphereGeometry(0.27, 18, 14), bellyMat);
    chestFluff.scale.set(0.92, 1.14, 0.82);
    chestFluff.position.set(0, 0.62, 0.33);
    rig.add(chestFluff);

    const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.16, 8, 14), skinMat);
    neck.position.set(0, 0.74, 0.39);
    neck.rotation.x = 0.45;
    rig.add(neck);

    const head = new THREE.Group();
    head.position.set(0, 0.94, 0.52);
    const skull = new THREE.Mesh(sculptOrganicSkull(0.27, 0.34), skinMat);
    skull.castShadow = true;
    head.add(skull);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), darkMat);
    nose.scale.set(1.3, 0.85, 0.9);
    nose.position.set(0, -0.02, 0.32);
    head.add(nose);

    const isSparkit = sp.key === 'sparkit';
    const earGeo = makeFeatheredWingGeometry(isSparkit ? 0.44 : 0.36, isSparkit ? 0.13 : 0.15);
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(earGeo, isSparkit ? darkMat : accentMat);
      ear.position.set(side * 0.19, 0.24, -0.02);
      ear.rotation.z = Math.PI / 2 - side * (isSparkit ? 0.44 : 0.36);
      ear.rotation.y = side * 0.3;
      ear.castShadow = true;
      head.add(ear);

      if (isSparkit) {
        const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), accentMat);
        cheek.userData.noOutline = true;
        cheek.position.set(side * 0.21, -0.04, 0.21);
        head.add(cheek);
      }
    });
    addCurvedEyes(skull, 0.27, 0.34, 0.44, 1.0, Math.PI * 0.43);
    rig.add(head);
    headRef = head;

    [
      [-0.19, 0.28, 0.27],
      [0.19, 0.28, 0.27],
      [-0.2, 0.28, -0.27],
      [0.2, 0.28, -0.27],
    ].forEach(([lx, ly, lz]) => {
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.16, 6, 12), skinMat);
      thigh.position.set(lx, ly + 0.09, lz);
      thigh.rotation.x = lz > 0 ? 0.12 : -0.15;
      thigh.castShadow = true;
      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.16, 6, 10), skinMat);
      shin.position.set(lx, 0.14, lz);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.084, 12, 10), bellyMat);
      paw.scale.set(1.0, 0.58, 1.34);
      paw.position.set(lx, 0.055, lz + 0.03);
      rig.add(thigh, shin, paw);
    });

    tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.56, -0.44);
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.22, -0.26),
      new THREE.Vector3(0.06, 0.48, -0.14),
    ]);
    const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 16, 0.072, 10, false), accentMat);
    const tailPlume = new THREE.Mesh(
      sp.elements.includes('Volt') ? makeLightningBoltGeometry(0.45) : makeFeatheredWingGeometry(0.28, 0.18),
      bellyMat
    );
    tailPlume.position.set(0.05, 0.48, -0.14);
    tailPlume.rotation.y = Math.PI / 2;
    tailGroup.add(tail, tailPlume);
    rig.add(tailGroup);
  } else if (sp.bodyShape === 'avian') {
    const bodyPts = [
      new THREE.Vector2(0.01, -0.34),
      new THREE.Vector2(0.26, -0.22),
      new THREE.Vector2(0.32, 0.02),
      new THREE.Vector2(0.27, 0.24),
      new THREE.Vector2(0.14, 0.38),
    ];
    const body = new THREE.Mesh(new THREE.LatheGeometry(bodyPts, 24), skinMat);
    body.position.set(0, 0.72, 0);
    body.rotation.x = 0.18;
    body.castShadow = true;
    rig.add(body);

    const breast = new THREE.Mesh(new THREE.SphereGeometry(0.25, 18, 14), bellyMat);
    breast.scale.set(0.95, 1.1, 0.85);
    breast.position.set(0, 0.7, 0.15);
    rig.add(breast);

    const head = new THREE.Group();
    head.position.set(0, 1.14, 0.14);
    const skull = new THREE.Mesh(sculptOrganicSkull(0.22, 0.15), skinMat);
    skull.castShadow = true;
    head.add(skull);

    const beakCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.0, 0.18),
      new THREE.Vector3(0, -0.02, 0.34),
      new THREE.Vector3(0, -0.08, 0.4),
    ]);
    const beak = new THREE.Mesh(new THREE.TubeGeometry(beakCurve, 10, 0.048, 8, false), accentMat);
    head.add(beak);

    const crestPlume = new THREE.Mesh(makeFeatheredWingGeometry(0.34, 0.13), accentMat);
    crestPlume.position.set(0, 0.2, -0.06);
    crestPlume.rotation.y = Math.PI / 2;
    crestPlume.rotation.z = 0.55;
    head.add(crestPlume);
    addCurvedEyes(skull, 0.22, 0.15, 0.48, 0.92, Math.PI * 0.44);
    rig.add(head);
    headRef = head;

    const wingGeo = makeFeatheredWingGeometry(0.8, 0.36);
    [-1, 1].forEach((side) => {
      const wPivot = new THREE.Group();
      wPivot.position.set(side * 0.25, 0.84, -0.04);
      const wing = new THREE.Mesh(wingGeo, bellyMat);
      wing.rotation.y = side === -1 ? Math.PI : 0;
      wing.castShadow = true;
      wPivot.add(wing);
      rig.add(wPivot);
      animParts.wings.push(wPivot);

      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.28, 6, 8), accentMat);
      leg.position.set(side * 0.13, 0.2, 0.03);
      rig.add(leg);
    });
  } else if (sp.bodyShape === 'serpent') {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.92, 0.48),
      new THREE.Vector3(0.22, 0.56, 0.22),
      new THREE.Vector3(-0.26, 0.26, -0.08),
      new THREE.Vector3(0.22, 0.2, -0.44),
      new THREE.Vector3(-0.12, 0.28, -0.78),
    ]);
    const bodyTube = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.21, 16, false), skinMat);
    bodyTube.castShadow = true;
    rig.add(bodyTube);

    const head = new THREE.Group();
    head.position.set(0, 0.96, 0.54);
    const skull = new THREE.Mesh(sculptOrganicSkull(0.24, 0.45), skinMat);
    skull.scale.set(1.06, 0.86, 1.25);
    skull.castShadow = true;
    head.add(skull);

    [-1, 1].forEach((side) => {
      const fin = new THREE.Mesh(makeFeatheredWingGeometry(0.36, 0.15), accentMat);
      fin.position.set(side * 0.2, 0.1, -0.1);
      fin.rotation.y = side === -1 ? Math.PI + 0.5 : -0.5;
      fin.rotation.z = side * 0.4;
      head.add(fin);
    });
    addCurvedEyes(skull, 0.24, 0.45, 0.48, 0.92, Math.PI * 0.42);
    rig.add(head);
    headRef = head;
  } else if (sp.bodyShape === 'armored') {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 18), skinMat);
    shell.scale.set(1.15, 0.88, 1.18);
    shell.position.set(0, 0.62, 0);
    shell.castShadow = true;
    rig.add(shell);

    const rimBand = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.08, 12, 28), accentMat);
    rimBand.rotation.x = Math.PI / 2;
    rimBand.position.set(0, 0.58, 0);
    rig.add(rimBand);

    const head = new THREE.Group();
    head.position.set(0, 0.72, 0.54);
    const skull = new THREE.Mesh(sculptOrganicSkull(0.23, 0.25), bellyMat);
    skull.castShadow = true;
    head.add(skull);
    addCurvedEyes(skull, 0.23, 0.25, 0.46, 0.9, Math.PI * 0.43);
    rig.add(head);
    headRef = head;

    [
      [-0.36, 0.22, 0.28],
      [0.36, 0.22, 0.28],
      [-0.36, 0.22, -0.28],
      [0.36, 0.22, -0.28],
    ].forEach(([lx, ly, lz]) => {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.24, 8, 12), bellyMat);
      leg.position.set(lx, ly, lz);
      leg.castShadow = true;
      rig.add(leg);
    });
  } else if (sp.bodyShape === 'floating') {
    const core = new THREE.Group();
    core.position.set(0, 1.0, 0);
    const skull = new THREE.Mesh(sculptOrganicSkull(0.36, 0.1), skinMat);
    skull.castShadow = true;
    core.add(skull);
    addCurvedEyes(skull, 0.36, 0.1, 0.4, 1.0, Math.PI * 0.45);
    rig.add(core);
    headRef = core;

    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.052, 12, 32), accentMat);
    halo.position.set(0, 1.0, 0);
    halo.rotation.x = 0.65;
    rig.add(halo);
    animParts.halo = halo;

    const wingGeo = makeFeatheredWingGeometry(0.58, 0.26);
    [-1, 1].forEach((side) => {
      const wPivot = new THREE.Group();
      wPivot.position.set(side * 0.28, 1.04, -0.05);
      const w = new THREE.Mesh(wingGeo, bellyMat);
      w.rotation.y = side === -1 ? Math.PI : 0;
      wPivot.add(w);
      rig.add(wPivot);
      animParts.wings.push(wPivot);
    });
  } else if (sp.bodyShape === 'drake') {
    const torsoPts = [
      new THREE.Vector2(0.01, -0.44),
      new THREE.Vector2(0.3, -0.3),
      new THREE.Vector2(0.36, 0.02),
      new THREE.Vector2(0.28, 0.34),
      new THREE.Vector2(0.16, 0.56),
      new THREE.Vector2(0.01, 0.62),
    ];
    const body = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 24), skinMat);
    body.position.set(0, 0.82, 0);
    body.rotation.x = 0.2;
    body.castShadow = true;
    rig.add(body);

    const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.23, 0.46, 8, 14), bellyMat);
    belly.position.set(0, 0.78, 0.16);
    belly.rotation.x = 0.2;
    rig.add(belly);

    const head = new THREE.Group();
    head.position.set(0, 1.44, 0.26);
    const skull = new THREE.Mesh(sculptOrganicSkull(0.24, 0.42), skinMat);
    skull.scale.set(1.02, 0.9, 1.24);
    skull.castShadow = true;
    head.add(skull);

    const wingGeo = makeDrakeWingGeometry(0.95, 0.58);
    [-1, 1].forEach((side) => {
      const hornCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.13, 0.16, -0.06),
        new THREE.Vector3(side * 0.2, 0.36, -0.22),
        new THREE.Vector3(side * 0.22, 0.48, -0.36),
      ]);
      const horn = new THREE.Mesh(new THREE.TubeGeometry(hornCurve, 10, 0.042, 8, false), accentMat);
      head.add(horn);

      const wPivot = new THREE.Group();
      wPivot.position.set(side * 0.2, 1.06, -0.18);
      const wing = new THREE.Mesh(wingGeo, accentMat);
      wing.rotation.y = side === -1 ? Math.PI - 0.32 : 0.32;
      wing.castShadow = true;
      wPivot.add(wing);
      rig.add(wPivot);
      animParts.wings.push(wPivot);

      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.3, 8, 12), skinMat);
      leg.position.set(side * 0.21, 0.24, 0.04);
      leg.castShadow = true;
      rig.add(leg);
    });
    addCurvedEyes(skull, 0.24, 0.42, 0.48, 0.94, Math.PI * 0.42);
    rig.add(head);
    headRef = head;

    tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.42, -0.22);
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.14, -0.48),
      new THREE.Vector3(0.12, 0.14, -0.82),
    ]);
    const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 18, 0.1, 10, false), skinMat);
    const tailFlame = new THREE.Mesh(makeFeatheredWingGeometry(0.32, 0.2), accentMat);
    tailFlame.position.set(0.12, 0.16, -0.84);
    tailFlame.rotation.y = Math.PI / 2;
    tailGroup.add(tail, tailFlame);
    rig.add(tailGroup);
    animParts.crest = tailFlame;
  } else if (sp.bodyShape === 'flora') {
    const bulbPts = [
      new THREE.Vector2(0.01, -0.36),
      new THREE.Vector2(0.36, -0.22),
      new THREE.Vector2(0.4, 0.08),
      new THREE.Vector2(0.28, 0.32),
      new THREE.Vector2(0.01, 0.38),
    ];
    const bulb = new THREE.Mesh(new THREE.LatheGeometry(bulbPts, 24), skinMat);
    bulb.position.set(0, 0.46, 0);
    bulb.castShadow = true;
    rig.add(bulb);

    const leafCrown = new THREE.Group();
    leafCrown.position.set(0, 0.86, 0);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.22, 8), accentMat);
    stem.position.y = 0.04;
    leafCrown.add(stem);
    const leafGeo = makeFeatheredWingGeometry(0.48, 0.24);
    for (let i = 0; i < 4; i++) {
      const leaf = new THREE.Mesh(leafGeo, i % 2 === 0 ? accentMat : bellyMat);
      const angle = (i * Math.PI * 2) / 4;
      leaf.position.set(Math.cos(angle) * 0.14, 0.08, Math.sin(angle) * 0.14);
      leaf.rotation.y = -angle;
      leaf.rotation.z = 0.52;
      leaf.castShadow = true;
      leafCrown.add(leaf);
    }
    rig.add(leafCrown);
    animParts.crest = leafCrown;

    const facePatchRadius = 0.408;
    [-1, 1].forEach((side) => {
      const patchGeo = new THREE.SphereGeometry(
        facePatchRadius,
        12,
        10,
        Math.PI / 2 + side * 0.4 - 0.22,
        0.44,
        Math.PI * 0.34,
        0.26
      );
      const eyeMesh = new THREE.Mesh(patchGeo, eyeMat);
      eyeMesh.userData.noOutline = true;
      eyeMesh.renderOrder = 2;
      bulb.add(eyeMesh);

      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), bellyMat);
      foot.scale.set(1, 0.62, 1.32);
      foot.position.set(side * 0.2, 0.085, 0.14);
      rig.add(foot);
    });
  } else {
    const torsoPts = [
      new THREE.Vector2(0.01, -0.34),
      new THREE.Vector2(0.23, -0.24),
      new THREE.Vector2(0.28, 0.04),
      new THREE.Vector2(0.3, 0.28),
      new THREE.Vector2(0.15, 0.42),
    ];
    const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 24), skinMat);
    torso.position.set(0, 0.74, 0);
    torso.castShadow = true;
    rig.add(torso);

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.23, 18, 14), bellyMat);
    chest.scale.set(1.04, 0.94, 0.78);
    chest.position.set(0, 0.78, 0.15);
    rig.add(chest);

    const head = new THREE.Group();
    head.position.set(0, 1.22, 0.04);
    const skull = new THREE.Mesh(sculptOrganicSkull(0.25, 0.24), skinMat);
    skull.castShadow = true;
    head.add(skull);

    const earGeo = makeFeatheredWingGeometry(0.36, 0.14);
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(earGeo, accentMat);
      ear.position.set(side * 0.16, 0.24, -0.04);
      ear.rotation.z = Math.PI / 2 - side * 0.34;
      head.add(ear);
    });
    addCurvedEyes(skull, 0.25, 0.24, 0.46, 0.96, Math.PI * 0.43);
    rig.add(head);
    headRef = head;

    [-1, 1].forEach((side) => {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.28, 6, 12), bellyMat);
      arm.position.set(side * 0.34, 0.74, 0.06);
      arm.rotation.z = side * 0.4;
      arm.castShadow = true;

      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.092, 0.26, 6, 12), skinMat);
      leg.position.set(side * 0.16, 0.24, 0);
      leg.castShadow = true;

      const boot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), accentMat);
      boot.scale.set(0.95, 0.62, 1.32);
      boot.position.set(side * 0.16, 0.07, 0.04);
      rig.add(arm, leg, boot);
    });
  }

  // Signature Elemental Crest / Aura Add-on (makes every species element read unmistakably!)
  if (sp.elements.includes('Pyro') && headRef) {
    const flameGeo = makeFeatheredWingGeometry(0.36, 0.15);
    const flameCrest = new THREE.Mesh(flameGeo, accentMat);
    flameCrest.position.set(0, 0.28, -0.02);
    flameCrest.rotation.y = Math.PI / 2;
    flameCrest.rotation.z = 0.75;
    headRef.add(flameCrest);
    animParts.crest = flameCrest;
  } else if (sp.elements.includes('Hydro') && headRef) {
    const fin = new THREE.Mesh(makeFeatheredWingGeometry(0.38, 0.16), accentMat);
    fin.position.set(0, 0.25, -0.05);
    fin.rotation.y = Math.PI / 2;
    fin.rotation.z = 0.5;
    headRef.add(fin);
  } else if (sp.elements.includes('Frost')) {
    const crystalGeo = new THREE.OctahedronGeometry(0.14, 0);
    [-1, 1].forEach((side) => {
      const spike = new THREE.Mesh(crystalGeo, accentMat);
      spike.scale.set(0.7, 1.9, 0.7);
      spike.position.set(side * 0.28, 0.92, -0.18);
      spike.rotation.z = -side * 0.45;
      rig.add(spike);
    });
  } else if (sp.elements.includes('Iron')) {
    [-1, 1].forEach((side) => {
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10, 0, Math.PI, 0, Math.PI / 2), accentMat);
      pauldron.position.set(side * 0.28, 0.95, 0);
      pauldron.rotation.z = -side * 0.5;
      rig.add(pauldron);
    });
  }

  // Signature Legendary / Mythical Silhouettes
  if (sp.key === 'solaryx') {
    const solarHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.048, 10, 32),
      makeCelMat('#FACC15', { emissiveHex: '#F59E0B', emissiveIntensity: 0.45 })
    );
    solarHalo.position.set(0, 1.05, -0.18);
    rig.add(solarHalo);
    animParts.halo = solarHalo;
  } else if (sp.key === 'abyssion') {
    if (headRef) {
      const seaCrown = new THREE.Mesh(
        new THREE.ConeGeometry(0.14, 0.36, 6),
        makeCelMat('#38BDF8', { emissiveHex: '#0EA5E9', emissiveIntensity: 0.35 })
      );
      seaCrown.position.set(0, 0.34, 0.02);
      headRef.add(seaCrown);
    }
  } else if (sp.key === 'aetherion') {
    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.76, 0.04, 10, 32),
      makeCelMat('#FACC15', { emissiveHex: '#EAB308', emissiveIntensity: 0.45 })
    );
    outerRing.position.set(0, 1.02, -0.08);
    outerRing.rotation.y = 0.55;
    rig.add(outerRing);
    if (!animParts.halo) animParts.halo = outerRing;
  } else if (sp.key === 'sylphora') {
    const blossomRing = new THREE.Group();
    blossomRing.position.set(0, 0.96, 0);
    for (let i = 0; i < 4; i++) {
      const petal = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 8, 8),
        makeCelMat('#F472B6', { emissiveHex: '#EC4899', emissiveIntensity: 0.25 })
      );
      const ang = (i * Math.PI) / 2;
      petal.position.set(Math.cos(ang) * 0.52, 0, Math.sin(ang) * 0.52);
      blossomRing.add(petal);
    }
    rig.add(blossomRing);
    animParts.halo = blossomRing;
  }

  if (headRef) animParts.head = headRef;
  if (tailGroup) animParts.tail = tailGroup;

  rig.scale.setScalar(sp.scale);
  root.userData.baseScale = sp.scale;
  root.userData.rig = rig;
  root.userData.animParts = animParts;

  addContactShadow(root, 0.58 * sp.scale);
  return root;
}

// ---------- Stylized Anime JRPG Protagonist & Role-Distinct NPC Builder ----------

export interface TrainerMeshRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  coatHem: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  bikeGroup: THREE.Group;
  aquaFloaters: THREE.Group;
}

export function buildTrainerMesh(opts: {
  jacketColor: string;
  hairColor: string;
  skinColor?: string;
  role?: ZoneNpcDef['role'];
}): TrainerMeshRig {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const skinHex = opts.skinColor ?? '#F3D2B3';
  const faceTex = createTrainerFaceTexture(skinHex, '#2563EB', opts.hairColor);

  const jacketMat = makeCelMat(opts.jacketColor, { rimStrength: 0.28 });
  const trimMat = makeCelMat('#F8FAFC', { rimStrength: 0.2 });
  const innerTeeMat = makeCelMat('#0F172A', { rimStrength: 0.14 });
  const jeansMat = makeCelMat('#1E293B', { rimStrength: 0.18 });
  const skinMat = makeCelMat(skinHex, { rimStrength: 0.16 });
  const faceMat = makeCelMat('#FFFFFF', { map: faceTex, rimStrength: 0.14 });
  const hairMat = makeCelMat(opts.hairColor, { rimStrength: 0.3 });
  const capHex =
    opts.role === 'mentor'
      ? '#0F172A'
      : opts.role === 'healer'
        ? '#EC4899'
        : opts.role === 'gym_leader'
          ? '#F59E0B'
          : '#DC2626';
  const capMat = makeCelMat(capHex, { rimStrength: 0.26 });
  const shoeMat = makeCelMat('#F8FAFC', { rimStrength: 0.18 });
  const soleMat = makeCelMat('#EF4444', { rimStrength: 0.12 });
  const metalMat = makeMat('#CBD5E1', 0.24, 0.85);

  const makeLeg = (side: -1 | 1) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(side * 0.115, 0.86, 0);

    const legPts = [
      new THREE.Vector2(0.052, -0.74),
      new THREE.Vector2(0.06, -0.58),
      new THREE.Vector2(0.068, -0.42),
      new THREE.Vector2(0.072, -0.26),
      new THREE.Vector2(0.088, -0.08),
      new THREE.Vector2(0.092, 0.04),
    ];
    const legMesh = new THREE.Mesh(new THREE.LatheGeometry(legPts, 18), jeansMat);
    legMesh.castShadow = true;

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.014, 6, 14), trimMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.72;

    const sneaker = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.115, 6, 12), shoeMat);
    sneaker.rotation.x = Math.PI / 2;
    sneaker.scale.set(1.04, 1.0, 0.8);
    sneaker.position.set(0, -0.78, 0.04);

    const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.12, 4, 10), soleMat);
    sole.rotation.x = Math.PI / 2;
    sole.scale.set(1.06, 1.02, 0.32);
    sole.position.set(0, -0.82, 0.04);

    legGroup.add(legMesh, cuff, sneaker, sole);
    return legGroup;
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyPivot.add(leftLeg, rightLeg);

  // Tailored Athletic Anime Jacket + Dynamic Flared Coat Hem (Great silhouette from behind!)
  const torsoPts = [
    new THREE.Vector2(0.01, -0.04),
    new THREE.Vector2(0.16, 0.0),
    new THREE.Vector2(0.15, 0.18),
    new THREE.Vector2(0.185, 0.38),
    new THREE.Vector2(0.16, 0.5),
    new THREE.Vector2(0.068, 0.55),
  ];
  const jacket = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 24), jacketMat);
  jacket.scale.set(1.16, 1.0, 0.74);
  jacket.position.set(0, 0.86, 0);
  jacket.castShadow = true;
  bodyPivot.add(jacket);

  // Flared coat tail hem so 3rd-person back view looks dynamic & layered
  const coatHem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.23, 0.24, 20, 1, true),
    makeCelMat(opts.jacketColor, { rimStrength: 0.26, side: THREE.DoubleSide })
  );
  coatHem.scale.set(1.12, 1, 0.76);
  coatHem.position.set(0, 0.78, -0.01);
  bodyPivot.add(coatHem);

  // Back Stripe Emblem + Shirt Front Strip + Collar
  const shirtStrip = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.05, 0.42, 12), innerTeeMat);
  shirtStrip.position.set(0, 1.15, 0.1);
  bodyPivot.add(shirtStrip);

  const collarCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.08, 1.38, 0.06),
    new THREE.Vector3(-0.09, 1.4, -0.05),
    new THREE.Vector3(0, 1.41, -0.09),
    new THREE.Vector3(0.09, 1.4, -0.05),
    new THREE.Vector3(0.08, 1.38, 0.06),
  ]);
  const collar = new THREE.Mesh(new THREE.TubeGeometry(collarCurve, 16, 0.028, 8, false), trimMat);
  bodyPivot.add(collar);

  const waistBelt = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.048, 20), innerTeeMat);
  waistBelt.scale.set(1.16, 1, 0.76);
  waistBelt.position.set(0, 0.87, 0);
  const beltClasp = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.048, 0.028), metalMat);
  beltClasp.position.set(0, 0.87, 0.122);
  bodyPivot.add(waistBelt, beltClasp);

  // Hip Capture Orb Clip
  const hipOrb = new THREE.Group();
  hipOrb.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(0.048, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      makeCelMat('#DC2626')
    ),
    new THREE.Mesh(
      new THREE.SphereGeometry(0.048, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      shoeMat
    )
  );
  hipOrb.position.set(0.195, 0.87, 0.03);
  bodyPivot.add(hipOrb);

  // Detailed Expedition Pack + Top Bedroll + Straps (Hero back view!)
  const pack = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.19, 6, 14), makeCelMat('#334155'));
  pack.scale.set(1.12, 1.0, 0.56);
  pack.position.set(0, 1.15, -0.155);
  pack.castShadow = true;

  const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.28, 10), capMat);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 1.32, -0.17);

  const packStrapL = new THREE.Mesh(
    new THREE.TorusGeometry(0.125, 0.017, 6, 16, Math.PI),
    makeCelMat('#1E293B')
  );
  packStrapL.rotation.y = Math.PI / 2;
  packStrapL.position.set(-0.088, 1.22, -0.02);
  const packStrapR = packStrapL.clone();
  packStrapR.position.x = 0.088;
  bodyPivot.add(pack, bedroll, packStrapL, packStrapR);

  // Mentor Champion Scarf / Capelet for Grand Master Kael or Gym Leaders
  if (opts.role === 'mentor' || opts.role === 'gym_leader') {
    const scarfMat = makeCelMat(opts.role === 'mentor' ? '#EAB308' : '#0284C7', {
      roughness: 0.85,
      side: THREE.DoubleSide,
    });
    const cape = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.29, 0.56, 14, 1, true, Math.PI * 0.65, Math.PI * 0.7), scarfMat);
    cape.position.set(0, 1.12, -0.08);
    bodyPivot.add(cape);
  }

  // Slender Neck + Sculpted Anime Head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.058, 0.12, 12), skinMat);
  neck.position.set(0, 1.44, 0);
  bodyPivot.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.59, 0.01);

  const headGeo = new THREE.SphereGeometry(0.145, 36, 28);
  headGeo.rotateY(-Math.PI / 2);
  const hPos = headGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < hPos.count; i++) {
    let x = hPos.getX(i);
    let y = hPos.getY(i);
    let z = hPos.getZ(i);
    if (y < -0.01) {
      const t = Math.min(1, (-0.01 - y) / 0.135);
      x *= 1 - t * 0.42;
      z *= 1 - t * 0.12;
      if (z > 0) z += t * 0.022;
    }
    x *= 0.9;
    y *= 1.06;
    hPos.setXYZ(i, x, y, z);
  }
  headGeo.computeVertexNormals();

  const headMesh = new THREE.Mesh(headGeo, faceMat);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), skinMat);
    ear.scale.set(0.45, 1.1, 0.7);
    ear.position.set(side * 0.13, -0.01, -0.01);
    headGroup.add(ear);
  });

  // Tapered Natural Hair Locks (Back locks centered cleanly at -Z + swept side/front bangs!)
  const hairBack = new THREE.Mesh(
    new THREE.SphereGeometry(0.153, 24, 16, Math.PI * 1.08, Math.PI * 0.84, 0.22, Math.PI * 0.68),
    hairMat
  );
  hairBack.scale.set(0.95, 1.08, 1.04);
  hairBack.position.set(0, 0.008, -0.01);
  headGroup.add(hairBack);

  const makeHairLock = (sx: number, sy: number, sz: number, ex: number, ey: number, ez: number, baseR = 0.024) => {
    const len = Math.hypot(ex - sx, ey - sy, ez - sz);
    const geo = new THREE.ConeGeometry(baseR, Math.max(0.05, len), 8, 4);
    geo.translate(0, -len * 0.5, 0);
    const lock = new THREE.Mesh(geo, hairMat);
    lock.position.set(sx, sy, sz);
    const dir = new THREE.Vector3(ex - sx, ey - sy, ez - sz).normalize();
    lock.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
    lock.scale.set(1.25, 1, 0.65);
    return lock;
  };

  [
    [-0.095, 0.08, 0.065, -0.138, -0.035, 0.095],
    [-0.042, 0.095, 0.11, -0.068, 0.025, 0.136],
    [0.042, 0.095, 0.11, 0.068, 0.025, 0.136],
    [0.095, 0.08, 0.065, 0.138, -0.035, 0.095],
    [-0.075, 0.025, -0.125, -0.11, -0.075, -0.18],
    [0, 0.04, -0.135, 0, -0.065, -0.205],
    [0.075, 0.025, -0.125, 0.11, -0.075, -0.18],
  ].forEach(([sx, sy, sz, ex, ey, ez]) => {
    headGroup.add(makeHairLock(sx, sy, sz, ex, ey, ez));
  });

  // Sleek Curved Trainer Cap + Peak Brim
  const capDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.156, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.44),
    capMat
  );
  capDome.scale.set(0.92, 0.96, 1.02);
  capDome.position.set(0, 0.036, -0.01);
  capDome.rotation.x = -0.08;

  const brimCurve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.148, 0.165, 0.018, 20, 1, false, -Math.PI * 0.36, Math.PI * 0.72),
    capMat
  );
  brimCurve.position.set(0, 0.042, 0.068);
  brimCurve.rotation.x = -0.04;

  const capCrest = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), trimMat);
  capCrest.scale.set(1.35, 0.78, 0.38);
  capCrest.position.set(0, 0.1, 0.148);
  headGroup.add(capDome, brimCurve, capCrest);
  bodyPivot.add(headGroup);

  const makeArm = (side: -1 | 1) => {
    const armGroup = new THREE.Group();
    armGroup.position.set(side * 0.225, 1.33, 0);
    armGroup.rotation.z = side * 0.11;

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.18, 6, 10), jacketMat);
    upperArm.position.y = -0.12;
    upperArm.castShadow = true;

    const foreArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.18, 6, 10), jacketMat);
    foreArm.position.set(0, -0.32, 0.02);
    foreArm.rotation.x = -0.14;
    foreArm.castShadow = true;

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.042, 0.04, 10), trimMat);
    cuff.position.set(0, -0.43, 0.035);

    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), skinMat);
    palm.scale.set(0.75, 1.15, 0.95);
    palm.position.set(0, -0.49, 0.04);

    armGroup.add(upperArm, foreArm, cuff, palm);
    return armGroup;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  bodyPivot.add(leftArm, rightArm);

  // Road Cycle + Aqua-Cycle Hydrofoils
  const bikeGroup = new THREE.Group();
  const frameCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.34, -0.58),
    new THREE.Vector3(0, 0.72, -0.14),
    new THREE.Vector3(0, 0.78, 0.42),
    new THREE.Vector3(0, 0.34, 0.62),
  ]);
  const frameBar = new THREE.Mesh(new THREE.TubeGeometry(frameCurve, 16, 0.04, 8, false), makeCelMat('#DC2626'));
  const seat = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.16, 4, 8), innerTeeMat);
  seat.rotation.x = Math.PI / 2;
  seat.position.set(0, 0.76, -0.18);
  const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.58, 8), metalMat);
  handleBar.rotation.z = Math.PI / 2;
  handleBar.position.set(0, 0.88, 0.44);
  const headlight = new THREE.Mesh(
    new THREE.SphereGeometry(0.068, 10, 8),
    makeCelMat('#FEF08A', { emissiveHex: '#FACC15', emissiveIntensity: 0.9 })
  );
  headlight.position.set(0, 0.82, 0.56);

  const wheelGeo = new THREE.TorusGeometry(0.28, 0.052, 10, 24);
  const rimGeo = new THREE.TorusGeometry(0.2, 0.02, 6, 16);
  const wheelMat = makeCelMat('#0F172A');
  const frontWheel = new THREE.Group();
  frontWheel.add(new THREE.Mesh(wheelGeo, wheelMat), new THREE.Mesh(rimGeo, metalMat));
  frontWheel.rotation.y = Math.PI / 2;
  frontWheel.position.set(0, 0.3, 0.62);
  const rearWheel = frontWheel.clone();
  rearWheel.position.set(0, 0.3, -0.58);
  bikeGroup.add(frameBar, seat, handleBar, headlight, frontWheel, rearWheel);
  bikeGroup.visible = false;
  group.add(bikeGroup);

  const aquaFloaters = new THREE.Group();
  [-1, 1].forEach((side) => {
    const pontoon = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.11, 1.15, 6, 12),
      makeCelMat('#0EA5E9', { emissiveHex: '#38BDF8', emissiveIntensity: 0.35 })
    );
    pontoon.rotation.x = Math.PI / 2;
    pontoon.position.set(side * 0.34, 0.22, 0);
    aquaFloaters.add(pontoon);
  });
  aquaFloaters.visible = false;
  bikeGroup.add(aquaFloaters);

  addContactShadow(group, 0.48);

  return { group, bodyPivot, headGroup, coatHem, leftArm, rightArm, leftLeg, rightLeg, bikeGroup, aquaFloaters };
}

// ---------- Lush Alpha-Tested Grass Cards, Sculpted Mountains, & Gabled Architecture ----------

function createCrossedGrassTuftGeometry(): THREE.BufferGeometry {
  // 2 crossed gently arched quad cards mapped 0..1 for the multi-blade grass cluster texture
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vOffset = 0;

  const bladeAngles = [0.25, Math.PI * 0.5 + 0.25];
  bladeAngles.forEach((ang, bi) => {
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const lean = 0.12 + bi * 0.03;
    const h = 0.86;
    const hw = 0.44;

    const rows = [
      { y: 0, zLean: 0, v: 0 },
      { y: h * 0.52, zLean: lean * 0.45, v: 0.52 },
      { y: h, zLean: lean, v: 1.0 },
    ];
    rows.forEach((row) => {
      positions.push(
        -hw * cos - row.zLean * sin,
        row.y,
        -hw * sin + row.zLean * cos,
        hw * cos - row.zLean * sin,
        row.y,
        hw * sin + row.zLean * cos
      );
      normals.push(0, 0.85, 0.5, 0, 0.85, 0.5);
      uvs.push(0, row.v, 1, row.v);
    });

    indices.push(
      vOffset,
      vOffset + 1,
      vOffset + 2,
      vOffset + 1,
      vOffset + 3,
      vOffset + 2,
      vOffset + 2,
      vOffset + 3,
      vOffset + 4,
      vOffset + 3,
      vOffset + 5,
      vOffset + 4
    );
    vOffset += 6;
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createOrganicCanopyGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1.9, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const bump = 1 + 0.18 * Math.sin(x * 2.1 + y * 1.7) * Math.cos(z * 2.3);
    pos.setXYZ(i, x * bump, y * bump * 0.84, z * bump);
  }
  geo.computeVertexNormals();
  return geo;
}

function createSculptedMountainGeometry(radius: number, height: number, seed: number): THREE.BufferGeometry {
  // Multi-ridge displaced mountain mesa with vertex color gradients (foothills -> basalt rock -> snow peak)
  const geo = new THREE.ConeGeometry(radius, height, 18, 6);
  geo.translate(0, height * 0.5, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const hFrac = Math.max(0, Math.min(1, y / height));
    const ridgeNoise =
      Math.sin(x * 0.28 + seed) * Math.cos(z * 0.28 - seed * 0.7) * (1 - hFrac * 0.4) * (radius * 0.22);
    x += ridgeNoise;
    z -= ridgeNoise * 0.8;
    if (hFrac > 0.75) {
      y += Math.sin(seed + i) * 0.6;
    }
    pos.setXYZ(i, x, y, z);

    if (hFrac > 0.74) {
      c.set('#F1F5F9'); // Snow cap
    } else if (hFrac > 0.28) {
      c.set('#475569').offsetHSL(0, 0, (hFrac - 0.5) * 0.08);
    } else {
      c.set('#365314'); // Forest foothills
    }
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function createGabledRoofGeometry(w: number, d: number, h: number): THREE.ExtrudeGeometry {
  const halfW = w * 0.56;
  const shape = new THREE.Shape();
  shape.moveTo(-halfW, 0);
  shape.lineTo(0, h);
  shape.lineTo(halfW, 0);
  shape.lineTo(halfW * 0.92, -0.15);
  shape.lineTo(0, h - 0.18);
  shape.lineTo(-halfW * 0.92, -0.15);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: d * 1.08,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -d * 0.54);
  return geo;
}

// ---------- Authentic Classic Capture Orb Prop Builder ----------

export function buildCaptureOrbMesh(radius = 0.28, topHex = '#DC2626'): THREE.Group {
  const orb = new THREE.Group();
  const top = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.46),
    makeCelMat(topHex, { roughness: 0.45 })
  );
  const bottom = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 18, 12, 0, Math.PI * 2, Math.PI * 0.54, Math.PI * 0.46),
    makeCelMat('#F1F5F9', { roughness: 0.5 })
  );
  const eqBand = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.01, radius * 1.01, radius * 0.19, 18),
    makeCelMat('#0F172A', { roughness: 0.75 })
  );
  const buttonRim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.28, radius * 0.28, radius * 0.08, 14),
    makeCelMat('#0F172A', { roughness: 0.75 })
  );
  buttonRim.rotation.x = Math.PI / 2;
  buttonRim.position.z = radius * 0.96;
  const buttonCore = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.17, radius * 0.17, radius * 0.1, 14),
    makeCelMat('#F8FAFC', { roughness: 0.45 })
  );
  buttonCore.rotation.x = Math.PI / 2;
  buttonCore.position.z = radius * 0.97;
  orb.add(top, bottom, eqBand, buttonRim, buttonCore);
  return orb;
}

// ---------- High-Graphics 3D Overworld Environment ----------

export interface BuiltEnvironment {
  group: THREE.Group;
  waterMeshList: THREE.Mesh[];
  podMeshes: Map<string, THREE.Group>;
  npcBeacons: Map<string, THREE.Object3D>;
  staticMeshes: Map<string, THREE.Group>;
  swayProps: THREE.Object3D[];
  grassTimeUniform?: { value: number };
  disposables: { textures: THREE.Texture[] };
}

function addZoneNpcsAndPods(
  zone: RegionZoneDef,
  group: THREE.Group,
  collectedPods: string[],
  defeatedTrainers: string[],
  podMeshes: Map<string, THREE.Group>,
  npcBeacons: Map<string, THREE.Object3D>
) {
  zone.itemPods.forEach((pod) => {
    const pGroup = buildCaptureOrbMesh(0.28, '#DC2626');
    pGroup.position.set(pod.x, 0.28, pod.z);
    pGroup.visible = !collectedPods.includes(pod.id);
    addContactShadow(pGroup, 0.34);
    group.add(pGroup);
    podMeshes.set(pod.id, pGroup);
  });

  zone.npcs.forEach((npc) => {
    const npcRig = buildTrainerMesh({
      jacketColor: npc.jacketColor,
      hairColor: npc.role === 'mentor' ? '#0F172A' : npc.role === 'healer' ? '#F472B6' : '#475569',
      role: npc.role,
    });
    npcRig.group.position.set(npc.x, 0, npc.z);
    npcRig.group.rotation.y = Math.atan2(-npc.x, -npc.z);
    const isDefeated = defeatedTrainers.includes(npc.id);
    const alwaysBeacon = npc.role === 'healer' || npc.role === 'shopkeeper' || npc.role === 'mentor' || npc.role === 'villager';
    if (!alwaysBeacon) {
      const badgeGroup = new THREE.Group();
      badgeGroup.position.y = 2.15;
      badgeGroup.visible = !isDefeated;
      const exCol = npc.role === 'gym_leader' ? '#DC2626' : '#EAB308';
      const exMat = makeCelMat(exCol, { roughness: 0.6 });
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.035, 0.24, 8), exMat);
      bar.position.y = 0.16;
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), exMat);
      badgeGroup.add(bar, dot);
      npcRig.group.add(badgeGroup);
      npcBeacons.set(npc.id, badgeGroup);
    }
    group.add(npcRig.group);
  });
}

function addStaticEncounterAltar(
  enc: StaticEncounterDef,
  zone: RegionZoneDef,
  group: THREE.Group,
  caughtStaticIds: string[],
  staticMeshes: Map<string, THREE.Group>
) {
  const altarGroup = new THREE.Group();
  altarGroup.position.set(enc.x, 0, enc.z);

  const stoneCol = enc.rarity === 'legendary' ? '#475569' : '#334155';
  const rimCol =
    enc.speciesKey === 'solaryx'
      ? '#F59E0B'
      : enc.speciesKey === 'abyssion'
        ? '#0EA5E9'
        : enc.rarity === 'legendary'
          ? '#FACC15'
          : '#A855F7';

  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.4, 0.24, 24), makeCelMat(stoneCol, { roughness: 0.9 }));
  base.position.y = 0.12;
  base.receiveShadow = true;
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.65, 0.26, 20), makeCelMat('#1E293B', { roughness: 0.85 }));
  plinth.position.y = 0.34;
  plinth.receiveShadow = true;
  const runeRing = new THREE.Mesh(
    new THREE.RingGeometry(1.65, 1.85, 32),
    new THREE.MeshBasicMaterial({ color: rimCol, transparent: true, opacity: 0.7, side: THREE.DoubleSide })
  );
  runeRing.rotation.x = -Math.PI / 2;
  runeRing.position.y = 0.255;
  altarGroup.add(base, plinth, runeRing);

  // Ancient Carved Shrine Pillars framing the encounter
  [-3.2, 3.2].forEach((px) => {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 4.2, 10), makeCelMat('#64748B', { roughness: 0.9 }));
    pillar.position.set(px, 2.1, -1.2);
    pillar.castShadow = true;
    const capOrb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.38, 0),
      makeCelMat(rimCol, { emissiveHex: rimCol, emissiveIntensity: 0.35 })
    );
    capOrb.position.set(px, 4.5, -1.2);
    altarGroup.add(pillar, capOrb);
  });
  group.add(altarGroup);

  const creatureMesh = buildCreatureMesh(enc.speciesKey);
  creatureMesh.position.set(enc.x, 0.46, enc.z);
  creatureMesh.rotation.y = Math.atan2(-enc.x, zone.halfSize * 0.5 - enc.z);
  creatureMesh.visible = !caughtStaticIds.includes(enc.id);
  group.add(creatureMesh);
  staticMeshes.set(enc.id, creatureMesh);
}

export function buildEnvironmentGroup(
  zone: RegionZoneDef,
  collectedPods: string[],
  defeatedTrainers: string[],
  maxAnisotropy = 4,
  caughtStaticIds: string[] = []
): BuiltEnvironment {
  const group = new THREE.Group();
  const waterMeshList: THREE.Mesh[] = [];
  const podMeshes = new Map<string, THREE.Group>();
  const npcBeacons = new Map<string, THREE.Object3D>();
  const staticMeshes = new Map<string, THREE.Group>();
  const swayProps: THREE.Object3D[] = [];
  const textures: THREE.Texture[] = [];
  const grassTimeUniform = { value: 0 };

  if (zone.isInterior) {
    const roomSpan = zone.halfSize * 2;
    const isGym = zone.id.startsWith('gym_');
    const floorTex = isGym
      ? createBattlePitchTexture(true)
      : createGroundTexture(zone.groundColor, zone.pathColor);
    if (!isGym) floorTex.repeat.set(6, 6);
    floorTex.anisotropy = maxAnisotropy;
    textures.push(floorTex);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(roomSpan, roomSpan),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: isGym ? 0.72 : 0.85, metalness: 0.0, envMapIntensity: 0.1 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

    // Room Walls (Warm Cream for houses/sanctuary, Sleek Slate for Gyms & Lab)
    const wallHex = isGym ? '#1E293B' : zone.id === 'house_alder_lab' ? '#E2E8F0' : '#F8F5EE';
    const trimHex = isGym ? zone.accentColor : '#78350F';
    const wallMat = makeCelMat(wallHex, { roughness: 0.9 });
    const trimMat = makeCelMat(trimHex, { roughness: 0.88 });
    const wallH = isGym ? 7.2 : 5.4;
    const wallThick = 0.6;
    const hs = zone.halfSize;

    // North, West, East Walls
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(roomSpan + wallThick, wallH, wallThick), wallMat);
    backWall.position.set(0, wallH / 2, -hs);
    backWall.receiveShadow = true;
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallThick, wallH, roomSpan), wallMat);
    leftWall.position.set(-hs, wallH / 2, 0);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallThick, wallH, roomSpan), wallMat);
    rightWall.position.set(hs, wallH / 2, 0);
    group.add(backWall, leftWall, rightWall);

    // South Wall flanking doorway at x=0
    [-1, 1].forEach((side) => {
      const segW = hs - 2.2;
      const seg = new THREE.Mesh(new THREE.BoxGeometry(segW, wallH, wallThick), wallMat);
      seg.position.set(side * (2.2 + segW / 2), wallH / 2, hs);
      group.add(seg);
    });

    // Baseboard trim
    const backTrim = new THREE.Mesh(new THREE.BoxGeometry(roomSpan, 0.35, 0.72), trimMat);
    backTrim.position.set(0, 0.17, -hs);
    group.add(backTrim);

    // Interior Windows on North Wall
    const winMat = makeCelMat('#BAE6FD', { emissiveHex: '#38BDF8', emissiveIntensity: 0.18, roughness: 0.4 });
    [-hs * 0.48, hs * 0.48].forEach((wx) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.1, 0.18), trimMat);
      frame.position.set(wx, 3.0, -hs + 0.34);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.75, 0.22), winMat);
      glass.position.set(wx, 3.0, -hs + 0.35);
      group.add(frame, glass);
    });

    // Woven Center Rug / Gym Arena Dais
    if (!isGym) {
      const rug = new THREE.Mesh(
        new THREE.BoxGeometry(roomSpan * 0.42, 0.05, roomSpan * 0.34),
        makeCelMat(zone.accentColor, { roughness: 0.95 })
      );
      rug.position.set(0, 0.025, 0.5);
      rug.receiveShadow = true;
      group.add(rug);
    }

    const woodMat = makeCelMat('#7C4A2D', { roughness: 0.88 });
    const metalMat = makeCelMat('#475569', { roughness: 0.65 });
    if (zone.id === 'house_player') {
      // Cozy Bed + Desk + Sofa + Dining Table
      const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 3.6), woodMat);
      bedFrame.position.set(-7.5, 0.28, -6.5);
      const blanket = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.24, 2.5), makeCelMat('#DC2626'));
      blanket.position.set(-7.5, 0.62, -6.0);
      const pillow = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.22, 0.8), makeCelMat('#F8FAFC'));
      pillow.position.set(-7.5, 0.64, -7.8);
      const desk = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.0, 1.4), woodMat);
      desk.position.set(0, 0.5, -8.5);
      const screen = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.85, 0.15), makeCelMat('#38BDF8', { emissiveHex: '#0284C7', emissiveIntensity: 0.35 }));
      screen.position.set(0, 1.48, -8.6);
      const sofa = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.9, 1.5), makeCelMat('#2563EB'));
      sofa.position.set(-6.0, 0.45, 3.5);
      group.add(bedFrame, blanket, pillow, desk, screen, sofa);
    } else if (zone.id === 'house_alder_lab') {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(6.5, 1.05, 1.8), makeCelMat('#F8FAFC'));
      bench.position.set(0, 0.52, -7.8);
      [-1.5, 0, 1.5].forEach((ox) => {
        const orb = buildCaptureOrbMesh(0.24, '#DC2626');
        orb.position.set(ox, 1.3, -7.8);
        group.add(orb);
      });
      [-9.2, 9.2].forEach((bx) => {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.4, 4.8), woodMat);
        shelf.position.set(bx, 1.7, -8.5);
        group.add(shelf);
      });
      group.add(bench);
    } else if (zone.id === 'interior_sanctuary') {
      const healCounter = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.15, 1.5), makeCelMat('#DC2626'));
      healCounter.position.set(-3.5, 0.58, -8.2);
      const martCounter = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.15, 4.6), makeCelMat('#1D4ED8'));
      martCounter.position.set(7.8, 0.58, -3.0);
      const orbRack = buildCaptureOrbMesh(0.45, '#DC2626');
      orbRack.position.set(-3.5, 1.65, -8.5);
      group.add(healCounter, martCounter, orbRack);
    } else if (zone.id === 'house_cottage') {
      const table = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.95, 2.0), woodMat);
      table.position.set(0, 0.48, -6.5);
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.2, 0.9), woodMat);
      shelf.position.set(0, 1.6, -10.8);
      group.add(table, shelf);
    } else if (isGym) {
      [-hs + 2.4, hs - 2.4].forEach((sx) => {
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.5, 1.6), metalMat);
        plinth.position.set(sx, 0.75, hs - 3.0);
        const crest = buildCaptureOrbMesh(0.42, zone.accentColor);
        crest.position.set(sx, 1.95, hs - 3.0);
        group.add(plinth, crest);
      });
      const dais = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.36, 3.0), makeCelMat(zone.accentColor, { roughness: 0.7 }));
      dais.position.set(0, 0.18, -9.2);
      group.add(dais);
    }

    // Exit Doormat on Portals
    zone.portals.forEach((p) => {
      const matMesh = new THREE.Mesh(
        new THREE.BoxGeometry(3.4, 0.08, 1.7),
        makeCelMat('#DC2626', { roughness: 0.85 })
      );
      matMesh.position.set(p.x, 0.04, p.z);
      const borderMesh = new THREE.Mesh(
        new THREE.BoxGeometry(3.7, 0.04, 2.0),
        makeCelMat('#FACC15', { roughness: 0.8 })
      );
      borderMesh.position.set(p.x, 0.02, p.z);
      group.add(borderMesh, matMesh);
    });

    addZoneNpcsAndPods(zone, group, collectedPods, defeatedTrainers, podMeshes, npcBeacons);
    return { group, waterMeshList, podMeshes, npcBeacons, staticMeshes, swayProps, grassTimeUniform, disposables: { textures } };
  }

  const playableSize = zone.halfSize * 2;
  const terrainSize = playableSize + 135;
  const groundTex = createGroundTexture(zone.groundColor, zone.accentColor);
  const bumpTex = createTerrainBumpTexture();
  const pathTex = createPathTexture(zone.pathColor);
  const waterTex = createWaterTexture();
  [groundTex, bumpTex, pathTex, waterTex].forEach((t) => {
    t.anisotropy = maxAnisotropy;
    textures.push(t);
  });

  // Undulating 3D Open-World Terrain
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, 76, 76);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    posAttr.setY(i, groundHeightAt(vx, vz, zone.halfSize));
  }
  terrainGeo.computeVertexNormals();
  const ground = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshStandardMaterial({
      map: groundTex,
      bumpMap: bumpTex,
      bumpScale: 0.14,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.05,
    })
  );
  ground.receiveShadow = true;
  group.add(ground);

  // Sculpted Vertex-Colored Mountain Ranges
  const peakMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.05,
  });
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2 + 0.18;
    const dist = zone.halfSize + 48 + (i % 3) * 14;
    const mx = Math.cos(angle) * dist;
    const mz = Math.sin(angle) * dist;
    const peakH = 21 + (i % 4) * 7;
    const peakR = 14 + (i % 3) * 4;
    const mountain = new THREE.Mesh(createSculptedMountainGeometry(peakR, peakH, i * 1.9), peakMat);
    mountain.position.set(mx, 0, mz);
    mountain.rotation.y = i * 0.7;
    group.add(mountain);
  }

  // Matte Natural Paths, Route Trails, & Classic Pokemon Ledges
  const roadMat = new THREE.MeshStandardMaterial({
    map: pathTex,
    bumpMap: bumpTex,
    bumpScale: 0.06,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  if (zone.id === 'sunpath_route') {
    // Winding dirt Route 1 trail + classic Pokemon jumping ledges & wooden signpost
    const trailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.03, zone.halfSize - 2),
      new THREE.Vector3(-3.2, 0.03, 12),
      new THREE.Vector3(2.4, 0.03, 0),
      new THREE.Vector3(-2.6, 0.03, -12),
      new THREE.Vector3(0, 0.03, -zone.halfSize + 2),
    ]);
    const trailPts = trailCurve.getSpacedPoints(36);
    for (let i = 0; i < trailPts.length - 1; i++) {
      const a = trailPts[i];
      const b = trailPts[i + 1];
      const segLen = a.distanceTo(b) + 0.6;
      const seg = new THREE.Mesh(new THREE.PlaneGeometry(4.4, segLen), roadMat);
      seg.rotation.x = -Math.PI / 2;
      seg.rotation.z = -Math.atan2(b.x - a.x, b.z - a.z);
      seg.position.set((a.x + b.x) / 2, 0.03, (a.z + b.z) / 2);
      seg.receiveShadow = true;
      group.add(seg);
    }

    // Classic Pokemon Route Ledge Ridges along tall grass edges
    const ledgeMat = makeCelMat('#6B4423', { roughness: 0.94 });
    const ledgeCapMat = makeCelMat('#4A7836', { roughness: 0.92 });
    [
      { x: -10.5, z: 3.2, w: 10 },
      { x: 7.5, z: -1.2, w: 8 },
    ].forEach((lg) => {
      const bank = new THREE.Mesh(new THREE.BoxGeometry(lg.w, 0.45, 0.55), ledgeMat);
      bank.position.set(lg.x, 0.22, lg.z);
      bank.castShadow = true;
      bank.receiveShadow = true;
      const turfCap = new THREE.Mesh(new THREE.BoxGeometry(lg.w + 0.08, 0.14, 0.62), ledgeCapMat);
      turfCap.position.set(lg.x, 0.47, lg.z);
      group.add(bank, turfCap);
    });
  } else {
    const nsRoad = new THREE.Mesh(new THREE.PlaneGeometry(5.6, playableSize - 3), roadMat);
    nsRoad.rotation.x = -Math.PI / 2;
    nsRoad.position.y = 0.03;
    nsRoad.receiveShadow = true;
    const ewRoad = new THREE.Mesh(new THREE.PlaneGeometry(playableSize - 3, 5.6), roadMat);
    ewRoad.rotation.x = -Math.PI / 2;
    ewRoad.position.y = 0.035;
    ewRoad.receiveShadow = true;
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 5.7, 0.08, 32), roadMat);
    plaza.position.y = 0.02;
    plaza.receiveShadow = true;
    group.add(nsRoad, ewRoad, plaza);
  }

  // Timber Rail Fences along paths
  const fenceMat = makeCelMat('#78350F', { roughness: 0.92 });
  [-1, 1].forEach((side) => {
    for (let z = -15; z <= 15; z += 4) {
      if (Math.abs(z) < 5.5) continue;
      const offsetX = zone.id === 'sunpath_route' ? side * 6.5 : side * 3.15;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.82, 8), fenceMat);
      post.position.set(offsetX, 0.41, z);
      post.castShadow = true;
      group.add(post);
      if (z < 15 && Math.abs(z + 2) > 5.2) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 4.0), fenceMat);
        rail.position.set(offsetX, 0.62, z + 2);
        group.add(rail);
      }
    }
  });

  // Town Monument / Stone Fountain in Towns & Cities (calm matte stone, zero neon crystal)
  if (!zone.isWildArea && zone.id !== 'sunpath_route') {
    const monGroup = new THREE.Group();
    monGroup.position.set(-4.3, 0, 4.3);
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.5, 0.48, 20), makeCelMat('#64748B', { roughness: 0.92 }));
    basin.position.y = 0.24;
    basin.castShadow = true;
    basin.receiveShadow = true;
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.5, 20), makeCelMat('#0369A1', { roughness: 0.48 }));
    pool.position.y = 0.26;
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 1.25, 12), makeCelMat('#94A3B8', { roughness: 0.9 }));
    spire.position.y = 0.85;
    spire.castShadow = true;
    const crestOrb = buildCaptureOrbMesh(0.28, zone.accentColor);
    crestOrb.position.y = 1.65;
    monGroup.add(basin, pool, spire, crestOrb);
    group.add(monGroup);
  }

  // Wrought-Iron Street Lanterns (soft warm glow, zero bloom glare)
  const postMat = makeCelMat('#1E293B', { roughness: 0.86 });
  const bulbMat = makeCelMat('#FEF3C7', { emissiveHex: '#F59E0B', emissiveIntensity: 0.32, roughness: 0.6 });
  [
    [-3.6, -12],
    [3.6, -12],
    [-3.6, 8],
    [3.6, 8],
    [-12, -3.6],
    [12, -3.6],
  ].forEach(([lx, lz]) => {
    const lGroup = new THREE.Group();
    lGroup.position.set(lx, 0, lz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 2.9, 10), postMat);
    pole.position.y = 1.45;
    pole.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.06), postMat);
    arm.position.set(lx < 0 ? 0.18 : -0.18, 2.85, 0);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), bulbMat);
    lantern.position.set(lx < 0 ? 0.34 : -0.34, 2.7, 0);
    lGroup.add(pole, arm, lantern);
    group.add(lGroup);
  });

  // Water Areas + Stone Shoreline Curbs + Timber Piers (matte stylized water, zero mirror glare)
  const waterBumpTex = getWaterBumpTexture();
  const waterMat = new THREE.MeshStandardMaterial({
    map: waterTex,
    bumpMap: waterBumpTex,
    bumpScale: 0.04,
    roughness: 0.45,
    metalness: 0.04,
    envMapIntensity: 0.15,
    transparent: true,
    opacity: 0.9,
  });
  const bankMat = makeCelMat('#78716C', { roughness: 0.94 });
  zone.waterRects.forEach((wr) => {
    const w = wr.maxX - wr.minX;
    const d = wr.maxZ - wr.minZ;
    const cx = (wr.minX + wr.maxX) / 2;
    const cz = (wr.minZ + wr.maxZ) / 2;

    const stoneEdge = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.14, d + 0.7), bankMat);
    stoneEdge.position.set(cx, 0.01, cz);
    stoneEdge.receiveShadow = true;
    group.add(stoneEdge);

    const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), waterMat);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.set(cx, 0.08, cz);
    waterMesh.receiveShadow = true;
    group.add(waterMesh);
    waterMeshList.push(waterMesh);

    const pier = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(4.2, w * 0.4), 0.24, 2.2),
      makeCelMat('#78350F', { map: getBarkTexture(), roughness: 0.9 })
    );
    pier.position.set(wr.minX + 1.2, 0.17, cz);
    pier.castShadow = true;
    group.add(pier);
  });

  // Realistic Alpha-Tested Swaying Meadow Grass Cards
  const bladesPerZone = 260;
  const totalBlades = zone.grassZones.length * bladesPerZone;
  if (totalBlades > 0) {
    const tuftGeo = createCrossedGrassTuftGeometry();
    const grassCardTex = getGrassClusterTexture();
    grassCardTex.anisotropy = maxAnisotropy;
    const bladeMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: grassCardTex,
      alphaTest: 0.36,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.06,
      side: THREE.DoubleSide,
    });
    bladeMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = grassTimeUniform;
      shader.vertexShader =
        `uniform float uTime;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          #ifdef USE_INSTANCING
            float _instSeed = instanceMatrix[3][0] * 0.73 + instanceMatrix[3][2] * 0.41;
          #else
            float _instSeed = 0.0;
          #endif
          float _hFactor = clamp(transformed.y / 0.86, 0.0, 1.0);
          float _bend = _hFactor * _hFactor;
          transformed.x += sin(uTime * 2.2 + _instSeed) * _bend * 0.14;
          transformed.z += cos(uTime * 1.8 + _instSeed * 0.67) * _bend * 0.09;
          `
        );
    };

    const grassMesh = new THREE.InstancedMesh(tuftGeo, bladeMat, totalBlades);
    grassMesh.castShadow = false;
    grassMesh.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    let idx = 0;

    zone.grassZones.forEach((gz) => {
      const pad = new THREE.Mesh(
        new THREE.PlaneGeometry(gz.maxX - gz.minX, gz.maxZ - gz.minZ),
        new THREE.MeshStandardMaterial({ color: '#1A4314', roughness: 0.96 })
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.set((gz.minX + gz.maxX) / 2, 0.02, (gz.minZ + gz.maxZ) / 2);
      pad.receiveShadow = true;
      group.add(pad);

      for (let i = 0; i < bladesPerZone; i++) {
        const px = gz.minX + 0.45 + (((i * 97) % 100) / 100) * (gz.maxX - gz.minX - 0.9);
        const pz = gz.minZ + 0.45 + (((i * 53) % 100) / 100) * (gz.maxZ - gz.minZ - 0.9);
        dummy.position.set(px, 0.01, pz);
        dummy.rotation.set(0, (i * 0.87) % Math.PI, 0);
        dummy.scale.setScalar(0.8 + ((i * 19) % 5) * 0.13);
        dummy.updateMatrix();
        grassMesh.setMatrixAt(idx, dummy.matrix);
        tint.setHSL(0.3 + (i % 5) * 0.015, 0.35, 0.78 + (i % 4) * 0.06);
        grassMesh.setColorAt(idx, tint);
        idx++;
      }
    });
    grassMesh.instanceMatrix.needsUpdate = true;
    if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
    grassMesh.computeBoundingSphere();
    group.add(grassMesh);
  }

  // Scattered Wildflowers around Meadows
  const flowerCount = 80;
  const flowerGeo = new THREE.DodecahedronGeometry(0.14, 0);
  flowerGeo.scale(1, 0.45, 1);
  const flowerMesh = new THREE.InstancedMesh(flowerGeo, makeCelMat('#FFFFFF'), flowerCount);
  const fDummy = new THREE.Object3D();
  const fColor = new THREE.Color();
  const palette = ['#F43F5E', '#FACC15', '#38BDF8', '#C084FC', '#FB923C'];
  for (let i = 0; i < flowerCount; i++) {
    const a = i * 2.39996;
    const r = 6.5 + (i % 14) * 1.4;
    const fx = Math.cos(a) * r;
    const fz = Math.sin(a) * r;
    fDummy.position.set(fx, 0.07, fz);
    fDummy.rotation.y = i;
    fDummy.scale.setScalar(0.8 + (i % 3) * 0.25);
    fDummy.updateMatrix();
    flowerMesh.setMatrixAt(i, fDummy.matrix);
    fColor.set(palette[i % palette.length]);
    flowerMesh.setColorAt(i, fColor);
  }
  flowerMesh.instanceMatrix.needsUpdate = true;
  if (flowerMesh.instanceColor) flowerMesh.instanceColor.needsUpdate = true;
  flowerMesh.computeBoundingSphere();
  group.add(flowerMesh);

  // Organic Leafy Oak/Forest Trees
  const treeCoords: [number, number][] = [];
  const edge = zone.halfSize - 1.8;
  for (let p = -edge + 3; p <= edge - 3; p += 5.0) {
    if (Math.abs(p) > 4.8) {
      treeCoords.push([p, -edge], [p, edge], [-edge, p], [edge, p]);
      treeCoords.push(
        [p + 1.5, -edge - 7.5],
        [p - 1.5, edge + 7.5],
        [-edge - 7.5, p + 1.5],
        [edge + 7.5, p - 1.5]
      );
    }
  }
  if (treeCoords.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.48, 2.6, 10);
    trunkGeo.translate(0, 1.3, 0);
    const canopyGeo = createOrganicCanopyGeometry();
    canopyGeo.translate(0, 3.85, 0);
    const subCanopyGeo = createOrganicCanopyGeometry();
    subCanopyGeo.scale(0.75, 0.72, 0.75);
    subCanopyGeo.translate(0.75, 4.7, 0.4);

    const barkTex = getBarkTexture();
    const trunks = new THREE.InstancedMesh(
      trunkGeo,
      makeCelMat('#6D4C3D', { map: barkTex, bumpMap: barkTex, bumpScale: 0.05, roughness: 0.92, sheen: 0 }),
      treeCoords.length
    );
    const crowns = new THREE.InstancedMesh(
      canopyGeo,
      makeCelMat('#FFFFFF', { roughness: 0.82, sheen: 0.25, rimColor: '#DCFCE7' }),
      treeCoords.length
    );
    const subCrowns = new THREE.InstancedMesh(
      subCanopyGeo,
      makeCelMat('#FFFFFF', { roughness: 0.8, sheen: 0.28, rimColor: '#ECFCCB' }),
      treeCoords.length
    );
    trunks.castShadow = true;
    crowns.castShadow = true;
    subCrowns.castShadow = true;
    crowns.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const baseTreeColor = new THREE.Color(zone.accentColor);
    const treeTint = new THREE.Color();

    treeCoords.forEach(([tx, tz], i) => {
      const gy = groundHeightAt(tx, tz, zone.halfSize);
      const sc = 0.88 + (i % 5) * 0.12;
      dummy.position.set(tx, gy, tz);
      dummy.rotation.y = (i * 1.1) % (Math.PI * 2);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      crowns.setMatrixAt(i, dummy.matrix);
      subCrowns.setMatrixAt(i, dummy.matrix);

      treeTint.copy(baseTreeColor).offsetHSL(((i % 5) - 2) * 0.015, 0, ((i % 4) - 1.5) * 0.04);
      crowns.setColorAt(i, treeTint);
      treeTint.offsetHSL(0, 0, 0.05);
      subCrowns.setColorAt(i, treeTint);
    });
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    subCrowns.computeBoundingSphere();
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    if (subCrowns.instanceColor) subCrowns.instanceColor.needsUpdate = true;
    group.add(trunks, crowns, subCrowns);
  }

  // Sculpted Boulder Outcrops
  const rockGeo = new THREE.DodecahedronGeometry(0.95, 2);
  const rockMat = makeCelMat('#64748B', { bumpMap: bumpTex, bumpScale: 0.05, roughness: 0.88, sheen: 0 });
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const dist = zone.halfSize - 3.2 + (i % 3) * 4.5;
    const rx = Math.cos(a) * dist;
    const rz = Math.sin(a) * dist;
    if (Math.abs(rx) < 5 || Math.abs(rz) < 5) continue;
    const rock = new THREE.Mesh(rockGeo, rockMat);
    rock.position.set(rx, groundHeightAt(rx, rz, zone.halfSize) + 0.35, rz);
    rock.scale.set(1.2 + (i % 3) * 0.35, 0.72 + (i % 2) * 0.3, 1.0 + (i % 3) * 0.25);
    rock.rotation.set(i * 0.5, i * 1.2, 0);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  // Architectural Pokemon-Style Sanctuary, Mart, Cottages & Curved Stadiums
  const windowGlowMat = makeCelMat('#FEF3C7', { emissiveHex: '#D97706', emissiveIntensity: 0.14, roughness: 0.45 });
  const timberMat = makeCelMat('#475569', { roughness: 0.9 });
  const stonePlinthMat = makeCelMat('#334155', { roughness: 0.94 });
  const flowerBoxMat = makeCelMat('#16A34A', { roughness: 0.9 });

  zone.buildings.forEach((b) => {
    const bGroup = new THREE.Group();
    bGroup.position.set(b.x, 0, b.z);
    const isSanctuary = /sanctuary|clinic/i.test(b.name);
    const isMart = /mart|armory/i.test(b.name);
    const roofHex = b.isStadium
      ? zone.accentColor
      : isSanctuary
        ? '#DC2626'
        : isMart
          ? '#1D4ED8'
          : '#9A3412';
    const { wallTex, roofTex } = createArchitectureTextures(b.color, roofHex);
    wallTex.anisotropy = maxAnisotropy;
    roofTex.anisotropy = maxAnisotropy;
    textures.push(wallTex, roofTex);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.8, 0.48, b.d + 0.8), stonePlinthMat);
    plinth.position.y = 0.24;
    plinth.receiveShadow = true;
    bGroup.add(plinth);

    const step = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.26, 0.9), stonePlinthMat);
    step.position.set(0, 0.13, b.d / 2 + 0.65);
    bGroup.add(step);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(b.w, b.h, b.d),
      makeCelMat(b.color, { map: wallTex, bumpMap: wallTex, bumpScale: 0.02, roughness: 0.92 })
    );
    body.position.y = b.h / 2 + 0.35;
    body.castShadow = true;
    body.receiveShadow = true;
    bGroup.add(body);

    [
      [-b.w / 2, -b.d / 2],
      [b.w / 2, -b.d / 2],
      [-b.w / 2, b.d / 2],
      [b.w / 2, b.d / 2],
    ].forEach(([px, pz]) => {
      const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.42, b.h + 0.2, 0.42), timberMat);
      pilaster.position.set(px, b.h / 2 + 0.35, pz);
      pilaster.castShadow = true;
      bGroup.add(pilaster);
    });

    const cornice = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.55, 0.32, b.d + 0.55), timberMat);
    cornice.position.y = b.h + 0.35;
    bGroup.add(cornice);

    if (b.isStadium) {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(b.w * 0.48, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.45),
        makeCelMat(zone.accentColor, { map: roofTex, roughness: 0.72 })
      );
      dome.scale.set(1, 0.75, b.d / b.w);
      dome.position.y = b.h + 0.4;
      dome.castShadow = true;
      bGroup.add(dome);

      const stadiumCrown = new THREE.Mesh(
        new THREE.TorusGeometry(b.w * 0.44, 0.2, 10, 28),
        makeCelMat('#D97706', { roughness: 0.65 })
      );
      stadiumCrown.rotation.x = Math.PI / 2;
      stadiumCrown.position.y = b.h + 2.8;
      bGroup.add(stadiumCrown);

      [-b.w / 2 + 0.5, b.w / 2 - 0.5].forEach((px) => {
        const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.44, b.h + 3.2, 12), makeCelMat('#CBD5E1', { roughness: 0.8 }));
        pylon.position.set(px, (b.h + 3.2) / 2, b.d / 2 + 0.48);
        const beacon = new THREE.Mesh(
          new THREE.SphereGeometry(0.38, 12, 10),
          makeCelMat('#FACC15', { emissiveHex: '#D97706', emissiveIntensity: 0.35 })
        );
        beacon.position.set(px, b.h + 3.4, b.d / 2 + 0.48);
        bGroup.add(pylon, beacon);
      });
    } else {
      const gabledRoof = new THREE.Mesh(
        createGabledRoofGeometry(b.w, b.d, 2.4),
        makeCelMat(roofHex, { map: roofTex, bumpMap: roofTex, bumpScale: 0.03, roughness: 0.84 })
      );
      gabledRoof.position.y = b.h + 0.48;
      gabledRoof.castShadow = true;
      bGroup.add(gabledRoof);

      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.2, 0.75), stonePlinthMat);
      chimney.position.set(-b.w * 0.28, b.h + 1.8, -b.d * 0.2);
      bGroup.add(chimney);

      // Authentic Sanctuary Healing Emblem / Mart Crest on Roof Front
      if (isSanctuary || isMart) {
        const emblem = buildCaptureOrbMesh(0.46, isSanctuary ? '#DC2626' : '#1D4ED8');
        emblem.position.set(0, b.h + 1.4, b.d / 2 + 0.16);
        bGroup.add(emblem);
      }
    }

    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.55, 2.95, 0.22), timberMat);
    doorFrame.position.set(0, 1.8, b.d / 2 + 0.03);
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(2.15, 2.65, 0.28),
      makeCelMat('#1E293B', { roughness: 0.55 })
    );
    door.position.set(0, 1.7, b.d / 2 + 0.08);
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(3.0, 0.18, 1.25),
      makeCelMat(b.isStadium ? zone.accentColor : isMart ? '#1D4ED8' : '#DC2626', { roughness: 0.85 })
    );
    awning.position.set(0, 3.22, b.d / 2 + 0.55);
    awning.rotation.x = 0.22;
    bGroup.add(doorFrame, door, awning);

    [-b.w * 0.3, b.w * 0.3].forEach((wx) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.52, 0.14), timberMat);
      frame.position.set(wx, b.h * 0.58 + 0.35, b.d / 2 + 0.04);
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.22, 0.18), windowGlowMat);
      win.position.set(wx, b.h * 0.58 + 0.35, b.d / 2 + 0.07);
      const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.24, 0.2), timberMat);
      mullionV.position.set(wx, b.h * 0.58 + 0.35, b.d / 2 + 0.09);
      const mullionH = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.08, 0.2), timberMat);
      mullionH.position.set(wx, b.h * 0.58 + 0.35, b.d / 2 + 0.09);
      const flowerSill = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.26, 0.36), flowerBoxMat);
      flowerSill.position.set(wx, b.h * 0.58 - 0.38, b.d / 2 + 0.18);
      bGroup.add(frame, win, mullionV, mullionH, flowerSill);
    });

    if (b.interiorZone) {
      const matBorder = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.04, 1.3), makeCelMat('#FACC15', { roughness: 0.82 }));
      matBorder.position.set(0, 0.02, b.d / 2 + 1.35);
      const welcomeMat = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.06, 1.0), makeCelMat(b.isStadium ? zone.accentColor : '#DC2626', { roughness: 0.85 }));
      welcomeMat.position.set(0, 0.03, b.d / 2 + 1.35);
      bGroup.add(matBorder, welcomeMat);
    }

    group.add(bGroup);
  });

  // Authentic Pokemon Timber & Stone Route Gates + Wooden Signposts (Zero neon sci-fi rings!)
  const woodGateMat = makeCelMat('#78350F', { map: getBarkTexture(), roughness: 0.92 });
  const signPlankMat = makeCelMat('#B48A5A', { roughness: 0.92 });
  const gateStoneMat = makeCelMat('#57534E', { roughness: 0.94 });

  zone.portals.forEach((p) => {
    const gate = new THREE.Group();
    gate.position.set(p.x, 0, p.z);
    // Orient gate facing inward toward center of zone
    gate.rotation.y = Math.atan2(-p.x, -p.z);

    [-2.0, 2.0].forEach((px) => {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 0.65), gateStoneMat);
      base.position.set(px, 0.28, 0);
      base.castShadow = true;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 3.1, 10), woodGateMat);
      post.position.set(px, 1.75, 0);
      post.castShadow = true;
      gate.add(base, post);
    });

    const crossbeam = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.36, 0.44), woodGateMat);
    crossbeam.position.set(0, 3.25, 0);
    crossbeam.castShadow = true;
    const roofCap = new THREE.Mesh(
      new THREE.BoxGeometry(5.1, 0.22, 0.9),
      makeCelMat(p.requiresBadge ? '#B45309' : '#2D6A4F', { roughness: 0.88 })
    );
    roofCap.position.set(0, 3.52, 0);

    // Classic Wooden Route Signpost beside Gate
    const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.35, 8), woodGateMat);
    signPost.position.set(2.85, 0.68, 0.45);
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.62, 0.12), signPlankMat);
    signBoard.position.set(2.85, 1.18, 0.48);
    signBoard.castShadow = true;

    const threshold = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.85, 0.08, 24),
      makeCelMat(p.requiresBadge ? '#78716C' : '#94A3B8', { roughness: 0.94 })
    );
    threshold.position.y = 0.04;
    threshold.receiveShadow = true;

    gate.add(crossbeam, roofCap, signPost, signBoard, threshold);
    group.add(gate);
  });

  if (zone.staticEncounters && zone.staticEncounters.length > 0) {
    zone.staticEncounters.forEach((enc) => {
      addStaticEncounterAltar(enc, zone, group, caughtStaticIds, staticMeshes);
    });
  }

  addZoneNpcsAndPods(zone, group, collectedPods, defeatedTrainers, podMeshes, npcBeacons);

  return { group, waterMeshList, podMeshes, npcBeacons, staticMeshes, swayProps, grassTimeUniform, disposables: { textures } };
}

// ---------- High-Graphics 3D Battle Arena Builder ----------

export interface BuiltBattleEnvironment {
  group: THREE.Group;
  spotlightBeams: THREE.Mesh[];
  motes: THREE.Points;
  disposables: { textures: THREE.Texture[] };
}

export function buildBattleEnvironment(opts: {
  isStadium: boolean;
  weather: WeatherType;
  maxAnisotropy?: number;
}): BuiltBattleEnvironment {
  const group = new THREE.Group();
  const spotlightBeams: THREE.Mesh[] = [];
  const textures: THREE.Texture[] = [];
  const aniso = opts.maxAnisotropy ?? 4;

  const groundTex = createGroundTexture(
    opts.isStadium ? '#1E293B' : '#3F6212',
    opts.isStadium ? '#334155' : '#65A30D'
  );
  const bumpTex = createTerrainBumpTexture();
  const pitchTex = createBattlePitchTexture(opts.isStadium);
  groundTex.anisotropy = aniso;
  bumpTex.anisotropy = aniso;
  pitchTex.anisotropy = aniso;
  textures.push(groundTex, bumpTex, pitchTex);

  const terrainGeo = new THREE.PlaneGeometry(160, 160, 56, 56);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const dist = Math.hypot(vx, vz);
    if (dist > 13) {
      const rise =
        Math.min(18, (dist - 13) * 0.24) *
        (0.65 + 0.35 * Math.sin(vx * 0.14) * Math.cos(vz * 0.14));
      posAttr.setY(i, Math.max(0, rise));
    }
  }
  terrainGeo.computeVertexNormals();
  const outerGround = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshStandardMaterial({
      map: groundTex,
      bumpMap: bumpTex,
      bumpScale: 0.14,
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.06,
    })
  );
  outerGround.receiveShadow = true;
  group.add(outerGround);

  // Painted Regulation Battle Stage (Crisp Matte Turf / Arena Pitch)
  const centerStage = new THREE.Mesh(
    new THREE.CylinderGeometry(10.6, 11.2, 0.36, 48),
    new THREE.MeshStandardMaterial({
      map: pitchTex,
      roughness: opts.isStadium ? 0.72 : 0.94,
      metalness: 0.0,
      envMapIntensity: 0.08,
    })
  );
  centerStage.position.y = -0.02;
  centerStage.receiveShadow = true;
  group.add(centerStage);

  const stageBorder = new THREE.Mesh(
    new THREE.TorusGeometry(10.7, 0.16, 10, 48),
    makeCelMat(opts.isStadium ? '#B45309' : '#4D7C0F', { roughness: 0.88 })
  );
  stageBorder.rotation.x = Math.PI / 2;
  stageBorder.position.y = 0.16;
  group.add(stageBorder);

  [
    { x: -2.9, z: 2.0, col: opts.isStadium ? '#CBD5E1' : '#D9F99D' },
    { x: 2.9, z: -2.0, col: opts.isStadium ? '#CBD5E1' : '#D9F99D' },
  ].forEach((spot) => {
    const pad = new THREE.Mesh(
      new THREE.RingGeometry(1.24, 1.38, 32),
      new THREE.MeshBasicMaterial({ color: spot.col, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(spot.x, 0.175, spot.z);
    group.add(pad);
  });

  if (opts.isStadium) {
    const wallMat = makeCelMat('#1E293B', { roughness: 0.88 });
    const tierMat = makeCelMat('#334155', { roughness: 0.88 });
    const goldMat = makeCelMat('#D97706', { roughness: 0.75 });
    const bannerMat = makeCelMat('#B91C1C', { roughness: 0.82 });

    [
      { r: 15.8, h: 2.2, y: 1.1 },
      { r: 20.0, h: 4.2, y: 2.1 },
      { r: 24.4, h: 6.4, y: 3.2 },
    ].forEach((tier, ti) => {
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(tier.r + 1.4, tier.r, tier.h, 36, 1, true),
        ti % 2 === 0 ? wallMat : tierMat
      );
      ring.position.y = tier.y;
      ring.material.side = THREE.DoubleSide;
      group.add(ring);

      const ledRim = new THREE.Mesh(
        new THREE.TorusGeometry(tier.r + 0.6, 0.13, 8, 44),
        ti === 1 ? bannerMat : goldMat
      );
      ledRim.rotation.x = Math.PI / 2;
      ledRim.position.y = tier.h + 0.15;
      group.add(ledRim);
    });

    // Stadium Crowd Lights in Bleachers
    const crowdCount = 240;
    const cPos = new Float32Array(crowdCount * 3);
    for (let i = 0; i < crowdCount; i++) {
      const ang = (i / crowdCount) * Math.PI * 2 * 3.1;
      const tier = i % 3;
      const r = 16.5 + tier * 4.1;
      cPos[i * 3] = Math.cos(ang) * r;
      cPos[i * 3 + 1] = 2.4 + tier * 2.1 + (i % 2) * 0.4;
      cPos[i * 3 + 2] = Math.sin(ang) * r;
    }
    const cGeo = new THREE.BufferGeometry();
    cGeo.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
    const crowdPoints = new THREE.Points(
      cGeo,
      new THREE.PointsMaterial({ size: 0.24, color: '#CBD5E1', transparent: true, opacity: 0.65 })
    );
    group.add(crowdPoints);

    // 6 Stadium Light Towers (subtle warm floodlight panels, no blinding cone glare)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.45;
      const dist = 22.0;
      const tx = Math.cos(a) * dist;
      const tz = Math.sin(a) * dist;

      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.55, 13.5, 10), wallMat);
      pylon.position.set(tx, 6.75, tz);
      group.add(pylon);

      const lampHead = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 1.35, 0.55),
        makeCelMat('#FEF3C7', { emissiveHex: '#F59E0B', emissiveIntensity: 0.35 })
      );
      lampHead.position.set(tx, 13.5, tz);
      lampHead.lookAt(0, 1.5, 0);
      group.add(lampHead);
    }
  } else {
    // Lush Forest Clearing + Swaying Grass Ring + Sculpted Mountains
    const treeCount = 26;
    const trunkGeo = new THREE.CylinderGeometry(0.3, 0.5, 2.7, 10);
    trunkGeo.translate(0, 1.35, 0);
    const crownGeo = createOrganicCanopyGeometry();
    crownGeo.translate(0, 4.0, 0);
    const subGeo = createOrganicCanopyGeometry();
    subGeo.scale(0.76, 0.72, 0.76);
    subGeo.translate(0.8, 4.9, 0.4);

    const barkTex = getBarkTexture();
    const trunks = new THREE.InstancedMesh(
      trunkGeo,
      makeCelMat('#6D4C3D', { map: barkTex, bumpMap: barkTex, bumpScale: 0.05, roughness: 0.92, sheen: 0 }),
      treeCount
    );
    const crowns = new THREE.InstancedMesh(
      crownGeo,
      makeCelMat('#FFFFFF', { roughness: 0.82, sheen: 0.25, rimColor: '#DCFCE7' }),
      treeCount
    );
    const subCrowns = new THREE.InstancedMesh(
      subGeo,
      makeCelMat('#FFFFFF', { roughness: 0.8, sheen: 0.28, rimColor: '#ECFCCB' }),
      treeCount
    );
    trunks.castShadow = true;
    crowns.castShadow = true;
    subCrowns.castShadow = true;

    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    for (let i = 0; i < treeCount; i++) {
      const a = (i / treeCount) * Math.PI * 2;
      const r = 16.0 + (i % 3) * 4.5;
      const tx = Math.cos(a) * r;
      const tz = Math.sin(a) * r;
      const sc = 0.95 + (i % 4) * 0.18;
      dummy.position.set(tx, Math.max(0, (r - 13) * 0.16), tz);
      dummy.rotation.y = i * 0.9;
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      crowns.setMatrixAt(i, dummy.matrix);
      subCrowns.setMatrixAt(i, dummy.matrix);

      tint.setHSL(0.34 + (i % 4) * 0.015, 0.58, 0.28 + (i % 3) * 0.05);
      crowns.setColorAt(i, tint);
      tint.offsetHSL(0, 0, 0.05);
      subCrowns.setColorAt(i, tint);
    }
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    subCrowns.computeBoundingSphere();
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    if (subCrowns.instanceColor) subCrowns.instanceColor.needsUpdate = true;
    group.add(trunks, crowns, subCrowns);

    const rockMat = makeCelMat('#475569', { bumpMap: bumpTex, bumpScale: 0.05, roughness: 0.88, sheen: 0 });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.22;
      const r = 13.0 + (i % 3) * 2.4;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.35, 2), rockMat);
      rock.position.set(Math.cos(a) * r, 0.5, Math.sin(a) * r);
      rock.scale.set(1.4, 0.78 + (i % 2) * 0.35, 1.1);
      rock.rotation.set(i * 0.6, i * 1.1, 0);
      rock.castShadow = true;
      rock.receiveShadow = true;
      group.add(rock);
    }

    const grassCount = 180;
    const tuftGeo = createCrossedGrassTuftGeometry();
    const grassCardTex = getGrassClusterTexture();
    const grassMesh = new THREE.InstancedMesh(
      tuftGeo,
      new THREE.MeshStandardMaterial({
        color: '#86EFAC',
        map: grassCardTex,
        alphaTest: 0.36,
        roughness: 0.78,
        side: THREE.DoubleSide,
      }),
      grassCount
    );
    for (let i = 0; i < grassCount; i++) {
      const a = (i / grassCount) * Math.PI * 2 + ((i % 5) * 0.02);
      const r = 10.6 + (i % 6) * 0.65;
      dummy.position.set(Math.cos(a) * r, 0.05, Math.sin(a) * r);
      dummy.rotation.set(0, i * 0.7, 0);
      dummy.scale.setScalar(0.85 + (i % 4) * 0.18);
      dummy.updateMatrix();
      grassMesh.setMatrixAt(i, dummy.matrix);
    }
    grassMesh.computeBoundingSphere();
    group.add(grassMesh);

    const peakMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = 52 + (i % 3) * 10;
      const h = 20 + (i % 3) * 7;
      const peak = new THREE.Mesh(createSculptedMountainGeometry(13, h, i * 1.7), peakMat);
      peak.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      group.add(peak);
    }
  }

  const moteCount = 150;
  const mPos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    mPos[i * 3] = (Math.random() - 0.5) * 26;
    mPos[i * 3 + 1] = 0.5 + Math.random() * 8;
    mPos[i * 3 + 2] = (Math.random() - 0.5) * 26;
  }
  const mGeo = new THREE.BufferGeometry();
  mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
  const mMat = new THREE.PointsMaterial({
    size: opts.isStadium ? 0.18 : 0.15,
    color: opts.isStadium ? '#FDE047' : opts.weather === 'starlight' ? '#C4B5FD' : '#BEF264',
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });
  const motes = new THREE.Points(mGeo, mMat);
  group.add(motes);

  return { group, spotlightBeams, motes, disposables: { textures } };
}
