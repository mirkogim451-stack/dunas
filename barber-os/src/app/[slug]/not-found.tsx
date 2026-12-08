import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-5 py-24 text-center">
      <p className="text-sm text-ink/40">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">No encontramos esta barbería</h1>
      <p className="mt-2 text-ink/50">Revisá el enlace o consultá directamente con el local.</p>
      <Link href="/" className="mt-6 text-sm font-medium underline-offset-4 hover:underline">Ir al inicio</Link>
    </main>
  );
}
