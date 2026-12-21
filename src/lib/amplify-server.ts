import { createServerRunner } from "@aws-amplify/adapter-nextjs";
import type { AmplifyServer } from "aws-amplify/adapter-core";
import { fetchAuthSession } from "aws-amplify/auth/server";
import { cookies } from "next/headers";
import type { NextRequest, NextResponse } from "next/server";
import outputs from "../../amplify_outputs.json";

export const { runWithAmplifyServerContext } = createServerRunner({
  config: outputs,
});

export type Rol = "admin" | "cajero";

export interface SesionUsuario {
  email: string;
  roles: Rol[];
}

const operacionSesion = async (
  contextSpec: AmplifyServer.ContextSpec,
): Promise<SesionUsuario | null> => {
  try {
    const session = await fetchAuthSession(contextSpec);
    const payload = session.tokens?.idToken?.payload;
    if (!payload) return null;
    const grupos = (payload["cognito:groups"] as string[] | undefined) ?? [];
    const roles = grupos.filter((g): g is Rol => g === "admin" || g === "cajero");
    return { email: String(payload.email ?? ""), roles };
  } catch {
    return null;
  }
};

export function obtenerSesion(
  request: NextRequest,
  response: NextResponse,
): Promise<SesionUsuario | null> {
  return runWithAmplifyServerContext({
    nextServerContext: { request, response },
    operation: operacionSesion,
  });
}

export async function obtenerSesionServidor(): Promise<SesionUsuario | null> {
  await cookies();
  return runWithAmplifyServerContext({
    nextServerContext: { cookies },
    operation: operacionSesion,
  });
}
