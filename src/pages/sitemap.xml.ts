import type { APIRoute } from 'astro';

const pages = ['/', '/terapia/dependencia-emocional/', '/terapia-online/', '/sobre-andres/', '/reservar/', '/recursos/'];

export const GET: APIRoute = ({ site }) => {
  const base = (site ?? new URL('https://andresjimenezpsicologia.es')).toString().replace(/\/$/, '');
  const body = pages.map((path) => `<url><loc>${base}${path}</loc></url>`).join('');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`, { headers: { 'Content-Type': 'application/xml' } });
};
