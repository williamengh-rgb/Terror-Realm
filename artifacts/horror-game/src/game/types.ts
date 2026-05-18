export type GamePhase = 'start' | 'playing' | 'dead' | 'descending';

export type MonsterType = 'weak' | 'medium' | 'hard';
export type MonsterAIState = 'patrol' | 'chase' | 'stalk';
export type PickupType = 'pistol' | 'ammo' | 'health';

export interface MonsterState {
  id: number;
  x: number;
  z: number;
  type: MonsterType;
  health: number;
  maxHealth: number;
  aiState: MonsterAIState;
  patrolTargetX: number;
  patrolTargetZ: number;
  stunTime: number;
  attackCooldown: number;
  speed: number;
  damage: number;
  dead: boolean;
  alertTimer: number;
  lastSoundTime: number;
}

export interface Pickup {
  x: number;
  z: number;
  type: PickupType;
}

export interface WallBox {
  cx: number;
  cz: number;
  hw: number;
  hd: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface MazeData {
  width: number;
  height: number;
  wallBoxes: WallBox[];
  playerStart: { x: number; z: number };
  stairPos: { x: number; z: number };
  pickups: Pickup[];
  monsterSpawns: { x: number; z: number; type: MonsterType }[];
  flickerLightPositions: { x: number; z: number }[];
}
