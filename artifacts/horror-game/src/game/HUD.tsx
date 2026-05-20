interface HUDProps {
  health: number;
  maxHealth: number;
  stamina: number;
  magAmmo: number;
  magSize: number;
  floor: number;
  kills: number;
  isLocked: boolean;
  isReloading: boolean;
  messages: string[];
}

export function HUD({
  health, maxHealth, stamina, magAmmo, magSize,
  floor, kills, isLocked, isReloading, messages
}: HUDProps) {
  const healthPct  = Math.max(0, (health / maxHealth) * 100);
  const staminaPct = Math.max(0, stamina);
  const healthColor = healthPct > 50 ? '#33dd55' : healthPct > 25 ? '#ffaa00' : '#ff2200';
  const reloadPct   = isReloading ? ((magSize - magAmmo) / magSize) * 100 : 100;

  return (
    <div style={{
      position: 'absolute', inset: 0, pointerEvents: 'none',
      zIndex: 10, fontFamily: '"Courier New", monospace'
    }}>

      {/* ── Crosshair ──────────────────────────────── */}
      {isLocked && (
        <div style={{
          position: 'absolute', top: '50%', left: '50%',
          transform: 'translate(-50%, -50%)',
          width: 0, height: 0,
        }}>
          {/* Top bar */}
          <div style={{
            position: 'absolute', left: -1, bottom: 8,
            width: 2, height: 10,
            background: 'rgba(255,255,255,0.88)',
            boxShadow: '0 0 4px rgba(0,0,0,0.8)',
          }} />
          {/* Bottom bar */}
          <div style={{
            position: 'absolute', left: -1, top: 8,
            width: 2, height: 10,
            background: 'rgba(255,255,255,0.88)',
            boxShadow: '0 0 4px rgba(0,0,0,0.8)',
          }} />
          {/* Left bar */}
          <div style={{
            position: 'absolute', right: 8, top: -1,
            width: 10, height: 2,
            background: 'rgba(255,255,255,0.88)',
            boxShadow: '0 0 4px rgba(0,0,0,0.8)',
          }} />
          {/* Right bar */}
          <div style={{
            position: 'absolute', left: 8, top: -1,
            width: 10, height: 2,
            background: 'rgba(255,255,255,0.88)',
            boxShadow: '0 0 4px rgba(0,0,0,0.8)',
          }} />
          {/* Center dot */}
          <div style={{
            position: 'absolute', left: -1.5, top: -1.5,
            width: 3, height: 3,
            borderRadius: '50%',
            background: 'rgba(255,255,255,0.9)',
            boxShadow: '0 0 3px rgba(0,0,0,1)',
          }} />
        </div>
      )}

      {/* ── Click to play prompt ─────────────────── */}
      {!isLocked && (
        <div style={{
          position: 'absolute', top: '50%', left: '50%',
          transform: 'translate(-50%, -50%)',
          color: 'rgba(210,210,210,0.92)', fontSize: '1.05rem',
          textAlign: 'center', letterSpacing: 3,
          background: 'rgba(0,0,0,0.65)', padding: '12px 28px',
          border: '1px solid rgba(200,0,0,0.5)',
          boxShadow: '0 0 20px rgba(150,0,0,0.3)',
        }}>
          CLICK TO PLAY
        </div>
      )}

      {/* ── Top-left: Vitals ─────────────────────── */}
      <div style={{ position: 'absolute', top: 18, left: 18 }}>
        <div style={{ color: '#666', fontSize: '0.58rem', letterSpacing: 3, marginBottom: 6 }}>VITALS</div>

        {/* Health */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 7 }}>
          <span style={{ color: '#ff3333', fontSize: '0.62rem', width: 52, letterSpacing: 1 }}>HEALTH</span>
          <div style={{
            width: 130, height: 9,
            background: 'rgba(255,255,255,0.08)',
            border: '1px solid rgba(255,0,0,0.25)',
            position: 'relative',
          }}>
            <div style={{
              width: `${healthPct}%`, height: '100%',
              background: healthColor,
              transition: 'width 0.3s, background 0.3s',
              boxShadow: `0 0 8px ${healthColor}88`,
            }} />
          </div>
          <span style={{ color: healthColor, fontSize: '0.62rem', minWidth: 28 }}>{Math.round(health)}</span>
        </div>

        {/* Stamina */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ color: '#ffcc00', fontSize: '0.62rem', width: 52, letterSpacing: 1 }}>STAMINA</span>
          <div style={{
            width: 130, height: 9,
            background: 'rgba(255,255,255,0.08)',
            border: '1px solid rgba(255,200,0,0.2)',
          }}>
            <div style={{
              width: `${staminaPct}%`, height: '100%',
              background: '#ffcc00',
              transition: 'width 0.12s',
            }} />
          </div>
          <span style={{ color: '#ffcc00', fontSize: '0.62rem', minWidth: 28 }}>{Math.round(stamina)}</span>
        </div>
      </div>

      {/* ── Top-right: Floor / Kills ─────────────── */}
      <div style={{ position: 'absolute', top: 18, right: 18, textAlign: 'right' }}>
        <div style={{ color: '#cc2200', fontSize: '0.58rem', letterSpacing: 3 }}>FLOOR</div>
        <div style={{
          color: '#ff4400', fontSize: '2.2rem', fontWeight: 'bold',
          lineHeight: 1, textShadow: '0 0 14px rgba(255,60,0,0.5)',
        }}>{floor}</div>
        <div style={{ color: '#666', fontSize: '0.56rem', marginTop: 10, letterSpacing: 2 }}>KILLED</div>
        <div style={{ color: '#cc3300', fontSize: '1rem' }}>{kills}</div>
      </div>

      {/* ── Bottom-right: Weapon / Ammo ──────────── */}
      <div style={{ position: 'absolute', bottom: 28, right: 24, textAlign: 'right' }}>
        {/* Gun icon (simple) */}
        <div style={{ color: '#555', fontSize: '0.58rem', letterSpacing: 2, marginBottom: 4 }}>PISTOL</div>

        {/* Magazine pips */}
        <div style={{ display: 'flex', gap: 3, justifyContent: 'flex-end', marginBottom: 6, flexWrap: 'wrap', maxWidth: 160 }}>
          {Array.from({ length: magSize }, (_, i) => (
            <div
              key={i}
              style={{
                width: 6, height: 16,
                background: i < magAmmo ? '#dddddd' : 'rgba(255,255,255,0.1)',
                border: `1px solid ${i < magAmmo ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.1)'}`,
                transition: 'background 0.15s',
              }}
            />
          ))}
        </div>

        {/* Numeric ammo display */}
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, justifyContent: 'flex-end' }}>
          <span style={{
            color: magAmmo > 3 ? '#ffffff' : '#ff2200',
            fontSize: '2.6rem', fontWeight: 'bold', lineHeight: 1,
            textShadow: magAmmo <= 3 ? '0 0 12px rgba(255,0,0,0.7)' : 'none',
            transition: 'color 0.3s',
          }}>
            {isReloading ? '—' : magAmmo}
          </span>
          <span style={{ color: '#555', fontSize: '1rem' }}>/ ∞</span>
        </div>

        {/* Reload indicator */}
        {isReloading ? (
          <div style={{ marginTop: 6 }}>
            <div style={{ color: '#ffaa00', fontSize: '0.65rem', letterSpacing: 3, marginBottom: 3 }}>
              RELOADING
            </div>
            <div style={{
              width: 80, height: 4,
              background: 'rgba(255,255,255,0.1)',
              border: '1px solid rgba(255,170,0,0.4)',
              marginLeft: 'auto',
            }}>
              <div style={{
                width: `${reloadPct}%`, height: '100%',
                background: '#ffaa00',
                transition: 'width 0.1s',
              }} />
            </div>
          </div>
        ) : magAmmo === 0 ? (
          <div style={{ color: '#ff2200', fontSize: '0.65rem', letterSpacing: 2, marginTop: 4 }}>
            PRESS R TO RELOAD
          </div>
        ) : null}
      </div>

      {/* ── Bottom-left: Controls hint ───────────── */}
      {isLocked && (
        <div style={{
          position: 'absolute', bottom: 18, left: 18,
          color: 'rgba(90,90,90,0.6)', fontSize: '0.52rem', lineHeight: 1.8,
        }}>
          <div>WASD — MOVE | SHIFT — SPRINT | CTRL — CROUCH</div>
          <div>LMB — SHOOT | R — RELOAD | ESC — PAUSE</div>
        </div>
      )}

      {/* ── Center messages ───────────────────────── */}
      <div style={{
        position: 'absolute', bottom: 90, left: '50%',
        transform: 'translateX(-50%)', textAlign: 'center',
        minWidth: 300,
      }}>
        {messages.map((msg, i) => (
          <div key={`${msg}-${i}`} style={{
            color: `rgba(220,180,100,${1 - i * 0.28})`,
            fontSize: '0.82rem',
            textShadow: '0 0 10px rgba(220,100,0,0.7)',
            marginBottom: 5,
            letterSpacing: 1,
          }}>
            {msg}
          </div>
        ))}
      </div>

      {/* ── Vignette ─────────────────────────────── */}
      <div style={{
        position: 'absolute', inset: 0, pointerEvents: 'none',
        background: 'radial-gradient(ellipse at center, transparent 38%, rgba(0,0,0,0.72) 100%)',
      }} />

      {/* ── Low-health border pulse ───────────────── */}
      {healthPct < 25 && (
        <div style={{
          position: 'absolute', inset: 0, pointerEvents: 'none',
          boxShadow: 'inset 0 0 90px rgba(255,0,0,0.35)',
          animation: 'healthPulse 1.1s ease-in-out infinite',
        }} />
      )}
    </div>
  );
}
