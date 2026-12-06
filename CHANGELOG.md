# Cambios

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/).

## [Sin publicar]

### Ficha del partido más simple; Facebook apagado en el panel

- La ficha del partido tiene un solo botón principal: «Resultado rápido» («Corregir resultado» si ya terminó).
  Ya no ofrece «Iniciar en vivo» ni la carga con nómina y eventos (siguen en sus direcciones).
- En Inicio y en la lista de partidos, «Cargar resultado» / «Corregir resultado» también llevan a «Resultado
  rápido» (salvo en partidos entre dos rivales, que van a la carga completa).
- Muestra solo la tarjeta del momento: el afiche (publicación e historia) antes del partido y el resultado
  final (historia) después, con su vista previa al abrir la ficha (se dibuja en segundo plano al guardar),
  «Descargar», «Compartir» y el texto sugerido. «Editar datos del partido» y «Estado, anular y eliminar» van
  plegados.
- Las tarjetas para redes anteriores (próximo partido, resultado, gol, jornada…) ya no se ofrecen en el panel
  (ficha, Inicio, lista de partidos ni al programar una jornada). Siguen existiendo para el Open Graph.
- Publicar o programar en Facebook queda apagado: no se ve en el panel y la tarea `tick` no publica nada
  (`src/config/panel.ts`). El código y las tablas se conservan; cómo reactivarlo, en
  `docs/integraciones/facebook.md`.

### Anular un resultado sin goles registrados

- La ficha de un partido finalizado sin eventos ofrece «Anular resultado» (con confirmación): borra el marcador,
  los penales y la forma de definición, lo deja «Programado» y queda en la actividad. La foto de la tarjeta y el
  álbum se conservan. Con goles o tarjetas registrados el botón no aparece.
- «Eliminar partido» ya no falla si el partido tiene álbum o foto de tarjeta: el álbum queda sin partido y sin
  publicar (no se borra). Con una crónica enlazada, avisa con un mensaje claro.
- Corrige los chequeos de «tiene eventos» y «tiene nómina» al editar o eliminar un partido: daban siempre falso
  (`matches.id` sin su tabla dentro de un `exists`).

### P6 «Resultado final» solo para historias, y fase como lista

- La P6 se publica solo en historias (9:16): la ficha del partido y «Resultado rápido» ofrecen solo esa
  descarga (el 4:5 responde 404). Distribución nueva: la foto desde arriba hasta el 70 %, con el fundido a
  negro del 58 % al 70 % y solo un degradado suave detrás del título y la serie; la cara al 38 % (si el
  encuadre no alcanza, la foto baja y su borde se funde a negro); un poco más de brillo y
  contraste; debajo, escudos y marcador, fecha y cancha, y auspiciadores hasta el 87 %, sin huecos. Con
  pocos auspiciadores, los logos crecen.
- Al crear o editar un partido, la fase se elige de una lista (Fecha N, Octavos de final, Cuartos de final,
  Semifinal, Final, Final campeón general); se sigue guardando en `round_label`. Un rótulo escrito antes a mano
  se conserva como opción.
- «Resultado rápido» trae el crédito «BF click Fotos» la primera vez; después, el último usado.

### Resultado rápido y tarjeta «Resultado final» (P6)

- «Resultado rápido» en la ficha del partido (`/admin/partidos/<id>/resultado-rapido`), pensado para el celular:
  marcador, penales solo si quedó empatado, foto opcional con punto focal (tocar la foto) y zoom de 1,0 a 1,6
  (1,2 por defecto) y crédito con el último usado. Al guardar, el partido queda finalizado con el marcador fijo
  (`score_locked`), sin exigir nómina, goles ni cierre; la consola en vivo, la nómina y los eventos no cambian.
  La foto queda con su encuadre y crédito en el álbum del partido (si no tiene, se crea uno en borrador).
