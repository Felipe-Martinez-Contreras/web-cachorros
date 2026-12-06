# Plan: rediseño de Jornadas (programación, resultado y tarjetas)

Estado: **borrador aprobado en general; se ejecuta completo después de la temporada 2026.** Las respuestas a las
preguntas abiertas están en §10 y la vía rápida para la liguilla (dos PR chicos, sin migraciones grandes), en §11.
Fecha: diciembre de 2026.

Alcance: cómo se programan los partidos, cómo se carga el resultado y cómo se generan las tarjetas para redes.
**Fuera de alcance:** la integración con Facebook/Instagram (`src/features/social-publishing/`, ADR 0009) y las
demás plantillas (P1, P2, P3, P5, recortes de jugador). Este plan no las cambia: el modelo de plantillas queda
preparado para sumarlas después.

Este plan cambia decisiones de la especificación (7.3 «Modo en vivo», 2.6 / ADR 0005 «tiempo real», 2.8
«plantillas»). Por la regla 1 de `AGENTS.md`, el primer PR de código es un ADR (ver §6) que debe aprobarse antes.

---

## 0. Lo que existe hoy (punto de partida)

### Modelo (`src/db/schema/sport.ts`)

| Pieza | Hoy | Problema para el nuevo flujo |
|---|---|---|
| `seasons` | Una por año, `is_current` único. | Sirve tal cual. |
| `competitions` | Por temporada, `kind` (`liga`, `copa`, …), `points_win` / `points_draw`. | No tiene fases: no hay ruedas, liguilla ni final general. |
| `series` | Editables, `sort_order`, `contains_minors`. | El orden de juego de la jornada sale de `sort_order` global; no se puede decir qué series juegan cada fase (la Juvenil juega una sola rueda). |
| `matches` | Un partido por serie. `round_number` + `round_label` (texto libre), `home/away_score`, `home/away_penalties`, `resolution`, `status`, `period`, `period_started_at`, `score_locked`, `share_version`, `album_id`. | La fase es texto libre; no hay jornada como entidad; el marcador «se deriva de los eventos» salvo `score_locked`. |
| Jornada | **No existe como tabla.** Se arma al vuelo: partidos del club el mismo día de Santiago contra el mismo rival, clave `AAAA-MM-DD_<rivalId>` (`src/features/share/lib/jornada.ts`). | En la liguilla dos series pueden jugar el mismo día contra el mismo rival en partidos que no son una jornada; y una jornada no tiene fase propia. |
| `match_events`, `match_lineups` | Goles, tarjetas, cambios y nómina; idempotencia con `client_event_id`. | Nadie los carga: el flujo los exige y por eso no hay resultados. |
| `standings_tables` / `standings_rows` | Tabla por competencia + serie + `group_label`, modo `manual` (default) o `calculada` (`src/features/standings/compute.ts`). | No distingue rueda ni liguilla; no hay tabla general (suma de series). |
| `media_assets` | `focal_x`, `focal_y`, `focal_zoom` (1–2,5), `contains_minors`, `minors_consent_confirmed_at`, `credit`. | Sirve tal cual para la foto de la tarjeta. |
| `albums` | `match_id`, `contains_minors` con confirmación (`albums_minors_consent_check`). | Sirve para «la foto queda en la galería del partido». |
| `sponsors` | `logo_media_id`, `is_active`, vigencia (`isSponsorVisible()`). | Sirve tal cual para la franja de auspiciadores. |

### Flujo actual del panel (`src/app/admin/(panel)/partidos/`)

- `page.tsx`: lista **partido por partido** (filtros Por jugar / Jugados / Todos), más «Jornadas próximas»
  agrupadas al vuelo con «Descargar tarjeta» y «Publicar en Facebook».
- `jornada/page.tsx` + `programarJornada` (`src/features/matches/actions.ts:172`): asistente que crea en un paso
  los partidos de varias series contra el mismo rival. **Se reutiliza** (es casi lo que se pide).
- `[id]/resultado/page.tsx` + `ResultLoader` (`src/features/matches/components/result-loader.tsx`): nómina →
  eventos de gol y tarjetas → cierre (`finalizarPartido`). **Es el cuello de botella: se reemplaza.**
- `[id]/en-vivo/page.tsx` + `LiveConsole`, `use-console-queue.ts`, `lib/offline-queue.ts`,
  `console-actions.ts`, acciones `cambiarPeriodo`, `agregarEvento`, `deshacerUltimoEvento`, `editarEvento`,
  `suspenderPartido`: la consola minuto a minuto. **Se elimina.**
- `jornadas/[clave]/page.tsx`: tarjeta «Jornada» (matchday) con elección de series y fotos, y Facebook.
  **Queda como está** (la usa Facebook; ver §5.6).

### Tarjetas (`src/features/share/`)

- `render.tsx`: Satori (`next/og`) con plantillas `resultado`, `proximo`, `gol`, `programacion`, `resultados`,
  `jornada`, `noticia`; fuentes TTF en `src/assets/fonts/og/` (Archivo, Bebas Neue, Barlow Condensed). **No hay
  Anton.**
- `images.ts`: la foto se trata con sharp **antes** de Satori (`treatMatchdayPhoto`, `images.ts:199`: recorte
  con `focalCrop()`, gris, `normalise` y contraste) porque Satori no tiene filtros. `whiteLogo()` pasa un logo
  a blanco (y ya resuelve los logos sin transparencia).
- `crest-card.ts`: escudos sin disco y monocromo (`card_crest_style`: `blanco`, `grises`).
- Caché por versión en disco (`getShareImage`, `shareCachePath`), cola de 1 (`runHeavy`), revisión de diseño
  (`DESIGN_REVISION`), `CardPreview` («Ver imagen» si no está en caché) y `ShareCards` (descarga y Web Share).
- `SHARE_FORMATS` ya tiene `vertical` (1080×1350, 4:5) e `historia` (1080×1920, 9:16).

### Páginas públicas

- Portada: `getMatchday()` (`src/features/matches/queries.ts:192`: en vivo → próximo de la serie destacada con
  «también hoy» → último resultado) y `getMatchCenter()` con polling en vivo (`useLivePolling`,
  `/api/live/*`).
- `/partidos` (calendario por serie, `getFixture`), `/partidos/[slug]` (`getMatchDetail`: eventos y nómina),
  `/partidos/posiciones` (`getStandings`), `/partidos/goleadores` (sección oculta).

### Menores

- `assertPublishableMedia()` (`src/features/media/guards.ts:11`) rechaza **toda** imagen marcada «contiene
  menores» para cualquier uso visible, aunque tenga la autorización confirmada.
- La galería pública filtra esas fotos (`src/features/gallery/queries.ts:42`) y un álbum con menores no se
  publica sin confirmación.
- Los jugadores menores salen solo con nombre e inicial, sin foto (6.3).

---

## 1. Modelo de datos

Todo con migraciones **expand/contract**: primero se agregan tablas y columnas *nullable*, se rellenan y el
código escribe en ambos lados; en un PR posterior (ya desplegado lo anterior) se ponen `NOT NULL` y se quita lo
viejo. Ninguna migración borra datos.

### 1.1 Fases de una competencia (`competition_stages`) — nueva

Cada competencia de cada temporada se divide en fases, configuradas en el panel una vez al año. Nada del
formato ANFA queda en el código: el código conoce solo dos **formatos** de fase.

```text
competition_stages
  id
  competition_id      → competitions (restrict)
  name                text        «Primera rueda», «Segunda rueda», «Liguilla», «Final campeón general», «Copa»
  format              stage_format  'liga' | 'eliminacion'
  legs                smallint    1 | 2 (solo eliminación): partido único o llave de ida y vuelta
  tie_rule            stage_tie_rule  'penales_en_vuelta' (default) | 'gol_de_visita_y_penales' | 'mejor_campana'
  jornada_mode        stage_jornada_mode  'todas_las_series' | 'por_serie'
  counts_for_general  boolean     suma a la tabla general (suma de todas las series)
  planned_rounds      smallint    nullable: 11 en 2026 (solo informativo y para sugerir la fecha)
  sort_order          integer
  unique (competition_id, name)
```

- `format = 'liga'`: todos contra todos por fechas; sus partidos **suman a la tabla** de la serie (y a la
  general si `counts_for_general`). Un empate es empate.
- `format = 'eliminacion'`: **no suma a ninguna tabla**. Con `legs = 1`, partido único y un empate exige
  penales. Con `legs = 2` (copas regionales), la **llave** es de ida y vuelta: se decide por el **marcador
  global** y, si el global queda igualado, por `tie_rule` (por defecto, penales al final de la vuelta). La ida
  puede terminar empatada sin penales.
