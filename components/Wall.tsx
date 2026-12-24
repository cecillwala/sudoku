import type { CSSProperties, ReactNode } from 'react';
import type { StyleId } from '@/lib/levels';

/*
 * The painting on the wall behind the board, one for each art style. It uses three tones close to the page
 * colour (--wall-1 to --wall-3 in globals.css), so it stays in the background and text on it stays readable.
 *
 * Each painting is a stack of layers, and whole layers move, never the shapes inside them. That lets the graphics
 * card do the work, so the movement costs the game almost nothing. The movements are in globals.css.
 */
const W = 1600, H = 900;
const range = (n: number) => [...Array(n).keys()];
/** A steady stand-in for random, so a picture is the same every time. */
const pick = (n: number) => Math.abs(Math.sin(n * 127.1) * 43758.5453) % 1;
const tone = (n: 1 | 2 | 3) => `var(--wall-${n})`;
const poly = (...points: number[]) => points.reduce((d, p, i) => d + (i % 2 ? `,${p}` : `${i ? 'L' : 'M'}${p}`), '') + 'Z';

type Move = 'glow' | 'sway' | 'turn' | 'bob' | 'float' | 'drift' | 'fall' | 'march' | 'blink';

/**
 * One sheet of the painting. `time` is how many seconds a movement takes, and `late` starts it part-way through.
 * `at` is the point it moves around. Layers that drift or fall are repeated past the edges, so they loop without a gap.
 */
function Layer({ move, time = 12, late = 0, at = [W / 2, H], children }: {
  move?: Move; time?: number; late?: number; at?: [x: number, y: number]; children: ReactNode;
}) {
  const style = { '--x': at[0] - W / 2, '--y': at[1] - H / 2, animationDuration: `${time}s`, animationDelay: `${-late}s` } as CSSProperties;
  return (
    <svg className={move} style={move && style} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">
      {children}
      {move === 'drift' && [-W, W].map((x) => <g key={x} transform={`translate(${x} 0)`}>{children}</g>)}
      {move === 'fall' && [-H, -2 * H].map((y) => <g key={y} transform={`translate(0 ${y})`}>{children}</g>)}
    </svg>
  );
}

/** Courses of bricks. `paint` chooses each brick's colour from its middle. */
function courses(wide: number, high: number, gap: number, paint: (x: number, y: number, n: number) => string | null) {
  return range(Math.ceil(H / high)).flatMap((r) =>
    range(Math.ceil(W / wide) + 1).map((c) => {
      const x = c * wide - (r % 2 ? wide / 2 : 0), y = r * high;
      const fill = paint(x + wide / 2, y + high / 2, r * 31 + c);
      return fill && <rect key={`${r}-${c}`} x={x + gap / 2} y={y + gap / 2} width={wide - gap} height={high - gap} rx={gap} fill={fill} />;
    }),
  );
}

/** Pictures made of squares: each string is a row, and # is a square. */
function pixels(x: number, y: number, size: number, fill: string, rows: string[]) {
  const d = rows.flatMap((line, r) => [...line].map((mark, c) => (mark === '#' ? `M${x + c * size},${y + r * size}h${size}v${size}h${-size}z` : ''))).join('');
  return <path key={`${x}-${y}`} d={d} fill={fill} shapeRendering="crispEdges" />;
}

const pine = (x: number, y: number, size: number) =>
  range(4).map((i) => {
    const half = size * (0.16 + i * 0.09), top = y - size + i * size * 0.2;
    return poly(x, top, x + half, top + size * 0.34, x - half, top + size * 0.34);
  }).join('') + poly(x - size * 0.04, y - size * 0.1, x + size * 0.04, y - size * 0.1, x + size * 0.04, y, x - size * 0.04, y);

