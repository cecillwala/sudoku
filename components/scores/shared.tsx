import type { CSSProperties } from 'react';

export function ordinal(n: number) {
  const ending = { one: 'st', two: 'nd', few: 'rd' }[new Intl.PluralRules('en', { type: 'ordinal' }).select(n) as string] ?? 'th';
  return n + ending;
}
export const clock = (total: number) => `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
export const count = (n: number, thing: string) => `${n.toLocaleString('en')} ${thing}${n === 1 ? '' : 's'}`;

const KINDS = ['mine', 'same', 'sel', 'lit', 'given'];

/** A player's number brick, with their initial. The same player always gets the same colour. */
export function Tile({ id, name, style }: { id: string; name: string; style?: CSSProperties }) {
  const kind = KINDS[[...id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % KINDS.length];
  const tile = { '--face': `var(--${kind})`, '--side': `var(--${kind}-edge)`, '--letter': `var(--${kind}-num)`, ...style };
  return <span className="tile" style={tile as CSSProperties} aria-hidden="true">{[...name][0]?.toUpperCase()}</span>;
}

export function Crown() {
  return (
    <svg className="crown" viewBox="0 0 48 34" aria-hidden="true">
      <defs>
        <linearGradient id="crown-gold" x2="0" y2="1"><stop stopColor="#fff0a8" /><stop offset=".5" stopColor="#ffcb2e" /><stop offset="1" stopColor="#d98a00" /></linearGradient>
      </defs>
      <path d="M5 30 2 9l11 8L24 2l11 15 11-8-3 21z" fill="#9a5b00" transform="translate(0 2)" />
      <path d="M5 30 2 9l11 8L24 2l11 15 11-8-3 21z" fill="url(#crown-gold)" />
      <path d="M6 25h36" stroke="#fff6c9" strokeWidth="2" opacity=".8" />
      <circle cx="24" cy="19" r="3" fill="#e2354a" /><circle cx="13" cy="22" r="2" fill="#2f8fe0" /><circle cx="35" cy="22" r="2" fill="#2f8fe0" />
    </svg>
  );
}
