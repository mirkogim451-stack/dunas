import Link from "next/link";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 font-semibold tracking-tight">
      <span className="grid size-7 place-items-center rounded-lg bg-ink text-[11px] font-bold text-white">B/</span>
      <span className="text-[15px]">BARBER OS</span>
    </Link>
  );
}
