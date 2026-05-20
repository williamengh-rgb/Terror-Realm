import { useFrame, useThree } from '@react-three/fiber';
import { PointerLockControls } from '@react-three/drei';
import * as THREE from 'three';
import { useRef, useEffect, useMemo } from 'react';
import { generateMaze, hitWall, CELL, WALL_H } from './mazeGen';
import type { MazeData, MonsterState, MonsterType, PickupType } from './types';
import { audioEngine } from './audio';

const MAG_SIZE = 15;
const RELOAD_TIME = 1.8;

// Module-level key tracking (no re-renders)
const keys: Record<string, boolean> = {};
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', e => { keys[e.code] = true; });
  window.addEventListener('keyup', e => { keys[e.code] = false; });
}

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

// ─── Sub-components ────────────────────────────────────────────────────────

function WallMesh({ maze }: { maze: MazeData }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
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
      <meshStandardMaterial color="#2a1010" roughness={0.92} metalness={0.08} />
    </instancedMesh>
  );
}

function FlickerLight({ position, seed }: { position: [number, number, number]; seed: number }) {
  const lightRef = useRef<THREE.PointLight>(null);
  const offset = seed * 137.5;
  useFrame(({ clock }) => {
    if (!lightRef.current) return;
    const t = clock.elapsedTime + offset;
    const flicker = Math.sin(t * 17.3) * Math.sin(t * 6.7) * Math.sin(t * 31.1);
    const base = 0.6 + Math.sin(t * 0.7) * 0.15;
    lightRef.current.intensity = Math.max(0, base + flicker * 0.45);
  });
  return <pointLight ref={lightRef} position={position} color="#ff3300" intensity={0.6} distance={9} />;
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
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.7} roughness={0.2} />
      </mesh>
      <pointLight color={color} intensity={2} distance={5} />
    </group>
  );
}

function MonsterMesh({ monster, meshRef }: { monster: MonsterState; meshRef: (el: THREE.Group | null) => void }) {
  const colors: Record<MonsterType, string>   = { weak: '#cc0000', medium: '#ff5500', hard: '#110011' };
  const emissives: Record<MonsterType, string> = { weak: '#880000', medium: '#bb3300', hard: '#330033' };
  const heights: Record<MonsterType, number>   = { weak: 1.2,  medium: 1.8,  hard: 2.6  };
  const widths: Record<MonsterType, number>    = { weak: 0.5,  medium: 0.7,  hard: 1.1  };
  const h = heights[monster.type];
  const w = widths[monster.type];
  return (
    <group ref={meshRef} position={[monster.x, 0, monster.z]}>
      <mesh position={[0, h * 0.5, 0]}>
        <boxGeometry args={[w, h * 0.6, w * 0.6]} />
        <meshStandardMaterial color={colors[monster.type]} emissive={emissives[monster.type]} emissiveIntensity={0.4} roughness={0.8} />
      </mesh>
      <mesh position={[0, h * 0.88, 0]}>
        <sphereGeometry args={[w * 0.45, 8, 8]} />
        <meshStandardMaterial color={colors[monster.type]} emissive={emissives[monster.type]} emissiveIntensity={0.6} roughness={0.7} />
      </mesh>
      <mesh position={[w * 0.18, h * 0.9, w * 0.38]}>
        <sphereGeometry args={[0.07, 6, 6]} />
        <meshStandardMaterial color="#ff0000" emissive="#ff0000" emissiveIntensity={3} />
      </mesh>
      <mesh position={[-w * 0.18, h * 0.9, w * 0.38]}>
        <sphereGeometry args={[0.07, 6, 6]} />
        <meshStandardMaterial color="#ff0000" emissive="#ff0000" emissiveIntensity={3} />
      </mesh>
      <mesh position={[w * 0.6, h * 0.5, 0]} rotation={[0, 0, 0.4]}>
        <boxGeometry args={[w * 0.25, h * 0.5, w * 0.25]} />
        <meshStandardMaterial color={colors[monster.type]} emissive={emissives[monster.type]} emissiveIntensity={0.3} roughness={0.9} />
      </mesh>
      <mesh position={[-w * 0.6, h * 0.5, 0]} rotation={[0, 0, -0.4]}>
        <boxGeometry args={[w * 0.25, h * 0.5, w * 0.25]} />
        <meshStandardMaterial color={colors[monster.type]} emissive={emissives[monster.type]} emissiveIntensity={0.3} roughness={0.9} />
      </mesh>
      {monster.type === 'hard' && <pointLight color="#660066" intensity={2} distance={6} />}
    </group>
  );
}

