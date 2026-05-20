import { useFrame, useThree } from '@react-three/fiber';
import { PointerLockControls } from '@react-three/drei';
import * as THREE from 'three';
import { useRef, useEffect, useMemo } from 'react';
import { generateMaze, hitWall, CELL, WALL_H } from './mazeGen';
import type { MazeData, MonsterState, MonsterType, PickupType } from './types';
import { audioEngine } from './audio';

const MAG_SIZE = 15;
const RELOAD_TIME = 1.8;

const keys: Record<string, boolean> = {};
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', e => { keys[e.code] = true; });
  window.addEventListener('keyup', e => { keys[e.code] = false; });
}

// ─── Seeded RNG ─────────────────────────────────────────────────────────────
function seededRng(seed: number) {
  let s = seed | 0;
  return () => {
    s = Math.imul(s ^ (s >>> 16), 0x45d9f3b);
    s = Math.imul(s ^ (s >>> 11), 0xac4d1d);
    s = (s ^ (s >>> 15)) >>> 0;
    return s / 0x100000000;
  };
}

// ─── Procedural Texture Generators ──────────────────────────────────────────
function makeWallTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = seededRng(42);

  // Base: dark damp stone
  ctx.fillStyle = '#1a0c0c';
  ctx.fillRect(0, 0, size, size);

  // Stone block pattern (staggered rows)
  const bw = 128, bh = 64;
  for (let row = 0; row < size / bh; row++) {
    for (let col = 0; col < size / bw + 1; col++) {
      const ox = row % 2 === 0 ? 0 : bw / 2;
      const bx = col * bw - ox;
      const by = row * bh;
      const v = Math.floor(rng() * 22);
      const r = 16 + v, g = 8 + Math.floor(v / 2), b = 8 + Math.floor(v / 2);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
    }
  }

  // Mortar / grout lines
  ctx.fillStyle = '#080303';
  for (let row = 0; row <= size / bh; row++) ctx.fillRect(0, row * bh, size, 2);
  for (let row = 0; row < size / bh; row++) {
    const ox = row % 2 === 0 ? 0 : bw / 2;
    for (let col = 0; col <= size / bw + 1; col++) {
      const bx = col * bw - ox;
      ctx.fillRect(bx, row * bh, 2, bh);
    }
  }

  // Mold blotches (dark green/teal stains)
  for (let i = 0; i < 14; i++) {
    const sx = rng() * size, sy = rng() * size;
    const sr = 18 + rng() * 55;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
    const isGreen = rng() > 0.4;
    g.addColorStop(0, isGreen ? 'rgba(4,16,4,0.75)' : 'rgba(4,4,18,0.55)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(sx, sy, sr * (0.4 + rng() * 0.9), sr * (0.3 + rng() * 0.7), rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Water damage streaks (vertical, rust/blood color)
  for (let r = 0; r < 6; r++) {
    const rx = rng() * size;
    const startY = rng() * size * 0.4;
    const alpha = 0.25 + rng() * 0.35;
    const isRust = rng() > 0.5;
    ctx.strokeStyle = isRust ? `rgba(60,10,4,${alpha})` : `rgba(15,20,25,${alpha})`;
    ctx.lineWidth = 1.5 + rng() * 3;
    ctx.beginPath();
    ctx.moveTo(rx, startY);
    let lx = rx;
    for (let sy = startY; sy < size; sy += 16) {
      lx += (rng() - 0.5) * 8;
      ctx.lineTo(lx, sy);
    }
    ctx.stroke();
  }

  // Cracks
  for (let c = 0; c < 10; c++) {
    const cx = rng() * size, cy = rng() * size;
    ctx.strokeStyle = `rgba(0,0,0,${0.35 + rng() * 0.45})`;
    ctx.lineWidth = 0.7 + rng() * 0.8;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    let lx = cx, ly = cy;
    for (let s = 0; s < 7; s++) {
      lx += (rng() - 0.5) * 45;
      ly += (rng() - 0.2) * 28;
      ctx.lineTo(lx, ly);
    }
    ctx.stroke();
  }

  // Peeling paint / scratches (lighter lines)
  for (let s = 0; s < 6; s++) {
    const sx = rng() * size, sy = rng() * size;
    ctx.strokeStyle = `rgba(50,20,20,${0.2 + rng() * 0.2})`;
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + (rng() - 0.5) * 80, sy + (rng() - 0.3) * 40);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 1.2);
  return tex;
}

function makeWallRoughnessTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = seededRng(99);

  // Base: mostly rough
  ctx.fillStyle = '#c8c8c8';
  ctx.fillRect(0, 0, size, size);

  // Wet patches (smoother = darker in roughness map)
  for (let i = 0; i < 10; i++) {
    const sx = rng() * size, sy = rng() * size, sr = 15 + rng() * 35;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
    g.addColorStop(0, 'rgba(30,30,30,0.7)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(sx, sy, sr * (0.5 + rng() * 0.8), sr, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 1.2);
  return tex;
}

function makeFloorTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = seededRng(77);

  // Base: grimy dark concrete
  ctx.fillStyle = '#100608';
  ctx.fillRect(0, 0, size, size);

  // Tile grid (larger tiles)
  const tw = 128;
  for (let row = 0; row < size / tw; row++) {
    for (let col = 0; col < size / tw; col++) {
      const v = Math.floor(rng() * 18);
      ctx.fillStyle = `rgb(${10 + v},${5 + Math.floor(v / 2)},${5 + Math.floor(v / 2)})`;
      ctx.fillRect(col * tw + 2, row * tw + 2, tw - 4, tw - 4);
    }
  }

  // Grout
  ctx.fillStyle = '#050203';
  for (let i = 0; i <= size / tw; i++) {
    ctx.fillRect(i * tw, 0, 2, size);
    ctx.fillRect(0, i * tw, size, 2);
  }

  // Puddles / wet patches
  for (let i = 0; i < 8; i++) {
    const sx = rng() * size, sy = rng() * size, sr = 12 + rng() * 40;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
    g.addColorStop(0, 'rgba(5,8,12,0.85)');
    g.addColorStop(0.6, 'rgba(4,5,9,0.4)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(sx, sy, sr * (0.8 + rng() * 0.5), sr * (0.3 + rng() * 0.5), rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Grime/dirt accumulation (edge darkening)
  for (let i = 0; i < 20; i++) {
    const sx = rng() * size, sy = rng() * size, sr = 10 + rng() * 25;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
    g.addColorStop(0, `rgba(0,0,0,${0.3 + rng() * 0.4})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
  }

  // Cracks
  for (let c = 0; c < 8; c++) {
    const cx = rng() * size, cy = rng() * size;
    ctx.strokeStyle = `rgba(0,0,0,${0.4 + rng() * 0.4})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    let lx = cx, ly = cy;
    for (let s = 0; s < 6; s++) {
      lx += (rng() - 0.5) * 50;
      ly += (rng() - 0.5) * 50;
      ctx.lineTo(lx, ly);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function makeCeilingTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = seededRng(13);

  ctx.fillStyle = '#0c0508';
  ctx.fillRect(0, 0, size, size);

  // Rough concrete variation
  for (let x = 0; x < size; x += 8) {
    for (let y = 0; y < size; y += 8) {
      const v = Math.floor(rng() * 12);
      ctx.fillStyle = `rgba(${v},${Math.floor(v/2)},${Math.floor(v/2)},0.5)`;
      ctx.fillRect(x, y, 8, 8);
    }
  }

  // Water stains from above
  for (let i = 0; i < 10; i++) {
    const sx = rng() * size, sy = rng() * size * 0.3, sr = 20 + rng() * 60;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
    g.addColorStop(0, 'rgba(3,8,12,0.7)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
  }

  // Hanging mold patches
  for (let i = 0; i < 8; i++) {
    const sx = rng() * size, sy = rng() * size;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, 25 + rng() * 40);
    g.addColorStop(0, 'rgba(4,12,4,0.65)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 20 + rng() * 35, 15 + rng() * 25, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

// ─── Lazy texture singletons ─────────────────────────────────────────────────
let _wallTex: THREE.CanvasTexture | null = null;
let _wallRoughTex: THREE.CanvasTexture | null = null;
let _floorTex: THREE.CanvasTexture | null = null;
let _ceilTex: THREE.CanvasTexture | null = null;
function getWallTex()      { return _wallTex      || (_wallTex      = makeWallTexture()); }
function getWallRoughTex() { return _wallRoughTex || (_wallRoughTex = makeWallRoughnessTexture()); }
function getFloorTex()     { return _floorTex     || (_floorTex     = makeFloorTexture()); }
function getCeilTex()      { return _ceilTex      || (_ceilTex      = makeCeilingTexture()); }

// ─── Types ───────────────────────────────────────────────────────────────────
interface GameSceneProps {
  maze: MazeData;
  floor: number;
  gamePhase: string;
  onHealthChange: (h: number) => void;
  onAmmoChange: (a: number) => void;
  onStaminaChange: (s: number) => void;
  onKill: () => void;
  onDescend: () => void;
  onPickup: (type: PickupType) => void;
  onJumpScare: () => void;
  onLockChange: (locked: boolean) => void;
  onReloadChange: (reloading: boolean) => void;
}

function createMonsters(maze: MazeData, floor: number): MonsterState[] {
  const floorMod = Math.min(floor - 1, 5);
  return maze.monsterSpawns.map((spawn, i) => {
    const type: MonsterType = floor > 4 && i % 5 === 0 ? 'hard' : spawn.type;
    const configs: Record<MonsterType, { hp: number; spd: number; dmg: number }> = {
      weak:   { hp: 1,        spd: 5   + floorMod * 0.5, dmg: 8  },
      medium: { hp: 2,        spd: 3.5 + floorMod * 0.4, dmg: 18 },
      hard:   { hp: Infinity, spd: 2   + floorMod * 0.3, dmg: 30 },
    };
    const cfg = configs[type];
    return {
      id: i, x: spawn.x, z: spawn.z, type,
      health: cfg.hp, maxHealth: cfg.hp,
      aiState: 'patrol' as const,
      patrolTargetX: Math.random() * maze.width * CELL,
      patrolTargetZ: Math.random() * maze.height * CELL,
      stunTime: 0, attackCooldown: 2,
      speed: cfg.spd, damage: cfg.dmg,
      dead: false, alertTimer: 0, lastSoundTime: 0,
    };
  });
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function WallMesh({ maze }: { maze: MazeData }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const wallTex      = useMemo(getWallTex, []);
  const wallRoughTex = useMemo(getWallRoughTex, []);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    maze.wallBoxes.forEach((box, i) => {
      dummy.position.set(box.cx, WALL_H / 2, box.cz);
      dummy.scale.set(box.hw * 2, WALL_H, box.hd * 2);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [maze]);

  return (
    <instancedMesh
      key={`walls-${maze.wallBoxes.length}`}
      ref={meshRef}
      args={[undefined, undefined, maze.wallBoxes.length]}
    >
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial
        map={wallTex}
        roughnessMap={wallRoughTex}
        color="#ffffff"
        roughness={0.82}
        metalness={0.06}
      />
    </instancedMesh>
  );
}

// Torch: glowing bracket + flame + warm flickering light
function TorchLight({ x, z, seed }: { x: number; z: number; seed: number }) {
  const lightRef  = useRef<THREE.PointLight>(null);
  const flameRef  = useRef<THREE.MeshStandardMaterial>(null);
  const offset    = seed * 53.7;
  useFrame(({ clock }) => {
    const t   = clock.elapsedTime + offset;
    const fl  = Math.sin(t * 11.3) * Math.sin(t * 7.1) * Math.sin(t * 23.9);
    const base = 1.6 + Math.sin(t * 1.1) * 0.2;
    if (lightRef.current)  lightRef.current.intensity = Math.max(0.3, base + fl * 0.5);
    if (flameRef.current)  flameRef.current.emissiveIntensity = 1.5 + fl * 0.8;
  });

  const wallY = WALL_H * 0.65;
  return (
    <group position={[x, wallY, z]}>
      {/* Bracket */}
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[0.08, 0.12, 0.08]} />
        <meshStandardMaterial color="#2a1a08" roughness={0.8} metalness={0.5} />
      </mesh>
      {/* Torch stick */}
      <mesh position={[0, -0.1, 0]}>
        <cylinderGeometry args={[0.025, 0.035, 0.28, 6]} />
        <meshStandardMaterial color="#3a2208" roughness={0.9} />
      </mesh>
      {/* Flame */}
      <mesh position={[0, 0.09, 0]}>
        <coneGeometry args={[0.04, 0.14, 6]} />
        <meshStandardMaterial
          ref={flameRef}
          color="#ff7700"
          emissive="#ff5500"
          emissiveIntensity={2}
          roughness={0.1}
          transparent
          opacity={0.92}
        />
      </mesh>
      {/* Flame core */}
      <mesh position={[0, 0.12, 0]}>
        <sphereGeometry args={[0.028, 6, 6]} />
        <meshStandardMaterial color="#ffffaa" emissive="#ffff66" emissiveIntensity={3} />
      </mesh>
      <pointLight ref={lightRef} color="#ff8833" intensity={4.5} distance={16} />
    </group>
  );
}

// Lantern: hanging cage + warm amber light
function LanternLight({ x, z, seed }: { x: number; z: number; seed: number }) {
  const lightRef  = useRef<THREE.PointLight>(null);
  const glowRef   = useRef<THREE.MeshStandardMaterial>(null);
  const offset    = seed * 41.3;
  useFrame(({ clock }) => {
    const t  = clock.elapsedTime + offset;
    const fl = Math.sin(t * 9.1) * Math.sin(t * 5.3) * Math.sin(t * 17.7);
    if (lightRef.current)  lightRef.current.intensity = Math.max(0.2, 1.2 + fl * 0.45);
    if (glowRef.current)   glowRef.current.emissiveIntensity = 1.2 + fl * 0.6;
  });

  const hangY = WALL_H - 0.45;
  return (
    <group position={[x, hangY, z]}>
      {/* Chain */}
      <mesh position={[0, 0.28, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.5, 4]} />
        <meshStandardMaterial color="#333333" roughness={0.6} metalness={0.7} />
      </mesh>
      {/* Cage top */}
      <mesh position={[0, 0.06, 0]}>
        <cylinderGeometry args={[0.085, 0.07, 0.06, 6]} />
        <meshStandardMaterial color="#2a2a2a" roughness={0.5} metalness={0.8} />
      </mesh>
      {/* Cage body */}
      <mesh position={[0, -0.06, 0]}>
        <cylinderGeometry args={[0.065, 0.065, 0.14, 6, 1, true]} />
        <meshStandardMaterial color="#1a1a1a" roughness={0.6} metalness={0.8} wireframe />
      </mesh>
      {/* Flame glow */}
      <mesh position={[0, -0.04, 0]}>
        <sphereGeometry args={[0.04, 6, 6]} />
        <meshStandardMaterial ref={glowRef} color="#ffcc44" emissive="#ffaa22" emissiveIntensity={1.5} />
      </mesh>
      <pointLight ref={lightRef} color="#ffaa44" intensity={3.5} distance={14} />
    </group>
  );
}

// Candle: small floor candle + very soft warm glow
function CandleLight({ x, z, seed }: { x: number; z: number; seed: number }) {
  const lightRef = useRef<THREE.PointLight>(null);
  const flameRef = useRef<THREE.MeshStandardMaterial>(null);
  const offset   = seed * 29.1;
  useFrame(({ clock }) => {
    const t  = clock.elapsedTime + offset;
    const fl = Math.sin(t * 14.1) * Math.sin(t * 8.7);
    if (lightRef.current)  lightRef.current.intensity = Math.max(0.1, 0.5 + fl * 0.2);
    if (flameRef.current)  flameRef.current.emissiveIntensity = 1.2 + fl * 0.5;
  });
  return (
    <group position={[x, 0, z]}>
      {/* Wax */}
      <mesh position={[0, 0.05, 0]}>
        <cylinderGeometry args={[0.03, 0.035, 0.1, 6]} />
        <meshStandardMaterial color="#e8d8c0" roughness={0.7} />
      </mesh>
      {/* Wick flame */}
      <mesh position={[0, 0.115, 0]}>
        <coneGeometry args={[0.018, 0.06, 5]} />
        <meshStandardMaterial ref={flameRef} color="#ffee88" emissive="#ffcc44" emissiveIntensity={1.5} transparent opacity={0.9} />
      </mesh>
      <pointLight ref={lightRef} color="#ffcc55" intensity={2.0} distance={8} />
    </group>
  );
}

// Cold overhead leak light (atmospheric)
function LeakLight({ x, z, seed }: { x: number; z: number; seed: number }) {
  const lightRef = useRef<THREE.PointLight>(null);
  const offset   = seed * 71.3;
  useFrame(({ clock }) => {
    const t  = clock.elapsedTime + offset;
    const fl = Math.sin(t * 3.3) * 0.15;
    if (lightRef.current) lightRef.current.intensity = Math.max(0, 0.35 + fl);
  });
  return (
    <group position={[x, WALL_H - 0.1, z]}>
      {/* Water drip visual */}
      <mesh position={[0, -0.04, 0]}>
        <sphereGeometry args={[0.025, 4, 4]} />
        <meshStandardMaterial color="#5599bb" emissive="#224466" emissiveIntensity={0.5} transparent opacity={0.7} />
      </mesh>
      <pointLight ref={lightRef} color="#4488bb" intensity={1.5} distance={12} />
    </group>
  );
}

// Flicker danger light (existing style, improved)
function FlickerLight({ position, seed }: { position: [number, number, number]; seed: number }) {
  const lightRef = useRef<THREE.PointLight>(null);
  const offset   = seed * 137.5;
  useFrame(({ clock }) => {
    if (!lightRef.current) return;
    const t       = clock.elapsedTime + offset;
    const flicker = Math.sin(t * 17.3) * Math.sin(t * 6.7) * Math.sin(t * 31.1);
    const base    = 0.7 + Math.sin(t * 0.8) * 0.15;
    lightRef.current.intensity = Math.max(0, base + flicker * 0.5);
  });
  return (
    <group position={position}>
      <mesh>
        <boxGeometry args={[0.08, 0.08, 0.08]} />
        <meshStandardMaterial color="#330000" emissive="#cc2200" emissiveIntensity={0.5} />
      </mesh>
      <pointLight ref={lightRef} color="#ff3300" intensity={3.0} distance={14} />
    </group>
  );
}

function StaircaseMarker({ position }: { position: [number, number, number] }) {
  const glowRef = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    if (!glowRef.current) return;
    glowRef.current.emissiveIntensity = 0.5 + Math.sin(clock.elapsedTime * 2.5) * 0.35;
  });
  return (
    <group position={position}>
      <mesh position={[0, 0.05, 0]}>
        <boxGeometry args={[2, 0.1, 2]} />
        <meshStandardMaterial ref={glowRef} color="#001133" emissive="#002266" emissiveIntensity={0.6} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.5, 0]}>
        <coneGeometry args={[0.3, 0.8, 4]} />
        <meshStandardMaterial color="#001133" emissive="#0044cc" emissiveIntensity={1} />
      </mesh>
      <pointLight position={[0, 2, 0]} color="#0055ff" intensity={5} distance={10} />
    </group>
  );
}

function PickupMesh({ pickup, index, visible }: { pickup: { x: number; z: number; type: string }; index: number; visible: boolean }) {
  const groupRef = useRef<THREE.Group>(null);
  const colors: Record<string, string> = { pistol: '#ffaa00', ammo: '#00ee88', health: '#ff2244' };
  const color = colors[pickup.type] || '#ffffff';
  const seed = index * 7.3;
  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    groupRef.current.visible = visible;
    if (!visible) return;
    const t = clock.elapsedTime + seed;
    groupRef.current.rotation.y = t;
    groupRef.current.position.y = 0.5 + Math.sin(t * 2) * 0.1;
  });
  return (
    <group ref={groupRef} position={[pickup.x, 0.5, pickup.z]}>
      <mesh>
        <boxGeometry args={[0.35, 0.35, 0.35]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.8} roughness={0.2} />
      </mesh>
      <pointLight color={color} intensity={2} distance={5} />
    </group>
  );
}

function MonsterMesh({ monster, meshRef }: { monster: MonsterState; meshRef: (el: THREE.Group | null) => void }) {
  const colors: Record<MonsterType, string>    = { weak: '#cc0000', medium: '#ff5500', hard: '#1a0022' };
  const emissives: Record<MonsterType, string> = { weak: '#990000', medium: '#cc3300', hard: '#440033' };
  const heights: Record<MonsterType, number>   = { weak: 1.2,  medium: 1.8,  hard: 2.6  };
  const widths: Record<MonsterType, number>    = { weak: 0.5,  medium: 0.7,  hard: 1.1  };
  const glows: Record<MonsterType, string>     = { weak: '#660000', medium: '#882200', hard: '#550044' };
  const h = heights[monster.type];
  const w = widths[monster.type];
  return (
    <group ref={meshRef} position={[monster.x, 0, monster.z]}>
      {/* Body */}
      <mesh position={[0, h * 0.5, 0]}>
        <boxGeometry args={[w, h * 0.6, w * 0.6]} />
        <meshStandardMaterial color={colors[monster.type]} emissive={emissives[monster.type]} emissiveIntensity={0.55} roughness={0.75} />
      </mesh>
      {/* Head */}
      <mesh position={[0, h * 0.88, 0]}>
        <sphereGeometry args={[w * 0.45, 8, 8]} />
        <meshStandardMaterial color={colors[monster.type]} emissive={emissives[monster.type]} emissiveIntensity={0.7} roughness={0.65} />
      </mesh>
      {/* Eyes – bright red, always visible */}
      <mesh position={[w * 0.18, h * 0.9, w * 0.38]}>
        <sphereGeometry args={[0.075, 6, 6]} />
        <meshStandardMaterial color="#ff0000" emissive="#ff0000" emissiveIntensity={4} />
      </mesh>
      <mesh position={[-w * 0.18, h * 0.9, w * 0.38]}>
        <sphereGeometry args={[0.075, 6, 6]} />
        <meshStandardMaterial color="#ff0000" emissive="#ff0000" emissiveIntensity={4} />
      </mesh>
      {/* Arms */}
      <mesh position={[w * 0.62, h * 0.5, 0]} rotation={[0, 0, 0.45]}>
        <boxGeometry args={[w * 0.25, h * 0.5, w * 0.25]} />
        <meshStandardMaterial color={colors[monster.type]} emissive={emissives[monster.type]} emissiveIntensity={0.35} roughness={0.85} />
      </mesh>
      <mesh position={[-w * 0.62, h * 0.5, 0]} rotation={[0, 0, -0.45]}>
        <boxGeometry args={[w * 0.25, h * 0.5, w * 0.25]} />
        <meshStandardMaterial color={colors[monster.type]} emissive={emissives[monster.type]} emissiveIntensity={0.35} roughness={0.85} />
      </mesh>
      {/* Aura light so monsters are visible in dark areas */}
      <pointLight color={glows[monster.type]} intensity={monster.type === 'hard' ? 2.5 : 1.2} distance={monster.type === 'hard' ? 6 : 4} />
    </group>
  );
}

// ─── Weapon View Model ────────────────────────────────────────────────────────
function WeaponViewModel({
  isReloadingRef, bobPhaseRef, shootFlashRef,
}: {
  isReloadingRef: React.MutableRefObject<boolean>;
  bobPhaseRef:    React.MutableRefObject<number>;
  shootFlashRef:  React.MutableRefObject<number>;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const { camera } = useThree();
  const _q = useMemo(() => new THREE.Quaternion(), []);
  const _v = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }) => {
    const g = groupRef.current;
    if (!g) return;
    const t = clock.elapsedTime;
    const idleX = Math.sin(t * 0.9) * 0.003;
    const idleY = Math.cos(t * 1.3) * 0.002;
    const bobY  = Math.sin(bobPhaseRef.current) * 0.012;
    const bobX  = Math.cos(bobPhaseRef.current * 0.5) * 0.006;
    const reloadDrop = isReloadingRef.current ? Math.sin(t * 3) * 0.04 + 0.035 : 0;
    const reloadTilt = isReloadingRef.current ? 0.35 : 0;
    const recoil     = shootFlashRef.current * 0.06;
    shootFlashRef.current = Math.max(0, shootFlashRef.current - 0.15);

    _v.set(0.28 + bobX + idleX, -0.24 + bobY + idleY - reloadDrop + recoil, -0.55);
    _v.applyQuaternion(camera.quaternion);
    g.position.copy(camera.position).add(_v);

    _q.copy(camera.quaternion);
    if (isReloadingRef.current) {
      const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, reloadTilt));
      _q.multiply(tilt);
    }
    g.quaternion.copy(_q);
  });

  const gunMat  = { color: '#2a2a2a', roughness: 0.4, metalness: 0.8, depthTest: false };
  const gripMat = { color: '#1a1008', roughness: 0.85, metalness: 0.1, depthTest: false };

  return (
    <group ref={groupRef} renderOrder={999} frustumCulled={false}>
      <mesh position={[0, 0.018, 0.05]}  renderOrder={999}><boxGeometry args={[0.048, 0.048, 0.22]} /><meshStandardMaterial {...gunMat} /></mesh>
      <mesh position={[0, 0.018, 0.19]}  renderOrder={999}><boxGeometry args={[0.026, 0.026, 0.08]} /><meshStandardMaterial {...gunMat} /></mesh>
      <mesh position={[0, -0.006, 0.03]} renderOrder={999}><boxGeometry args={[0.044, 0.04, 0.18]}  /><meshStandardMaterial {...gunMat} /></mesh>
      <mesh position={[0, -0.075, -0.05]} renderOrder={999}><boxGeometry args={[0.038, 0.1, 0.07]}  /><meshStandardMaterial {...gripMat} /></mesh>
      <mesh position={[0, -0.036, 0.005]} renderOrder={999}><boxGeometry args={[0.034, 0.018, 0.05]} /><meshStandardMaterial {...gripMat} /></mesh>
      <mesh position={[0, -0.085, -0.02]} renderOrder={999}><boxGeometry args={[0.075, 0.07, 0.1]}   /><meshStandardMaterial color="#c8a882" roughness={0.9} metalness={0} depthTest={false} /></mesh>
      <mesh position={[0, 0.047, 0.17]}   renderOrder={999}><boxGeometry args={[0.006, 0.014, 0.006]} /><meshStandardMaterial color="#111" roughness={0.3} metalness={0.9} depthTest={false} /></mesh>
    </group>
  );
}

