import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Cliente con service role, SOLO para tareas de sistema sin sesión de usuario
 * (registrar notificaciones de reservas públicas, cron de recordatorios).
 * Variable: SUPABASE_SERVICE_ROLE_KEY (nunca exponerla al navegador).
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return null;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { persistSession: false } });
}
