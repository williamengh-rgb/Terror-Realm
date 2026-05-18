interface HUDProps {
  health: number;
  maxHealth: number;
  stamina: number;
  ammo: number;
  floor: number;
  kills: number;
  hasPistol: boolean;
  isLocked: boolean;
  messages: string[];
}

export function HUD({ health, maxHealth, stamina, ammo, floor, kills, hasPistol, isLocked, messages }: HUDProps) {
  const healthPct = Math.max(0, (health / maxHealth) * 100);
  const staminaPct = Math.max(0, stamina);
  const healthColor = healthPct > 50 ? '#22cc44' : healthPct > 25 ? '#ffaa00' : '#ff2200';

  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 10, fontFamily: 'monospace' }}>
      {/* Crosshair */}
      {isLocked && (
        <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }}>
          <div style={{ width: 2, height: 16, background: 'rgba(255,255,255,0.7)', margin: '0 auto' }} />
          <div style={{ display: 'flex', alignItems: 'center', marginTop: -9 }}>
            <div style={{ width: 16, height: 2, background: 'rgba(255,255,255,0.7)' }} />
            <div style={{ width: 4, height: 4, margin: '0 2px' }} />
            <div style={{ width: 16, height: 2, background: 'rgba(255,255,255,0.7)' }} />
          </div>
        </div>
      )}

      {/* Click to play prompt */}
      {!isLocked && (
        <div style={{
          position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
          color: 'rgba(200,200,200,0.9)', fontSize: '1.1rem', textAlign: 'center',
          background: 'rgba(0,0,0,0.6)', padding: '12px 24px', border: '1px solid rgba(200,0,0,0.4)'
        }}>
          CLICK TO PLAY
        </div>
      )}

      {/* Top left: Health */}
      <div style={{ position: 'absolute', top: 16, left: 16 }}>
        <div style={{ color: '#aaa', fontSize: '0.65rem', letterSpacing: 2, marginBottom: 4 }}>VITALS</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <span style={{ color: '#ff3333', fontSize: '0.65rem', width: 50 }}>HEALTH</span>
          <div style={{ width: 120, height: 8, background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,0,0,0.3)' }}>
            <div style={{ width: `${healthPct}%`, height: '100%', background: healthColor, transition: 'width 0.3s, background 0.3s' }} />
          </div>
          <span style={{ color: healthColor, fontSize: '0.65rem', minWidth: 30 }}>{Math.round(health)}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ color: '#ffcc00', fontSize: '0.65rem', width: 50 }}>STAMINA</span>
          <div style={{ width: 120, height: 8, background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,200,0,0.3)' }}>
            <div style={{ width: `${staminaPct}%`, height: '100%', background: '#ffcc00', transition: 'width 0.1s' }} />
          </div>
          <span style={{ color: '#ffcc00', fontSize: '0.65rem', minWidth: 30 }}>{Math.round(stamina)}</span>
        </div>
      </div>

      {/* Top right: Floor + Kills */}
      <div style={{ position: 'absolute', top: 16, right: 16, textAlign: 'right' }}>
        <div style={{ color: '#cc2200', fontSize: '0.65rem', letterSpacing: 2 }}>FLOOR</div>
        <div style={{ color: '#ff4400', fontSize: '2rem', fontWeight: 'bold', lineHeight: 1 }}>{floor}</div>
        <div style={{ color: '#888', fontSize: '0.6rem', marginTop: 8 }}>ELIMINATIONS</div>
        <div style={{ color: '#cc3300', fontSize: '1rem' }}>{kills}</div>
      </div>

      {/* Bottom right: Ammo */}
      <div style={{ position: 'absolute', bottom: 24, right: 24, textAlign: 'right' }}>
        {hasPistol ? (
          <>
            <div style={{ color: '#888', fontSize: '0.6rem', letterSpacing: 2, marginBottom: 4 }}>AMMUNITION</div>
            <div style={{ color: ammo > 0 ? '#ffffff' : '#ff2200', fontSize: '2.5rem', fontWeight: 'bold', lineHeight: 1 }}>
              {ammo}
            </div>
            {ammo === 0 && <div style={{ color: '#ff2200', fontSize: '0.7rem' }}>RELOAD</div>}
          </>
        ) : (
          <div style={{ color: '#666', fontSize: '0.7rem' }}>NO WEAPON</div>
        )}
      </div>

      {/* Bottom left: Controls reminder */}
      {isLocked && (
        <div style={{ position: 'absolute', bottom: 16, left: 16, color: 'rgba(100,100,100,0.6)', fontSize: '0.55rem', lineHeight: 1.6 }}>
          <div>WASD — MOVE | SHIFT — RUN | CTRL — CROUCH</div>
          <div>LEFT CLICK — SHOOT | ESC — PAUSE</div>
        </div>
      )}

      {/* Messages */}
      <div style={{ position: 'absolute', bottom: 80, left: '50%', transform: 'translateX(-50%)', textAlign: 'center' }}>
        {messages.map((msg, i) => (
          <div key={i} style={{
            color: `rgba(220,180,100,${1 - i * 0.3})`,
            fontSize: '0.85rem',
            textShadow: '0 0 8px rgba(220,100,0,0.8)',
            marginBottom: 4,
            letterSpacing: 1
          }}>
            {msg}
          </div>
        ))}
      </div>

      {/* Vignette overlay for darkness */}
      <div style={{
        position: 'absolute', inset: 0,
        background: 'radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,0.7) 100%)',
        pointerEvents: 'none'
      }} />

      {/* Low health pulse */}
      {healthPct < 25 && (
        <div style={{
          position: 'absolute', inset: 0,
          boxShadow: 'inset 0 0 80px rgba(255,0,0,0.3)',
          animation: 'healthPulse 1.2s ease-in-out infinite',
          pointerEvents: 'none'
        }} />
      )}
    </div>
  );
}
