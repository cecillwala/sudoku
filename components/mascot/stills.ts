import type { StaticImageData } from 'next/image';
import type { StyleId } from '@/lib/levels';
import type { Mood } from './acting';
import arcade from './stills/arcade.webp';
import bricks from './stills/bricks.webp';
import candy from './stills/candy.webp';
import graffiti from './stills/graffiti.webp';
import ice from './stills/ice.webp';
import neon from './stills/neon.webp';
import paper from './stills/paper.webp';
import stone from './stills/stone.webp';
import wood from './stills/wood.webp';

/** One strip of pictures for each art style, with the moods side by side in this order. */
export const STILL_MOODS: Mood[] = ['cheer', 'sleep', 'think', 'sad', 'hurt'];
export const STILLS: Record<StyleId, StaticImageData> = { arcade, bricks, candy, graffiti, ice, neon, paper, stone, wood };
