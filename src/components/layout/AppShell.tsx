"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { signOut } from "aws-amplify/auth";
import "@/lib/amplify-client";
import { useReconectarImpresora } from "@/components/impresion/useImpresora";
import { ToastProvider } from "@/components/ui/Toast";
import type { ItemNav } from "./navegacion";

interface AppShellProps {
  email: string;
  items: ItemNav[];
  children: ReactNode;
}

export function AppShell({ email, items, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [colapsado, setColapsado] = useState(false);
  const [menuMovil, setMenuMovil] = useState(false);
  useReconectarImpresora();

  async function cerrarSesion() {
    await signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <ToastProvider>
      <div className="flex min-h-screen">
        <aside
          className={`no-print fixed inset-y-0 left-0 z-30 flex flex-col bg-sidebar text-gray-200 transition-all md:static ${
            colapsado ? "md:w-16" : "md:w-60"
          } ${menuMovil ? "w-60" : "-translate-x-full md:translate-x-0"}`}
        >
          <div className="flex h-14 items-center border-b border-white/10 px-4 text-xl font-semibold text-white">
            <span aria-hidden>▣</span>
            {!colapsado && <span className="ml-2">LMS</span>}
          </div>
          <nav aria-label="Principal" className="flex-1 py-2">
            {items.map((item) => {
              const activo = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuMovil(false)}
                  aria-current={activo ? "page" : undefined}
                  title={item.etiqueta}
                  className={`mx-2 my-0.5 flex items-center rounded px-3 py-2 text-sm hover:bg-sidebar-hover ${
                    activo ? "bg-primary text-white" : ""
                  }`}
                >
                  <span aria-hidden className="w-5 text-center">
                    {item.icono}
                  </span>
                  {!colapsado && <span className="ml-3">{item.etiqueta}</span>}
                </Link>
              );
            })}
          </nav>
        </aside>

        {menuMovil && (
          <div className="fixed inset-0 z-20 bg-black/40 md:hidden" onClick={() => setMenuMovil(false)} aria-hidden />
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="no-print flex h-14 items-center justify-between border-b border-gray-300 bg-white px-4">
            <button
              type="button"
              aria-label="Alternar menú"
              className="rounded px-2 py-1 text-xl hover:bg-gray-100"
              onClick={() => {
                if (window.matchMedia("(min-width: 768px)").matches) setColapsado((c) => !c);
                else setMenuMovil((m) => !m);
              }}
            >
              ☰
            </button>
            <div className="flex items-center gap-3 text-sm">
              <span className="hidden sm:inline">{email}</span>
              <button
                type="button"
                onClick={cerrarSesion}
                className="rounded border border-gray-300 px-3 py-1 hover:bg-gray-100"
              >
                Cerrar sesión
              </button>
            </div>
          </header>

          <main className="flex-1 p-4">{children}</main>

          <footer className="no-print border-t border-gray-300 bg-white px-4 py-3 text-sm text-gray-600">
            LMS &mdash; Sistema de gestión de préstamos
          </footer>
        </div>
      </div>
    </ToastProvider>
  );
}
