# GA4 y consentimiento

## Variables de compilación

Configura estas variables en Cloudflare Workers, en **Settings → Variables and Secrets → Variables de entorno**, para el entorno de producción y vuelve a compilar el proyecto:

```text
PUBLIC_GA_MEASUREMENT_ID=G-XXXXXXXXXX
PUBLIC_ANALYTICS_HOST=andres-jimenez-psicologia.franjp17.workers.dev
```

`PUBLIC_GA_MEASUREMENT_ID` es el ID de la propiedad web de GA4. No se instala ni se configura el contenedor `GTM-M54FBJ7C`.

Cuando se active `andresjimenezpsicologia.es`, cambia únicamente `PUBLIC_ANALYTICS_HOST` a:

```text
PUBLIC_ANALYTICS_HOST=andresjimenezpsicologia.es
```

Mantén el mismo `PUBLIC_GA_MEASUREMENT_ID`, recompila y despliega solo después de la revisión. No hace falta tocar el código ni crear otro contenedor.

## Privacidad y consentimiento

- La etiqueta de Google se inserta solo después de pulsar «Aceptar».
- «Aceptar» y «Rechazar» tienen el mismo peso visual; el consentimiento se guarda en `localStorage` para no crear una cookie propia de preferencias.
- «Retirar consentimiento analítico» está disponible en el pie de página. Al retirarlo se deniega de nuevo el almacenamiento analítico y se eliminan las cookies `_ga` que pueda controlar el sitio.
- `analytics_storage` es `denied` por defecto hasta la aceptación. `ad_storage`, `ad_user_data` y `ad_personalization` permanecen siempre en `denied`; también están desactivadas las señales de Google, la personalización publicitaria y la medición de anuncios.
- La página se envía manualmente con una ruta sin query string ni hash, título genérico y referente vacío. No se envían `user_id`, datos de reserva, notas clínicas ni la URL de Calendly.
- El evento `calendar_link_click` solo contiene `link_text` y `event_category`, y se emite como máximo una vez por carga de página cuando existe consentimiento.

En la propiedad GA4, antes de publicar, desactiva también **Enhanced measurement → Outbound clicks**, **Site search** y cualquier evento automático que capture URLs, parámetros, búsquedas o formularios. Conserva únicamente la medición necesaria para páginas y `calendar_link_click`.

## Lista de revisión antes de producción

1. En incógnito, comprobar que el banner aparece, «Rechazar» no añade el script de Google y «Aceptar» sí lo añade.
2. Comprobar que retirar el consentimiento vuelve a mostrar el banner y no deja cookies `_ga`.
3. Con consentimiento aceptado, pulsar «Ver horarios disponibles»: Calendly debe abrirse, sin datos de reserva en GA4, y `calendar_link_click` debe aparecer una sola vez.
4. Sin consentimiento, el botón de Calendly debe seguir abriendo la agenda y no debe emitirse el evento.
5. Revisar la etiqueta renderizada para confirmar que no aparece GTM-M54FBJ7C ni una segunda etiqueta `gtag`.

## Ver datos en Tiempo real

Con una compilación desplegada y consentimiento aceptado, abre **GA4 → Reports → Realtime**. En **DebugView** solo se necesita una sesión de depuración si se quiere inspeccionar parámetros; verifica que aparecen `page_view` y, al volver a pulsar el enlace de agenda en una carga nueva, `calendar_link_click`. Si no aparece nada, confirma primero el ID de medición compilado, el host y que el consentimiento está en `granted` en el navegador.

El PR queda pendiente de revisión: no desplegar a producción hasta aprobar esta lista y actualizar la política de privacidad/cookies con el responsable del tratamiento.
