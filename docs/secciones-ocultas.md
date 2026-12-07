# Secciones ocultas

Una sección oculta conserva su código, sus tablas y sus datos; solo deja de verse en el sitio público. La lista
está en `src/config/secciones.ts` (`HIDDEN_SECTIONS`). Mientras está oculta:

- su dirección (y sus subrutas) responde **404 real** desde `proxy.ts`, y su página llama a `hideIfHidden()`;
- no sale en los menús, la portada, el sitemap, el manifest ni en ningún enlace interno;
- sus e2e se saltan (`test.skip(isSectionHidden(…))`).

Hoy están ocultas: goleadores, directiva, formativas, tienda, transparencia, eventos y socios.

## Socios (oculta hasta la próxima directiva)

Qué se oculta:

| Dónde | Qué |
|---|---|
| Sitio | `/socios` (planes, formulario, «Haz un aporte» y preguntas frecuentes) responde 404. |
| Sitio | El botón naranjo «Hazte socio» del encabezado y del menú del celular (`MEMBERSHIP_NAV` es `null`). |
| Portada | La franja «Hazte socio» (`MembershipSection` no se dibuja). |
| Formulario | `POST /api/forms/socios` responde 404 (`getPublicForm()` no entrega el formulario de una sección oculta). |
| Redirección | `/apoya-al-club` ya no redirige a `/socios`: responde 404. |
| Panel | «Socios» no está en el menú de Comunidad (quedan Mensajes y Auspiciadores). Sus pantallas (`/admin/socios`, padrón, planes y solicitudes) siguen abiertas por su dirección para quien tenga el permiso `members:write`. |

Lo que **no** cambia: las tablas (`membership_plans`, `membership_requests`, `members`), los datos ya cargados, la
retención de datos personales y el tema «Socios» del formulario de contacto.

### Cómo volver a mostrarla

1. En `src/config/secciones.ts`, quita `'socios'` de `HIDDEN_SECTIONS` (deja `socios` en `SECTION_PATHS`).
2. En `src/components/admin/nav.ts`, vuelve a poner la pestaña como primera de «Comunidad»:
   `{ href: '/admin/socios', label: 'Socios', permission: 'members:write' }`, y quítala de `OUT_OF_MENU` en
   `tests/unit/admin-nav.test.ts` y en `tests/e2e/panel-navegacion.spec.ts` (ahí, el grupo Comunidad vuelve a
   abrir Socios: revisa sus pestañas esperadas).
3. Antes de publicar, en el panel revisa los planes (Socios → Planes), los textos de la página (Textos →
   «Hazte socio») y los datos de transferencia (Configuración).
4. `pnpm check`, `pnpm test` y las e2e de `socios.spec.ts`, `club.spec.ts`, `portada.spec.ts` y
   `secciones.spec.ts`, que vuelven a correr solas.
