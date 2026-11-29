import { defineConfig, devices } from '@playwright/test'
import { SECOND_SITE } from './tests/e2e/second-site'

// Puerto propio, distinto del de `pnpm dev` (3000): las pruebas nunca corren contra otro servidor.
const PORT = Number(process.env.E2E_PORT ?? 3100)
const baseURL = `http://localhost:${PORT}`
// Graph API de Meta simulada (`tests/e2e/graph-mock.mjs`): las e2e nunca llaman a Facebook real.
const GRAPH_MOCK_PORT = 3190

/**
 * E2E contra el build de producción (`pnpm build` antes de `pnpm test:e2e`).
 * Necesita PostgreSQL y Mailpit arriba (compose.dev.yaml) y las migraciones aplicadas.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  // Las capturas del reporte de fase no son pruebas: solo corren con la variable CAPTURAS.
  testIgnore: process.env.CAPTURAS ? [] : ['**/capturas.spec.ts'],
  globalSetup: './tests/e2e/global-setup.ts',
  // Las pruebas comparten usuarios y la bandeja de Mailpit: van en serie.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL,
    locale: 'es-CL',
    timezoneId: 'America/Santiago',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // El carrusel de la portada no avanza solo con movimiento reducido: así la primera diapositiva (el
    // título) queda fija durante las pruebas. `portada.spec.ts` prueba el avance con `no-preference`.
    reducedMotion: 'reduce',
  },
  projects: [
    {
      name: 'celular',
      use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 800 }, hasTouch: true },
    },
    { name: 'escritorio', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: [
    {
      command: 'pnpm start',
      url: `${baseURL}/api/health`,
      // Siempre levanta el build recién compilado; si el puerto está ocupado, falla en vez de reutilizarlo.
      reuseExistingServer: false,
      timeout: 60_000,
      // SITE_URL debe coincidir con el puerto: Better Auth valida el origen y arma con ella los enlaces de correo.
      env: {
        PORT: String(PORT),
        HOSTNAME: 'localhost',
        SITE_URL: baseURL,
        LIVE_POLL_MS: '2000',
        // Página de Facebook ficticia contra la API simulada (solo se acepta con SITE_ENV=development).
        FACEBOOK_PAGE_ID: '1000000000001',
        FACEBOOK_PAGE_TOKEN: 'token-de-pagina-e2e-0123456789',
        FACEBOOK_ALLOW_NON_PRODUCTION: 'true',
        FACEBOOK_GRAPH_URL: `http://localhost:${GRAPH_MOCK_PORT}`,
      },
    },
    {
      command: 'node tests/e2e/graph-mock.mjs',
      url: `http://localhost:${GRAPH_MOCK_PORT}/__salud`,
      reuseExistingServer: false,
      timeout: 20_000,
      env: { GRAPH_MOCK_PORT: String(GRAPH_MOCK_PORT) },
    },
    {
      // La misma build con otro dominio y como producción (especificación 3.7): solo la usa `seo.spec.ts`
      // para comprobar que canonical, sitemap y robots cambian con las variables de entorno.
      command: 'pnpm start',
      url: `${SECOND_SITE.url}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        PORT: String(SECOND_SITE.port),
        HOSTNAME: SECOND_SITE.hostname,
        SITE_URL: SECOND_SITE.url,
        SITE_ENV: 'production',
        // Cloudflare Web Analytics: el beacon aparece solo con token.
        CF_WEB_ANALYTICS_TOKEN: 'token-e2e-de-analitica',
        // Producción no arranca con las claves de prueba de Turnstile; esta instancia no envía formularios.
        TURNSTILE_SITE_KEY: '0x4AAAAAAA-e2e-sin-widget',
        TURNSTILE_SECRET_KEY: '0x4AAAAAAA-e2e-sin-widget-secreto',
      },
    },
  ],
})