- Plantilla nueva `foto` (`/api/share/foto/<partido>/<formato>`), en 4:5 y 9:16 y en JPEG: foto en blanco y
  negro con fundidos (en 9:16, 15 % de entrada y 25 % de degradado del título), marcador entre los escudos y
  «PENALES 4 – 3» debajo si hubo. La foto termina en negro total antes de los escudos (el marcador va siempre
  sobre negro liso) y, con foto, escudos y marcador van grandes, cerca de la versión sin foto. Sin foto, o con una marcada «contiene menores», sale la variante sin foto.
  En la ficha del partido terminado: vista previa, descargas y el texto sugerido con «Foto: [crédito]».
- Migración `0011` (solo aditiva): `matches.card_photo_media_id`, nullable, con `ON DELETE SET NULL`.

### Afiche «Próximo partido» (P4) para la liguilla

- Plantilla nueva `afiche` (`/api/share/afiche/<partido>/<formato>`): fondo ilustrado fijo
  (`docs/diseno/plantillas/`, escalado con `node scripts/run.mjs afiche-fondos` a `src/assets/cards/`), título
  en Anton (OFL) y datos en Barlow Condensed, en 4:5 y 9:16 y en JPEG. Zonas del plan de jornadas (§5.3) en
  `src/features/share/lib/zones.ts`; cada texto se mide con los anchos reales de la fuente y siempre cabe.
- Fase desde el rótulo del partido (vacío, no se muestra), serie, rival con su escudo en blanco, día, hora,
  cancha y hasta 8 auspiciadores activos en blanco.
- En la ficha del partido (programado): «Afiche próximo partido», con vista previa, descarga y «Compartir» de los
  dos formatos y el texto sugerido para copiar. Sin migraciones.
- Historia (9:16): el área segura llega al 87 % (13 % arriba y 13 % abajo); escudos, datos y auspiciadores más
  grandes. La cancha nunca se corta con «…»: la línea de datos achica la letra y, si no basta, pasa a dos líneas.

### Respaldos sin «Killed» por escrituras pendientes

- El kernel de la VM tiene un tope absoluto de páginas sucias (`deploy/sysctl-cachorros.conf`: 16 MB para
  empezar a escribir, 48 MB como máximo). Con miles de imágenes, la restauración (y la prueba de respaldos del
  CI) llenaba de escrituras pendientes el límite de 192 MB de `ops`. En una VM ya preparada se aplica a mano
  (`docs/despliegue.md`, «Memoria del contenedor `ops`»).

### Escudo del club sin disco

- El escudo del club va directo sobre el negro (encabezado, pie y demás secciones oscuras); los rivales conservan
  el disco blanco. Nuevo campo opcional «Escudo para fondo claro» en la ficha del club propio (migración `0010`,
  solo aditiva).
- Las tarjetas con disco blanco (resultado, gol, resultados y noticias) usan esa versión y se renuevan al subirla.

### Redes — Matchday y publicación en Facebook

- «Próximo partido» con la plantilla matchday del club (`docs/diseno/`): «MATCHDAY», tres paneles de fotos
  (grises, color y velo naranja; sin fotos, los degradados del club), «POWERED BY» con el auspiciador y el pie
  con escudos, «VS», cancha, hora, fecha y local o visita. «Programación del fin de semana» en grilla por serie,
  con las mismas fuentes (Bebas Neue y Barlow Condensed, OFL). Los nombres de los rivales nunca se cortan.
- Naranja oficial del club `#f27405` en `tokens.css`.
- Las 3 fotos del matchday se eligen en Configuración → Facebook (nunca fotos con menores) y se pueden cambiar
  para un post en la publicación manual, con vista previa (migración `0006`, solo aditiva).
- Publicación en la página de Facebook vía Graph API: programación automática (día y hora configurables),
  resultados opcionales y botón «Publicar en Facebook» en cada partido, con vista previa y texto editable.
  Cola idempotente con reintentos desde `tick` (migración `0005`, ADR 0009). Guía en
  `docs/integraciones/facebook.md`.

### Fase 2b — Noticias, historia, configuración, usuarios y SEO

- Noticias: editor de texto enriquecido (Tiptap) con lista blanca de nodos, fotos de la biblioteca y videos
  detrás de una fachada; borradores con autoguardado, vista previa, programación, destacada, categorías y
  dirección editable con redirección 301. Sitio: listado con filtros y paginación, detalle, compartir y RSS.
