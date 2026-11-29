# Rediseño, fase 4: pulido final con datos reales

Rama `pulido-final`. Revisión del sitio publicado (loscachorros.cl, solo lectura) a 375 y 1280 px con Impeccable
(`critique` y `audit`) y de los textos fijos con Taste. Puntajes de partida: diseño 21/32, técnico 14/20.

## Qué quedó hecho

### Graves
1. **/socios ya no es un callejón sin salida.** Sin planes, «Pronto abriremos las inscripciones» trae el botón
   «Escríbenos» a `/contacto` (además del WhatsApp o el correo si están cargados); sin datos de transferencia,
   «escríbenos» enlaza a `/contacto`.
2. **Encabezado del celular en una línea.** El nombre no se parte (`whitespace-nowrap`), el escudo baja a 40 px
   bajo `sm` y «Hazte socio» del encabezado va en una línea y sin flecha en el celular (`.btn-nowrap`).
3. **Noticias del carrusel.** Titular en tamaño h2 en el celular (h1 desde `md`), hasta 4 líneas (3 en
   escritorio), marcadores que no se cortan (`ScoreText` / `splitScores`) y un «Leer noticia» visible.

### Medios
4. Pie y La cancha: la dirección no repite la comuna ni la región (`formatPlace`).
5. Plantel sin fotos: fichas compactas oscuras con dorsal, nombre, apodo y capitán (`PlayerRow`, `StaffRow`);
   con al menos una foto en la serie se mantienen los retratos.
6. Textos de socios: la franja de la portada ya no repite «todas las series» (la bajada dice en qué se usa la
   cuota) y `/socios` no menciona las formativas, que están ocultas.
7. Barra inferior del celular a 13 px (antes 11 px); «Desde 1934» en negrita.
8. Pestañas: Historia («Línea de tiempo / Títulos») usa `tab-link`, como la galería y las series; los filtros
   (secciones de Partidos, décadas de Historia) son la misma píldora. Las pestañas de series se desvanecen a la
   derecha en el celular para mostrar que hay más. Las tarjetas de noticia usan la letra condensada en la portada
   y en `/noticias`.
9. Ejes y vacíos: `/socios` e Historia alinean sus bloques al borde izquierdo; la noticia lleva titular y cuerpo en
   la misma columna (672 px, unas 75 letras por línea); la franja de noticias muestra dos destacadas cuando queda
   una sola al lado; la franja de socios sin planes usa las dos columnas; las fichas de series llenan la fila
   (`auto-fit`) y «Segunda» / «Tercera» ya no tocan el borde.
10. Foto de la portada en el celular: `sizes` calculado por el alto de la caja (antes `100vw` elegía una variante
    2,6 veces más chica). Si el original es chico, la solución es subir una foto vertical en Configuración.

### Menores
11. Sin palabras huérfanas: `text-wrap: balance` en títulos y `pretty` en párrafos (base de `globals.css`).
12. «Cómo llegar» visible sobre los botones, que dicen solo «Google Maps», «Waze» y «Apple Maps».
13. Textos: el palmarés dice «1 título · 1992» bajo la competición; el botón de filtros dice «Filtrar» (antes
    «Ver»); los estados vacíos sin nada útil que agregar ya no dicen «Vuelve pronto.»; la 404 dice «Este balón se
    fue afuera».
14. El enlace a Transparencia de la directiva usa `--link` (el naranjo sobre negro ya cumplía: 7,28:1).

## Qué falta

- **Capturas a 360 y 1280 px y e2e locales:** no se corrieron. El disco C: tiene 1,6 GB libres (el límite
  acordado es 8 GB) y la base local no estaba levantada. Las e2e completas las corre el CI del PR borrador.
- **Fuera de alcance:**
  - El partido del sáb 28 nov sigue en «Próximos partidos»: falta cargar su resultado en el panel.
  - El HTML público sale `private, no-store` (Cloudflare no lo cachea).
  - Unos 560 KB de JavaScript en páginas sin interactividad.

  Merecen una revisión de rendimiento aparte.
- **Contenido del panel:** el texto alternativo de la foto de portada («Tobi») y de la noticia («50 VS
  COMERCIO»); el extracto que empieza con «SAGRADA FAMILIA.»; una foto vertical para la portada del celular.

## Desviaciones

Ninguna de stack ni ADR. Las e2e cambian solo en los textos: «Filtrar» y el título de la 404.

## Cómo probarlo

```powershell
pnpm check
pnpm test
pnpm build
pnpm test:e2e
```

Revisar a 375 y 1280 px: la portada (carrusel en la 2.ª diapositiva, franja de socios y series), `/socios`,
`/plantel/honor`, una noticia, `/historia` y una página que no existe.
