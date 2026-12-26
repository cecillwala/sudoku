import type { Move } from './mascot/acting';
import './mascot/moves.css';

/**
 * Masu on the move. These are pictures of the 3D mascot, drawn ahead of time and played like a flip book, so it can walk
 * about before any code has arrived and without a graphics chip. The page's art style picks the pictures in moves.css.
 */
export default function Masu({ move, className = '' }: { move: Move; className?: string }) {
  return <span className={`mover to-${move} ${className}`.trim()} aria-hidden="true" />;
}
