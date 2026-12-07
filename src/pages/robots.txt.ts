import type { APIRoute } from 'astro';
export const GET: APIRoute = ({ site }) => {
  const base = (site ?? new URL('https://andresjimenezpsicologia.es')).toString().replace(/\/$/, '');
  const preview = import.meta.env.PUBLIC_PREVIEW === 'true' || base.includes('.pages.dev') || base.includes('localhost');
  const body = preview ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap-index.xml\n`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain' } });
};
