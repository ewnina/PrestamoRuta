import { Badge } from "@/components/ui/Badge";
import { formatearMonto } from "@/lib/formato";
import type { EstadoPrestamo, ResumenPrestamo } from "@/lib/negocio/tipos";

export function EstadoBadge({ estado }: { estado: EstadoPrestamo }) {
  const color = estado === "Saldado" ? "success" : estado === "Atrasado" ? "danger" : "info";
  return <Badge color={color}>{estado}</Badge>;
}

function Dato({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs uppercase text-gray-500">{etiqueta}</dt>
      <dd className="text-lg font-semibold">{children}</dd>
    </div>
  );
}

export function ResumenCard({ resumen }: { resumen: ResumenPrestamo }) {
  return (
    <dl className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
      <Dato etiqueta="Saldo de capital">{formatearMonto(resumen.saldoCapital)}</Dato>
      <Dato etiqueta="Interés pendiente">{formatearMonto(resumen.interesPendiente)}</Dato>
      <Dato etiqueta="Meses de atraso">{resumen.mesesAtraso}</Dato>
      <Dato etiqueta="Capital abonado">{formatearMonto(resumen.capitalAbonado)}</Dato>
      <Dato etiqueta="Etapa">{resumen.etapa}</Dato>
      <Dato etiqueta="Estado">
        <EstadoBadge estado={resumen.estado} />
      </Dato>
    </dl>
  );
}
