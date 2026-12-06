// Borra lo que dejaron las pruebas e2e anteriores (todo lo que ellas crean empieza con «E2E»).
// Solo desarrollo: lo ejecuta `tests/e2e/global-setup.ts` antes de cargar el seed.
import { rm } from 'node:fs/promises'
import path from 'node:path'
import postgres from 'postgres'
import { requireEnv } from './lib/migrate'

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]', 'postgres', 'db'])

try {
  const adminUrl = requireEnv('DATABASE_ADMIN_URL')
  if (process.env.SITE_ENV !== 'development' || !LOCAL_HOSTS.has(new URL(adminUrl).hostname)) {
    throw new Error('e2e-clean solo corre con SITE_ENV=development y una base de datos local.')
  }
  const sql = postgres(adminUrl, { max: 1, onnotice: () => {} })
  try {
    // Los partidos que crean las pruebas usan números de fecha desde el 40 (el seed llega al 11).
    await sql`delete from social_publications where match_id in (select id from matches where round_number >= 40)`
    // «Resultado rápido» crea el álbum del partido al subir la foto de la tarjeta.
    await sql`delete from albums where match_id in (select id from matches where round_number >= 40)`
    await sql`delete from matches where round_number >= 40`
    // Las inscripciones que crean las pruebas usan camisetas desde la 90.
    await sql`delete from squad_registrations where shirt_number >= 90`
    // Primero lo que referencia a otras tablas (inscripciones, cargos) y a la biblioteca de medios.
    await sql`delete from squad_registrations where player_id in (select id from players where first_name like 'E2E%')`
    await sql`delete from players where first_name like 'E2E%'`
    await sql`delete from staff_members where full_name like 'E2E%'`
    await sql`delete from teams where name like 'E2E%' and not is_own_club`
    await sql`delete from venues where name like 'E2E%'`
    // Cuentas invitadas por las pruebas (su auditoría las referencia).
    await sql`delete from audit_log where user_id in (select id from "user" where email like 'e2e-invitada-%')`
    await sql`delete from "user" where email like 'e2e-invitada-%'`
    await sql`delete from news where title like 'E2E%'`
    await sql`delete from news_categories where name like 'E2E%'`
    await sql`delete from history_milestones where title like 'E2E%'`
    await sql`delete from honours where name like 'E2E%'`
    await sql`delete from hall_of_fame where full_name like 'E2E%'`
    await sql`delete from historic_kits where description like 'E2E%'`
    await sql`delete from slug_redirects where old_slug like 'e2e-%'`
    await sql`delete from contact_messages where name like 'E2E%'`
    // Las solicitudes referencian al socio que crearon al aprobarse, y los socios a su plan.
    await sql`delete from membership_requests where full_name like 'E2E%'`
    await sql`delete from members where full_name like 'E2E%'`
    await sql`delete from membership_plans where name like 'E2E%'`
    await sql`delete from sponsorship_inquiries where business_name like 'E2E%'`
    await sql`delete from sponsors where name like 'E2E%'`
    await sql`delete from albums where title like 'E2E%'`
    await sql`delete from videos where title like 'E2E%'`
    await sql`delete from social_posts where excerpt like 'E2E%'`
    await sql`delete from events where title like 'E2E%'`
    await sql`delete from board_members where full_name like 'E2E%'`
    await sql`delete from training_schedules where notes like 'E2E%'`
    await sql`delete from documents where title like 'E2E%'`
    await sql`delete from products where name like 'E2E%'`
    await sql`delete from product_categories where name like 'E2E%'`
    const media = await sql<{ storage_key: string }[]>`
      delete from media_assets where alt_text like 'E2E %' or original_filename like 'e2e-%' returning storage_key`
    const uploadsDir = path.resolve(process.env.UPLOADS_DIR || './data/uploads')
    for (const { storage_key } of media) {
      if (/^[a-z0-9][a-z0-9-]*$/.test(storage_key)) {
        await rm(path.join(uploadsDir, storage_key), { recursive: true, force: true })
      }
    }
    console.log(`Limpieza e2e: ${media.length} imágenes de pruebas anteriores eliminadas.`)
  } finally {
    await sql.end()
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}