- `jornada_mode` decide cómo se agrupa: `todas_las_series` (fase regular: un día, un rival, varias series) o
  `por_serie` (liguilla, finales y copas: cada partido es su propia jornada).

### 1.2 Series de cada fase (`stage_series`) — nueva

```text
stage_series
  stage_id     → competition_stages (cascade)
  series_id    → series (restrict)
  play_order   smallint   orden dentro de la jornada (Tercera 1, Segunda 2, Senior 35 3, Honor 4)
  counts_for_general boolean  default true (permite dejar fuera a una serie de la suma)
  primary key (stage_id, series_id)
```

Así la Juvenil aparece solo en la rueda que juega y en su liguilla, y el orden de juego se fija por fase (no
por el `sort_order` global de las series, que sigue rigiendo el menú del sitio).

### 1.3 Ejemplo: configuración 2026

| Competencia | Fase | Formato | Jornada | Suma general | Series |
|---|---|---|---|---|---|
| Campeonato ANFA 2026 (3/1/0) | Primera rueda (11 fechas) | liga | todas las series | sí | Tercera, Segunda, Senior 35, Honor, Juvenil* |
| | Segunda rueda (11 fechas) | liga | todas las series | sí | Tercera, Segunda, Senior 35, Honor (Juvenil*) |
| | Final campeón general | eliminacion | (pregunta 3) | no | (pregunta 3) |
| | Liguilla | eliminacion | por serie | no | las cinco |
| Copa de Campeones 2026 | Copa | eliminacion, ida y vuelta (`legs = 2`) | por serie | no | Senior 50 (u Honor, o Senior 35) |
| Copa Senior 50 (ya cargada) | Copa | según sus partidos (informe en seco) | por serie | no | Senior 50 — se conserva |

\* En qué rueda juega la Juvenil y si suma a la general son preguntas abiertas (§9, preguntas 2 y 3).

### 1.4 Ronda estructurada en el partido

Reemplaza el texto libre `round_label`:

```text
matches
  + stage_id      → competition_stages (restrict)   nullable en el expand, NOT NULL en el contract
  + round         match_round  'fecha' | 'octavos_de_final' | 'cuartos_de_final' | 'semifinal' | 'final'
  ~ round_number  (existe) solo con round = 'fecha': Fecha 5
  + matchday_id   → matchdays (restrict)            nullable en el expand
  + leg           match_leg   'unico' | 'ida' | 'vuelta'   default 'unico'
  + tie_first_leg_id → matches (restrict) nullable: la vuelta apunta a su ida (forma la llave)
  - round_label   se conserva en el expand; se borra en el contract
```

- La etiqueta visible se **calcula** (`roundLabel(stage, round, roundNumber)`, función pura con prueba
  unitaria): «Fecha 5», «Cuartos de final», «Semifinal», «Final», y para una fase `final_general` de una sola
  ronda, el nombre de la fase («Final campeón general»).
- Restricción: `round = 'fecha'` ⇔ `round_number IS NOT NULL`. Una fase `liga` solo admite `fecha`; una
  `eliminacion`, las rondas de eliminación (se valida en la acción, porque el formato está en otra tabla).
- El enum `match_round` es genérico de fútbol (no de ANFA 2026): si otro año hay octavos, ya está.
- **Llaves de dos partidos:** en una fase con `legs = 2`, cada ronda tiene una ida (`leg = 'ida'`) y una vuelta
  (`leg = 'vuelta'`, `tie_first_leg_id` = la ida; mismo rival y misma ronda, condición invertida). El marcador
  global es una función pura `tieAggregate(ida, vuelta)` (con prueba unitaria) y la etiqueta suma la vuelta:
  «Cuartos de final · Ida», «Cuartos de final · Vuelta». Los penales de la llave se guardan en la vuelta
  (`home/away_penalties`) y solo se aceptan si el global queda igualado. Restricción: `leg = 'vuelta'` ⇔
  `tie_first_leg_id IS NOT NULL`.

### 1.5 La jornada como entidad (`matchdays`) — nueva

```text
matchdays
  id
  stage_id      → competition_stages (restrict)
  round         match_round
  round_number  smallint nullable
  play_date     date            día de Santiago
  rival_id      → teams (restrict)
  venue_id      → venues (restrict) nullable
  club_side     club_side       local / visita
  slug          text unique     «2026-03-14-fecha-5-vs-rival» (para el sitio, si se quiere página de jornada)
  share_version integer
  timestamps
```

- En `todas_las_series`, una jornada tiene un partido por serie de la fase. En `por_serie`, exactamente uno.
  **La misma pantalla** sirve para ambos (es una lista de 1 o N partidos).
- Cada partido conserva su `kickoff_at` (cada serie tiene su hora), sus equipos y su cancha: así todo lo que
  hoy lee `matches` (sitio, Facebook, tarjetas actuales, sitemap) sigue funcionando sin cambios. La jornada es
  la fuente al programar y editar, y la acción mantiene sincronizados rival, cancha y condición en sus partidos
  (dentro de la misma transacción).
- La clave al vuelo `AAAA-MM-DD_<rivalId>` **se mantiene** para Facebook (no se toca su código). En la fase
  regular coincide con la jornada; en la liguilla no se usa.

### 1.6 Resultado: solo marcador y penales

- `home_score` / `away_score` pasan a ser **el dato** (dejan de derivarse de los eventos). `score_locked` deja
  de usarse (se borra en el contract).
- Penales: se reutilizan `home_penalties` / `away_penalties` y `resolution = 'penales'`. Nueva restricción
  (agregada `NOT VALID` y validada después de revisar los datos):
  `(home_penalties IS NULL) = (away_penalties IS NULL)` y, si hay penales, `home_score = away_score` y
  `home_penalties <> away_penalties`.
- En una fase `eliminacion` de partido único, guardar un empate sin penales se rechaza con un mensaje claro.
  En una llave de ida y vuelta, la ida admite empate; la vuelta exige penales solo si el **global** queda
  igualado (y la restricción de penales compara el global, no el partido: se valida en la acción).
- `walkover` y `secretaria` siguen disponibles (bajo «Más opciones»).
- `status`: se usan `programado`, `finalizado`, `postergado`, `suspendido`, `cancelado`. `en_vivo` y `period` /
  `period_started_at` dejan de escribirse (el valor del enum no se borra: PostgreSQL no lo permite sin
  recrearlo y no hace falta).
- Concurrencia (2–3 administradores): el formulario envía el `updated_at` que leyó; si cambió, se rechaza con
  «Otra persona guardó este resultado recién. Revisa y vuelve a guardar».

### 1.7 Posiciones

- `standings_tables` gana `stage_id` (nullable en el expand; único `(stage_id, series_id, group_label)`). Una
  tabla es de una serie en una fase `liga`.
- **Tabla general** de una fase: no se guarda; se **calcula** sumando, por equipo, los puntos (y PJ, PG, PE,
  PP, GF, GC) de las tablas de las series con `counts_for_general`. Función pura `generalStandings()` con
  pruebas. El desempate de la general es pregunta abierta (§9, pregunta 4).
- Modo `calculada` (desde resultados): filtra por `stage_id` de formato `liga`. Los partidos de liguilla y copa
  quedan fuera por construcción.
- Default para 2026: **manual** (pregunta 1: el club solo carga sus propios partidos; los resultados entre
  rivales, que la tabla necesita, no los tiene nadie en el panel).

### 1.8 Plantillas de tarjetas (`card_templates`, `card_template_backgrounds`) — nuevas

```text
card_templates
  id
  key          text unique     'p4-afiche' | 'p6-foto' (luego P1, P2, …)
  name         text            «Afiche: próximo partido», «Foto completa: resultado final»
  purpose      card_purpose    'proximo' | 'resultado'
  is_active    boolean
  revision     integer         sube al cambiar un fondo: cambia la URL de la tarjeta

card_template_backgrounds
  template_id  → card_templates (cascade)
  format       text            'vertical' | 'historia'
  media_id     → media_assets (restrict)   nullable: P6 usa lienzo negro
  primary key (template_id, format)
```

- **Las zonas viven en el código** (`src/features/share/templates/p4-afiche.ts`, `p6-foto.ts`): son parte del
  diseño, se revisan en un PR y tienen pruebas (dentro del lienzo, sin solaparse, área segura de la historia).
  Los **fondos** sí se suben desde el panel. Si el equipo de redes debe poder mover zonas sin un PR, es la
  pregunta 13.
