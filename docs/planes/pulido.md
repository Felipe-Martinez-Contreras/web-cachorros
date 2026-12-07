# Plan de pulido del sitio y el panel

> Estado: **terminado el 2026-12-07.** Los nueve PR están en `main` (sección 8). Se aprobó con ajustes (abajo). Cada fila dice qué se ve hoy, qué se propone y cuánto
> se nota. Al final, los PR chicos en orden, que se hacen uno a la vez.
>
> **Ajustes de la aprobación:**
> - PR 5 (panel Inicio): sin «En vivo» en ninguna forma; la consola ya no se usa. Un solo botón por fila,
>   «Resultado rápido».
> - PR 9: sin la cronología del partido (los eventos y goles ya están ocultos en el sitio).
> - C6: control segmentado recto con borde de 2 px, como `btn-outline`.

## 1. Alcance y método

- **Sitio público:** portada, noticias (lista y detalle), partidos (lista y detalle), posiciones, plantel,
  historia, galería, auspiciadores y contacto.
- **Panel:** navegación, ficha del partido, resultado rápido y programar jornada.
- **Criterios:** `emil-design-eng` (cuándo animar, duración, easing, respuesta al presionar, menús),
  `frontend-design` (jerarquía, ritmo, consistencia) y `taste` (lo que se siente barato o de plantilla).
  `impeccable` no está instalada en esta sesión: no se usó.
- **Capturas «antes»:** el sitio público, de producción (`loscachorros.cl`, datos reales) a 375 × 812 y
  1280 × 800, con `prefers-reduced-motion` para que el carrusel quede quieto. El panel, del CI con los datos
  del seed (`tests/e2e/pulido-capturas.spec.ts`, solo lee). Todas en [`pulido/antes/`](pulido/antes/).
- **Revisión del código:** todas las transiciones, animaciones, `:hover`, `:active` y `:focus` de
  `globals.css`, `tokens.css` y los componentes (`rg "transition|animate|hover:|active:"`).

### Reglas que no cambian

- La dirección visual se mantiene: estilo Dortmund, negro y blanco, naranjo solo de acento.
- `prefers-reduced-motion`: sin movimiento. Se conservan solo los cambios de opacidad y de color.
- Sin dependencias nuevas. Todo es CSS (`@starting-style`, `popover`, `transition-behavior`) o atributos HTML.
  Lighthouse no puede bajar: nada nuevo bloquea el render ni agrega JavaScript al sitio público.
- Nada de animación decorativa. No se proponen entradas al hacer scroll, cascadas en listas, transiciones
  entre páginas ni parallax.

## 2. Lo que ya está bien (no se toca)

