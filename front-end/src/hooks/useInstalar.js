import { useEffect, useState } from "react";

/*
 * Chrome lanza `beforeinstallprompt` una sola vez, al cargar la página. Si solo se escucha
 * cuando se abre Ajustes, el evento ya se perdió. Por eso se captura aquí, a nivel de módulo,
 * y los componentes se suscriben al estado guardado.
 */
let eventoGuardado = null;
let instaladaGuardada = typeof window !== "undefined" && (window.matchMedia?.("(display-mode: standalone)").matches ?? false);
const oyentes = new Set();
const avisar = () => oyentes.forEach((fn) => fn());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (ev) => {
    ev.preventDefault();
    eventoGuardado = ev;
    avisar();
  });
  window.addEventListener("appinstalled", () => {
    eventoGuardado = null;
    instaladaGuardada = true;
    avisar();
  });
}

/** Expone la instalación de la PWA: `puedeInstalar` es true cuando el navegador ofrece instalarla. */
export function useInstalar() {
  const [, forzar] = useState(0);

  useEffect(() => {
    const fn = () => forzar((n) => n + 1);
    oyentes.add(fn);
    return () => { oyentes.delete(fn); };
  }, []);

  const instalar = async () => {
    const evento = eventoGuardado;
    if (!evento) return;
    evento.prompt();
    await evento.userChoice;
    eventoGuardado = null;
    avisar();
  };

  return { puedeInstalar: Boolean(eventoGuardado), instalada: instaladaGuardada, instalar };
}
