# BARBER OS

SaaS multi-barbería: página pública por negocio, reservas online y panel de gestión.
Next.js 16 (App Router) · React 19 · TypeScript · Tailwind v4 · Supabase (Postgres + Auth + Storage + RLS).

## Puesta en marcha

1. Crear un proyecto en Supabase y aplicar, en orden, todas las migraciones de `supabase/migrations/` (0001 a 0009; en 0007 cambiar URL y anon key por las del proyecto) y desplegar la Edge Function `supabase/functions/reminders`.
2. Copiar `.env.example` a `.env.local` y completar las variables obligatorias.
3. En Supabase → Authentication → URL Configuration, agregar `NEXT_PUBLIC_SITE_URL/auth/callback` como redirect permitido.
4. `npm install` y `npm run dev`.
5. Para tener acceso al panel global: `update profiles set is_super_admin = true where id = '<tu user id>';`

## Vista previa sin sesión (modo demo)
Con `DEMO_MODE=1` en `.env.local`, `/dashboard` abre sin iniciar sesión la barbería marcada `is_demo` (slug `DEMO_SHOP_SLUG`, por defecto `demo`).
Los datos de ejemplo se cargan con `supabase/seed_demo.sql` (nombres y teléfonos ficticios; se puede volver a correr).
La base solo deja editar sin sesión esa barbería demo. **No activar en producción**; para quitarla: `delete from barbershops where is_demo;`.

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Build de producción |
| `npm run typecheck` | Tipos de rutas + TypeScript |
| `npm run lint` | ESLint |
| `npm run test:db` | 53 pruebas del esquema (RLS, aislamiento, motor de reservas) sobre Postgres embebido |

## Arquitectura

```
src/
  app/
    page.tsx                 Landing del SaaS
    login, registro, auth/   Autenticación (email + contraseña, confirmación por email)
    onboarding/              Alta de barbería (crea barbería + membresía owner + horario base)
    dashboard/               Panel: inicio, calendario, clientes, barberos, servicios, espera, configuración
    admin/                   Super admin: métricas, barberías (suspender, plan), precios de planes
    [slug]/                  Página pública de cada barbería
    [slug]/reservar/         Flujo de reserva en 6 pasos (invitado, sin cuenta)
    reserva/                 Consultar / cancelar / reprogramar con código + teléfono
    api/cron/reminders/      Recordatorios 24 h antes (cron externo, opcional)
  lib/
    supabase/                Clientes server/browser
    session.ts               requireUser / requireShop / requireShopAdmin
    integrations/            email (Resend), WhatsApp Cloud API, Mercado Pago, lista de espera
  proxy.ts                   Refresco de sesión + chequeo optimista de rutas privadas
supabase/migrations/         Esquema, RLS, funciones de reserva, storage, cron de recordatorios
supabase/functions/reminders Edge Function: email 15 min antes del turno
tests/db.test.mjs            Pruebas de integración SQL
```

### Multi-tenant y seguridad
- Toda tabla de negocio lleva `barbershop_id` y tiene RLS. Helpers `is_member`, `is_shop_admin`, `is_super_admin`.
- El público solo lee datos de vitrina de barberías **activas** (servicios, barberos, horarios, galería, opiniones visibles).
- Clientes, reservas, bloqueos, lista de espera y comisiones son privados de cada barbería.
- El público **no escribe tablas**: reserva, cancela y reprograma mediante funciones `security definer` que validan todo.
- Una restricción de exclusión (`bookings_no_overlap`) impide en la base que un barbero tenga dos turnos superpuestos, incluso con reservas simultáneas.
- Las imágenes se suben al bucket `media/<barbershop_id>/...`; solo los admins de esa barbería pueden escribir en su carpeta.

### Identidad de cada barbería
Desde Configuración → Perfil: logo, portada, color de marca, estilo de página (claro/oscuro) y tipografía de títulos (moderna/clásica) y calificación de Google (estrellas, cantidad de reseñas y link a la ficha; se muestran tal cual las carga la barbería).
Se aplica a la página pública y al flujo de reserva mediante variables CSS (`.shop` en `globals.css`, helper `src/lib/shop-theme.ts`). Sin portada, el logo es el protagonista de la cabecera.

### Roles
| Rol | Alcance |
|---|---|
| `owner` / `admin` | Todo el panel de su barbería |
| `barber` | Ve agenda y clientes, cambia estados de turnos; no edita configuración |
| super admin | Panel `/admin`, ve y gestiona todas las barberías |
| cliente | Reserva como invitado; gestiona con código + teléfono |

### Motor de reservas
- Disponibilidad = horario del barbero (o del local) − turnos activos − bloqueos/feriados − anticipación mínima, dentro de la ventana de días configurada. Zona horaria por barbería.
- "Cualquiera disponible" asigna al barbero libre con menos turnos ese día.
- Antiabuso: máximo 3 turnos futuros activos por teléfono y barbería.
- Completar un turno suma 1 punto al cliente; "no asistió" suma una ausencia.
- El email es obligatorio al reservar online: a cada turno le llega un único recordatorio 15 min antes (`claim_due_reminders` reserva el aviso en `notifications` con un índice único, así no se duplica).

## Integraciones (se activan solo con su API key — nada se simula)

| Función | Variables | Estado sin configurar |
|---|---|---|
| Confirmación por email al reservar | `RESEND_API_KEY`, `EMAIL_FROM` en `.env.local` | No se envía; el cliente ve su código en pantalla |
| Recordatorio por email 15 min antes | Secrets de Supabase Edge Functions: `RESEND_API_KEY`, `EMAIL_FROM`, `SITE_URL` (opcional) | pg_cron llama a la función cada minuto; responde `skipped` y no marca ningún turno |
| Recordatorio por WhatsApp | `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE_REMINDER` | No se envía |
| Recordatorio 24 h (WhatsApp/email, planes Pro+) | `CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY` + cron externo | Endpoint responde 401/500 |
| Aviso a lista de espera cuando cancela un cliente | `SUPABASE_SERVICE_ROLE_KEY` + email | La barbería avisa manualmente desde el panel |
| Señas con Mercado Pago | `MERCADOPAGO_ACCESS_TOKEN` | La opción de seña queda deshabilitada |

## Hoja de ruta (etapa 2)
- Cobro de señas: redirección a Checkout Pro + webhook que confirma la reserva.
- Cuenta de cliente (historial, favoritos, recompra rápida) sobre `customers.user_id`.
- Cupones y campañas de reactivación; recompensas canjeables con puntos y referidos.
- Invitar miembros del equipo con rol `barber` / `admin`.
- Reportes avanzados (horarios pico, cancelaciones, recurrencia) y límites por plan.
- Suscripciones del SaaS cobradas automáticamente.
