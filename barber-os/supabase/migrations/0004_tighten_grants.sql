-- Funciones solo para usuarios con sesión: se quita el permiso por defecto de PUBLIC/anon.
-- Las demás funciones security definer expuestas (get_available_slots, create_booking, get_booking,
-- cancel_booking, reschedule_booking, join_waitlist) son públicas a propósito y validan todo adentro.
-- Los helpers is_member/is_shop_admin/is_super_admin/member_role deben ser ejecutables porque los usan las políticas RLS.
revoke execute on function public.admin_create_booking(uuid, uuid, uuid, timestamptz, text, text, text, text) from public, anon;
revoke execute on function public.create_barbershop(text, text) from public, anon;
revoke execute on function public.platform_stats() from public, anon;
grant execute on function public.admin_create_booking(uuid, uuid, uuid, timestamptz, text, text, text, text) to authenticated;
grant execute on function public.create_barbershop(text, text) to authenticated;
grant execute on function public.platform_stats() to authenticated;