// ─── Weapon View Model ──────────────────────────────────────────────────────
// Positioned each frame relative to camera; depthTest=false so it never clips.
function WeaponViewModel({
  isReloadingRef,
  bobPhaseRef,
  shootFlashRef,
}: {
  isReloadingRef: React.MutableRefObject<boolean>;
  bobPhaseRef: React.MutableRefObject<number>;
  shootFlashRef: React.MutableRefObject<number>;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const { camera } = useThree();
  const _q = useMemo(() => new THREE.Quaternion(), []);
  const _v = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }) => {
    const g = groupRef.current;
    if (!g) return;
    const t = clock.elapsedTime;

    // Idle sway
    const idleX = Math.sin(t * 0.9) * 0.003;
    const idleY = Math.cos(t * 1.3) * 0.002;

    // Head-bob sync
    const bobY = Math.sin(bobPhaseRef.current) * 0.012;
    const bobX = Math.cos(bobPhaseRef.current * 0.5) * 0.006;

    // Reload drop + tilt
    const reloadDrop  = isReloadingRef.current ? Math.sin(t * 3) * 0.04 + 0.035 : 0;
    const reloadTilt  = isReloadingRef.current ? 0.35 : 0;

    // Shoot recoil
    const recoil = shootFlashRef.current * 0.06;
    shootFlashRef.current = Math.max(0, shootFlashRef.current - 0.15);

    // Local offset: right=0.28, down=-0.24, forward=-0.55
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

  const gunMat = { color: '#2a2a2a', roughness: 0.4, metalness: 0.8, depthTest: false };
  const gripMat = { color: '#1a1008', roughness: 0.85, metalness: 0.1, depthTest: false };

  return (
    <group ref={groupRef} renderOrder={999} frustumCulled={false}>
      {/* Slide / upper */}
      <mesh position={[0, 0.018, 0.05]} renderOrder={999}>
        <boxGeometry args={[0.048, 0.048, 0.22]} />
        <meshStandardMaterial {...gunMat} />
      </mesh>
      {/* Barrel extension */}
      <mesh position={[0, 0.018, 0.19]} renderOrder={999}>
        <boxGeometry args={[0.026, 0.026, 0.08]} />
        <meshStandardMaterial {...gunMat} />
      </mesh>
      {/* Frame */}
      <mesh position={[0, -0.006, 0.03]} renderOrder={999}>
        <boxGeometry args={[0.044, 0.04, 0.18]} />
        <meshStandardMaterial {...gunMat} />
      </mesh>
      {/* Grip */}
      <mesh position={[0, -0.075, -0.05]} renderOrder={999}>
        <boxGeometry args={[0.038, 0.1, 0.07]} />
        <meshStandardMaterial {...gripMat} />
      </mesh>
      {/* Trigger guard */}
      <mesh position={[0, -0.036, 0.005]} renderOrder={999}>
        <boxGeometry args={[0.034, 0.018, 0.05]} />
        <meshStandardMaterial {...gripMat} />
      </mesh>
      {/* Hand / fist */}
      <mesh position={[0, -0.085, -0.02]} renderOrder={999}>
        <boxGeometry args={[0.075, 0.07, 0.1]} />
        <meshStandardMaterial color="#c8a882" roughness={0.9} metalness={0} depthTest={false} />
      </mesh>
      {/* Iron sight front */}
      <mesh position={[0, 0.047, 0.17]} renderOrder={999}>
        <boxGeometry args={[0.006, 0.014, 0.006]} />
        <meshStandardMaterial color="#111" roughness={0.3} metalness={0.9} depthTest={false} />
      </mesh>
    </group>
  );
}

// ─── Main Scene ─────────────────────────────────────────────────────────────

