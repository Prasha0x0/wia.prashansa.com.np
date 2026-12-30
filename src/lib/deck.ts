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
  /** A JPEG. In a PDF a browser keeps it as it is, but it unpacks a WebP, and the file gets six times as large. */
  paper: string;
}
export interface Stamp { commit: string; date: string }
export interface Cel extends Project {
  /** The name of the project itself, as its repo has it. The title is the headline of its page. */
  name: string;
  /** The commit that the repo had when the deck was made. */
  stamp: Stamp | null;
  /** Four moments of the film in one picture, for paper. */
  frames: string | null;
  /** Place in the deck, from 1. */
  rank: number;
  picture: Picture;
  loop: string | null;
}

const posters = import.meta.glob<ImageMetadata>('@deck/media/*/poster.webp', { eager: true, import: 'default' });
const strips = import.meta.glob<string>('@deck/media/*/frames.jpg', { eager: true, query: '?url', import: 'default' });
const stamps = Object.values(import.meta.glob<Record<string, Stamp>>('@deck/stamps.json', { eager: true, import: 'default' }))[0] ?? {};
const loops = import.meta.glob<string>('@deck/media/*/loop.mp4', { eager: true, query: '?url', import: 'default' });

function find<T>(files: Record<string, T>, slug: string): T | undefined {
  return Object.entries(files).find(([name]) => name.includes(`/media/${slug}/`))?.[1];
}

async function picture(slug: string): Promise<Picture> {
  const src = find(posters, slug);
  if (!src) throw new Error(`${slug} has no poster. Run the import again.`);
  const make = async (width: number, quality: number) => (await getImage({ src, width: Math.min(width, src.width), format: 'webp', quality })).src;
  const [w400, w800, w1280, w1600, paper] = await Promise.all([make(400, 62), make(800, 74), make(1280, 78), make(1600, 78),
    getImage({ src, width: Math.min(1600, src.width), format: 'jpeg', quality: 84 }).then((image) => image.src)]);
  return { src: w800!, srcset: `${w400} 400w, ${w800} 800w, ${w1280} 1280w, ${w1600} 1600w`, small: w400!, large: w1280!, paper };
}

/** A repo with the address of its site as its name is the project itself, so the short name is enough. */
export function projectName(slug: string, repo?: string): string {
  const name = repo ? new URL(repo).pathname.split('/').filter(Boolean).at(-1)! : slug;
  return name.includes('.') ? slug : name;
}

/** The files behind the three facts. The place inside a file is only for the import. */
export const sources = (cel: Project): string => [...new Set(cel.facts.map((fact) => fact.source.split('#')[0]))].join(', ');

export const sample: boolean = data.sample;

let deck: Promise<Cel[]> | undefined;
export function cels(): Promise<Cel[]> {
  deck ??= Promise.all((data.projects as unknown as Project[]).map(async (project, i) => ({
    ...project, rank: i + 1, picture: await picture(project.slug), loop: find(loops, project.slug) ?? null,
    name: projectName(project.slug, project.links.repo), stamp: stamps[project.slug] ?? null, frames: find(strips, project.slug) ?? null,
  })));
  return deck;
}

/** The number of the last slide. Slide 0 is the first sheet. After the projects come the visitor's sheet and the last sheet. */
export const last: number = data.projects.length + 2;