- El registro de plantillas es un objeto tipado `{ key, purpose, formats, zones, render }`: sumar P1, P2, …
  después es agregar un archivo y una fila.

### 1.9 Foto de la tarjeta de resultado

- `matches` gana `card_photo_media_id` → `media_assets` (nullable). El punto focal y el zoom ya están en
  `media_assets` (`focal_x`, `focal_y`, `focal_zoom`; el rango 1,0–1,6 se limita en el formulario).
- El crédito ya está en `media_assets.credit`.
- La foto entra al álbum del partido (`albums.match_id`; si no existe, se crea en borrador con el título del
  partido) como un `album_item`.

### 1.10 Migraciones (orden)

1. **0011 expand:** enums `stage_format`, `stage_jornada_mode`, `match_round`, `card_purpose`; tablas
   `competition_stages`, `stage_series`, `matchdays`, `card_templates`, `card_template_backgrounds`; columnas
   nullable `matches.stage_id`, `matches.round`, `matches.matchday_id`, `matches.card_photo_media_id`,
   `standings_tables.stage_id`; restricción de penales `NOT VALID`; índices de cada FK.
2. **Relleno** (script idempotente `node scripts/run.mjs backfill-jornadas [--aplicar]`, con informe en seco
   primero): ver §2.
3. **0012 contract** (un PR aparte, cuando el relleno se verificó en producción): `NOT NULL` en
   `matches.stage_id`, `matches.round` y `standings_tables.stage_id`; `VALIDATE CONSTRAINT` de penales; borrar
   `matches.round_label` y `matches.score_locked`.

---

## 2. Qué pasa con los datos actuales

| Dato | Destino |
|---|---|
| Competencias existentes | Cada una recibe **una fase** con su mismo nombre: formato `liga` si tiene tablas o partidos con «Fecha N»; `eliminacion` si todas sus rondas son de eliminación. Todas las series que tienen partidos en ella entran a `stage_series`. |
| **Copa Senior 50** | Se conserva completa: competencia, partidos, resultados y tablas. Recibe su fase «Copa» con el formato que corresponda a sus partidos (el informe en seco lo muestra antes de aplicar). No se borra ni se renombra nada. |
| `round_label` | Se interpreta: `Fecha 5` / `F5` / `5ª fecha` → `round = 'fecha'`, `round_number = 5`; «Cuartos», «Semi», «Final» → su ronda. Lo que no se pueda interpretar queda en el informe en seco para decidir a mano (y se copia a `notes` antes del contract). |
| Jornadas | Se crean `matchdays` agrupando los partidos del club por fase + día de Santiago + rival (la misma regla de `groupJornadas`). Los partidos «entre rivales» (`club_side = 'ninguno'`) no llevan jornada. |
| `match_events` | **Se conservan** sin cambios, en modo solo lectura (nadie escribe). **Se ocultan en todas las páginas** (pregunta 19) y se borran en el contract, con exportación previa a CSV en el respaldo. La vista `v_player_season_stats` y `player_stat_adjustments` siguen como están. |
| `match_lineups` | Igual: solo lectura, oculta en el sitio; se exporta a CSV y se borra en el contract. |
| Marcadores | No cambian: el marcador guardado ya es el oficial (derivado o fijado a mano). |
| `score_locked`, `period`, `period_started_at` | Dejan de usarse; `score_locked` se borra en el contract. `period` queda (lo lee el código de Facebook vía los DTO) y se fija en `terminado` al cargar un resultado. |
| Partidos `en_vivo` al desplegar | El informe los lista; la acción de resultado los deja en `finalizado` al guardar. |
| Tablas de posiciones | Reciben el `stage_id` de la fase de su competencia (la única, en los datos actuales). |
| Consola, nómina, eventos (pantallas) | Se borra el código del panel (§3.7). Las tablas se borran en el contract (PR 13), después de exportarlas a CSV dentro del respaldo (pregunta 19). |

---

## 3. Panel: pantallas

Principio: **celular primero**, todo con `EntityForm` / `FormBody`, una acción por pantalla, y lo poco usado
bajo `<details>`. Los permisos no cambian (`sport:write` para la configuración anual, `matches:write` para
jornadas y resultados, nuevo `cards:write` para plantillas y fondos, que por defecto tiene `admin`).

El menú (`src/components/admin/nav.ts`) mantiene el grupo «Jornadas»; sus pestañas pasan a ser
**Jornadas** (`/admin/partidos`), **Liguilla** (`/admin/partidos/liguilla`) y **Plantillas**
(`/admin/plantillas`). «Temporada → Competencias» gana las fases.

### 3.1 Temporada y competencias (una vez al año)

`/admin/competencias/[id]`: la competencia y, debajo, sus fases. «Duplicar la configuración del año anterior»
copia competencias, fases y series de la temporada previa a la actual (nombres con el año nuevo).

```text
┌─────────────────────────────────────────────┐
│ ← Competencias                              │
│ Campeonato ANFA 2026                        │
│ Temporada 2026 · Puntos 3 / 1 / 0  [Editar] │
├─────────────────────────────────────────────┤
│ Fases                           [+ Agregar] │
│ ┌─────────────────────────────────────────┐ │
│ │ 1  Primera rueda                        │ │
│ │    Liga · 11 fechas · suma a la general │ │
│ │    Tercera › Segunda › Senior 35 ›      │ │
│ │    Honor · Juvenil                      │ │
│ │                      [▲][▼] [Editar]    │ │
│ ├─────────────────────────────────────────┤ │
│ │ 2  Segunda rueda                        │ │
│ │    Liga · 11 fechas · suma a la general │ │
│ │    Tercera › Segunda › Senior 35 › Honor│ │
│ ├─────────────────────────────────────────┤ │
│ │ 3  Final campeón general                │ │
│ │    Eliminación · partido único          │ │
│ ├─────────────────────────────────────────┤ │
│ │ 4  Liguilla                             │ │
│ │    Eliminación · cada serie por su lado │ │
│ └─────────────────────────────────────────┘ │
└─────────────────────────────────────────────┘

Editar fase
  Nombre          [Primera rueda          ]
  Formato         (•) Liga, por fechas  ( ) Eliminación directa
  Cómo se juega   (•) Todas las series el mismo día contra el mismo club
                  ( ) Cada serie por su lado
  Fechas          [11]
  Suma a la tabla general  [✓]
  Series (en orden de juego)
    [✓] Tercera     [▲][▼]
    [✓] Segunda     [▲][▼]
    [✓] Senior 35   [▲][▼]
    [✓] Honor       [▲][▼]
    [✓] Juvenil     [▲][▼]   [✓] suma a la general
    [ ] Senior 50
                                   [Guardar]
```

Una fase con partidos no cambia de formato (se avisa por qué).

### 3.2 Jornadas (lista principal) y programar una jornada de fase regular

`/admin/partidos` deja de listar partido por partido: lista **jornadas**. Una jornada regular es una fila con sus
series; una de liguilla es una fila con una serie.

```text
┌─────────────────────────────────────────────┐
│ Jornadas            [+ Programar jornada]   │
│ [Por jugar ▾] [Fase: todas ▾] [2026 ▾]      │
├─────────────────────────────────────────────┤
│ FALTA EL RESULTADO                          │
│ ┌─────────────────────────────────────────┐ │
│ │ Fecha 5 · sáb 14 mar · vs Rival FC      │ │
│ │ Local · Estadio Municipal               │ │
│ │ Tercera – · Segunda – · Sr35 – · Honor –│ │
│ │              [Cargar resultado]         │ │
│ └─────────────────────────────────────────┘ │
│ PRÓXIMAS                                    │
│ ┌─────────────────────────────────────────┐ │
│ │ Fecha 6 · sáb 21 mar · vs Otro Club     │ │
│ │ Visita · Cancha Otro Club               │ │
│ │ 4 series · desde 10:00                  │ │
│ │                    [Editar] [Tarjetas]  │ │
│ ├─────────────────────────────────────────┤ │
│ │ Cuartos de final · Segunda              │ │
│ │ dom 5 oct 15:30 · vs Club X             │ │
│ │                    [Editar] [Tarjetas]  │ │
│ └─────────────────────────────────────────┘ │
└─────────────────────────────────────────────┘
```

`/admin/partidos/jornada` (se reutiliza `MatchdayForm` y `programarJornada`, ahora con fase y ronda
estructuradas):

