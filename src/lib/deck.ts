// The deck as the page needs it: the cards in their order, with the built pictures.
import type { ImageMetadata } from 'astro';
import { getImage } from 'astro:assets';
import data from '@deck/projects.json';

export interface Fact { label: string; value: string; source: string }
export interface Project {
  slug: string;
  title: string;
  tagline: string;
  summary: string;
  facts: Fact[];
  stack: string[];
  links: Record<string, string>;
  alt: string;
  limits: string;
}
export interface Picture {
  src: string;
  srcset: string;
  /** For the scene: a small one for the stack and a large one for the present cel. */
  small: string;
  large: string;
}
export interface Cel extends Project {
  /** Place in the deck, from 1. */
  rank: number;
  picture: Picture;
  loop: string | null;
}

const posters = import.meta.glob<ImageMetadata>('@deck/media/*/poster.webp', { eager: true, import: 'default' });
const loops = import.meta.glob<string>('@deck/media/*/loop.mp4', { eager: true, query: '?url', import: 'default' });

function find<T>(files: Record<string, T>, slug: string): T | undefined {
  return Object.entries(files).find(([name]) => name.includes(`/media/${slug}/`))?.[1];
}

async function picture(slug: string): Promise<Picture> {
  const src = find(posters, slug);
  if (!src) throw new Error(`${slug} has no poster. Run the import again.`);
  const make = async (width: number, quality: number) => (await getImage({ src, width: Math.min(width, src.width), format: 'webp', quality })).src;
  const [w400, w800, w1280, w1600] = await Promise.all([make(400, 62), make(800, 74), make(1280, 78), make(1600, 78)]);
  return { src: w800!, srcset: `${w400} 400w, ${w800} 800w, ${w1280} 1280w, ${w1600} 1600w`, small: w400!, large: w1280! };
}

export const sample: boolean = data.sample;

let deck: Promise<Cel[]> | undefined;
export function cels(): Promise<Cel[]> {
  deck ??= Promise.all((data.projects as unknown as Project[]).map(async (project, i) => ({
    ...project, rank: i + 1, picture: await picture(project.slug), loop: find(loops, project.slug) ?? null,
  })));
  return deck;
}

/** The number of the last slide. Slide 0 is the first sheet. After the projects come the visitor's sheet and the last sheet. */
export const last: number = data.projects.length + 2;
