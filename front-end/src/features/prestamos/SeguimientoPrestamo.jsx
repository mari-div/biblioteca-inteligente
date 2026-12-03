import Icon from "../../components/Icon.jsx";
import { today, iso } from "../../utils/dates.js";

const PASOS = ["Solicitado", "Aprobado", "En curso", "Devuelto"];
// Hasta qué paso llegó cada estado (índice en PASOS).
const ALCANZADO = { solicitado: 0, activo: 2, devuelto: 3 };
// A partir de cuántos días restantes la barra pasa a ámbar.
const DIAS_AVISO = 3;

/** Días entre dos fechas "AAAA-MM-DD" (negativo si `hasta` es anterior). */
export function diasEntre(desde, hasta) {
  return Math.round((Date.parse(hasta) - Date.parse(desde)) / 86400000);
}

const plural = (n, palabra) => `${n} ${palabra}${n === 1 ? "" : "s"}`;

/**
 * Línea de tiempo de un préstamo (solicitado → aprobado → en curso → devuelto) y, si está en curso,
 * una barra que se va vaciando hasta la fecha de devolución: verde, ámbar en los últimos días y roja si venció.
 */
export default function SeguimientoPrestamo({ prestamo }) {
  const { estado, fechaPrestamo, fechaDevolucion, fechaEntrega } = prestamo;
  const rechazado = estado === "rechazado";
  const pasos = rechazado ? ["Solicitado", "Rechazado"] : PASOS;
  const alcanzado = rechazado ? 1 : ALCANZADO[estado] ?? 0;

  return (
    <div className="seguimiento">
      <ol className="linea-tiempo" aria-label="Progreso del préstamo">
        {pasos.map((paso, i) => {
          const clase = i < alcanzado || (i === alcanzado && estado === "devuelto") ? "hecho" : i === alcanzado ? "actual" : "";
          return (
            <li key={paso} className={"paso " + clase + (rechazado && i === 1 ? " rechazado" : "")} aria-current={clase === "actual" ? "step" : undefined}>
              <span className="paso-punto">{clase === "hecho" && <Icon name="check" size={10} />}{rechazado && i === 1 && <Icon name="x" size={10} />}</span>
              <span className="paso-nombre">{paso}</span>
            </li>
          );
        })}
      </ol>

      {estado === "activo" && fechaPrestamo && fechaDevolucion && <CuentaAtras desde={fechaPrestamo} hasta={fechaDevolucion} />}
      {estado === "solicitado" && <div className="seguimiento-nota">Esperando aprobación de la biblioteca</div>}
      {estado === "devuelto" && fechaEntrega && fechaDevolucion && <Entrega entrega={fechaEntrega} plazo={fechaDevolucion} />}
    </div>
  );
}

function CuentaAtras({ desde, hasta }) {
  const total = Math.max(1, diasEntre(desde, hasta));
  const quedan = diasEntre(iso(today), hasta);
  const tono = quedan < 0 ? "tarde" : quedan <= DIAS_AVISO ? "pronto" : "bien";
  // La barra representa el tiempo que queda: llena al prestar, vacía el día del vencimiento (y roja entera si ya venció).
  const pct = quedan < 0 ? 100 : Math.min(100, Math.max(4, (quedan / total) * 100));
  const texto = quedan < 0 ? `Vencido hace ${plural(-quedan, "día")}` : quedan === 0 ? "Vence hoy" : `Faltan ${plural(quedan, "día")}`;

  return (
    <div className={"cuenta-atras " + tono}>
      <div className="cuenta-barra" role="progressbar" aria-label="Tiempo restante del préstamo" aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.max(0, quedan)} aria-valuetext={texto}>
        <span style={{ width: pct + "%" }} />
      </div>
      <span className="cuenta-texto">{texto}</span>
    </div>
  );
}

function Entrega({ entrega, plazo }) {
  const retraso = diasEntre(plazo, entrega);
  return (
    <div className={"seguimiento-nota " + (retraso > 0 ? "tarde" : "bien")}>
      {retraso > 0 ? `Entregado con ${plural(retraso, "día")} de retraso` : "Entregado a tiempo"}
    </div>
  );
}
