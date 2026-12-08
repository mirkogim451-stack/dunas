import { AuthForm, AuthShell } from "@/components/brand/auth-form";
import { Logo } from "@/components/brand/logo";

export const metadata = { title: "Crear cuenta" };

export default function SignupPage() {
  return (
    <>
      <header className="px-5 py-5"><Logo /></header>
      <AuthShell title="Creá tu cuenta" subtitle="En el siguiente paso configurás tu barbería.">
        <AuthForm mode="signup" />
      </AuthShell>
    </>
  );
}
