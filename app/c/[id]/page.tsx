import type { Metadata } from 'next';
import { cache } from 'react';
import Play from '@/components/Play';
import { getChallenge } from '@/lib/challenges';
import { clock } from '@/lib/race';
import { startRun } from '@/lib/runs';

type Props = { params: Promise<{ id: string }> };

/** The page and its title both need the challenge. A database that can't be reached shouldn't stop the game. */
const find = cache(async (id: string) => {
  try {
    return await getChallenge(id);
  } catch (error) {
    console.error(error);
    return null;
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const challenge = await find((await params).id);
  const robots = { index: false }; // a link is between friends
  if (!challenge) return { title: 'Sudoku', robots };
  const title = `${challenge.name} challenges you to Sudoku`;
  const description = `${challenge.title}, solved in ${clock(challenge.seconds)}. Can you beat it?`;
  return {
    metadataBase: new URL(process.env.BETTER_AUTH_URL || 'http://localhost:3000'),
    title, description, robots,
    openGraph: { title, description, type: 'website' },
    twitter: { card: 'summary_large_image' },
  };
}

/** The game, opened with a challenge from a friend. */
export default async function ChallengePage({ params }: Props) {
  const challenge = await find((await params).id);
  return <Play incoming={challenge ? { ...challenge, run: startRun(`c${challenge.id}`) } : 'gone'} />;
}
