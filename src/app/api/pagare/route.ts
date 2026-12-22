import { obtenerSesionServidor } from "@/lib/amplify-server";
import { cargarPrestamo } from "@/lib/cartera";
import { obtenerCliente } from "@/lib/clientes/consultas";
import { obtenerConfiguracion } from "@/lib/configuracion";
import { validarTextoPagare } from "@/lib/negocio/pagare";
import { CLIENTE_EJEMPLO, PRESTAMO_EJEMPLO, configConDefectos, crearPagarePdf } from "@/lib/pdf/crearPagare";

export const runtime = "nodejs";

function pdf(bytes: Uint8Array, nombre: string) {
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${nombre}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

function error(mensaje: string, status: number) {
  return Response.json({ error: mensaje }, { status });
}

async function exigirAdmin() {
  const sesion = await obtenerSesionServidor();
  if (!sesion) return error("Sesión no válida.", 401);
  if (!sesion.roles.includes("admin")) return error("No autorizado.", 403);
  return null;
}

/** GET /api/pagare?prestamoId=... -> pagaré del préstamo con la configuración guardada. */
export async function GET(request: Request) {
  const denegado = await exigirAdmin();
  if (denegado) return denegado;

  const prestamoId = new URL(request.url).searchParams.get("prestamoId");
  if (!prestamoId) return error("Falta el parámetro prestamoId.", 400);

  const f = await cargarPrestamo(prestamoId);
  if (!f) return error("El préstamo no existe.", 404);
  const cliente = await obtenerCliente(f.clienteId);
  if (!cliente) return error("El cliente del préstamo no existe.", 404);

  const config = await obtenerConfiguracion();
  const bytes = await crearPagarePdf(cliente, { ...f.prestamo, numero: f.numero }, config);
  return pdf(bytes, `pagare-${f.numero ?? f.id}.pdf`);
}

/**
 * POST /api/pagare -> vista previa SIN guardar. Usa lo que hay en pantalla (texto, título,
 * testigos, notario) sobre la configuración guardada, con datos de ejemplo o los de `prestamoId`.
 */
export async function POST(request: Request) {
  const denegado = await exigirAdmin();
  if (denegado) return denegado;

  let cuerpo: {
    texto?: string | null;
    titulo?: string;
    testigos?: boolean;
    notario?: boolean;
    prestamoId?: string;
  };
  try {
    cuerpo = await request.json();
  } catch {
    return error("Cuerpo de la solicitud inválido.", 400);
  }

  const texto = cuerpo.texto ?? null;
  if (texto !== null) {
    const problema = validarTextoPagare(texto);
    if (problema) return error(problema, 400);
  }

  const guardada = await obtenerConfiguracion();
  const config = configConDefectos({
    ...guardada,
    pagareTexto: texto,
    ...(cuerpo.titulo !== undefined && { pagareTitulo: cuerpo.titulo }),
    ...(cuerpo.testigos !== undefined && { pagareTestigos: cuerpo.testigos }),
    ...(cuerpo.notario !== undefined && { pagareNotario: cuerpo.notario }),
  });

  let cliente = CLIENTE_EJEMPLO;
  let prestamo = PRESTAMO_EJEMPLO;
  if (cuerpo.prestamoId) {
    const f = await cargarPrestamo(cuerpo.prestamoId);
    const real = f ? await obtenerCliente(f.clienteId) : null;
    if (f && real) {
      cliente = real;
      prestamo = { ...f.prestamo, numero: f.numero };
    }
  }

  const bytes = await crearPagarePdf(cliente, prestamo, config);
  return pdf(bytes, "vista-previa-pagare.pdf");
}
