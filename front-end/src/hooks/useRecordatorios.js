import { useEffect } from "react";
import { readLocal, writeLocal } from "../utils/storage.js";
import { today, iso } from "../utils/dates.js";

export const RECORDATORIOS_KEY = "bi_recordatorios";
export const recordatoriosSoportados = () => typeof window !== "undefined" && "Notification" in window;

const diasHasta = (fecha) => Math.round((new Date(fecha + "T00:00:00") - new Date(iso(today) + "T00:00:00")) / 86400000);

async function mostrar(titulo, cuerpo, etiqueta) {
  const opciones = { body: cuerpo, icon: "/icon-192.png", tag: etiqueta };
  // Con service worker el aviso sigue funcionando al pulsarlo aunque la pestaña ya no sea la misma.
  const registro = await navigator.serviceWorker?.getRegistration?.();
  if (registro?.showNotification) registro.showNotification(titulo, opciones);
  else new Notification(titulo, opciones);
}

/**
 * Recordatorios de devolución del navegador: al abrir la app, avisa de los préstamos propios que vencen en
 * 2 días o menos (o ya vencidos), una sola vez por préstamo y por día.
 * Limitación: solo funciona con la app abierta. Avisar con ella cerrada exigiría notificaciones push desde el servidor.
 */
export function useRecordatorios({ prestamos, libros, viewer, activo }) {
  useEffect(() => {
    if (!activo || !viewer || !recordatoriosSoportados() || Notification.permission !== "granted") return;

    const clave = `${RECORDATORIOS_KEY}_avisados_${iso(today)}`;
    const avisados = new Set(readLocal(clave, []));
    const pendientes = prestamos.filter(
      (p) => p.idUsuario === viewer.idUsuario && p.estado === "activo" && p.fechaDevolucion && diasHasta(p.fechaDevolucion) <= 2 && !avisados.has(p.idPrestamo)
    );

    pendientes.forEach((p) => {
      const dias = diasHasta(p.fechaDevolucion);
      const titulo = libros.find((l) => l.idLibro === p.idLibro)?.titulo || "tu libro";
      const cuando = dias < 0 ? `venció hace ${-dias} día${dias === -1 ? "" : "s"}` : dias === 0 ? "vence hoy" : dias === 1 ? "vence mañana" : "vence en 2 días";
      mostrar("Recordatorio de devolución", `"${titulo}" ${cuando}.`, `prestamo-${p.idPrestamo}`);
      avisados.add(p.idPrestamo);
    });
    if (pendientes.length) writeLocal(clave, [...avisados]);
  }, [prestamos, libros, viewer, activo]);
}