const flake = (x: number, y: number, r: number) =>
  range(6).map((i) => {
    const at = (far: number, turn: number) => {
      const a = (i * Math.PI) / 3 + turn;
      return `${(x + Math.sin(a) * r * far).toFixed(1)},${(y - Math.cos(a) * r * far).toFixed(1)}`;
    };
    return `M${x},${y}L${at(1, 0)}M${at(0.55, 0)}L${at(0.82, 0.28)}M${at(0.55, 0)}L${at(0.82, -0.28)}`;
  }).join('');

const star = (x: number, y: number, r: number) =>
  poly(...range(10).flatMap((i) => {
    const a = (i * Math.PI) / 5, far = i % 2 ? r * 0.45 : r;
    return [+(x + Math.sin(a) * far).toFixed(1), +(y - Math.cos(a) * far).toFixed(1)];
  }));

const LOLLIPOPS = [[110, 640, 120], [610, 760, 90], [1050, 210, 105], [1470, 560, 150], [330, 130, 80]];
const PEAKS = [[120, 380], [520, 300], [980, 330], [1380, 260]];

const crane = ([x, y, s]: number[]) => (
  <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
    <path fill={tone(3)} d="M0,0L-95,-75L-18,18Z" /><path fill={tone(2)} d="M0,0L40,-108L42,20Z" />
    <path fill={tone(3)} d="M-70,40L-18,8L42,20L10,46ZM42,20L104,-22L88,8L48,34Z" />
  </g>
);

/** The sunrise on the brick wall: which part of it a brick belongs to. */
const sunrise = (x: number, y: number) => {
  const away = Math.hypot(x - 1130, (y - 640) * 1.1);
  if (y > 680) return 'ground';
  if (away < 330) return away < 230 ? 'sun' : 'sky';
  return Math.floor((Math.atan2(y - 640, x - 1130) + Math.PI) / 0.262) % 2 ? 'odd' : 'even';
};