```text
┌─────────────────────────────────────────────┐
│ ← Jornadas                                  │
│ Programar jornada                           │
├─────────────────────────────────────────────┤
│ Fase       [Campeonato ANFA · Primera rueda▾]│
│ Fecha N°   [ 5 ]   (sugerida: la siguiente) │
│ Día        [sáb 14-03-2026]                 │
│ Rival      [Rival FC                    ▾]  │
│ Condición  (•) Local  ( ) Visita            │
│ Cancha     [Estadio Municipal           ▾]  │
├─────────────────────────────────────────────┤
│ Series (orden de juego de la fase)          │
│ [✓] Tercera     [10:00]                     │
│ [✓] Segunda     [11:45]                     │
│ [✓] Senior 35   [13:30]                     │
│ [✓] Honor       [15:30]                     │
│ [ ] Juvenil     [     ]  (no juega esta fase)│
├─────────────────────────────────────────────┤
│                     [Programar jornada]     │
└─────────────────────────────────────────────┘
```

- Las series y su orden salen de `stage_series`; la hora, del último partido de cada serie (como hoy).
- Si la fase es `por_serie`, la misma pantalla muestra **una** serie (un selector) y las rondas de eliminación
  en vez de «Fecha N°». Es la misma pantalla y el mismo componente.
- Editar una jornada cambia rival, cancha y condición en todos sus partidos; la hora y el estado
  (postergado, suspendido) se editan por serie.
- La pantalla «Un partido» (`/admin/partidos/nuevo`) queda para amistosos y casos sueltos (crea una jornada
  `por_serie`).

### 3.3 Cruces de la liguilla

`/admin/partidos/liguilla`: una pestaña por serie. Por serie se ve el camino del club (cuartos → semifinal →
final), con un botón para programar la ronda siguiente cuando la anterior se ganó. Los cruces se crean a mano.

```text
┌─────────────────────────────────────────────┐
│ Liguilla 2026                               │
│ [Tercera][Segunda][Sr35][Honor][Juvenil]    │
├─────────────────────────────────────────────┤
│ Segunda                                     │
│ Clasificó: 2.º primera rueda (dato a mano)  │
│                                             │
│ CUARTOS DE FINAL                            │
│ ┌─────────────────────────────────────────┐ │
│ │ vs Club X · Local                       │ │
│ │ dom 5 oct · 15:30 · Estadio Municipal   │ │
│ │ 1 – 1  (penales 4 – 3)  ✓ Pasó          │ │
│ └─────────────────────────────────────────┘ │
│ SEMIFINAL                                   │
│ ┌─────────────────────────────────────────┐ │
│ │ Rival     [Club Y                    ▾] │ │
│ │ Condición (•) Local ( ) Visita          │ │
│ │ Día [12-10-2026]  Hora [16:00]          │ │
│ │ Cancha    [Estadio Municipal         ▾] │ │
│ │                      [Programar cruce]  │ │
│ └─────────────────────────────────────────┘ │
│ FINAL                                       │
│   Se programa cuando se gane la semifinal.  │
├─────────────────────────────────────────────┤
│ Honor: eliminado en cuartos (0 – 2 vs Z).   │
└─────────────────────────────────────────────┘
```

- En una copa de ida y vuelta, cada ronda muestra la ida y la vuelta juntas con el **global** («Global 3 – 2»),
  y la vuelta se programa desde la ida (mismo rival, condición invertida).
- «Eliminado» se calcula: la serie perdió un partido de la fase `eliminacion` (por marcador o por penales), o
  perdió la llave por el global (o por la regla de desempate de la llave).
  Con eso el afiche P4 deja de ofrecerse para esa serie.
- La final del campeón general se programa desde aquí también, en su propia sección (depende de la
  pregunta 3).
- Solo se cargan los cruces del club (pregunta 6: un cuadro completo con los cruces entre rivales es opcional).

### 3.4 Cargar el resultado y hacer la tarjeta (celular)

Es la pantalla clave. `/admin/partidos/jornadas/[id]/resultado`. Una sola acción del servidor
(`guardarResultadoJornada`) guarda los marcadores, los penales, la foto y su encuadre, la agrega al álbum y
deja las tarjetas listas.

```text
┌───────────────────────────────┐
│ ← Jornadas                    │
│ Fecha 5 · vs Rival FC         │
│ sáb 14 mar · Local            │
├───────────────────────────────┤
│ TERCERA                       │
│ Cachorros [ 2 ] – [ 1 ] Rival │
│ SEGUNDA                       │
│ Cachorros [ 0 ] – [ 0 ] Rival │
│ SENIOR 35                     │
│ Cachorros [   ] – [   ] Rival │
│ HONOR                         │
│ Cachorros [ 3 ] – [ 2 ] Rival │
│ ▸ Más opciones (postergado,   │
│   suspendido, walkover)       │
├───────────────────────────────┤
│ FOTO PARA LA TARJETA (Honor ▾)│
│ [ Subir foto ]                │
│ ┌───────────────────────────┐ │
│ │   vista previa en B/N     │ │
│ │        ✚ ← toca la cara   │ │
│ └───────────────────────────┘ │
│ Zoom  1.0 ──●───── 1.6  (1.2) │
│ Crédito [Juan Pérez        ]  │
├───────────────────────────────┤
│     [ Guardar resultado ]     │
└───────────────────────────────┘
```

En una jornada de liguilla (una serie), la misma pantalla tiene un solo marcador y, si el marcador queda
empatado, aparece la fila de penales sin otro paso:

```text
│ CUARTOS DE FINAL · SEGUNDA    │
│ Cachorros [ 1 ] – [ 1 ] Club X│
│ Penales   [ 4 ] – [ 3 ]       │
```

Detalles:

- Teclado numérico (`inputmode="numeric"`), campos grandes; una serie sin marcador queda sin resultado
  (no se guarda 0 – 0 por omisión).
- La foto se elige con el selector de archivos (el fotógrafo la manda como documento: el celular la tiene en
  calidad original). `prepareImage()` la reduce en el navegador a 2560 px de lado mayor antes de subirla
  (≈1 MB en vez de 6–10 MB por datos móviles; §5.4 explica por qué alcanza). La subida va por
  `POST /api/admin/media` como todas, mientras se escriben los marcadores.
- **Vista previa instantánea en el navegador**: la foto con `filter: grayscale(1) contrast(…)` y los fundidos
  en CSS, recortada con las mismas cuentas que el servidor (`focalCrop` es puro y se comparte). Tocar la foto
  fija el punto focal; el control desliza el zoom. Nada se dibuja en el servidor hasta guardar.
- El crédito se rellena con el último usado.
- Al guardar: marcadores y penales → `status = 'finalizado'`, `period = 'terminado'`, sube `share_version`;
  la foto queda con su encuadre en `media_assets`, en el álbum del partido y en `card_photo_media_id`; se
  invalidan los tags y, en `after()`, se dibujan las dos tarjetas en la cola (`runHeavy`) para que la descarga
  sea inmediata.
- Después de guardar, la misma pantalla muestra la tarjeta y la exportación (§3.6).

### 3.5 Plantillas y fondos

`/admin/plantillas`: una tarjeta por plantilla, con sus dos formatos.

```text
┌─────────────────────────────────────────────┐
│ Plantillas                                  │
├─────────────────────────────────────────────┤
│ Afiche · Próximo partido (P4)     Activa    │
│ ┌──────────┐ ┌──────┐                       │
│ │ 4:5      │ │ 9:16 │                       │
│ │ [fondo]  │ │[fondo│                       │
│ │          │ │  ]   │                       │
│ └──────────┘ └──────┘                       │
│ [Cambiar fondo 4:5] [Cambiar fondo 9:16]    │
│ [✓] Ver zonas    Datos de ejemplo [Final ▾] │
├─────────────────────────────────────────────┤
│ Foto completa · Resultado final (P6) Activa │
│ Lienzo negro (sin fondo que subir)          │
│ [✓] Ver zonas    Foto de ejemplo [elegir]   │
└─────────────────────────────────────────────┘
```

- «Cambiar fondo» sube una imagen (biblioteca de medios) y avisa si su proporción no es la del formato (la
  9:16 de 941×1672 se escala a 1080×1920: se acepta con un aviso suave si la diferencia es < 2 %).
- Al subir un fondo, la plantilla sube su `revision` (URL nueva, caché nueva).
- «Ver zonas» dibuja los rectángulos con su nombre sobre la vista previa (`?zonas=1`, solo para el panel, con
  sesión; nunca en la URL pública).
- Los fondos iniciales son `p4-afiche_4x5_v1.png` y `p4-afiche_9x16_v1.png` (hoy en `docs/plantillas/`, sin
  commitear; pregunta 18); el seed los cargará cuando estén en el repositorio.

