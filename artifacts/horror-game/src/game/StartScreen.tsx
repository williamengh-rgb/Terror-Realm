interface StartScreenProps {
  onStart: () => void;
  isDead?: boolean;
  kills?: number;
  floor?: number;
}

export function StartScreen({ onStart, isDead = false, kills = 0, floor = 1 }: StartScreenProps) {
  return (
    <div style={{
      position: 'absolute', inset: 0, zIndex: 100,
      background: 'radial-gradient(ellipse at center, #0a0005 0%, #000000 100%)',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      fontFamily: 'monospace', userSelect: 'none',
    }}>
      {/* Scanlines effect */}
      <div style={{
        position: 'absolute', inset: 0, zIndex: 0,
        backgroundImage: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.15) 0px, rgba(0,0,0,0.15) 1px, transparent 1px, transparent 2px)',
        pointerEvents: 'none'
      }} />

      {/* Blood drip top */}
      <div style={{
        position: 'absolute', top: 0, left: '50%', transform: 'translateX(-50%)',
        width: '60%', height: 4, background: '#880000',
        boxShadow: '0 0 30px rgba(255,0,0,0.5)'
      }} />

      <div style={{ position: 'relative', zIndex: 1, textAlign: 'center', padding: '0 24px' }}>
        {isDead ? (
          <>
            <div style={{ color: '#cc0000', fontSize: '3.5rem', fontWeight: 'bold', letterSpacing: 8, marginBottom: 8, textShadow: '0 0 30px rgba(255,0,0,0.8)' }}>
              YOU DIED
            </div>
            <div style={{ color: '#660000', fontSize: '1rem', letterSpacing: 4, marginBottom: 32 }}>
              THE LABYRINTH CLAIMS ANOTHER SOUL
            </div>
            <div style={{ display: 'flex', gap: 48, justifyContent: 'center', marginBottom: 48 }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ color: '#555', fontSize: '0.7rem', letterSpacing: 3 }}>FLOOR REACHED</div>
                <div style={{ color: '#cc3300', fontSize: '2.5rem', fontWeight: 'bold' }}>{floor}</div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ color: '#555', fontSize: '0.7rem', letterSpacing: 3 }}>ENEMIES SLAIN</div>
                <div style={{ color: '#cc3300', fontSize: '2.5rem', fontWeight: 'bold' }}>{kills}</div>
              </div>
            </div>
            <button
              onClick={onStart}
              style={{
                background: 'transparent', border: '2px solid #880000', color: '#cc2200',
                padding: '14px 48px', fontSize: '1rem', letterSpacing: 4, cursor: 'pointer',
                fontFamily: 'monospace', transition: 'all 0.2s',
              }}
              onMouseEnter={e => { (e.target as HTMLButtonElement).style.background = 'rgba(136,0,0,0.3)'; (e.target as HTMLButtonElement).style.boxShadow = '0 0 20px rgba(255,0,0,0.5)'; }}
              onMouseLeave={e => { (e.target as HTMLButtonElement).style.background = 'transparent'; (e.target as HTMLButtonElement).style.boxShadow = 'none'; }}
              data-testid="button-restart"
            >
              TRY AGAIN
            </button>
          </>
        ) : (
          <>
            <div style={{ color: '#330000', fontSize: '1rem', letterSpacing: 8, marginBottom: 12 }}>
              — ENTER IF YOU DARE —
            </div>
            <div style={{ color: '#cc0000', fontSize: '4rem', fontWeight: 'bold', letterSpacing: 6, textShadow: '0 0 40px rgba(255,0,0,0.6)', marginBottom: 4 }}>
              LABYRINTH
            </div>
            <div style={{ color: '#881111', fontSize: '1.3rem', letterSpacing: 10, marginBottom: 48 }}>
              OF HORRORS
            </div>

            <div style={{ color: '#444', fontSize: '0.7rem', lineHeight: 2, marginBottom: 48, maxWidth: 400 }}>
              <div>SURVIVE THE ENDLESS DARK LABYRINTH</div>
              <div>FIND THE STAIRCASE. DESCEND DEEPER.</div>
              <div>WHATEVER YOU DO... DON'T LET THEM CATCH YOU.</div>
            </div>

            <button
              onClick={onStart}
              style={{
                background: 'transparent', border: '2px solid #880000', color: '#cc2200',
                padding: '16px 64px', fontSize: '1.1rem', letterSpacing: 6, cursor: 'pointer',
                fontFamily: 'monospace', transition: 'all 0.2s',
              }}
              onMouseEnter={e => { (e.target as HTMLButtonElement).style.background = 'rgba(136,0,0,0.3)'; (e.target as HTMLButtonElement).style.boxShadow = '0 0 30px rgba(255,0,0,0.6)'; }}
              onMouseLeave={e => { (e.target as HTMLButtonElement).style.background = 'transparent'; (e.target as HTMLButtonElement).style.boxShadow = 'none'; }}
              data-testid="button-start"
            >
              ENTER
            </button>

            <div style={{ marginTop: 48, color: '#333', fontSize: '0.6rem', letterSpacing: 2 }}>
              <div style={{ marginBottom: 8 }}>CONTROLS</div>
              <div>WASD — MOVE &nbsp;|&nbsp; MOUSE — LOOK &nbsp;|&nbsp; SHIFT — SPRINT</div>
              <div>CTRL — CROUCH &nbsp;|&nbsp; LEFT CLICK — SHOOT</div>
            </div>
          </>
        )}
      </div>

      {/* Corner decorations */}
      <div style={{ position: 'absolute', top: 24, left: 24, width: 40, height: 40, borderTop: '2px solid #440000', borderLeft: '2px solid #440000' }} />
      <div style={{ position: 'absolute', top: 24, right: 24, width: 40, height: 40, borderTop: '2px solid #440000', borderRight: '2px solid #440000' }} />
      <div style={{ position: 'absolute', bottom: 24, left: 24, width: 40, height: 40, borderBottom: '2px solid #440000', borderLeft: '2px solid #440000' }} />
      <div style={{ position: 'absolute', bottom: 24, right: 24, width: 40, height: 40, borderBottom: '2px solid #440000', borderRight: '2px solid #440000' }} />
    </div>
  );
}
