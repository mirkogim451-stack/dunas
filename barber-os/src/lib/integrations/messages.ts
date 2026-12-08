import "server-only";
import { env } from "@/lib/env";
import { formatDate, formatTime } from "@/lib/utils";

const wrap = (body: string) => `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#0b0b0c">${body}<p style="margin-top:32px;font-size:12px;color:#999">Enviado por BARBER OS</p></div>`;

export function bookingConfirmationEmail(b: { shop_name: string; customer_name: string; service_name: string; barber_name: string; starts_at: string; timezone: string; code: string; shop_address?: string | null }) {
  const when = `${formatDate(b.starts_at, b.timezone)} a las ${formatTime(b.starts_at, b.timezone)}`;
  return {
    subject: `Turno confirmado en ${b.shop_name} · ${when}`,
    html: wrap(`<h1 style="font-size:22px;margin:0 0 8px">¡Listo, ${b.customer_name}!</h1>
      <p style="color:#555">Tu turno en <b>${b.shop_name}</b> está reservado.</p>
      <table style="width:100%;margin:24px 0;border-collapse:collapse;font-size:14px">
        <tr><td style="padding:6px 0;color:#888">Servicio</td><td style="text-align:right">${b.service_name}</td></tr>
        <tr><td style="padding:6px 0;color:#888">Barbero</td><td style="text-align:right">${b.barber_name}</td></tr>
        <tr><td style="padding:6px 0;color:#888">Cuándo</td><td style="text-align:right">${when}</td></tr>
        ${b.shop_address ? `<tr><td style="padding:6px 0;color:#888">Dónde</td><td style="text-align:right">${b.shop_address}</td></tr>` : ""}
        <tr><td style="padding:6px 0;color:#888">Código</td><td style="text-align:right;font-family:monospace;font-size:16px"><b>${b.code}</b></td></tr>
      </table>
      <a href="${env.siteUrl}/reserva?codigo=${b.code}" style="display:inline-block;background:#0b0b0c;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-size:14px">Ver, cancelar o reprogramar</a>`),
  };
}

export function reminderEmail(b: { shop_name: string; customer_name: string; service_name: string; starts_at: string; timezone: string; code: string }) {
  const when = `${formatDate(b.starts_at, b.timezone)} a las ${formatTime(b.starts_at, b.timezone)}`;
  return {
    subject: `Recordatorio: tu turno en ${b.shop_name}`,
    html: wrap(`<h1 style="font-size:22px;margin:0 0 8px">Te esperamos, ${b.customer_name}</h1>
      <p style="color:#555">${b.service_name} · ${when}</p>
      <a href="${env.siteUrl}/reserva?codigo=${b.code}" style="display:inline-block;margin-top:16px;background:#0b0b0c;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-size:14px">Gestionar mi turno</a>`),
  };
}

export function waitlistEmail(w: { name: string; shop_name: string; slug: string; date: string }) {
  return {
    subject: `Se liberó un turno en ${w.shop_name}`,
    html: wrap(`<h1 style="font-size:22px;margin:0 0 8px">¡Hola ${w.name}!</h1>
      <p style="color:#555">Se liberó un horario para el ${w.date} en <b>${w.shop_name}</b>. Los turnos se asignan por orden de reserva.</p>
      <a href="${env.siteUrl}/${w.slug}/reservar" style="display:inline-block;margin-top:16px;background:#0b0b0c;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-size:14px">Reservar ahora</a>`),
  };
}
