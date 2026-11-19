import { useEffect, useState } from "react";

/** Expone la instalación de la PWA: `puedeInstalar` es true cuando el navegador ofrece instalarla. */
export function useInstalar() {
  const [evento, setEvento] = useState(null);
  const [instalada, setInstalada] = useState(() => window.matchMedia?.("(display-mode: standalone)").matches ?? false);

  useEffect(() => {
    const alOfrecer = (ev) => { ev.preventDefault(); setEvento(ev); };
    const alInstalar = () => { setEvento(null); setInstalada(true); };
    window.addEventListener("beforeinstallprompt", alOfrecer);
    window.addEventListener("appinstalled", alInstalar);
    return () => {
      window.removeEventListener("beforeinstallprompt", alOfrecer);
      window.removeEventListener("appinstalled", alInstalar);
    };
  }, []);

  const instalar = async () => {
    if (!evento) return;
    evento.prompt();
    await evento.userChoice;
    setEvento(null);
  };

  return { puedeInstalar: Boolean(evento), instalada, instalar };
}