### 3.6 Exportar

En la jornada (próximo partido) y después de guardar el resultado:

```text
┌───────────────────────────────┐
│ [ vista previa 4:5 ]          │
│ [Descargar 4:5] [Descargar 9:16]
│ [Compartir…]  (Web Share)     │
│ Texto sugerido          [Copiar]
│ ┌───────────────────────────┐ │
│ │ RESULTADO FINAL ⚽         │ │
│ │ Cuartos de final · Segunda│ │
│ │ Cachorros 1 – 1 Club X    │ │
│ │ (penales 4 – 3)           │ │
│ │ Foto: Juan Pérez          │ │
│ └───────────────────────────┘ │
└───────────────────────────────┘
```

Se reutilizan `ShareCards`, `ShareFileButton` y `CardPreview`. El texto sugerido sale de los mismos DTO que la
tarjeta (`captionFor(template, data)`, puro, con pruebas).

### 3.7 Lo que se borra del panel

- `/admin/partidos/[id]/en-vivo` (consola), `/admin/partidos/[id]/resultado` (pasa a redirigir con 301 a la
  pantalla de la jornada).
- Componentes: `live-console.tsx`, `result-loader.tsx`, `use-console-queue.ts`, `live-minute.tsx`; y
  `lib/offline-queue.ts` y `lib/client-id.ts` si no les queda otro uso (se verifica con una búsqueda en el
  PR). `lib/match-clock.ts` se queda: lo usan la cronología antigua y las tarjetas actuales.
- Acciones: `guardarNomina`, `copiarNominaAnterior`, `agregarEvento`, `eliminarEvento`, `editarEvento`,
  `deshacerUltimoEvento`, `cambiarPeriodo`, `suspenderPartido` (suspender pasa a «Más opciones» del
  resultado), `finalizarPartido`, y `console-actions.ts`.
- En el sitio: `/api/live/current` y `/api/live/[matchId]`, `useLivePolling`, `LiveMatch`, la parte en vivo de
  `MatchCenterBoard` y la regla del service worker para `/api/live` (`SW_RULES`). La e2e y las pruebas de
  carga de en vivo se quitan con ellos.
- La tarjeta «¡Gol!» deja de ofrecerse (depende de los eventos); la ruta pública sigue respondiendo para las
  URL ya compartidas mientras exista la plantilla (no la usa Facebook).

---

## 4. Páginas públicas

| Página | Cambio |
|---|---|
| Portada: `getMatchday()` | Desaparece el caso «en vivo». «Próximo» muestra la **jornada** completa (todas sus series con su hora, el rival, la cancha y la fase), no un partido más «también hoy». «Último resultado» muestra la última jornada con los marcadores de todas sus series. Con jornadas `por_serie` (liguilla), cada una es una tarjeta. |
| Portada: centro de partidos | Sin polling: pestañas por serie con último resultado, próximo y siguiente; cuenta regresiva en el cliente (como hoy). La fase estructurada reemplaza a `round_label`. |
| `/partidos/[slug]` | Encabezado con la fase calculada («Cuartos de final · Segunda»), marcador y «Penales 4 – 3». Si el partido tiene foto de tarjeta o álbum, la foto. La cronología y la nómina se muestran solo si hay datos antiguos. Enlace «Toda la jornada» con los demás partidos del día en la fase regular. |
| `/partidos` (calendario) | Agrupado por **jornada** (una fila por jornada con los resultados de cada serie), con filtro por fase. La liguilla, por serie y ronda. El `.ics` sigue saliendo por partido. |
| `/partidos/posiciones` | Pestañas por **fase `liga`** (Primera rueda, Segunda rueda) y por serie, más «General» (la suma). La liguilla no es tabla: un resumen del camino de cada serie («Segunda: cuartos ✓ · semifinal…»). |
| Goleadores | Sigue oculta. Sin eventos nuevos solo sumaría ajustes manuales: se propone dejarla oculta indefinidamente. |
| Sitemap, JSON-LD | `SportsEvent` sigue por partido; el nombre usa la fase calculada. |

Cache tags: se agregan `matchdays()` y `stages()` en `src/lib/cache-tags.ts`; guardar un resultado invalida
`matches`, la tabla de su serie y fase, y `matchdays`.

---

## 5. Cómo se generan las tarjetas

### 5.1 Reparto de trabajo: sharp prepara, Satori compone

Satori (`next/og`) no tiene filtros (no hace blanco y negro ni autocontraste) y su soporte de máscaras es
limitado; resvg pinta bien degradados lineales y posiciones absolutas. La regla ya probada en este proyecto
(`treatMatchdayPhoto`) es la correcta y se extiende:

