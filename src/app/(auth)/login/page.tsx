import type { Metadata } from "next";
import { Suspense } from "react";
import { FormularioLogin } from "./FormularioLogin";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm rounded bg-white p-6 shadow">
        <h1 className="mb-1 text-center text-3xl font-semibold">LMS</h1>
        <p className="mb-6 text-center text-sm text-gray-600">Inicia sesión para continuar</p>
        <Suspense>
          <FormularioLogin />
        </Suspense>
      </div>
    </main>
  );
}
