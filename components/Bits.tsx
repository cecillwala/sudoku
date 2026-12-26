import type { CSSProperties } from 'react';

const BITS = Array.from({ length: 12 }, (_, i) => {
  const turn = (i + (i % 2) * 0.35) / 12, angle = turn * 2 * Math.PI;
  return { '--x': Math.cos(angle).toFixed(3), '--y': Math.sin(angle).toFixed(3), '--a': `${(turn * 360).toFixed()}deg`, '--r': ((i * 7) % 12) / 11 } as CSSProperties;
});

/** Twelve bits that scatter in a circle. In `fx`, each art style turns them into its own material. */
export default function Bits({ className = 'fx' }: { className?: string }) {
  return <span className={className} aria-hidden="true">{BITS.map((bit, i) => <i key={i} style={bit} />)}</span>;
}