| Paso | Dónde | Detalle |
|---|---|---|
| Fondo P4 | sharp, **una vez al subirlo** | Se escala a 1080×1350 y 1080×1920 con zoom 1,02 centrado y se guarda como JPEG de calidad 90 en la caché de la plantilla (por `revision`). Satori lo recibe ya del tamaño exacto. |
| Foto P6 | sharp, por tarjeta | Recorte con `focalCrop()` a la proporción de la zona de foto (4:5 → 1080×770; 9:16 → 1080×979, zonas revisadas en el #39), con el punto focal a la altura pedida del **lienzo** convertida a la zona (4:5: (0,32 − 0,06) / 0,57 ≈ 0,46; 9:16: (0,28 − 0,08) / 0,51 ≈ 0,39), zoom 1,0–1,6; gris; `normalise({lower: 1, upper: 99})` (autocontraste); y **los fundidos se queman en la foto** (multiplicar por una rampa: de 0 a 1 en el 30 % superior en 4:5 y el 15 % en 9:16; de 1 a 0 desde la mitad del alto, en curva, hasta negro total al pie, antes de los escudos). Como el lienzo es negro, fundir a negro en la foto es idéntico a fundir con transparencia, y evita depender de máscaras en Satori. |
| Escudo rival | sharp (se reutiliza `crest-card.ts`) | Siempre en un color (estilo `blanco`), sin importar `card_crest_style`. El del club, a color. |
| Auspiciadores | sharp (se reutiliza `whiteLogo()`) | Cada logo activo y vigente a blanco; cacheado por `media_id` + `updated_at`. |
| Composición | Satori | Fondo o lienzo negro, la foto, el degradado oscuro del 30 % superior (`linear-gradient` en un `div`), los textos en sus zonas, los escudos, el marcador, la etiqueta naranja `#F26B1D` y la franja de auspiciadores repartida parejo (`justify-content: space-evenly`, misma altura óptica, con `crestScale()` como en el sitio). |
| Salida | sharp | PNG de resvg → **JPEG** calidad 88 (mozjpeg, 4:4:4 para que el naranja y el texto no se manchen). |

**Conclusión:** Satori basta para la composición; el blanco y negro, el autocontraste, los fundidos y el punto
focal se hacen con sharp antes. No hace falta ninguna dependencia nueva.

### 5.2 Texto que cabe siempre

- Fuentes nuevas en `src/assets/fonts/og/`: **Anton** (OFL) para títulos; Barlow Condensed (ya está) para los
  datos. Se agregan a `FONT_FILES` y al `outputFileTracingIncludes` que ya cubre la carpeta.
- `fitText(text, zone, font)`: tamaño máximo que cabe en el ancho y el alto de la zona (una o dos líneas
  según la zona), con los **anchos reales de los glifos** leídos de la tabla `hmtx` del TTF (un lector mínimo
  en `lib/font-metrics.ts`, sin dependencias) en vez de los promedios de `CHAR_EM`. Prueba unitaria: para
  nombres reales largos («Deportivo Unión San Rafael de Sagrada Familia»), ninguna medida supera su zona.
- Texto en mayúsculas; los nombres de rivales usan `short_name` y solo si no cabe se achica.

### 5.3 Zonas (en % del lienzo `[x, y, ancho, alto]`)

**P4 Afiche** (fondo centrado, zoom 1,02; título y fase oscuros sobre el papel; el resto claro sobre negro):

| Zona | 4:5 | 9:16 |
|---|---|---|
| titulo | 8, 2.5, 84, 8.5 | 6, 14, 88, 8 |
| fase | 8, 11.5, 84, 5 | 6, 22.3, 88, 3.5 |
| escudos | 6, 70, 88, 12 | 6, 63, 88, 10.5 |
| serie | 30, 83, 40, 3.5 | 30, 74.5, 40, 3 |
| datos (fecha, hora, cancha) | 6, 87.5, 88, 4.5 | 6, 78.3, 88, 4.2 |
| auspiciadores | 6, 92.5, 88, 4.5 | 6, 83, 88, **4** (termina en 87 %) |

Revisado contra los fondos `p4-afiche_*_v1.png`: 1122×1402 (proporción 0,800) y 941×1672 (0,563), ambos
dentro del 0,1 % del formato. El negro liso empieza en ≈ 64,5 % (4:5) y ≈ 62,2 % (9:16); los rayos naranjos
empiezan en ≈ 18,4 % y ≈ 26,3 %. El título y la fase caben en el papel sin tocar los rayos (la fase de la
historia termina en 25,8 %: queda medio punto de aire), y todo lo claro cae sobre el negro.

> Decidido (pregunta 11): en la historia P4, los auspiciadores tenían **3,5 de alto** y terminaban en el 82 %.
> **Revisado en el #38:** el área segura inferior pasa al 87 % (13 % arriba y 13 % abajo); escudos, datos y
> auspiciadores crecen (la franja queda de 4 de alto y termina en el 87 %).
>
> **Línea de datos (P4 y P6):** la cancha nunca se corta con «…». Se prueba en una línea con la fecha larga y
> luego con la corta; si no cabe, se achica la letra; y si tampoco, pasa a dos líneas (fecha y hora / cancha).

**P6 Foto completa** (lienzo negro, todo el texto claro):

| Zona | 4:5 | 9:16 |
|---|---|---|
| foto | 0, 6, 100, 57 | 0, 8, 100, 51 |
| titulo | 6, 5, 88, 12 | 6, 13.5, 88, 8 |
| serie | 6, 18, 40, 3.5 | 6, 22, 40, 2.8 |
| **fase (propuesta)** | **48, 18, 46, 3.5** | **48, 22, 46, 2.8** |
| escudos (+ marcador y penales) | 6, 64, 88, 15 | 6, 60, 88, 13 |
| datos | 6, 80.5, 88, 4.5 | 6, 75, 88, 4.2 |
| auspiciadores | 6, 88, 88, 8 | 6, 81.5, 88, 5 |

> **Revisado en el #39:** la foto termina (ya en negro total) antes de la zona de escudos, con un fundido
> inferior en curva desde la mitad de la foto: el marcador va siempre sobre negro liso. Con foto, escudos y
> marcador crecen hasta parecerse a la versión sin foto. En 9:16, la fase lleva una sombra oscura cuando hay
> foto (queda donde termina el degradado del 25 %).

- **Fase en P6:** en la misma línea que la etiqueta de serie, alineada a la derecha, en Barlow Condensed
  claro («CUARTOS DE FINAL»). Así la línea se lee «[SEGUNDA] ········ CUARTOS DE FINAL», no compite con el
  título y no necesita una fila más. En la fase regular dice «FECHA 5». En una llave de ida y vuelta dice
  «CUARTOS · IDA» o «CUARTOS · VUELTA» (en P4 y en P6).
- **Global en la vuelta (P6):** bajo el marcador, «GLOBAL 3 – 2»; si además hubo penales, una sola línea
  «GLOBAL 3 – 3 · PENALES 4 – 3» (se achica con `fitText` antes de pasar a dos líneas).
- **Marcador y penales:** dentro de la zona de escudos; el escudo local a la izquierda, el rival a la derecha,
  y al centro el marcador (70 % del alto de la zona) con «PENALES 4 – 3» debajo (30 %). Sin penales, el
  marcador se centra en toda la altura.
- En la historia 9:16 nada importante queda sobre el 13 % ni bajo el 87 %: lo comprueba una prueba unitaria
  sobre las zonas (todas salvo `foto`).

> ⚠ (Con las zonas originales; las actuales están arriba.) En la historia P6, el punto focal va a 0,28 del
> lienzo, que dentro de la foto es 0,18 de su alto: queda
> **dentro** del fundido de entrada (el 30 % superior de la foto) y además bajo el degradado oscuro del 30 %
> superior del lienzo. La cara saldría oscurecida (≈ 40 % con una rampa lineal). En 4:5 no pasa (0,325 está
> justo después del fundido). **Decidido (pregunta 12):** en 9:16, fundido de entrada del 15 % y degradado del
> título hasta el 25 %.

### 5.4 Calidad de la foto

La foto llega reducida a 2560×1707 (3:2). Recorte más chico que se pide (zoom 1,6):

- 4:5, zona 1080×770: recorte de ≈ 1497×1067 → se reduce (×0,72), sin pérdida.
- 9:16, zona 1080×979: recorte de ≈ 1177×1067 → se reduce (×0,92), sin pérdida aun a zoom 1,6.

Alcanza con la subida actual de 2560 px: no conviene guardar el original de 18 MP (6–10 MB por foto en el
disco de la VM y en el celular por datos móviles). Si se quiere margen, la alternativa es subir estas fotos a
3456 px de lado mayor (≈ 2,5 MB): queda como opción, no como plan.

### 5.5 Tiempos y peso (estimados para la e2-micro; se miden en el PR)

| Paso | Tiempo |
|---|---|
| Subida desde el celular (≈ 1 MB, 4G) | 2–5 s, en paralelo mientras se escriben los marcadores |
| Procesar la subida (variantes WebP actuales) | 1–2 s (ya ocurre hoy) |
| Guardar el resultado (transacción) | < 300 ms |
| Foto P6 tratada con sharp | 0,4–0,8 s por formato |
| Composición Satori + resvg | 1–2,5 s por formato (más en 9:16) |
| JPEG final | 0,1–0,2 s |
| **Total por tarjeta** | **≈ 2–3,5 s**; las dos, ≈ 5–7 s en segundo plano después de guardar (`after()` + `runHeavy`) |

| Tarjeta | Peso esperado (JPEG 88) |
|---|---|
| P6 4:5 | 300–500 KB |
| P6 9:16 | 400–650 KB |
| P4 4:5 (ilustración con textura) | 450–750 KB |
| P4 9:16 | 550–900 KB |

Memoria máxima: ≈ 120 MB durante un dibujo (dentro de los 512 MB de la app; la cola de 1 evita picos
simultáneos). Las tarjetas se guardan en `SHARE_CACHE_DIR` por versión (`share_version` del partido +
`revision` de la plantilla + encuadre de la foto + revisión de auspiciadores), y se borran las versiones viejas
como hoy.

### 5.6 Convivencia con lo actual

- P4 y P6 son plantillas **nuevas** (`afiche`, `foto` en `SHARE_TEMPLATES`) con sus propias URL
  `/api/share/afiche/<matchId>/<formato>?v=` y `/api/share/foto/<matchId>/<formato>?v=`.
- Las plantillas actuales (`proximo`, `resultado`, `jornada`, `programacion`, `resultados`) **no se tocan**:
  las usa Facebook (`social_publications.kind`) y este plan no cambia esa integración. El panel deja de
  ofrecer su descarga (la reemplazan P4 y P6), salvo la tarjeta «Jornada» de la fase regular, que sigue
  siendo la de «próximo» para una jornada de varias series.
- `og:image` de los partidos sigue con `matchOgImage` (1200×630) hasta decidir otra cosa.

### 5.7 Menores en las fotos

Hoy: una foto marcada «contiene menores» no se usa en nada visible (`assertPublishableMedia`), aunque tenga la
autorización confirmada. Los juveniles pueden salir en las fotos de sus partidos, así que la regla actual
dejaría a la Juvenil sin P6. Propuesta, sin romper la protección:

1. **Marcado automático:** toda foto subida para un partido de una serie con `contains_minors` (Juvenil) se
   marca «contiene menores» y no se puede desmarcar desde esa pantalla.
2. **Mientras el club no adopte una política** (default, igual que hoy): esas fotos no se publican. La P6 de
   la Juvenil sale en su **variante sin foto** (escudos y marcador grandes sobre negro, con un fondo de la
   plantilla si se sube uno). La foto igual queda en el álbum del partido, oculta al público.
3. **Cuando el club confirme que tiene las autorizaciones** (pregunta 10), un ajuste nuevo
   `site_settings.minors_photo_policy = 'con_autorizacion'` permite usar una foto con menores **solo** si tiene
   `minors_consent_confirmed_at` (ya existe y se exige al marcarla) y **solo** en la P6 y en el álbum del
   partido. Nunca en fichas de jugadores ni junto a un nombre: la P6 no lleva nombres, y la regla de 6.3
   (`toPublicPlayerRef`) no cambia.
4. `assertPublishableMedia(tx, id, field, { use: 'tarjeta' | 'galeria' | 'general' })`: el único lugar donde
   se decide, con pruebas de integración para cada combinación (política × marca × autorización × uso).
5. La descarga de una P6 con foto de menores queda auditada (`audit(… 'tarjeta.descargar', { menores: true })`).

---

## 6. PR en orden

Cada PR es desplegable solo, con `pnpm check`, unitarias, integración y e2e de lo que toca en verde, y deja el
sitio funcionando aunque el siguiente no llegue nunca.

| # | PR | Contenido | Pruebas |
|---|---|---|---|
| 1 | `docs(adr): resultado solo marcador y fin del modo en vivo` | ADR 0010 (reemplaza 7.3 y la parte en vivo de ADR 0005) y ADR 0011 (fases, jornadas y plantillas con fondo). Ajustes a `ESPECIFICACION.md` 2.8, 5.3, 7.3, 7.4, 8. **Requiere aprobación.** | — |
| 2 | `feat(db): fases, jornadas y plantillas (expand)` | Migración 0011, tipos Drizzle, `roundLabel()`, relleno con informe en seco. El código escribe ambos lados (`round_label` y `round`). Nada visible cambia. | Unitarias de `roundLabel` y del intérprete de `round_label`; integración del relleno (idempotente, Copa Senior 50 intacta). |
| 3 | `feat(competencias): fases de la competencia` | Pantalla 3.1, duplicar configuración anual, `stage_series`. | Integración de las acciones (orden, formato bloqueado con partidos); e2e de configurar 2026 en 360 y 1280. |
| 4 | `feat(jornadas): lista y programación por jornada` | Pantalla 3.2: lista de jornadas, programar y editar con fase estructurada (`programarJornada` ampliada). | Integración (rival/cancha sincronizados, liguilla de una serie); e2e del flujo. |
| 5 | `feat(resultados): marcador y penales en un paso` | Pantalla 3.4 **sin foto**: `guardarResultadoJornada`, penales, concurrencia, «Más opciones». `/resultado` viejo redirige. | Unitarias de reglas (penales solo en empate y eliminación); integración (idempotencia, `updated_at`); e2e en celular: cargar 4 series en < 30 s de prueba. |
| 6 | `refactor(partidos): retira consola en vivo, nómina y eventos` | Borra lo de §3.7 (panel, `/api/live`, polling, regla del SW). Tablas intactas; el detalle muestra lo antiguo en solo lectura. | Se quitan sus e2e; `sw.test.ts` y `csp.spec.ts` siguen en verde; e2e del detalle con datos antiguos. |
| 7 | `feat(liguilla): cruces por serie` | Pantalla 3.3, estado «eliminado», final del campeón general. | Unitarias de «eliminado» (marcador y penales); integración; e2e. |
| 8 | `feat(posiciones): por rueda y tabla general` | `standings_tables.stage_id` en el panel, `generalStandings()`, página pública con pestañas. | Unitarias de la suma y el desempate; integración de `calculada` con liguilla excluida; e2e sin JS. |
| 9 | `feat(sitio): jornadas en la portada, el calendario y el detalle` | §4. | e2e de portada, calendario y detalle (360/1280, sin JS, axe); Lighthouse. |
| 10 | `feat(tarjetas): motor de plantillas y afiche P4` | Tablas de plantillas en uso, pantalla 3.5, fondos, Anton, `fitText`, `font-metrics`, zonas, «ver zonas», P4 en 4:5 y 9:16, exportación 3.6. | Unitarias de zonas (área segura, dentro del lienzo), `fitText` y `captionFor`; integración de la versión; e2e de descarga; capturas de referencia de cada formato. |
| 11 | `feat(tarjetas): resultado P6 con foto` | Foto en la pantalla 3.4 (vista previa en el navegador, punto focal, zoom, crédito), álbum del partido, P6 con y sin foto, dibujo en `after()`. | Unitarias del recorte y de la rampa de fundido; integración (una acción guarda todo; foto en el álbum); e2e en celular con una foto de 5184×3456. |
| 12 | `feat(medios): fotos de juveniles en la tarjeta` | §5.7 según la respuesta a la pregunta 10. | Integración de la matriz de `assertPublishableMedia`; e2e de que la galería pública sigue sin mostrarlas con la política por defecto. |
| 13 | `chore(db): contract de jornadas` | Migración 0012: `NOT NULL`, validar penales, borrar `round_label` y `score_locked`. Solo cuando 2–12 llevan una semana en producción. | Integración de restricciones; `drizzle-kit check`. |

Los PR 3 y 4 pueden ir en cualquier orden; el 10 no depende del 5–9 y puede adelantarse si urge el afiche
para la liguilla.

---

## 7. Qué se reutiliza, qué cambia, qué se borra (resumen)

| Se reutiliza | Cambia | Se borra |
|---|---|---|
| `seasons`, `competitions`, `series`, `teams`, `venues`, `sponsors`, `albums`, `media_assets` (focal y zoom) | `matches` (fase, ronda, jornada, foto; marcador como dato) | Consola en vivo y su cola offline |
| `programarJornada` y `MatchdayForm` (ampliados) | `standings_tables` (por fase) y la tabla general | `ResultLoader` (nómina, eventos y cierre) |
| `focalCrop`, el tratamiento B/N de `treatMatchdayPhoto`, `whiteLogo`, `crest-card` monocromo, `crestScale` | Lista del panel: jornadas en vez de partidos | `/api/live/*`, `useLivePolling`, `LiveMatch` |
| `runHeavy`, la caché por versión, `CardPreview`, `ShareCards`, Web Share | `getMatchday`, `getMatchCenter`, calendario, detalle, posiciones | Descarga de «¡Gol!» en el panel |
| `prepareImage` y `POST /api/admin/media` | `assertPublishableMedia` (con uso) | `round_label`, `score_locked` (en el contract) |
| Plantillas actuales y todo Facebook (sin cambios) | | **No** se borran `match_events` ni `match_lineups` |

---

## 8. Riesgos

- **Relleno de `round_label`:** textos inesperados. Mitigación: informe en seco y decisión a mano antes de aplicar.
- **Facebook lee los partidos:** el texto sugerido de Facebook (`social-publishing/lib/caption.ts`) y las
  tarjetas actuales (`share/dto.ts`, `queries.ts`, `render.tsx`) leen `roundLabel`. El plan no cambia columnas
  que usen hasta el contract; ahí el DTO compartido pasa a llenar `roundLabel` con `roundLabel()` (mismo campo,
  mismo tipo), sin tocar la integración. Si eso cuenta como «tocar Facebook», se deja `round_label` como
  columna calculada (pregunta 17).
- **CPU de la e2-micro:** dos tarjetas por resultado, en la cola de 1 y en segundo plano; nunca al abrir una
  página (como `isShareImageCached`).
- **Fotos de menores:** el default no cambia nada; solo una decisión explícita del club lo abre.

---

## 9. Preguntas abiertas

1. **Tablas de posiciones:** el club carga solo sus partidos; una tabla calculada necesita también los
   resultados entre rivales. ¿Seguimos con tablas **manuales** (copiadas de la ANFA) por serie y rueda, y la
   general calculada como su suma? (default propuesto). ¿O alguien cargará todos los resultados de la fecha?
2. **Juvenil:** ¿en qué rueda juega en 2026 (primera o segunda)? ¿Sus puntos suman a la tabla general?
3. **Final del campeón general:** ¿qué series la juegan? ¿Es una jornada completa (todas las series, gana quien
   suma más puntos) o un solo partido de Honor? ¿Puede haber penales? ¿Lleva tarjetas P4/P6?
4. **Desempates:** en la tabla de serie (¿diferencia de gol, goles a favor, partido entre ellos?) y en la
   general (¿qué pasa si dos clubes suman lo mismo?).
5. **Clasificación a la liguilla:** si un club queda entre los 4 primeros en las dos ruedas, ¿quién ocupa el
   cupo que sobra? (Solo importa si el sitio debe mostrar los clasificados; los cruces son manuales igual.)
6. **Cuadro de la liguilla:** ¿basta con el camino del club por serie, o el sitio debe mostrar el cuadro
   completo con los cruces entre rivales?
7. **Copa de Campeones:** ¿formato 2026 (liga o eliminación, qué serie)? Y la Copa Senior 50 actual: ¿de qué
   temporada es y fue por grupos o por eliminación? (Lo mostrará el informe en seco, pero conviene saberlo.)
8. **P6 en la fase regular:** una jornada tiene 4–5 partidos y una foto. ¿Se hace **una P6 por serie** (cada
   una con su foto opcional), o solo la de una serie elegida (default propuesto: Honor, con la opción de hacer
   las demás)?
9. **P4 fuera de la liguilla:** ¿se usa también en la final general y en la copa? ¿En la fase regular sigue
   la tarjeta «Jornada» actual?
10. **Menores:** ¿el club tiene (o tendrá) autorizaciones escritas de los apoderados para publicar fotos de los
    juveniles? Sin eso, la P6 de la Juvenil sale sin foto.
11. **Zona de auspiciadores en la historia P4:** termina en el 82,3 %. ¿La bajamos a 3,5 de alto (termina en
    el 82 %)?
12. **Cara en la historia P6:** a 0,28 del lienzo queda dentro del fundido de entrada y bajo el degradado del
    título. ¿Acortamos el fundido a 15 % y el degradado a 25 %, o bajamos la cara a 0,36?
13. **Zonas:** ¿basta con que vivan en el código (cambio por PR, con «ver zonas» para medir), o el equipo de
    redes debe poder moverlas desde el panel?
14. **Walkover y secretaría:** ¿se siguen dando en la ANFA? Si no, salen de «Más opciones».
15. **Postergaciones:** si una serie de la jornada se posterga, ¿sigue en la misma jornada con otra fecha
    (default) o pasa a una jornada propia?
16. **Crédito de la foto:** ¿siempre el mismo fotógrafo (se rellena solo) o varios? ¿«Foto: Nombre» o
    «Foto: @usuario»?
17. **Facebook:** confirma que puede seguir con sus plantillas actuales mientras tanto, y que cambiar cómo su
    DTO arma la etiqueta de la ronda (no su integración) está permitido.
18. **Fondos P4:** están en tu copia local en `docs/plantillas/` (no en `docs/diseno/plantillas/`) y sin
    commitear; pesan 2,6 y 2,5 MB. ¿Los agrego al repositorio en `docs/diseno/plantillas/` (para que el seed
    los cargue), o quedan fuera y se suben solo desde el panel?
19. **Datos antiguos de eventos y nómina:** ¿se siguen mostrando en el detalle de los partidos antiguos, o se
    ocultan para que todos los partidos se vean iguales?
20. **Auspiciadores en las tarjetas:** son «todos los activos». Con muchos logos la franja se vuelve ilegible:
    ¿hay un máximo (por ejemplo 8) o un orden de prioridad (`tier`)?

---

## 10. Respuestas (diciembre de 2026)

| # | Respuesta | Efecto en el plan |
|---|---|---|
| 1 | Tablas **manuales** por serie y rueda (hoy no hay acceso a los resultados entre rivales; quizás más adelante con la ANFA). La general se calcula como su suma. | §1.7 tal cual: modo `manual` por defecto, `generalStandings()` suma. |
| 2 | La Juvenil jugó la **segunda rueda** de 2026 y sus puntos **suman** a la general. | §1.3: Juvenil solo en `stage_series` de la segunda rueda (y su liguilla), con `counts_for_general = true`. |
| 3 | La final del campeón general es una **jornada completa** (Tercera, Segunda, Juvenil, Senior 35 y Honor contra el mismo club). **Pendiente:** cómo se define el ganador. | Fase propia con `jornada_mode = 'todas_las_series'`; la regla del ganador queda como `[DECIDIR]` hasta confirmarla. |
| 4 | **Pendiente** hasta revisar el reglamento ANFA. Mientras tanto: diferencia de gol y después goles a favor, **configurable**. | Lista ordenada de criterios por competencia (`tiebreakers`, default `['diferencia_gol', 'goles_a_favor']`), con `[VERIFICAR: reglamento ANFA]`. |
| 5 | Si un club ya clasificó por la primera rueda, su cupo de la segunda pasa **al siguiente de la tabla de la segunda rueda**. Los cruces siguen siendo manuales. | Solo informativo (lista de clasificados); no automatiza cruces. |
| 6 | Liguilla: **solo el camino del club** en cada serie. | §3.3 tal cual. |
| 7 | Las copas regionales son de **eliminación directa a ida y vuelta**: llaves de dos partidos (ronda + ida/vuelta) con marcador global y regla de desempate configurable (penales en la vuelta por defecto). La Copa Senior 50 ya cargada se conserva. | §1.1 (`legs`, `tie_rule`), §1.3, §1.4 (`leg`, `tie_first_leg_id`, `tieAggregate()`), §1.6, §3.3 (global por ronda), §5.3 («CUARTOS · IDA» / «CUARTOS · VUELTA» y global en la P6 de la vuelta). |
| 8 | Fase regular: **una P6 por serie**, con foto opcional en cada una. | §3.4: el selector de foto es por serie (una foto opcional por partido). |
| 9 | El afiche P4 se usa **hasta el final del campeonato** (liguilla, final general y copas) y **reemplaza a la tarjeta «Jornada»** actual en la descarga del panel. Facebook sigue con sus plantillas. | §5.6: el panel deja de ofrecer la descarga de «Jornada»; su plantilla queda solo para Facebook. |
| 10 | Los juveniles **pueden salir en la P6, solo con la autorización confirmada**. | §5.7 punto 3 es el comportamiento acordado (`con_autorizacion`), limitado a la P6 y al álbum del partido. |
| 11 | Auspiciadores en la historia P4: **3,5 de alto**. | §5.3 corregido. Revisado después: área segura hasta el 87 % y franja de 4 (#38). |
| 12 | Historia P6: **fundido de entrada de 15 %** y **degradado de 25 %**. | §5.3 corregido. |
| 13 | **Zonas en el código.** | §1.8 tal cual (sin editor de zonas). |
| 14 | Walkover y secretaría **se mantienen**. | «Más opciones» los conserva. |
| 15 | Las postergaciones son casi siempre de la jornada completa: **«Postergar jornada»** es la acción principal; por serie queda como opción. | §3.2: acción de jornada; la de un partido bajo «Más opciones». |
| 16 | Crédito: **siempre el mismo fotógrafo**; se rellena con el último usado. Formato «Foto: Nombre». | §3.4 tal cual; el texto sugerido usa «Foto: Nombre». |
| 17 | Sí: se puede cambiar cómo el DTO de Facebook arma la etiqueta de la ronda. | §8: en el contract, el DTO usa `roundLabel()`; no hace falta columna calculada. |
| 18 | Los fondos van en `docs/diseno/plantillas/`. | Se agregan en la vía rápida (§11, PR A). |
| 19 | Datos antiguos de eventos y nómina: el sitio no se ha oficializado, así que **se ocultan en todas las páginas** para que todos los partidos se vean iguales. Las tablas **se borran en el contract**, con una **exportación previa a CSV** en el respaldo. | §2 y §6: el PR 6 oculta la cronología y la nómina del detalle; el PR 13 exporta `match_events` y `match_lineups` a CSV dentro del respaldo cifrado y luego las borra (también `v_player_season_stats` y lo que dependa). |
| 20 | Auspiciadores: **todos los activos, máximo 8**. | Franja con `slice(0, 8)` en el orden actual de los auspiciadores. |

**Pendientes:** la 3 (cómo se define el ganador de la final general) y la 4 (desempates del reglamento ANFA).

## 11. Vía rápida para la liguilla (diciembre de 2026)

La liguilla empieza probablemente el martes 8 de diciembre. Antes del plan completo van **dos PR chicos**, sin
migraciones grandes y sin borrar nada (ni la consola en vivo, ni la nómina, ni los eventos); por eso no
requieren ADR. El plan completo (§6) se ejecuta después de la temporada y absorberá estas piezas.

| PR | Contenido |
|---|---|
| A — Afiche P4 «Próximo partido» | Fondos fijos en `docs/diseno/plantillas/`, plantilla nueva en `src/features/share` con las zonas de §5.3, Anton + Barlow Condensed, 4:5 y 9:16. Datos del partido tal como existe: fase desde `round_label` (vacío → no se muestra), serie, rival con escudo en un color, fecha, hora, cancha y hasta 8 auspiciadores activos en blanco. En la ficha del partido: «Afiche próximo partido» con vista previa, descarga y texto sugerido. |
| B — Resultado rápido + P6 | En la ficha del partido, «Resultado rápido» para el celular: marcador, penales (solo si hay empate), foto opcional con punto focal y zoom 1,0–1,6 (1,2 por defecto) y crédito (el último usado). Guarda con `score_locked`, penales, `resolution` y `finalizado`, sin exigir nómina, goles ni cierre. La foto queda en el álbum del partido. Plantilla P6 con y sin foto; la protección de menores actual no cambia. |
