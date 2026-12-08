import { AuthForm, AuthShell } from "@/components/brand/auth-form";
import { Logo } from "@/components/brand/logo";

export const metadata = { title: "Ingresar" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  return (
    <>
      <header className="px-5 py-5"><Logo /></header>
      <AuthShell title="Bienvenido de vuelta" subtitle="Ingresá para administrar tu barbería.">
        <AuthForm mode="login" next={typeof next === "string" ? next : undefined} />
      </AuthShell>
    </>
  );
}
