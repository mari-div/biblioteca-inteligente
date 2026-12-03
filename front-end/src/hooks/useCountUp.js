import { useEffect, useRef, useState } from "react";

/** Cuenta desde el valor anterior hasta `objetivo` con una curva suave. Con movimiento reducido salta directo. */
export function useCountUp(objetivo, duracion = 800) {
  const [valor, setValor] = useState(0);
  const desde = useRef(0);

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      desde.current = objetivo;
      setValor(objetivo);
      return undefined;
    }
    const inicio = performance.now();
    const origen = desde.current;
    let cuadro;
    const paso = (ahora) => {
      const t = Math.min(1, (ahora - inicio) / duracion);
      const suave = 1 - Math.pow(1 - t, 3);
      const actual = Math.round(origen + (objetivo - origen) * suave);
      desde.current = actual;
      setValor(actual);
      if (t < 1) cuadro = requestAnimationFrame(paso);
    };
    cuadro = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(cuadro);
  }, [objetivo, duracion]);

  return valor;
}