// ─── Main Scene ───────────────────────────────────────────────────────────────
export function GameScene({
  maze, floor, gamePhase,
  onHealthChange, onAmmoChange, onStaminaChange,
  onKill, onDescend, onPickup, onJumpScare, onLockChange, onReloadChange,
}: GameSceneProps) {
  const { camera }  = useThree();
  const controlsRef = useRef<{ isLocked: boolean } & THREE.EventDispatcher>(null);
  const spotRef     = useRef<THREE.SpotLight>(null);
  const spotTarget  = useRef(new THREE.Object3D());

  const healthRef         = useRef(100);
  const magRef            = useRef(MAG_SIZE);
  const staminaRef        = useRef(100);
  const isLockedRef       = useRef(false);
  const isReloadingRef    = useRef(false);
  const reloadTimerRef    = useRef(0);
  const shakeRef          = useRef(0);
  const bobPhaseRef       = useRef(0);
  const shootFlashRef     = useRef(0);
  const jumpScareCDRef    = useRef(10);
  const footstepTimerRef  = useRef(0);
  const heartbeatTimerRef = useRef(0);
  const descendedRef      = useRef(false);
  const baseCamYRef       = useRef(1.7);
  const velRef            = useRef(new THREE.Vector3());

  const collectedRef    = useRef(new Set<number>());
  const pickupVisRef    = useRef<boolean[]>([]);
  const monsterMeshRefs = useRef<(THREE.Group | null)[]>([]);
  const monsters        = useMemo(() => createMonsters(maze, floor), [maze, floor]);

  // ── Distribute light positions from maze data ──
  const torchPositions   = useMemo(() => maze.flickerLightPositions.filter((_, i) => i % 3 === 0).slice(0, 12), [maze]);
  const lanternPositions = useMemo(() => maze.flickerLightPositions.filter((_, i) => i % 3 === 1).slice(0, 8),  [maze]);
  const candlePositions  = useMemo(() => maze.flickerLightPositions.filter((_, i) => i % 3 === 2).slice(0, 8),  [maze]);
  // Cold leak lights at corridor intersections
  const leakPositions    = useMemo(() => {
    const rng = seededRng(maze.width * 7 + maze.height);
    return Array.from({ length: 6 }, () => ({
      x: rng() * maze.width  * CELL,
      z: rng() * maze.height * CELL,
    }));
  }, [maze]);
  // Static overhead fill lights on a grid (no flicker)
  const overheadPositions = useMemo(() => {
    const positions: { x: number; z: number }[] = [];
    const spacing = CELL * 3;
    for (let c = 1; c < maze.width; c += 3) {
      for (let r = 1; r < maze.height; r += 3) {
        positions.push({ x: c * CELL + CELL / 2, z: r * CELL + CELL / 2 });
      }
    }
    return positions.slice(0, 20);
  }, [maze]);

  useEffect(() => {
    healthRef.current       = 100;
    magRef.current          = MAG_SIZE;
    staminaRef.current      = 100;
    shakeRef.current        = 0;
    isReloadingRef.current  = false;
    reloadTimerRef.current  = 0;
    descendedRef.current    = false;
    bobPhaseRef.current     = 0;
    velRef.current.set(0, 0, 0);
    collectedRef.current    = new Set();
    pickupVisRef.current    = maze.pickups.map(() => true);
    monsterMeshRefs.current = [];
    onHealthChange(100);
    onAmmoChange(MAG_SIZE);
    onStaminaChange(100);
    onReloadChange(false);
  }, [maze, onHealthChange, onAmmoChange, onStaminaChange, onReloadChange]);

  useEffect(() => {
    camera.position.set(maze.playerStart.x, 1.7, maze.playerStart.z);
    baseCamYRef.current = 1.7;
    camera.rotation.set(0, 0, 0);
  }, [maze, camera]);

  useEffect(() => {
    const ctrl = controlsRef.current as unknown as THREE.EventDispatcher & { isLocked: boolean };
    if (!ctrl) return;
    const onLock   = () => { isLockedRef.current = true;  onLockChange(true);  };
    const onUnlock = () => { isLockedRef.current = false; onLockChange(false); };
    ctrl.addEventListener('lock', onLock);
    ctrl.addEventListener('unlock', onUnlock);
    return () => { ctrl.removeEventListener('lock', onLock); ctrl.removeEventListener('unlock', onUnlock); };
  }, [onLockChange]);

  const startReload = () => {
    if (isReloadingRef.current || magRef.current === MAG_SIZE) return;
    isReloadingRef.current = true;
    reloadTimerRef.current = RELOAD_TIME;
    onReloadChange(true);
    audioEngine.playEmptyClick();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyR' && gamePhase === 'playing' && isLockedRef.current) startReload();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    const handleMouseDown = (e: MouseEvent) => {
      if (!isLockedRef.current || e.button !== 0 || gamePhase !== 'playing') return;
      if (isReloadingRef.current) return;
      if (magRef.current <= 0) { startReload(); return; }
      magRef.current--;
      onAmmoChange(magRef.current);
      audioEngine.playGunshot();
      shakeRef.current    = 0.5;
      shootFlashRef.current = 1;
      if (magRef.current === 0) startReload();

      const dir = new THREE.Vector3(0, 0, -1).applyEuler(camera.rotation as THREE.Euler).normalize();
      for (const m of monsters) {
        if (m.dead) continue;
        const mpos = new THREE.Vector3(m.x, 1.4, m.z);
        const toM  = mpos.clone().sub(camera.position);
        const proj = toM.dot(dir);
        if (proj < 0 || proj > 28) continue;
        const closest = camera.position.clone().add(dir.clone().multiplyScalar(proj));
        if (closest.distanceTo(mpos) < 0.95) {
          if (m.type === 'hard') { m.stunTime = 3.5; }
          else { m.health--; if (m.health <= 0) { m.dead = true; onKill(); } }
          shakeRef.current = 0.3;
          break;
        }
      }
    };
    window.addEventListener('mousedown', handleMouseDown);
    return () => window.removeEventListener('mousedown', handleMouseDown);
  }, [gamePhase, camera, monsters, onAmmoChange, onKill]);

  useFrame((_, delta) => {
    if (gamePhase !== 'playing') return;
    const dt = Math.min(delta, 0.05);

    if (isReloadingRef.current) {
      reloadTimerRef.current -= dt;
      if (reloadTimerRef.current <= 0) {
        magRef.current         = MAG_SIZE;
        isReloadingRef.current = false;
        onAmmoChange(MAG_SIZE);
        onReloadChange(false);
      }
    }

    if (!isLockedRef.current) return;

    const fw       = (keys['KeyW'] || keys['ArrowUp'])    ? 1 : 0;
    const bw       = (keys['KeyS'] || keys['ArrowDown'])  ? 1 : 0;
    const lw       = (keys['KeyA'] || keys['ArrowLeft'])  ? 1 : 0;
    const rw       = (keys['KeyD'] || keys['ArrowRight']) ? 1 : 0;
    const running  = (keys['ShiftLeft'] || keys['ShiftRight']) && staminaRef.current > 0;
    const crouching = keys['ControlLeft'] || keys['ControlRight'] || keys['KeyC'];
    const moving    = (fw || bw || lw || rw) as unknown as boolean;

    if (running && moving) staminaRef.current = Math.max(0, staminaRef.current - 25 * dt);
    else                   staminaRef.current = Math.min(100, staminaRef.current + 12 * dt);
    onStaminaChange(staminaRef.current);

    const targetY = crouching ? 0.9 : 1.7;
    baseCamYRef.current += (targetY - baseCamYRef.current) * 12 * dt;

    const speed = crouching ? 2.2 : running ? 7 : 4.5;
    const wish  = new THREE.Vector3(rw - lw, 0, bw - fw);
    if (wish.lengthSq() > 0) wish.normalize();
    wish.applyEuler(new THREE.Euler(0, camera.rotation.y, 0));
    wish.multiplyScalar(speed);
    velRef.current.lerp(wish, Math.min(1, 18 * dt));

    const dx = velRef.current.x * dt;
    const dz = velRef.current.z * dt;
    if (!hitWall(camera.position.x + dx, camera.position.z, maze.wallBoxes)) camera.position.x += dx;
    else velRef.current.x = 0;
    if (!hitWall(camera.position.x, camera.position.z + dz, maze.wallBoxes)) camera.position.z += dz;
    else velRef.current.z = 0;

    const bobSpeed = running ? 12 : 8;
    if (moving) {
      bobPhaseRef.current  += bobSpeed * dt;
      footstepTimerRef.current -= dt;
      if (footstepTimerRef.current <= 0) {
        audioEngine.playFootstep();
        footstepTimerRef.current = running ? 0.28 : 0.45;
      }
    } else {
      bobPhaseRef.current *= 0.88;
    }

    const bobAmp    = crouching ? 0.012 : running ? 0.045 : 0.022;
    const bobOffset = Math.sin(bobPhaseRef.current) * bobAmp;
    camera.position.y = baseCamYRef.current + bobOffset;

    if (shakeRef.current > 0) {
      camera.position.x += (Math.random() - 0.5) * 0.055 * shakeRef.current;
      camera.position.z += (Math.random() - 0.5) * 0.055 * shakeRef.current;
      shakeRef.current   = Math.max(0, shakeRef.current - 3.5 * dt);
    }

    if (spotRef.current) {
      spotRef.current.position.copy(camera.position);
      const ld = new THREE.Vector3(0, 0, -1).applyEuler(camera.rotation as THREE.Euler);
      spotTarget.current.position.copy(camera.position).add(ld.multiplyScalar(22));
      spotTarget.current.updateMatrixWorld();
    }

    if (!descendedRef.current) {
      const sdx = camera.position.x - maze.stairPos.x;
      const sdz = camera.position.z - maze.stairPos.z;
      if (sdx * sdx + sdz * sdz < 2.2 * 2.2) { descendedRef.current = true; onDescend(); }
    }

    maze.pickups.forEach((p, i) => {
      if (collectedRef.current.has(i)) return;
      const dx2 = camera.position.x - p.x;
      const dz2 = camera.position.z - p.z;
      if (dx2 * dx2 + dz2 * dz2 < 1.4 * 1.4) {
        collectedRef.current.add(i);
        pickupVisRef.current[i] = false;
        if (p.type === 'health') { healthRef.current = Math.min(100, healthRef.current + 25); onHealthChange(healthRef.current); }
        audioEngine.playPickup();
        onPickup(p.type);
      }
    });

    jumpScareCDRef.current    -= dt;
    heartbeatTimerRef.current -= dt;

    for (let i = 0; i < monsters.length; i++) {
      const m = monsters[i];
      if (m.dead) { const mesh = monsterMeshRefs.current[i]; if (mesh) mesh.visible = false; continue; }
      if (m.stunTime > 0) { m.stunTime -= dt; continue; }

      const dx3 = camera.position.x - m.x;
      const dz3 = camera.position.z - m.z;
      const dist = Math.sqrt(dx3 * dx3 + dz3 * dz3);
      const chaseRange = 18 + (floor - 1) * 2;

      if (dist < chaseRange)       m.aiState = 'chase';
      else if (dist > chaseRange + 6) m.aiState = 'patrol';

      if (dist < 14 && heartbeatTimerRef.current <= 0) {
        audioEngine.playHeartbeat();
        heartbeatTimerRef.current = 2.5 - Math.min(1.5, dist * 0.08);
      }

      m.lastSoundTime -= dt;
      if (dist < 22 && m.lastSoundTime <= 0 && Math.random() < 0.3) {
        audioEngine.playMonsterGrowl();
        m.lastSoundTime = 4 + Math.random() * 6;
      }

      let mx = 0, mz = 0;
      if (m.aiState === 'chase') {
        const len = dist || 1;
        mx = (dx3 / len) * m.speed * dt;
        mz = (dz3 / len) * m.speed * dt;
      } else {
        const pdx = m.patrolTargetX - m.x;
        const pdz = m.patrolTargetZ - m.z;
        const pd  = Math.sqrt(pdx * pdx + pdz * pdz);
        if (pd < 1) {
          m.patrolTargetX = Math.random() * maze.width * CELL;
          m.patrolTargetZ = Math.random() * maze.height * CELL;
        } else {
          mx = (pdx / pd) * m.speed * 0.45 * dt;
          mz = (pdz / pd) * m.speed * 0.45 * dt;
        }
      }

      const mr = 0.55;
      if (!hitWall(m.x + mx, m.z, maze.wallBoxes, mr)) m.x += mx;
      if (!hitWall(m.x, m.z + mz, maze.wallBoxes, mr)) m.z += mz;

      const mesh = monsterMeshRefs.current[i];
      if (mesh) { mesh.position.set(m.x, 0, m.z); mesh.rotation.y = Math.atan2(dx3, dz3); mesh.visible = true; }

      if (dist < 1.9) {
        m.attackCooldown -= dt;
        if (m.attackCooldown <= 0) {
          m.attackCooldown = 2;
          healthRef.current = Math.max(0, healthRef.current - m.damage);
          onHealthChange(healthRef.current);
          shakeRef.current = 1.8;
          audioEngine.playMonsterGrowl();
        }
      }
      if (dist < 4 && jumpScareCDRef.current <= 0 && m.aiState === 'chase') {
        jumpScareCDRef.current = 20;
        onJumpScare();
      }
    }
  });

  // ─── Textures ──────────────────────────────────────────────────────────────
  const wallTex      = useMemo(getWallTex, []);
  const wallRoughTex = useMemo(getWallRoughTex, []);
  const floorTex     = useMemo(getFloorTex, []);
  const ceilTex      = useMemo(getCeilTex, []);

  return (
    <>
      <color attach="background" args={['#1a0a0a']} />
      <fogExp2 attach="fog" args={['#1a0808', 0.018 + (floor - 1) * 0.001]} />

      {/* ── Ambient base — BRIGHT so environment is always visible ── */}
      <ambientLight intensity={2.2} color="#ffddcc" />
      <hemisphereLight args={['#ffccaa', '#4422aa', 0.8]} />

      {/* ── Wide, powerful flashlight ── */}
      <spotLight
        ref={spotRef}
        intensity={12}
        angle={0.95}
        penumbra={0.85}
        distance={55}
        color="#ffffff"
        target={spotTarget.current}
        castShadow={false}
      />
      <primitive object={spotTarget.current} />

      {/* ── Static overhead fill grid — bright warm white ── */}
      {overheadPositions.map((p, i) => (
        <pointLight key={`oh-${i}`} position={[p.x, WALL_H - 0.08, p.z]} color="#ffeecc" intensity={1.8} distance={16} />
      ))}

      <PointerLockControls ref={controlsRef as React.RefObject<never>} />

      {/* ── Walls (textured) ── */}
      <WallMesh maze={maze} />

      {/* ── Floor ── */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[maze.width * CELL / 2, 0, maze.height * CELL / 2]}>
        <planeGeometry args={[maze.width * CELL + 14, maze.height * CELL + 14]} />
        <meshStandardMaterial map={floorTex} color="#ffffff" roughness={0.88} metalness={0.08} />
      </mesh>

      {/* ── Ceiling ── */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[maze.width * CELL / 2, WALL_H, maze.height * CELL / 2]}>
        <planeGeometry args={[maze.width * CELL + 14, maze.height * CELL + 14]} />
        <meshStandardMaterial map={ceilTex} color="#ffffff" roughness={0.95} />
      </mesh>

      {/* ── Wall torches ── */}
      {torchPositions.map((p, i) => (
        <TorchLight key={`torch-${i}`} x={p.x} z={p.z} seed={i} />
      ))}

      {/* ── Hanging lanterns ── */}
      {lanternPositions.map((p, i) => (
        <LanternLight key={`lantern-${i}`} x={p.x} z={p.z} seed={i + 20} />
      ))}

      {/* ── Floor candles ── */}
      {candlePositions.map((p, i) => (
        <CandleLight key={`candle-${i}`} x={p.x} z={p.z} seed={i + 40} />
      ))}

      {/* ── Cold ceiling leak lights ── */}
      {leakPositions.map((p, i) => (
        <LeakLight key={`leak-${i}`} x={p.x} z={p.z} seed={i + 60} />
      ))}

      {/* ── Red danger flicker lights (remaining positions) ── */}
      {maze.flickerLightPositions.slice(0, 10).map((pos, i) => (
        <FlickerLight key={`fl-${i}`} position={[pos.x, WALL_H - 0.4, pos.z]} seed={i} />
      ))}

      {/* ── Staircase ── */}
      <StaircaseMarker position={[maze.stairPos.x, 0, maze.stairPos.z]} />

      {/* ── Pickups ── */}
      {maze.pickups.map((p, i) => (
        <PickupMesh
          key={i}
          pickup={p}
          index={i}
          visible={pickupVisRef.current[i] ?? true}
        />
      ))}

      {/* ── Monsters ── */}
      {monsters.map((m, i) => (
        <MonsterMesh
          key={m.id}
          monster={m}
          meshRef={el => { monsterMeshRefs.current[i] = el; }}
        />
      ))}

      {/* ── Weapon ── */}
      <WeaponViewModel
        isReloadingRef={isReloadingRef}
        bobPhaseRef={bobPhaseRef}
        shootFlashRef={shootFlashRef}
      />
    </>
  );
}

export { generateMaze };
export type { MazeData };
