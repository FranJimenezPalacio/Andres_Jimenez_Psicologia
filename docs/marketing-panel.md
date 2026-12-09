# Panel privado de marketing

El panel vive en `/marketing/` y se sirve detrás del Worker de Cloudflare. Las páginas públicas siguen siendo estáticas y el panel no carga la etiqueta de Google Analytics.

## Variables y secretos

Configura en Cloudflare Workers → **Settings → Variables and Secrets**:

| Nombre | Tipo | Uso |
| --- | --- | --- |
| `MARKETING_PASSWORD` | Secret | Contraseña de acceso. No hay valor por defecto; si falta, el login queda cerrado. |
| `GA4_PROPERTY_ID` | Secret o variable | ID numérico de la propiedad, por ejemplo `123456789`. No es `G-...` ni `GTM-...`. |
| `GA_SERVICE_ACCOUNT_EMAIL` | Secret | Email de la cuenta de servicio de Google. |
| `GA_SERVICE_ACCOUNT_PRIVATE_KEY` | Secret | Clave privada PEM completa de la cuenta de servicio, con sus líneas `BEGIN/END PRIVATE KEY`. |

No subas `.dev.vars`, JSON de credenciales, claves privadas ni tokens al repositorio. Para trabajar localmente, crea `.dev.vars` fuera de Git y pon una contraseña elegida solo para esa sesión, por ejemplo `MARKETING_PASSWORD=prueba`. `prueba` no está escrita en el Worker ni se utiliza como fallback en preview o producción.

## Google Analytics Data API

1. En Google Cloud habilita **Google Analytics Data API** en el proyecto de la cuenta de servicio.
2. Crea una cuenta de servicio y conserva su clave JSON solo en un gestor seguro. El Worker solo necesita copiar el `client_email` a `GA_SERVICE_ACCOUNT_EMAIL` y el `private_key` a `GA_SERVICE_ACCOUNT_PRIVATE_KEY`.
3. En GA4 abre **Admin → Property access management → Add users**, añade el email de la cuenta de servicio con rol **Viewer**. No hace falta permiso de edición.
4. Copia el ID numérico de la propiedad en `GA4_PROPERTY_ID`. El ID de medición `G-...` solo recoge datos en la web y el contenedor `GTM-...` no concede acceso a informes.

La API usa JWT firmado dentro del Worker, solicita OAuth `analytics.readonly` y consulta únicamente informes agregados. Si faltan secretos, el usuario autenticado ve una explicación de configuración pendiente; si la API falla, ve un error distinto de «sin datos».

## Seguridad y despliegue

- El Worker intercepta `/marketing`, sus variantes con barra final y `/api/marketing/*` antes del binding de assets.
- Las respuestas privadas llevan `Cache-Control: no-store, private` y `X-Robots-Tag: noindex, nofollow, noarchive`.
- La sesión es una cookie HMAC `HttpOnly`, `SameSite=Strict`, de 8 horas y `Secure` cuando la petición usa HTTPS. Hay cierre de sesión y límite de cinco intentos por IP durante 15 minutos por instancia del Worker.
- `/marketing/*` no autorizado no puede servir archivos estáticos del panel; las páginas públicas continúan pasando directamente a `ASSETS`.
- La vista no recibe tokens ni credenciales. Las páginas y landing pages se muestran sin query strings y no se consultan datos de usuarios individuales.

Para probar localmente:

```bash
cp .dev.vars.example .dev.vars
# edita .dev.vars y elige una contraseña local; no uses el archivo en Git
npm run build
npx wrangler dev
```

Pruebas mínimas: abrir `/marketing/`, comprobar contraseña incorrecta y correcta, consultar `/api/marketing/data` sin cookie (debe devolver 401), cerrar sesión y confirmar que vuelve a pedir contraseña. Verifica también `/`, `/reservar/` y una página de recursos.

El PR debe permanecer pendiente de revisión antes de desplegar. La vista de Tiempo real se muestra como no disponible si el permiso o la API no la ofrecen; no se sustituye por una cifra inventada.
