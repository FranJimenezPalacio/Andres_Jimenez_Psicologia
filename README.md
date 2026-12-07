# Andrés Jiménez Psicología

Web estática en Astro para terapia individual online para adultos.

## Arrancar en local

```bash
npm install
npm run dev
```

Comprobaciones y build:

```bash
npm run check
npm run build
npm run preview
```

## Editar

- Datos centrales de la consulta: `src/config/consulta.ts`.
- Páginas: `src/pages/`.
- Estilos globales: `src/styles/global.css`.
- Recursos: `src/content/recursos/*.md`. Solo los documentos con `status: published` aparecen en la web y el sitemap; los dos iniciales quedan como borradores.
- Seguimiento agregado: `docs/seguimiento-agregado.md`.
- Textos legales en borrador: `docs/legal/` y las rutas `/aviso-legal/` y `/privacidad/` están marcadas `noindex` y fuera del sitemap hasta su revisión.
- Política de cookies en borrador: `docs/legal/cookies.md` y `/cookies/`, también fuera del sitemap.
- Dirección de imágenes y control de licencias: `docs/direccion-arte-imagenes.md`.

## Entorno y despliegue

Copiar `.env.example` a `.env` y ajustar `PUBLIC_SITE_URL`. En vistas previas usar `PUBLIC_PREVIEW=true`; también se detectan automáticamente `localhost` y dominios `*.pages.dev` para añadir `noindex` y bloquear robots.

Cloudflare Pages: framework Astro, comando `npm run build`, directorio de salida `dist`, rama de producción `main`. Mantener Carrd activo durante la revisión. El lanzamiento queda condicionado a la aprobación de Andrés, revisión de los textos legales y confirmación de los requisitos aplicables a la consulta online.

Si la cuenta de Cloudflare muestra el flujo actual de Workers Builds, usar `From Git repository`, rama `main`, comando de build `npm run build`, comando de deploy `npx wrangler deploy` y comando de preview `npx wrangler preview`. El archivo `wrangler.jsonc` configura los assets estáticos de `dist` y una configuración de previews vacía para que Wrangler pueda crear previews sin inventar bindings.
