import { NextResponse, type NextRequest } from "next/server";
import { obtenerSesion } from "@/lib/amplify-server";
import { rutaInicial, rutaPermitida } from "@/lib/acceso";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const response = NextResponse.next();
  const sesion = await obtenerSesion(request, response);

  if (pathname === "/login") {
    if (sesion && sesion.roles.length > 0) {
      return NextResponse.redirect(new URL(rutaInicial(sesion.roles), request.url));
    }
    return response;
  }

  if (!sesion) {
    const url = new URL("/login", request.url);
    if (pathname !== "/") url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  if (pathname === "/") {
    return NextResponse.redirect(new URL(rutaInicial(sesion.roles), request.url));
  }

  if (!rutaPermitida(sesion.roles, pathname)) {
    return NextResponse.redirect(new URL(rutaInicial(sesion.roles), request.url));
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icons/|manifest.webmanifest|sw.js|offline|api/health).*)",
  ],
};
