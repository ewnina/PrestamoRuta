"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { signIn } from "aws-amplify/auth";
import "@/lib/amplify-client";
import { Button } from "@/components/ui/Button";

function traducirError(e: unknown): string {
  const nombre = e instanceof Error ? e.name : "";
  switch (nombre) {
    case "NotAuthorizedException":
    case "UserNotFoundException":
      return "Correo o contraseña incorrectos.";
    case "UserNotConfirmedException":
      return "La cuenta aún no está confirmada.";
    case "NetworkError":
      return "Sin conexión. Verifica tu internet e inténtalo de nuevo.";
    default:
      return "No se pudo iniciar sesión. Inténtalo de nuevo.";
  }
}

export function FormularioLogin() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    setEnviando(true);
    setError(null);
    try {
      const { isSignedIn, nextStep } = await signIn({
        username: String(datos.get("email")),
        password: String(datos.get("password")),
      });
      if (!isSignedIn) {
        setError(`Paso adicional requerido: ${nextStep.signInStep}`);
        return;
      }
      const destino = params.get("next");
      router.replace(destino && destino.startsWith("/") && !destino.startsWith("//") ? destino : "/");
      router.refresh();
    } catch (err) {
      setError(traducirError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      <div>
        <label htmlFor="email" className="mb-1 block text-sm font-medium">
          Correo electrónico
        </label>
        <input id="email" name="email" type="email" autoComplete="username" required className="form-control" />
      </div>
      <div>
        <label htmlFor="password" className="mb-1 block text-sm font-medium">
          Contraseña
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="form-control"
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button type="submit" disabled={enviando} className="w-full">
        {enviando ? "Entrando…" : "Entrar"}
      </Button>
    </form>
  );
}
