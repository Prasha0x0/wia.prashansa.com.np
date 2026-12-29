import type { APIRoute } from 'astro';
import { last } from '../../lib/deck.ts';
import { drawDrawing, endDrawing, startDrawing } from '../../lib/drawing.ts';

const drawings: Record<string, () => string> = {
  start: () => startDrawing(last), draw: drawDrawing, end: () => endDrawing(last),
};
export const getStaticPaths = () => Object.keys(drawings).map((name) => ({ params: { name } }));

export const GET: APIRoute = ({ params }) =>
  new Response(drawings[params.name!]!(), { headers: { 'Content-Type': 'image/svg+xml' } });