export function GameScene({
  maze, floor, gamePhase,
  onHealthChange, onAmmoChange, onStaminaChange,
  onKill, onDescend, onPickup, onJumpScare, onLockChange, onReloadChange,
}: GameSceneProps) {
  const { camera } = useThree();
  const controlsRef = useRef<{ isLocked: boolean } & THREE.EventDispatcher>(null);
  const spotRef     = useRef<THREE.SpotLight>(null);
  const spotTarget  = useRef(new THREE.Object3D());

  // ── Player state refs ──
  const healthRef          = useRef(100);
  const magRef             = useRef(MAG_SIZE); // bullets in current mag
  const staminaRef         = useRef(100);
  const isLockedRef        = useRef(false);
  const isReloadingRef     = useRef(false);
  const reloadTimerRef     = useRef(0);
  const shakeRef           = useRef(0);
  const bobPhaseRef        = useRef(0);
  const shootFlashRef      = useRef(0);
  const jumpScareCDRef     = useRef(10);
  const footstepTimerRef   = useRef(0);
  const heartbeatTimerRef  = useRef(0);
  const descendedRef       = useRef(false);
  const baseCamYRef        = useRef(1.7);  // separate from bob offset

  // ── Velocity for smooth movement ──
  const velRef = useRef(new THREE.Vector3());

  // ── Pickups ──
  const collectedRef    = useRef(new Set<number>());
  const pickupVisRef    = useRef<boolean[]>([]);

  // ── Monsters ──
  const monsterMeshRefs = useRef<(THREE.Group | null)[]>([]);
  const monsters        = useMemo(() => createMonsters(maze, floor), [maze, floor]);

  // ── Reset on new maze ──
  useEffect(() => {
    healthRef.current        = 100;
    magRef.current           = MAG_SIZE;
    staminaRef.current       = 100;
    shakeRef.current         = 0;
    isReloadingRef.current   = false;
    reloadTimerRef.current   = 0;
    descendedRef.current     = false;
    bobPhaseRef.current      = 0;
    velRef.current.set(0, 0, 0);
    collectedRef.current     = new Set();
    pickupVisRef.current     = maze.pickups.map(() => true);
    monsterMeshRefs.current  = [];
    onHealthChange(100);
    onAmmoChange(MAG_SIZE);
    onStaminaChange(100);
    onReloadChange(false);
  }, [maze, onHealthChange, onAmmoChange, onStaminaChange, onReloadChange]);

  // ── Camera start position ──
  useEffect(() => {
    camera.position.set(maze.playerStart.x, 1.7, maze.playerStart.z);
    baseCamYRef.current = 1.7;
    camera.rotation.set(0, 0, 0);
  }, [maze, camera]);

  // ── Pointer lock events ──
  useEffect(() => {
    const ctrl = controlsRef.current as unknown as THREE.EventDispatcher & { isLocked: boolean };
    if (!ctrl) return;
    const onLock   = () => { isLockedRef.current = true;  onLockChange(true);  };
    const onUnlock = () => { isLockedRef.current = false; onLockChange(false); };
    ctrl.addEventListener('lock', onLock);
    ctrl.addEventListener('unlock', onUnlock);
    return () => { ctrl.removeEventListener('lock', onLock); ctrl.removeEventListener('unlock', onUnlock); };
  }, [onLockChange]);

  // ── Reload helper ──
  const startReload = () => {
    if (isReloadingRef.current || magRef.current === MAG_SIZE) return;
    isReloadingRef.current  = true;
    reloadTimerRef.current  = RELOAD_TIME;
    onReloadChange(true);
    audioEngine.playEmptyClick();
  };

  // ── Key: R to reload ──
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyR' && gamePhase === 'playing' && isLockedRef.current) startReload();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ── Shoot ──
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

      // Raycast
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

  // ── Main frame loop ──
  useFrame((_, delta) => {
    if (gamePhase !== 'playing') return;
    const locked = isLockedRef.current;
    const dt = Math.min(delta, 0.05); // clamp delta to avoid huge jumps

    // ── Reload timer ──
    if (isReloadingRef.current) {
      reloadTimerRef.current -= dt;
      if (reloadTimerRef.current <= 0) {
        magRef.current         = MAG_SIZE;
        isReloadingRef.current = false;
        onAmmoChange(MAG_SIZE);
        onReloadChange(false);
      }
    }

    if (!locked) return;

    // ── Movement ──
    const fw  = (keys['KeyW'] || keys['ArrowUp'])    ? 1 : 0;
    const bw  = (keys['KeyS'] || keys['ArrowDown'])  ? 1 : 0;
    const lw  = (keys['KeyA'] || keys['ArrowLeft'])  ? 1 : 0;
    const rw  = (keys['KeyD'] || keys['ArrowRight']) ? 1 : 0;
    const running  = (keys['ShiftLeft'] || keys['ShiftRight']) && staminaRef.current > 0;
    const crouching = keys['ControlLeft'] || keys['ControlRight'] || keys['KeyC'];
    const moving = (fw || bw || lw || rw) as unknown as boolean;

    // Stamina
    if (running && moving) staminaRef.current = Math.max(0, staminaRef.current - 25 * dt);
    else                   staminaRef.current = Math.min(100, staminaRef.current + 12 * dt);
    onStaminaChange(staminaRef.current);

    // Target height (smooth crouch)
    const targetY = crouching ? 0.9 : 1.7;
    baseCamYRef.current += (targetY - baseCamYRef.current) * 12 * dt;

    // Speed
    const speed = crouching ? 2.2 : running ? 7 : 4.5;

    // Build desired velocity (camera-yaw-aligned)
    const wish = new THREE.Vector3(rw - lw, 0, bw - fw);
    if (wish.lengthSq() > 0) wish.normalize();
    wish.applyEuler(new THREE.Euler(0, camera.rotation.y, 0));
    wish.multiplyScalar(speed);

    // Smooth velocity toward desired
    const accel = 18;
    velRef.current.lerp(wish, Math.min(1, accel * dt));

    // Apply movement with wall sliding
    const dx = velRef.current.x * dt;
    const dz = velRef.current.z * dt;
    if (!hitWall(camera.position.x + dx, camera.position.z, maze.wallBoxes)) camera.position.x += dx;
    else velRef.current.x = 0;
    if (!hitWall(camera.position.x, camera.position.z + dz, maze.wallBoxes)) camera.position.z += dz;
    else velRef.current.z = 0;

    // Head bob
    const bobSpeed = running ? 12 : 8;
    if (moving) {
      bobPhaseRef.current += bobSpeed * dt;
      footstepTimerRef.current -= dt;
      if (footstepTimerRef.current <= 0) {
        audioEngine.playFootstep();
        footstepTimerRef.current = running ? 0.28 : 0.45;
      }
    } else {
      // Decay bob phase back toward nearest zero crossing
      bobPhaseRef.current *= 0.88;
    }

    const bobAmp = crouching ? 0.012 : running ? 0.045 : 0.022;
    const bobOffset = Math.sin(bobPhaseRef.current) * bobAmp;

    // Camera Y = base + bob
    camera.position.y = baseCamYRef.current + bobOffset;

    // Camera shake (from hits)
    if (shakeRef.current > 0) {
      camera.position.x += (Math.random() - 0.5) * 0.055 * shakeRef.current;
      camera.position.z += (Math.random() - 0.5) * 0.055 * shakeRef.current;
      shakeRef.current   = Math.max(0, shakeRef.current - 3.5 * dt);
    }

    // ── Update spotlight to follow camera ──
    if (spotRef.current) {
      spotRef.current.position.copy(camera.position);
      const ld = new THREE.Vector3(0, 0, -1).applyEuler(camera.rotation as THREE.Euler);
      spotTarget.current.position.copy(camera.position).add(ld.multiplyScalar(18));
      spotTarget.current.updateMatrixWorld();
    }

    // ── Staircase check ──
    if (!descendedRef.current) {
      const sdx = camera.position.x - maze.stairPos.x;
      const sdz = camera.position.z - maze.stairPos.z;
      if (Math.sqrt(sdx * sdx + sdz * sdz) < 2.2) {
        descendedRef.current = true;
        onDescend();
      }
    }

    // ── Pickup check ──
    maze.pickups.forEach((p, i) => {
      if (collectedRef.current.has(i)) return;
      const dx2 = camera.position.x - p.x;
      const dz2 = camera.position.z - p.z;
      if (dx2 * dx2 + dz2 * dz2 < 1.4 * 1.4) {
        collectedRef.current.add(i);
        pickupVisRef.current[i] = false;
        if (p.type === 'health') {
          healthRef.current = Math.min(100, healthRef.current + 25);
          onHealthChange(healthRef.current);
        }
        audioEngine.playPickup();
        onPickup(p.type);
      }
    });

    // ── Monster AI ──
    jumpScareCDRef.current    -= dt;
    heartbeatTimerRef.current -= dt;

    for (let i = 0; i < monsters.length; i++) {
      const m = monsters[i];
      if (m.dead) {
        const mesh = monsterMeshRefs.current[i];
        if (mesh) mesh.visible = false;
        continue;
      }
      if (m.stunTime > 0) { m.stunTime -= dt; continue; }

      const dx3 = camera.position.x - m.x;
      const dz3 = camera.position.z - m.z;
      const dist = Math.sqrt(dx3 * dx3 + dz3 * dz3);
      const chaseRange = 18 + (floor - 1) * 2;

      if (dist < chaseRange)       m.aiState = 'chase';
      else if (dist > chaseRange + 6) m.aiState = 'patrol';

      if (dist < 12 && heartbeatTimerRef.current <= 0) {
        audioEngine.playHeartbeat();
        heartbeatTimerRef.current = 2.5 - Math.min(1.5, dist * 0.08);
      }

      m.lastSoundTime -= dt;
      if (dist < 20 && m.lastSoundTime <= 0 && Math.random() < 0.3) {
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
      if (mesh) {
        mesh.position.set(m.x, 0, m.z);
        mesh.rotation.y = Math.atan2(dx3, dz3);
        mesh.visible = true;
      }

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

  // ── Render ──
  return (
    <>
      <color attach="background" args={['#040103']} />
      <fogExp2 attach="fog" args={['#060204', 0.055 + (floor - 1) * 0.002]} />

      {/* Ambient fill — enough to see, still oppressively dark */}
      <ambientLight intensity={0.18} color="#2a0a0a" />

      {/* Hemisphere: warm ceiling / cool floor fill */}
      <hemisphereLight args={['#1a0505', '#050010', 0.12]} />

      {/* Flashlight spotlight — wide and smooth */}
      <spotLight
        ref={spotRef}
        intensity={6}
        angle={0.68}
        penumbra={0.7}
        distance={28}
        color="#fff5e0"
        target={spotTarget.current}
        castShadow={false}
      />
      <primitive object={spotTarget.current} />

      <PointerLockControls ref={controlsRef as React.RefObject<never>} />

      {/* World geometry */}
      <WallMesh maze={maze} />

      {/* Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[maze.width * CELL / 2, 0, maze.height * CELL / 2]}>
        <planeGeometry args={[maze.width * CELL + 14, maze.height * CELL + 14]} />
        <meshStandardMaterial color="#120608" roughness={0.88} metalness={0.12} />
      </mesh>

      {/* Ceiling */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[maze.width * CELL / 2, WALL_H, maze.height * CELL / 2]}>
        <planeGeometry args={[maze.width * CELL + 14, maze.height * CELL + 14]} />
        <meshStandardMaterial color="#0d0305" roughness={1} />
      </mesh>

      {/* Ceiling light strips (thin emissive bars on ceiling every ~3 cells) */}
      {Array.from({ length: Math.floor(maze.width / 2) }, (_, ci) =>
        Array.from({ length: Math.floor(maze.height / 2) }, (_, ri) => (
          <mesh
            key={`cs-${ci}-${ri}`}
            position={[ci * CELL * 2 + CELL, WALL_H - 0.02, ri * CELL * 2 + CELL]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <planeGeometry args={[0.18, 2.5]} />
            <meshStandardMaterial
              color="#200010"
              emissive="#440020"
              emissiveIntensity={0.35}
              roughness={0.5}
            />
          </mesh>
        ))
      )}

      {/* Staircase */}
      <StaircaseMarker position={[maze.stairPos.x, 0, maze.stairPos.z]} />

      {/* Flickering danger lights */}
      {maze.flickerLightPositions.slice(0, 14).map((pos, i) => (
        <FlickerLight key={i} position={[pos.x, WALL_H - 0.35, pos.z]} seed={i} />
      ))}

      {/* Pickups */}
      {maze.pickups.map((p, i) => (
        <PickupMesh
          key={i}
          pickup={p}
          index={i}
          visible={pickupVisRef.current[i] ?? true}
        />
      ))}

      {/* Monsters */}
      {monsters.map((m, i) => (
        <MonsterMesh
          key={m.id}
          monster={m}
          meshRef={el => { monsterMeshRefs.current[i] = el; }}
        />
      ))}

      {/* Weapon view model */}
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
