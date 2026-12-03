import { useEffect, useRef } from "react";

/**
 * Avisos en tiempo real: mantiene abierto GET {baseUrl}/notificaciones/stream (Server-Sent Events) y llama a
 * `onNueva(notificacion)` cada vez que el backend publica una para el usuario de la sesión, y
 * `onCambio(lista)` cuando alguien modifica una lista compartida ("prestamos", "reservas", "libros"...).
 *
 * Se usa fetch en lugar de EventSource porque EventSource no permite enviar el header Authorization.
 * Si la conexión se cae, reintenta sola con espera creciente (1 s, 2 s... hasta 30 s).
 */
export function useNotificacionesEnVivo({ activo, baseUrl, token, onNueva, onCambio }) {
  const alNueva = useRef(onNueva);
  alNueva.current = onNueva;
  const alCambio = useRef(onCambio);
  alCambio.current = onCambio;

  useEffect(() => {
    if (!activo || !token) return undefined;

    const control = new AbortController();
    let terminado = false;
    let temporizador;
    let espera = 1000;

    const procesar = (bloque) => {
      let evento = "message";
      const datos = [];
      bloque.split("\n").forEach((linea) => {
        if (linea.startsWith("event:")) evento = linea.slice(6).trim();
        else if (linea.startsWith("data:")) datos.push(linea.slice(5).trim());
      });
      if (!datos.length) return;
      if (evento === "cambio") { alCambio.current?.(datos.join("").trim()); return; }
      if (evento !== "notificacion") return;
      try { alNueva.current?.(JSON.parse(datos.join("\n"))); } catch { /* aviso con formato inesperado: se ignora */ }
    };

    const conectar = async () => {
      try {
        const res = await fetch(`${baseUrl}/notificaciones/stream`, {
          headers: { Authorization: `Bearer ${token}`, Accept: "text/event-stream" },
          signal: control.signal,
        });
        // Sesión vencida o sin permiso: reintentar no serviría de nada.
        if (res.status === 401 || res.status === 403) { terminado = true; return; }
        if (!res.ok || !res.body) throw new Error("HTTP " + res.status);

        espera = 1000;
        const lector = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let pendiente = "";
        for (;;) {
          const { value, done } = await lector.read();
          if (done) break;
          pendiente += value.replace(/\r\n/g, "\n");
          let corte = pendiente.indexOf("\n\n");
          while (corte >= 0) {
            procesar(pendiente.slice(0, corte));
            pendiente = pendiente.slice(corte + 2);
            corte = pendiente.indexOf("\n\n");
          }
        }
      } catch {
        if (control.signal.aborted) return;
      }
      if (terminado || control.signal.aborted) return;
      temporizador = setTimeout(conectar, espera);
      espera = Math.min(espera * 2, 30000);
    };

    conectar();
    return () => {
      terminado = true;
      clearTimeout(temporizador);
      control.abort();
    };
  }, [activo, baseUrl, token]);
}