- Tarea `tick` (`GET /api/cron/tick`) que publica las noticias programadas.
- Historia: línea de tiempo con filtro por década y anclas por año, títulos, salón de la fama y camisetas,
  administrados desde el panel. Textos de páginas editables.
- Configuración del club por secciones: contacto y avisos, redes, dirección y mapa, datos bancarios, portada,
  serie destacada y buscadores.
- Usuarios: invitar y desactivar administradores, cambiar la contraseña, cerrar sesiones y verificación en dos
  pasos (TOTP con código QR y códigos de respaldo; migración `0003`). «Actividad» muestra la auditoría con filtros.
- SEO base generado en runtime desde `SITE_URL`: canonical, Open Graph, JSON-LD (`SportsTeam`, `WebSite`,
  `BreadcrumbList`, `NewsArticle`, `SportsEvent`), `sitemap.xml` y `robots.txt`; `noindex` fuera de producción.
- Inicio del panel con los partidos de la semana, lo que falta por cargar y accesos rápidos.
- La página 404 lleva el encabezado y el pie del sitio, también en las páginas de detalle.

### Fase 2a — Panel deportivo y secciones de partidos y plantel

- Base del panel (shell móvil, listas, formulario genérico, avisos, confirmaciones) y biblioteca de medios.
- Catálogos deportivos, partidos y «Programar jornada», carga de resultados y tablas de posiciones.
- Sitio: Partidos (fixture, detalle, posiciones, goleadores, `.ics`), Plantel y fichas de jugadores, con la
  compuerta única para menores de edad.
- 404 y 301 reales en las páginas de detalle, resueltos en `proxy.ts` (ADR 0008).

### Fase 1 — Modelo de datos, seed, sistema de diseño y portada

- Modelo de datos completo (52 tablas): deporte, contenido, club y comunidad y biblioteca de medios, con sus
  restricciones y unicidades, y la vista de estadísticas `v_player_season_stats`.
- Reglas de dominio como lógica pura y probada: marcador derivado, tabla calculada, reloj del partido, cuenta
  regresiva en `America/Santiago` e `isMinor`. Formatos chilenos (fechas, CLP, teléfonos, RUT) y slugs.
- Núcleo del pipeline de imágenes con sharp (master, variantes WebP, LQIP, rasterizado de SVG) y `<ClubImage>`.
- `pnpm db:seed` (idempotente, determinista, con fechas relativas a hoy y opción `--en-vivo`) y
  `pnpm content:pending`, que regenera `docs/pendientes-contenido.md`.
- Sistema de diseño: tokens con el naranja del escudo y test de contraste, componentes base, de partidos y de
  contenido, íconos propios de fútbol y la página `/admin/sistema-de-diseno`.
- Layout público (encabezado, barra inferior con la hoja «Más», pie) y portada completa con los datos del seed,
  legible sin JavaScript; páginas «Próximamente» para las secciones que vienen.
- `pnpm lighthouse` para medir la portada en móvil.

### Fase 0 — Cimientos

- Proyecto Next.js 16 (App Router, Cache Components, `output: 'standalone'`) con TypeScript estricto y Tailwind v4.
- Calidad: Biome, lefthook, commitlint y Renovate (con antigüedad mínima de 7 días para nuevas versiones).
- Variables de entorno validadas al arrancar, con mensajes en español; logs en JSON con pino; `GET /api/health`.
- PostgreSQL 18 + Drizzle: primera migración (tablas de Better Auth, `audit_log`, `site_settings`, `ops_runs`) y
  rol restringido para la app.
- Panel: login, cierre de sesión y recuperación de contraseña por correo; layout `/admin` protegido; permisos en
  código; `pnpm admin:create`.
- Pruebas unitarias, de integración (PostgreSQL real) y e2e (Playwright + axe) a 360 px y 1280 px.
- `Dockerfile` multi-stage y CI en GitHub Actions (lint, tipos, pruebas, build sin base de datos, imagen).
- `AGENTS.md`, `CLAUDE.md`, ADRs 0001–0006 y README inicial.
