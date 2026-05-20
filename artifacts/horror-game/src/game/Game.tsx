import { Canvas } from '@react-three/fiber';
import { useState, useRef, useCallback, useEffect } from 'react';
import { GameScene } from './GameScene';
import { HUD } from './HUD';
import { StartScreen } from './StartScreen';
import { generateMaze } from './mazeGen';
import type { MazeData, PickupType } from './types';
import { audioEngine } from './audio';

const MAG_SIZE = 15;

type GamePhase = 'start' | 'playing' | 'dead' | 'descending';

export default function Game() {
  const [phase, setPhase]         = useState<GamePhase>('start');
  const [floor, setFloor]         = useState(1);
  const [maze, setMaze]           = useState<MazeData>(() => generateMaze(10, 10));

  // HUD state
  const [health, setHealth]       = useState(100);
  const [ammo, setAmmo]           = useState(MAG_SIZE);
  const [stamina, setStamina]     = useState(100);
  const [kills, setKills]         = useState(0);
  const [isLocked, setIsLocked]   = useState(false);
  const [isReloading, setIsReloading] = useState(false);
  const [jumpScare, setJumpScare] = useState(false);
  const [messages, setMessages]   = useState<string[]>([]);

  const floorRef  = useRef(1);
  const killsRef  = useRef(0);
  const phaseRef  = useRef<GamePhase>('start');

  const addMessage = useCallback((msg: string) => {
    setMessages(prev => [msg, ...prev].slice(0, 4));
    setTimeout(() => {
      setMessages(prev => prev.filter(m => m !== msg));
    }, 5000);
  }, []);

  const handleStart = useCallback(() => {
    audioEngine.startAmbient();
    floorRef.current  = 1;
    killsRef.current  = 0;
    phaseRef.current  = 'playing';
    setFloor(1);
    setKills(0);
    setHealth(100);
    setAmmo(MAG_SIZE);
    setIsReloading(false);
    setMessages([]);
    setMaze(generateMaze(10, 10));
    setPhase('playing');
    setTimeout(() => addMessage('Find the glowing blue staircase to descend deeper...'), 1200);
  }, [addMessage]);

  const handleRestart = useCallback(() => handleStart(), [handleStart]);

  const handleHealthChange = useCallback((h: number) => {
    const clamped = Math.max(0, h);
    setHealth(clamped);
    if (clamped <= 0 && phaseRef.current === 'playing') {
      phaseRef.current = 'dead';
      setTimeout(() => setPhase('dead'), 600);
    }
  }, []);

  const handleAmmoChange    = useCallback((a: number) => setAmmo(a), []);
  const handleStaminaChange = useCallback((s: number) => setStamina(s), []);
  const handleReloadChange  = useCallback((r: boolean) => setIsReloading(r), []);

  const handleKill = useCallback(() => {
    killsRef.current++;
    setKills(killsRef.current);
    const msgs = ['Enemy down.', 'One less threat.', 'Keep moving.', "It's dead. For now."];
    addMessage(msgs[Math.floor(Math.random() * msgs.length)]);
  }, [addMessage]);

  const handleDescend = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    phaseRef.current = 'descending';
    setPhase('descending');
    audioEngine.playDescend();
    setTimeout(() => {
      floorRef.current++;
      const f    = floorRef.current;
      const size = Math.min(8 + f * 2, 20);
      setFloor(f);
      setMaze(generateMaze(size, size));
      phaseRef.current = 'playing';
      setPhase('playing');
      const horrorLines = [
        `Floor ${f}. The air grows thicker.`,
        `Floor ${f}. Something follows you.`,
        `Floor ${f}. You shouldn't be here.`,
        `Floor ${f}. They're faster now.`,
        `Floor ${f}. There is no escape.`,
      ];
      addMessage(horrorLines[Math.min(f - 2, horrorLines.length - 1)]);
    }, 2200);
  }, [addMessage]);

  const handlePickup = useCallback((type: PickupType) => {
    // Pistol pickups now just give ammo (player always has gun)
    if (type === 'pistol' || type === 'ammo') {
      addMessage('+ammo replenished');
    } else if (type === 'health') {
      addMessage('+25 health');
    }
  }, [addMessage]);

  const handleJumpScare = useCallback(() => {
    setJumpScare(true);
    audioEngine.playJumpScare();
    setTimeout(() => setJumpScare(false), 700);
  }, []);

  // Occasional creepy system messages
  useEffect(() => {
    if (phase !== 'playing') return;
    const announcements = [
      'Emergency exit located on floor -∞',
      'NOTICE: All personnel have been evacuated.',
      'Specimen containment status: FAILED.',
      'Please remain calm. Help is not coming.',
      'Power levels at 3%. Flashlight battery: [ERROR]',
    ];
    const interval = setInterval(() => {
      if (Math.random() < 0.3)
        addMessage(announcements[Math.floor(Math.random() * announcements.length)]);
    }, 35000);
    return () => clearInterval(interval);
  }, [phase, addMessage]);

  return (
    <div style={{ width: '100vw', height: '100vh', position: 'relative', background: '#000', overflow: 'hidden' }}>
      {/* Three.js canvas — mounted whenever not on start screen */}
      {phase !== 'start' && (
        <Canvas
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
          camera={{ fov: 80, near: 0.03, far: 120 }}
          dpr={[1, 1.5]}
          gl={{ antialias: true, toneMapping: 0, toneMappingExposure: 1 }}
        >
          <GameScene
            maze={maze}
            floor={floor}
            gamePhase={phase}
            onHealthChange={handleHealthChange}
            onAmmoChange={handleAmmoChange}
            onStaminaChange={handleStaminaChange}
            onKill={handleKill}
            onDescend={handleDescend}
            onPickup={handlePickup}
            onJumpScare={handleJumpScare}
            onLockChange={setIsLocked}
            onReloadChange={handleReloadChange}
          />
        </Canvas>
      )}

      {/* Start screen */}
      {phase === 'start' && <StartScreen onStart={handleStart} />}

      {/* Death screen */}
      {phase === 'dead' && (
        <StartScreen onStart={handleRestart} isDead kills={kills} floor={floor} />
      )}

      {/* Descend transition */}
      {phase === 'descending' && (
        <div className="descend-overlay">
          <div className="descend-text">DESCENDING</div>
          <div className="descend-sub">deeper into darkness...</div>
        </div>
      )}

      {/* HUD */}
      {phase === 'playing' && (
        <HUD
          health={health}
          maxHealth={100}
          stamina={stamina}
          magAmmo={ammo}
          magSize={MAG_SIZE}
          floor={floor}
          kills={kills}
          isLocked={isLocked}
          isReloading={isReloading}
          messages={messages}
        />
      )}

      {/* Jump scare flash */}
      {jumpScare && <div className="jumpscare-overlay" />}
    </div>
  );
}