| Pieza | Por qué funciona |
| --- | --- |
| Botones del sitio (`btn-*`) | Relleno naranjo que barre en 200 ms, flecha que avanza 4 px y `scale(0.97)` al presionar. El hover va solo con mouse (`hover: hover`). |
| Pestañas (`tab-link`) | Una línea que crece desde la izquierda; la activa en naranjo. |
| Hover en general | Tailwind v4 aplica `hover:` solo en equipos con mouse: en el celular no queda pegado. |
| Carrusel de la portada | Fundido de 600 ms (se ve poco y explica el cambio), pausa con el cursor o el foco, quieto con movimiento reducido. |
| Fotos de las noticias | Zoom de 1,03 al pasar el mouse, dentro de su marco. |
| Logos de auspiciadores (#53) | Paso a color, 2 px y 1,05, con 150–180 ms y ease-out. |
| Curva `--ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)`: fuerte, como corresponde. |
| Imágenes | Placeholder LQIP de fondo mientras carga la foto. No se suma un fundido: no hace falta. |

## 3. Problemas comunes a todo el sitio

| # | Problema | Propuesta | Impacto |
| --- | --- | --- | --- |
| C1 | **El ritmo vertical cambia según la página.** Partidos, posiciones y la noticia dejan ~100 px vacíos entre el título y lo primero; historia deja el mismo hueco entre sus pestañas y el texto. `PageHeader` suma `pb-8 md:pb-12` y el contenido otro `py-8 md:py-12`. | Una sola regla: del título a la navegación de la página, 24 px (32 en escritorio); de la navegación al contenido, lo mismo; entre bloques, el `gap` de la sección. El contenedor no repite el relleno superior cuando viene después de `PageHeader`. | **Alto**: se ve en todas las páginas, y el vacío sin razón es lo que más hace ver «sin terminar» una página. |
| C2 | **Los menús aparecen y desaparecen de golpe:** «Más» del celular, en el sitio y en el panel, y el menú del usuario del panel. | Con `@starting-style`: la hoja de «Más» sube desde abajo (`translateY(100%)` → 0) en 250 ms con `cubic-bezier(0.32, 0.72, 0, 1)` y baja en 200 ms. El fondo se oscurece con un fundido. El menú del usuario aparece en 150 ms (opacidad y `scale(0.97)`) desde su esquina superior derecha. Con movimiento reducido, solo el fundido. Sin JavaScript. | **Alto en el celular**: «Más» es la navegación de todo lo que no está en la barra. Sin transición se siente como un parpadeo. |
| C3 | **El desplegable «Club» del escritorio es un `<details>`:** no se cierra al hacer clic afuera ni con Escape, y aparece de golpe. | Un `popover="auto"` anclado al botón: se cierra solo al hacer clic afuera o con Escape (nativo, sin JS) y aparece en 150 ms desde arriba a la derecha. | **Medio**: hoy queda abierto tapando el hero hasta que vuelves a hacer clic en «Club». |
| C4 | **Las tarjetas con enlace no responden al toque.** Noticias, partidos, jugadores y álbumes: en el celular, entre el toque y la página nueva no pasa nada. | Al presionar, `:active` aplica `scale(0.98)` en 120 ms con ease-out. Es el mismo lenguaje que los botones. | **Medio**: es la diferencia entre «lo tocó» y «¿lo tocó?», y en las listas se nota más. |
| C5 | **El foco del teclado en las tarjetas marca solo el texto del enlace.** El enlace se extiende sobre la tarjeta (`after:inset-0`), pero el anillo naranjo rodea el título. | La tarjeta entera lleva el anillo (`:has(a:focus-visible)`), como la de auspiciadores en #53. | **Medio**: accesibilidad. Con el teclado no se sabe qué tarjeta está elegida. |
| C6 | **Dos formas de navegar dentro de una sección.** Las series son pestañas con una línea, pero «Fixture y resultados» y «Posiciones» son píldoras redondas (`rounded-full`). Es el único elemento redondeado de un sitio de esquinas rectas. | Un control segmentado recto con borde de 2 px, como `btn-outline`. | **Medio**: la píldora es lo que más se ve «de plantilla» en Partidos. |
| C7 | **Los estados vacíos usan un recuadro punteado centrado** (galería, posiciones). Parece el espacio reservado de un boceto. | Sin recuadro: un texto alineado a la izquierda, como el resto de la página, y una acción («Mira los resultados»). En la portada, la franja vacía ya se oculta (`Band`). | **Medio**: la galería está en el menú y hoy es lo primero que ve quien la abre. |
| C8 | **Al presionar un botón se suman dos movimientos.** El sitio aplica `scale(0.97)`, pero la variante base agrega `active:translate-y-px`: escala y además baja 1 px. El panel solo baja 1 px, en 150 ms. | Un solo gesto en todas partes: `scale(0.97)` en 120 ms con ease-out. El panel también, porque sus botones son los que más se tocan, en la cancha. | **Bajo en el sitio, medio en el panel.** |
| C9 | **El movimiento reducido apaga también los fundidos.** La regla global pone todas las transiciones en 0,01 ms. | Con movimiento reducido se quitan las transformaciones (mover y escalar), pero se conservan los cambios de opacidad y color, cortos. | **Bajo**: accesibilidad fina. Reducir el movimiento no es quitar toda respuesta. |
| C10 | **El enlace activo del encabezado salta, mientras el de las pestañas crece.** En el encabezado, el borde cambia de color de golpe; en `tab-link`, la línea crece desde la izquierda. | El encabezado usa la misma línea que `tab-link`. | **Bajo**: es consistencia, pero el encabezado se ve en todas las páginas. |
| C11 | **Contacto no está en el menú del celular.** Solo aparece en el pie, y «Más» trae Historia, La cancha, Galería y Auspiciadores. | Agregar Contacto a «Más». | **Medio**: en el celular hoy hay que bajar hasta el final. |

### Detalle técnico (movimiento)

| Antes | Después | Por qué |
| --- | --- | --- |
| Hoja «Más» sin transición (`popover` aparece de golpe) | `transform: translateY(100%)` en `@starting-style` y al cerrar; `transition: transform 250ms cubic-bezier(0.32,0.72,0,1), overlay 250ms allow-discrete, display 250ms allow-discrete` | Un cajón que sale de donde está el botón explica de dónde vino; `allow-discrete` anima también el cierre |
| `::backdrop` sin transición | `opacity` de 0 a 1 en 200 ms con `ease` | El fondo no debe aparecer antes que la hoja |
| Menú del usuario (panel) de golpe | `opacity: 0; transform: scale(0.97)` → 1, en 150 ms con ease-out, `transform-origin: top right` | Un menú anclado crece desde su botón, no desde el centro |
| `<details>` «Club» | `popover="auto"` + `anchor` (o `position-area` con alternativa fija) | Cierre nativo afuera y con Escape, sin JavaScript |
| Tarjeta con enlace sin `:active` | `transition: transform 120ms var(--ease-out)`; `:active { transform: scale(0.98) }` | Todo lo que se presiona confirma el toque |
| `active:translate-y-px` + `scale(0.97)` | Solo `scale(0.97)` | Un gesto, no dos |
| Reducido: `transition-duration: 0.01ms` en todo | Reducido: `transform: none` en lo que se mueve; opacidad y color siguen con ≤ 150 ms | Reducir el movimiento no es quitar la respuesta |

## 4. Sitio público, por pantalla

Capturas: `pulido/antes/<pantalla>-375.jpg` y `-1280.jpg`.

### Portada

| Problema | Propuesta | Impacto |
| --- | --- | --- |
| El fondo del centro de partidos es la misma foto del hero. Al bajar, parece que el hero sigue (`[DECIDIR]` en `match-center.tsx`). | Una foto propia de la cancha o, mientras no la haya, negro liso. Es contenido, no código: lo decide el club. | Medio |
| El hero responde a la cuenta regresiva y al carrusel; lo demás de la portada no tiene respuesta al tocar (las tarjetas de noticias, partidos y series). | C4 (`:active` en tarjetas). | Medio |

### Noticias (lista)

| Problema | Propuesta | Impacto |
| --- | --- | --- |
| Filtros: dos `select` blancos con radio y el botón «Filtrar» recto, con bordes de distinto grosor. | Los `select` rectos, con borde de 2 px como `btn-outline`, a la misma altura que el botón. | Medio |
| Las tarjetas no responden al toque (C4) ni marcan el foco completo (C5). | C4 y C5. | Medio |

### Noticia (detalle)

| Problema | Propuesta | Impacto |
| --- | --- | --- |
| ~100 px entre la fecha y la foto en 1280 (C1). | Ritmo de C1: 24–32 px. | Alto |
| La foto principal queda angosta (columna de texto) y baja; en escritorio se ve chica bajo un título enorme. | La foto a un ancho mayor que el texto (hasta el contenedor), el texto a ≤ 70 caracteres. | Medio |

### Partidos y posiciones

| Problema | Propuesta | Impacto |
| --- | --- | --- |
| ~100 px vacíos entre «Partidos» y las pestañas de series (C1). | C1. | Alto |
| Píldoras redondas «Fixture y resultados / Posiciones» (C6). | C6. | Medio |
| «Todavía no hay tabla…» en un recuadro punteado centrado (C7). | C7. | Medio |
| La tarjeta del resultado no responde al toque. | C4. | Medio |

### Partido (detalle)

| Problema | Propuesta | Impacto |
| --- | --- | --- |
| El separador del marcador es un guion gris chico entre dos números enormes: parece un error de tipografía. | Un guion en el mismo peso y color que los números, o el separador de las placas del centro de partidos. | Bajo |

### Plantel

| Problema | Propuesta | Impacto |
| --- | --- | --- |
| **Sin dorsales, cada ficha deja una columna vacía de 3 rem a la izquierda** (`PlayerRow`): parece que falta la foto. | Sin dorsal, la columna no se dibuja y el nombre va al borde. | **Alto**: hoy todo el plantel de producción se ve roto. |
| Las fichas con enlace no responden al toque (C4). | C4. | Medio |

### Historia

| Problema | Propuesta | Impacto |
| --- | --- | --- |
| ~100 px entre las pestañas («Línea de tiempo / Títulos») y el primer título (C1). El texto ya va a un ancho de lectura (`max-w-2xl`). | C1. | Alto |

### Galería

| Problema | Propuesta | Impacto |
| --- | --- | --- |
| Vacía: recuadro punteado (C7). Está en el menú. | C7, y se llena con el flujo de álbumes de #46. | Medio |

### Auspiciadores

Pulido en #48 y #53. Sin cambios propuestos.

### Contacto

| Problema | Propuesta | Impacto |
| --- | --- | --- |
| La columna «Otros canales» queda casi vacía junto a un formulario largo: solo dos íconos. | WhatsApp y el correo del club como filas con texto, o la columna arriba del formulario en una sola fila. | Medio |
| Los campos del formulario son blancos con radio y los botones son rectos (lo mismo que en los filtros). | Campos rectos con borde de 2 px, foco naranjo grueso. | Medio |

## 5. Panel, por pantalla

Capturas del CI con el seed: `pulido/antes/panel-<pantalla>-375.jpg` y `-1280.jpg`. En las capturas de página
completa del celular, la barra inferior aparece a media altura: es un efecto de la captura (`position: fixed`), no
un defecto.

### Navegación

| Problema | Propuesta | Impacto |
| --- | --- | --- |
| La hoja «Todos los módulos» (botón «Más») y el menú del usuario aparecen de golpe (C2). | C2: la hoja sube desde abajo; el menú del usuario crece desde su esquina. | **Alto en el celular**: es la única forma de llegar a 5 de los 10 módulos. |
| Los botones del panel solo bajan 1 px al presionar (C8). | C8: `scale(0.97)` en 120 ms. | Medio: el panel se usa en la cancha, con el pulgar. |
| El enlace «← Partidos» / «← Datos del partido» es texto chico subrayado: el área de toque mide ~20 px. | Mismo texto con un área de 44 px (relleno vertical y margen negativo), sin cambiar cómo se ve. | Medio: es el «volver» de todas las fichas. |

### Inicio

| Problema | Propuesta | Impacto |
| --- | --- | --- |
| Los tres atajos («Nueva noticia», «Programar jornada», «Subir fotos») son tres botones negros iguales; en el celular ocupan un tercio de la primera pantalla antes de «Partidos de hoy». | En el celular, una fila de tres atajos compactos (ícono sobre texto, 64 px de alto); en escritorio, como hoy. Lo de hoy queda arriba. | **Alto**: el día del partido, lo primero que se busca es el partido. |
| Cada partido repite «Club Deportivo Los Cachorros»; en el celular el nombre ocupa dos líneas por fila. | El nombre corto del club y del rival (el de las tarjetas: «Cachorros 2 – 0 Los Litres»), con la serie primero. | Medio |
| «Lo que viene hasta el domingo»: cada fila lleva dos botones grandes, «Iniciar en vivo» naranjo y «Cargar resultado». Con 7 partidos son 14 botones y 7 naranjos seguidos: el naranjo deja de marcar lo importante. | Agrupar por jornada (día + rival, como «Programar jornada») con un encabezado; en cada fila, un solo botón: «Resultado rápido», el mismo de la ficha. Sin «En vivo» (la consola ya no se usa). El naranjo solo en el partido que está por empezar. | **Alto**: es la pantalla que más se abre y hoy mide 3 pantallas de alto en el celular. |

### Partidos (lista)

| Problema | Propuesta | Impacto |
| --- | --- | --- |
| 32 tarjetas seguidas sin agrupar, cada una con su botón «Cargar resultado»; en el celular, 7.000 px de alto. | Encabezados por fecha (jornada) y la fila entera como enlace a la ficha; el botón queda solo en las que ya se jugaron sin resultado. | Medio |
| Los filtros («Mostrar», «Serie», «Temporada») son `select` angostos de alturas distintas al botón «Filtrar». | Misma altura (44 px) y en una fila que se envuelve; en el celular, plegados en un `<details>` «Filtros» con el resumen de lo elegido. | Bajo |

### Ficha del partido

| Problema | Propuesta | Impacto |
| --- | --- | --- |
| En el celular el título corta la hora («11:00» / «h») y la insignia queda pegada a la línea de abajo. | La hora con `white-space: nowrap` y la insignia en su propia línea en el celular. | Bajo |
| El afiche ocupa casi toda la primera pantalla del celular y «Descargar» y «Copiar texto» quedan abajo. | El afiche a un alto máximo (60 svh) con «Descargar» y «Copiar texto» justo debajo, antes del texto sugerido. | Medio: es lo que se hace con la ficha antes del partido. |
| En escritorio el encabezado usa todo el ancho y el contenido, 670 px: el botón principal queda lejos, a la derecha, solo. | Un solo ancho (`max-w-3xl`) para encabezado y contenido. | Bajo |
| Los `<details>` «Editar datos del partido» y «Estado, anular y eliminar» abren de golpe y su triángulo es el del navegador. | Chevron propio que gira 90° en 150 ms; el contenido sin animación de alto (no hace falta). | Bajo |

### Resultado rápido

| Problema | Propuesta | Impacto |
| --- | --- | --- |
| «Goles de Las Tórtolas» ocupa dos líneas y empuja su campo hacia abajo: los dos marcadores quedan desalineados. | Rótulo con el nombre corto solo («La Patagua», «Las Tórtolas») y los campos alineados abajo (`items-end`). | **Alto**: es el formulario que se llena en la cancha. |
| Los goles se escriben con el teclado numérico en un campo de texto normal. | Campos grandes centrados (`font-tight`, 3 rem) con botones − / + de 48 px a los lados; se puede seguir escribiendo. | **Alto**: tocar «+» con el celular en una mano es más rápido y no abre el teclado. |

### Programar jornada

| Problema | Propuesta | Impacto |
| --- | --- | --- |
| El botón dice «Programar 0 partidos» y se puede enviar sin series. | Sin series: el botón deshabilitado con «Elige al menos una serie». | Medio |
| Las 8 series son tarjetas de 72 px, una por fila: la lista mide más que el resto del formulario. | Dos columnas en el celular mientras no estén marcadas; la marcada se expande a todo el ancho con su hora y su fecha. | Medio |
| La competencia se corta dentro del `select` («Campeonato Oficial [COMPLETAR: nomb…»). | Es contenido (`[COMPLETAR]` en el seed). Sin cambio de código. | — |

## 6. PR chicos, en orden de prioridad

Cada PR es chico, se revisa con capturas «después» a 375 y 1280 junto a las de `pulido/antes/`, y no agrega
dependencias. En orden:

| # | PR | Incluye | Por qué en este orden |
| --- | --- | --- | --- |
| 1 | `pulido/ritmo-vertical` | C1, la columna del dorsal en Plantel | Lo que más se ve en el sitio, y solo es CSS de espaciado. |
| 2 | `pulido/menus` | C2, C3, C11 (sitio y panel) | La navegación del celular; `@starting-style` y `popover`, sin JS. |
| 3 | `pulido/presionar` | C4, C8, C9 y el «volver» de 44 px del panel | Un solo gesto al presionar en todas partes. |
| 4 | `pulido/panel-resultado-rapido` | Marcadores alineados y botones − / + | El flujo de la cancha. |
| 5 | `pulido/panel-inicio` | Atajos compactos, nombres cortos, «Lo que viene» por jornada | La pantalla más abierta del panel. |
| 6 | `pulido/foco-y-pestanas` | C5, C6, C10 | Accesibilidad y consistencia de la navegación interna. |
| 7 | `pulido/formularios` | Campos rectos con borde de 2 px (filtros de noticias, contacto, filtros del panel), C7 | Un solo estilo de campo y de estado vacío. |
| 8 | `pulido/panel-fichas` | Ficha del partido, lista de partidos agrupada, «Programar jornada» | Mejoras de uso de menor impacto. |
| 9 | `pulido/detalles` | Noticia (foto ancha), partido (marcador), contacto (otros canales) | Lo de impacto bajo, al final. |

Queda para el club (contenido, no código): la foto propia del centro de partidos y los `[COMPLETAR]` del seed.

## 7. Fuera de alcance

- Entradas al hacer scroll, cascadas en listas, transiciones entre páginas (View Transitions) y parallax.
  El sitio no las necesita, y en el celular de un hincha cuestan batería y LCP.
- Dependencias de animación (Motion u otras): todo lo propuesto es CSS.
- Cambiar tipografías, colores o la dirección visual.

## 8. Resultado

Los nueve PR se mergearon el 2026-12-07, cada uno con el CI en verde y sus capturas «después» (del CI, con los
datos del seed) en `pulido/despues/<n>-<pr>/`, para comparar con `pulido/antes/`.

| # | PR | Capturas «después» | Notas |
| --- | --- | --- | --- |
| 1 | #55 `pulido/ritmo-vertical` | `1-ritmo-vertical/` | Sin dorsales, la ficha del plantel no deja la columna del número vacía. |
| 2 | #56 `pulido/menus` | `2-menus/` | Chrome no refleja `aria-expanded` en el DOM de un botón con `popovertarget`: la e2e verifica el menú abierto por su contenido. |
| 3 | #57 `pulido/presionar` | `3-presionar/` | En reposo no cambia nada. Con movimiento reducido, los botones del sitio solo funden color y borde en 150 ms. |
| 4 | #58 `pulido/panel-resultado-rapido` | `4-resultado-rapido/` | — |
| 5 | #59 `pulido/panel-inicio` | `5-panel-inicio/` | Sin «En vivo». En el celular, el texto de los atajos parte en dos líneas (`cn`, no `buttonVariants({ className })`, para que gane sobre `whitespace-nowrap`). |
| 6 | #60 `pulido/foco-y-pestanas` | `6-foco-y-pestanas/` | — |
| 7 | #61 `pulido/formularios` | `7-formularios/` | — |
| 8 | #62 `pulido/panel-fichas` | `8-panel-fichas/` | La lista de partidos ofrece «Resultado rápido» en lo pendiente: las e2e esperan la ficha antes de buscarlo. |
| 9 | #63 `pulido/detalles` | `9-detalles/` | El seed no trae redes sociales: «Otros canales» muestra solo el WhatsApp. |

`tests/e2e/pulido-capturas.spec.ts` queda en el repo: vuelve a dibujar las capturas en cada corrida del CI
(artefacto `playwright-report`) para una próxima revisión.

Pendiente, fuera del código:

- La foto propia del fondo del centro de partidos y los `[COMPLETAR]` del seed (los decide el club).
- El espacio bajo el formulario de Contacto, antes de «Enviar mensaje», es el del widget de Turnstile: con
  JavaScript se llena con la verificación; no se tocó.
