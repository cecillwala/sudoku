import type { ReactNode } from 'react';
import Loader from '@/components/Loader';

/** The loading screen sits here, outside the page, so it goes on without a jump when the challenge arrives. */
export default function ChallengeLayout({ children }: { children: ReactNode }) {
  return <>{children}<Loader /></>;
}
