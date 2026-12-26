import { ImageResponse } from 'next/og';
import { getChallenge } from '@/lib/challenges';
import { clock } from '@/lib/race';

export const alt = 'A Sudoku challenge from a friend';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const COLOURS = ['#ffd23f', '#ff6b4a', '#3fa7ff', '#4fc46a'];

/** The picture chat apps show with a challenge link: the time to beat, in bricks. */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const challenge = await getChallenge((await params).id).catch(() => null);
  const time = [...(challenge ? clock(challenge.seconds) : 'SUDOKU')];
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 56, background: '#0b3f61', color: '#fff' }}>
        <div style={{ fontSize: 64 }}>Can you beat my time?</div>
        <div style={{ display: 'flex', gap: 20 }}>
          {time.map((letter, i) =>
            letter === ':' ? (
              <div key={i} style={{ fontSize: 150, display: 'flex', alignItems: 'center' }}>:</div>
            ) : (
              <div key={i} style={{ width: 150, height: 170, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 112, color: '#10273d', borderRadius: 26, background: COLOURS[i % 4], boxShadow: '0 14px 0 #06283f' }}>{letter}</div>
            ),
          )}
        </div>
        <div style={{ fontSize: 40, color: '#cfe6f5' }}>{challenge ? `Sudoku, ${challenge.title.toLowerCase()}` : 'Play Sudoku'}</div>
      </div>
    ),
    size,
  );
}
