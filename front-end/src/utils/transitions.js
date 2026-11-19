import { flushSync } from "react-dom";

const reducido = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Ejecuta un cambio de estado de React dentro de una View Transition del navegador, para que los
 * elementos con el mismo `view-transition-name` (p. ej. la portada de un libro) se muevan de una
 * vista a otra en lugar de saltar. Sin soporte del navegador, o con movimiento reducido, el cambio
 * se aplica al instante y sin animación.
 *
 * @param {() => void} actualizar  el cambio de estado (p. ej. () => setDetail(libro))
 * @param {{antes?: () => void, despues?: () => (void|Promise<void>)}} ganchos
 *        antes: corre justo después de capturar la vista antigua; despues: tras pintar la nueva
 * @returns la transición, o null si no hubo animación
 */
export function conTransicion(actualizar, { antes, despues } = {}) {
  if (typeof document.startViewTransition !== "function" || reducido()) {
    antes?.();
    actualizar();
    despues?.();
    return null;
  }
  const raiz = document.documentElement;
  raiz.classList.add("vt-activa");
  const transicion = document.startViewTransition(async () => {
    antes?.();
    flushSync(actualizar);
    await despues?.();
  });
  transicion.finished.finally(() => raiz.classList.remove("vt-activa"));
  return transicion;
}

/** Espera (máx. `ms`) a que cargue la imagen que cumple el selector, para que la transición no capture un hueco vacío. */
export function esperarImagen(selector, ms = 600) {
  return new Promise((resolver) => {
    const img = document.querySelector(selector);
    if (!img || img.complete) return resolver();
    img.addEventListener("load", () => resolver(), { once: true });
    img.addEventListener("error", () => resolver(), { once: true });
    setTimeout(resolver, ms);
  });
}

/** Inclinación 3D sutil de un elemento según dónde está el cursor (solo ratón, y sin movimiento reducido). */
export const inclinacion = {
  onPointerMove(ev) {
    if (ev.pointerType !== "mouse" || reducido()) return;
    const caja = ev.currentTarget.getBoundingClientRect();
    const x = (ev.clientX - caja.left) / caja.width - 0.5;
    const y = (ev.clientY - caja.top) / caja.height - 0.5;
    ev.currentTarget.style.setProperty("--ry", `${(x * 12).toFixed(2)}deg`);
    ev.currentTarget.style.setProperty("--rx", `${(-y * 12).toFixed(2)}deg`);
  },
  onPointerLeave(ev) {
    ev.currentTarget.style.removeProperty("--rx");
    ev.currentTarget.style.removeProperty("--ry");
  },
};
