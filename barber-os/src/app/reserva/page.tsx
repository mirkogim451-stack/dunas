import { Logo } from "@/components/brand/logo";
import { ManageBooking } from "./manage";

export const metadata = { title: "Gestionar mi turno" };

export default async function ManagePage({ searchParams }: PageProps<"/reserva">) {
  const { codigo } = await searchParams;
  return (
    <>
      <header className="px-5 py-5"><Logo /></header>
      <main className="mx-auto w-full max-w-md flex-1 px-5 py-10">
        <h1 className="text-2xl font-semibold tracking-tight">Gestionar mi turno</h1>
        <p className="mt-1.5 mb-8 text-sm text-ink/50">Ingresá el código de tu reserva y el teléfono con el que reservaste.</p>
        <ManageBooking initialCode={typeof codigo === "string" ? codigo.toUpperCase().slice(0, 12) : ""} />
      </main>
    </>
  );
}