const WALLS: Record<StyleId, () => ReactNode> = {
  /** A brick wall whose bricks are painted as a sunrise. The rays take turns to shine. */
  bricks: () => (
    <>
      <Layer>{courses(134, 64, 7, (x, y, n) => (sunrise(x, y) === 'ground' && pick(n) > 0.7 ? tone(2) : tone(1)))}</Layer>
      <Layer move="glow" time={16}>{courses(134, 64, 7, (x, y) => (sunrise(x, y) === 'odd' ? tone(2) : null))}</Layer>
      <Layer move="glow" time={16} late={8}>{courses(134, 64, 7, (x, y) => (sunrise(x, y) === 'even' ? tone(2) : null))}</Layer>
      <Layer>{courses(134, 64, 7, (x, y) => (sunrise(x, y) === 'sun' ? tone(3) : null))}</Layer>
    </>
  ),

  /** A pine forest under a moon with tree rings. The trees lean in the wind and leaves blow past. */
  wood: () => (
    <>
      <Layer move="bob" time={18} at={[1240, 230]}>
        <g fill="none" stroke={tone(2)} strokeWidth="9">{range(7).map((i) => <circle key={i} cx={1240 + i * 3} cy={230 - i * 2} r={24 + i * 25} />)}</g>
      </Layer>
      <Layer move="sway" time={13}>
        <path fill={tone(1)} d="M-60,560C260,430 420,600 700,500S1200,430 1660,540V960H-60Z" />
        <path fill={tone(1)} d={range(18).map((i) => pine(i * 104 - 40, 640 - pick(i) * 60, 210 + pick(i + 40) * 90)).join('')} />
      </Layer>
      <Layer move="sway" time={11} late={4}>
        <path fill={tone(2)} d={range(14).map((i) => pine(i * 138 - 60, 800 - pick(i + 9) * 50, 270 + pick(i + 70) * 130)).join('')} />
        <path fill={tone(2)} d="M-60,780C300,720 520,810 860,760S1380,730 1660,790V960H-60Z" />
      </Layer>
      <Layer move="sway" time={9} late={2}><path fill={tone(3)} d={range(9).map((i) => pine(i * 205 - 10, 950, 230 + pick(i + 21) * 120)).join('')} /></Layer>
      <Layer move="drift" time={75}>
        <path fill={tone(3)} d={range(16).map((i) => {
          const x = pick(i + 11) * W, y = 60 + pick(i + 33) * 700, s = 9 + pick(i + 55) * 9;
          return `M${x},${y}q${s},${-s * 1.3} ${s * 2.4},${-s * 0.4}q${-s * 0.8},${s * 1.4} ${-s * 2.4},${s * 0.4}z`;
        }).join('')} />
      </Layer>
    </>
  ),

  /** Lollipops, wrapped sweets and sprinkles. The lollipops turn and the sprinkles fall. */
  candy: () => (
    <>
      <Layer move="fall" time={90}>
        <path d={range(90).map((i) => {
          const x = pick(i) * W, y = pick(i + 200) * H, a = pick(i + 400) * 6.28;
          return `M${x.toFixed(0)},${y.toFixed(0)}l${(Math.cos(a) * 20).toFixed(0)},${(Math.sin(a) * 20).toFixed(0)}`;
        }).join('')} stroke={tone(2)} strokeWidth="9" strokeLinecap="round" />
      </Layer>
      <Layer>
        {LOLLIPOPS.map(([x, y, r]) => <path key={x} d={`M${x},${y}V${y + r * 3.4}`} stroke={tone(1)} strokeWidth={r * 0.17} strokeLinecap="round" />)}
      </Layer>
      {LOLLIPOPS.map(([x, y, r], n) => (
        <Layer key={x} move="turn" time={44 + n * 9} at={[x, y]}>
          <circle cx={x} cy={y} r={r} fill={tone(2)} />
          <path fill="none" stroke={tone(1)} strokeWidth={r * 0.17} strokeLinecap="round" d={range(46).map((i) => {
            const a = i * 0.36, far = (r * 0.86 * i) / 45;
            return `${i ? 'L' : 'M'}${(x + Math.cos(a) * far).toFixed(1)},${(y + Math.sin(a) * far).toFixed(1)}`;
          }).join('')} />
        </Layer>
      ))}
      <Layer move="float" time={14}>
        {[[830, 470, -20], [1290, 800, 15], [1330, 90, 25], [60, 260, -35], [860, 60, 12]].map(([x, y, turn]) => (
          <g key={x} transform={`translate(${x} ${y}) rotate(${turn})`} fill={tone(3)}>
            <path d="M-45,0L-100,-36V36ZM45,0L100,-36V36Z" /><ellipse rx="58" ry="40" />
            <path d="M-20,-37Q-4,0 -20,37M16,-38Q32,0 16,38" fill="none" stroke={tone(1)} strokeWidth="9" />
          </g>
        ))}
      </Layer>
    </>
  ),

  /** Hills, clouds and folded birds, cut from sheets of paper. The clouds and birds cross the sky. */
  paper: () => (
    <>
      <Layer move="bob" time={20} at={[1180, 250]}>
        <circle cx="1180" cy="250" r="190" fill={tone(1)} /><circle cx="1180" cy="250" r="128" fill={tone(2)} />
      </Layer>
      <Layer move="drift" time={170}>
        {[[250, 170, 1.2], [760, 110, 0.8], [1380, 420, 1]].map(([x, y, s]) => (
          <path key={x} transform={`translate(${x} ${y}) scale(${s})`} fill={tone(1)} d="M-130,40a45,45 0 0 1 20,-84a70,70 0 0 1 128,-20a52,52 0 0 1 92,44a32,32 0 0 1 10,60Z" />
        ))}
      </Layer>
      <Layer move="float" time={9}>
        {[[470, 330, 1], [940, 130, 0.7]].map(crane)}
      </Layer>
      <Layer move="float" time={12} late={5}>
        {[[1370, 180, 0.85], [90, 420, 0.6]].map(crane)}
      </Layer>
      <Layer move="sway" time={24}><path fill={tone(1)} d="M-60,620L190,540L420,640L700,520L960,620L1240,530L1660,630V960H-60Z" /></Layer>
      <Layer move="sway" time={19} late={6}><path fill={tone(2)} d="M-60,740C240,640 420,720 640,760S1080,660 1280,700S1500,760 1660,720V960H-60Z" /></Layer>
      <Layer><path fill={tone(3)} d="M0,840C260,770 520,850 800,820S1330,780 1600,840V900H0Z" /></Layer>
    </>
  ),

  /** Pixel clouds, critters and blocky hills. Everything moves in jumps, as on an old handheld. */
  arcade: () => {
    const cloud = ['...####.....', '.#######.##.', '############', '############'];
    const critter = ['..#....#..', '...####...', '.########.', '##.####.##', '##########', '#.######.#', '#.#....#.#', '...#..#...'];
    const blob = ['...####...', '.########.', '##########', '##..##..##', '##########', '##########', '#.##..##.#'];
    const coin = ['.####.', '##..##', '#.##.#', '#.##.#', '#.##.#', '##..##', '.####.'];
    return (
      <>
        <Layer move="drift" time={160}>{[[80, 90], [560, 180], [980, 60], [1340, 210]].map(([x, y]) => pixels(x, y, 20, tone(1), cloud))}</Layer>
        <Layer>
          {range(80).map((i) => {
            const high = 6 + Math.round(3 * Math.sin(i * 0.23) + 2 * Math.sin(i * 0.61));
            return <rect key={i} x={i * 20} y={H - high * 20 - 60} width="20" height={high * 20 + 60} fill={tone(1)} shapeRendering="crispEdges" />;
          })}
          {range(80).map((i) => {
            const high = 3 + Math.round(2 * Math.sin(i * 0.31 + 2) + Math.sin(i * 0.8));
            return <rect key={i} x={i * 20} y={H - high * 20} width="20" height={high * 20} fill={tone(2)} shapeRendering="crispEdges" />;
          })}
        </Layer>
        <Layer move="march" time={8}>{[[330, 330], [1160, 420], [20, 480], [1440, 40]].map(([x, y]) => pixels(x, y, 14, tone(3), critter))}</Layer>
        <Layer move="march" time={8} late={5}>{[[780, 440], [1400, 560], [240, 40]].map(([x, y]) => pixels(x, y, 14, tone(2), blob))}</Layer>
        {range(3).map((n) => (
          <Layer key={n} move="blink" time={6} late={6 - n * 2}>{[n, n + 3].map((i) => pixels(860 + i * 110, 375, 9, tone(2), coin))}</Layer>
        ))}
      </>
    );
  },

  /** Faceted peaks, snowflakes and icicles. Snow falls at two speeds and the peaks catch the light. */
  ice: () => (
    <>
      <Layer>
        {PEAKS.map(([x, top]) => (
          <g key={x}>
            <path fill={tone(1)} d={poly(x, top, x + 420, H, x - 400, H)} />
            <path fill={tone(2)} d={poly(x, top, x + 420, H, x + 60, H, x - 30, top + 230, x + 40, top + 130)} />
          </g>
        ))}
        <path fill={tone(2)} d={'M0,0H1600V14' + range(32).map((i) => `L${1600 - i * 50 - 25},${40 + pick(i + 3) * 130}L${1600 - i * 50 - 50},14`).join('') + 'Z'} />
      </Layer>
      {[0, 1].map((n) => (
        <Layer key={n} move="glow" time={13} late={n * 6}>
          {PEAKS.filter((_, i) => i % 2 === n).map(([x, top]) => (
            <path key={x} fill={tone(3)} d={poly(x, top, x + 78, top + 112, x + 34, top + 98, x + 6, top + 140, x - 34, top + 92, x - 74, top + 106)} />
          ))}
        </Layer>
      ))}
      <Layer move="fall" time={65}>
        <path fill="none" stroke={tone(3)} strokeWidth="6" strokeLinecap="round" d={[[250, 250, 62], [1190, 220, 74], [880, 560, 56], [60, 640, 44]].map(([x, y, r]) => flake(x, y, r)).join('')} />
      </Layer>
      <Layer move="fall" time={100}>
        <path fill="none" stroke={tone(3)} strokeWidth="5" strokeLinecap="round" d={[[760, 190, 34], [1510, 520, 38], [1240, 700, 30], [480, 480, 28], [1020, 80, 26], [1400, 130, 30]].map(([x, y, r]) => flake(x, y, r)).join('')} />
      </Layer>
    </>
  ),

  /** A temple: columns, a carved sun and a border of steps. The sun's rays turn, and dust hangs in the light. */
  stone: () => (
    <>
      <Layer><g fill="none" stroke={tone(2)} strokeWidth="14"><circle cx="1130" cy="330" r="96" /><circle cx="1130" cy="330" r="168" /></g></Layer>
      <Layer move="turn" time={150} at={[1130, 330]}>
        <path stroke={tone(2)} strokeWidth="14" d={range(24).map((i) => {
          const a = (i * Math.PI) / 12, near = i % 2 ? 196 : 190, far = i % 2 ? 236 : 276;
          return `M${(1130 + Math.cos(a) * near).toFixed(1)},${(330 + Math.sin(a) * near).toFixed(1)}L${(1130 + Math.cos(a) * far).toFixed(1)},${(330 + Math.sin(a) * far).toFixed(1)}`;
        }).join('')} />
      </Layer>
      <Layer>
        {[-10, 340, 690, 1400].map((x) => (
          <g key={x}>
            <path fill={tone(1)} d={`M${x + 24},180H${x + 176}V900H${x + 24}Z`} />
            <path fill={tone(2)} d={`M${x},120H${x + 200}V152H${x + 184}V180H${x + 16}V152H${x}Z`} />
            <path stroke={tone(2)} strokeWidth="9" d={range(4).map((i) => `M${x + 50 + i * 33},204V900`).join('')} />
          </g>
        ))}
        <path fill={tone(1)} d="M0,0H1600V84H0Z" />
        <path fill="none" stroke={tone(3)} strokeWidth="9" d={range(17).map((i) => `M${i * 100 - 6},66V18H${i * 100 + 66}V50H${i * 100 + 28}V36`).join('')} />
        <path fill={tone(3)} d="M0,850H1600V900H0Z" />
      </Layer>
      {[0, 1].map((n) => (
        <Layer key={n} move="float" time={17 + n * 6} late={n * 9}>
          {range(16).map((i) => <circle key={i} cx={(pick(i + n * 60) * W).toFixed(0)} cy={(110 + pick(i + n * 60 + 30) * 720).toFixed(0)} r={(3 + pick(i + 90) * 5).toFixed(1)} fill={tone(3)} />)}
        </Layer>
      ))}
    </>
  ),

  /** A city at night with a dim ring of light above it. Windows switch on and off and traffic goes by. */
  neon: () => {
    const towers = range(16).map((i) => ({ x: i * 104 - 20, high: 230 + pick(i + 5) * 330 }));
    return (
      <>
        <Layer move="glow" time={10}>
          <g fill="none" stroke={tone(3)} strokeWidth="7"><circle cx="1140" cy="330" r="200" /><circle cx="1140" cy="330" r="172" strokeWidth="3" /></g>
          <path stroke={tone(2)} strokeWidth="5" d={range(5).map((i) => `M${990 + i * 14},${400 + i * 26}H${1290 - i * 14}`).join('')} />
        </Layer>
        <Layer>{towers.map(({ x, high }, i) => <rect key={i} x={x} y={H - high} width="92" height={high} fill="var(--page)" stroke={tone(i % 3 ? 2 : 3)} strokeWidth="4" />)}</Layer>
        {range(4).map((n) => (
          <Layer key={n} move={n ? 'blink' : undefined} time={13 + n * 4} late={n * 5}>
            <path fill={tone(n === 3 ? 2 : 1)} d={towers.flatMap(({ x, high }, i) => range(Math.floor(high / 46)).flatMap((r) => range(3).map((c) => {
              const lit = pick(i * 50 + r * 3 + c);
              return lit > 0.3 && Math.floor(lit * 40) % 4 === n ? `M${x + 14 + c * 24},${H - high + 20 + r * 46}h15v22h-15z` : '';
            }))).join('')} />
          </Layer>
        ))}
        <Layer move="drift" time={38}><path stroke={tone(3)} strokeWidth="5" strokeLinecap="round" d={range(9).map((i) => `M${(i + pick(i + 2) * 0.6) * 177},868h${40 + pick(i + 8) * 50}`).join('')} /></Layer>
      </>
    );
  },

  /** A painted street wall: a big piece, tags, arrows and a crown. Fresh paint drips, and the tags come and go. */
  graffiti: () => (
    <>
      <Layer>
        {courses(118, 50, 5, (_x, _y, n) => (pick(n) > 0.82 ? tone(2) : tone(1)))}
        <g fontFamily='"Rubik Wet Paint"' fill={tone(3)} textAnchor="middle">
          <text x="1190" y="330" fontSize="330" transform="rotate(-7 1190 330)">943</text>
          <text x="330" y="820" fontSize="380" transform="rotate(5 330 820)">SU</text>
          <text x="1230" y="840" fontSize="300" transform="rotate(-4 1230 840)">DOKU</text>
        </g>
      </Layer>
      {[0, 1].map((n) => (
        <Layer key={n} move="glow" time={15} late={n * 7.5}>
          {[[180, 200, 190], [980, 640, 260], [1420, 180, 220], [560, 780, 170]].filter((_, i) => i % 2 === n).map(([x, y, r]) => (
            <g key={x} fill={tone(2)}>
              <circle cx={x} cy={y} r={r} opacity=".55" />
              {range(26).map((i) => {
                const a = pick(i + x) * 6.28, far = r * (1 + pick(i + y) * 0.35);
                return <circle key={i} cx={(x + Math.cos(a) * far).toFixed(0)} cy={(y + Math.sin(a) * far).toFixed(0)} r={(3 + pick(i + r) * 9).toFixed(1)} />;
              })}
            </g>
          ))}
        </Layer>
      ))}
      <Layer move="glow" time={18}>
        <g fontFamily='"Sedgwick Ave Display"' fill={tone(3)} fontSize="120">
          <text x="60" y="180" transform="rotate(-9 60 180)">nine by nine</text>
          <text x="760" y="120" fontSize="90" transform="rotate(4 760 120)">1 to 9</text>
        </g>
        <path fill="none" stroke={tone(3)} strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" d="M640,420C760,330 860,470 960,400M960,400l-52,-20M960,400l-34,46" />
      </Layer>
      <Layer move="bob" time={7} at={[1505, 450]}>
        <path fill="none" stroke={tone(3)} strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" d="M1440,470l26,-80l40,54l40,-62l20,88zM1436,500h136" />
      </Layer>
      <Layer move="glow" time={9} late={3}><path fill={tone(3)} d={star(560, 260, 60) + star(1500, 640, 48) + star(860, 560, 38)} /></Layer>
      <Layer move="fall" time={48}>
        <path stroke={tone(3)} strokeLinecap="round" strokeWidth="9" d={range(13).map((i) => `M${(60 + i * 122 + pick(i + 4) * 60).toFixed(0)},${(pick(i + 14) * H).toFixed(0)}v${(24 + pick(i + 24) * 46).toFixed(0)}`).join('')} />
      </Layer>
    </>
  ),
};

/** The wall behind the board, or a `still` copy of it that fills its parent. */
export default function Wall({ style, still }: { style: StyleId; still?: boolean }) {
  return <div key={style} id={still ? undefined : 'wall'} className="wall" aria-hidden="true">{WALLS[style]()}</div>;
}
