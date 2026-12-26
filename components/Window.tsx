'use client';

import { createContext, useContext, useEffect, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import type { StyleId } from '@/lib/levels';
import Bits from './Bits';
import Mascot, { type Mood } from './Mascot';
import './window.css';

/** The art style in play. It reaches windows that are attached to the page's body too. */
export const StyleContext = createContext<StyleId>('bricks');

/** Words spelled in number bricks, which drop in one by one and land the way their art style lands. */
export function Bricks({ text, tone = 'given', burst = false }: { text: string; tone?: string; burst?: boolean }) {
  let n = 0;
  return (
    <span className="bricks" aria-hidden="true">
      {text.split(' ').map((word, w) => (
        <span key={w}>
          {[...word].map((letter, i) => (
            <span key={i} className={`c loose landed ${tone}`} style={{ '--d': `${0.12 + n++ * 0.055}s` } as CSSProperties}>
              {burst && <Bits />}
              <span className="brick">{letter}</span>
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}

export type WindowProps = {
  id: string;
  title: string; // about 11 characters fit on a phone
  tone?: 'given' | 'lit' | 'bad'; // the colour of the title's bricks
  burst?: boolean; // the title's bricks scatter bits as they land
  open: boolean;
  onClose: () => void;
  onKeyDown?: (e: KeyboardEvent) => void;
  mascot?: Mood;
  size?: 'small' | 'medium' | 'large';
  foot?: ReactNode; // stays in view below the part that scrolls
  children?: ReactNode;
};

/** Every window in the game: a raised tray in the current art style. `data-focus` marks what gets the focus first. */
export default function Window({ id, title, tone, burst, open, onClose, onKeyDown, mascot, size = 'small', foot, children }: WindowProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const style = useContext(StyleContext);
  useEffect(() => {
    const dialog = ref.current!;
    if (!open) return dialog.close();
    if (!dialog.open) dialog.showModal();
    const first = dialog.querySelector<HTMLElement>('[data-focus]');
    first?.focus({ preventScroll: true });
    first?.scrollIntoView({ block: 'center' });
  }, [open]);

  return (
    <dialog
      id={id}
      ref={ref}
      className={`win ${size} s-${style}`}
      style={{ '--letters': title.length } as CSSProperties}
      aria-labelledby={`${id}-title`}
      onClose={onClose}
      onKeyDown={(e) => {
        e.stopPropagation(); // keys pressed in here are not moves in the game
        onKeyDown?.(e);
      }}
    >
      {mascot && <div className="win-mascot">{open && <Mascot mood={mascot} style={style} />}</div>}
      <div className="win-frame">
        <h2 className="win-title" id={`${id}-title`}>
          <span className="sr">{title}</span>
          {open && <Bricks text={title} tone={tone} burst={burst} />}
        </h2>
        <button className="win-x" aria-label="Close" onClick={() => ref.current?.close()}>
          <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        <div className="win-panel">
          <div className="win-body">{children}</div>
          {foot && <div className="win-foot">{foot}</div>}
        </div>
      </div>
    </dialog>
  );
}
