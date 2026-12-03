import { genreColor } from "../../utils/format.js";
import { today } from "../../utils/dates.js";
import { diasEntre } from "../prestamos/SeguimientoPrestamo.jsx";
import AnimatedNumber from "../../components/common/AnimatedNumber.jsx";
import EmptyState from "../../components/common/EmptyState.jsx";

const MESES = 6;

/**
 * Estadísticas para el personal de la biblioteca, calculadas en el navegador a partir de los préstamos:
 * préstamos por mes, libros más prestados, géneros más leídos y puntualidad en las devoluciones.
 * Los gráficos son HTML/SVG con los colores del sistema de diseño (sin librerías de gráficos).
 */
export default function Estadisticas({ store }) {
  const { prestamos, libros, generos } = store;
  const hoy = today.toISOString().slice(0, 10);

  // Solo cuentan los préstamos que llegaron a entregarse (no las solicitudes pendientes ni las rechazadas).
  const reales = prestamos.items.filter((p) => p.estado === "activo" || p.estado === "devuelto");

  // ---- Préstamos por mes (últimos 6, incluido el actual) ----
  const porMes = Array.from({ length: MESES }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth() - (MESES - 1 - i), 1);
    const clave = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    return {
      clave,
      etiqueta: d.toLocaleDateString("es-ES", { month: "short" }).replace(".", ""),
      total: reales.filter((p) => p.fechaPrestamo?.slice(0, 7) === clave).length,
    };
  });
  const maxMes = Math.max(1, ...porMes.map((m) => m.total));

  // ---- Top 5 libros ----
  const conteoLibro = new Map();
  reales.forEach((p) => conteoLibro.set(p.idLibro, (conteoLibro.get(p.idLibro) || 0) + 1));
  const top = [...conteoLibro.entries()]
    .map(([idLibro, total]) => ({ libro: libros.items.find((l) => l.idLibro === idLibro), total }))
    .filter((x) => x.libro)
    .sort((a, b) => b.total - a.total || a.libro.titulo.localeCompare(b.libro.titulo))
    .slice(0, 5);
  const maxTop = Math.max(1, ...top.map((t) => t.total));

  // ---- Géneros más leídos ----
  const conteoGenero = new Map();
  reales.forEach((p) => {
    const idGenero = libros.items.find((l) => l.idLibro === p.idLibro)?.idGenero;
    if (idGenero != null) conteoGenero.set(idGenero, (conteoGenero.get(idGenero) || 0) + 1);
  });
  const porGenero = generos.items
    .map((g) => ({ ...g, total: conteoGenero.get(g.idGenero) || 0 }))
    .filter((g) => g.total > 0)
    .sort((a, b) => b.total - a.total);
  const totalGeneros = porGenero.reduce((s, g) => s + g.total, 0);

  // ---- Puntualidad ----
  const entregados = prestamos.items.filter((p) => p.estado === "devuelto" && p.fechaEntrega && p.fechaDevolucion);
  const aTiempo = entregados.filter((p) => p.fechaEntrega <= p.fechaDevolucion).length;
  const conRetraso = entregados.length - aTiempo;
  const vencidosAhora = prestamos.items.filter((p) => p.estado === "activo" && p.fechaDevolucion && p.fechaDevolucion < hoy).length;
  const tasa = entregados.length ? Math.round((aTiempo / entregados.length) * 100) : null;

  const duraciones = entregados.map((p) => diasEntre(p.fechaPrestamo, p.fechaEntrega)).filter((d) => d >= 0);
  const duracionMedia = duraciones.length ? Math.round(duraciones.reduce((s, d) => s + d, 0) / duraciones.length) : null;
  const lectores = new Set(reales.map((p) => p.idUsuario)).size;

  if (!reales.length) {
    return <div className="card"><EmptyState title="Aún no hay datos" sub="Las estadísticas aparecerán cuando se registren los primeros préstamos." /></div>;
  }

  return (
    <>
      <div className="stat-grid">
        <div className="card stat-card">
          <div className="stat-label">Préstamos registrados</div>
          <div className="stat-num"><AnimatedNumber value={reales.length} /></div>
          <div className="stat-sub">{porMes[MESES - 1].total} este mes</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Lectores con préstamos</div>
          <div className="stat-num"><AnimatedNumber value={lectores} /></div>
          <div className="stat-sub">Han llevado al menos un libro</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Devoluciones a tiempo</div>
          <div className="stat-num">{tasa == null ? "—" : <><AnimatedNumber value={tasa} />%</>}</div>
          <div className={"stat-sub" + (vencidosAhora ? " warn" : "")}>{vencidosAhora ? `${vencidosAhora} ${vencidosAhora === 1 ? "préstamo vencido" : "préstamos vencidos"} ahora` : "Ningún préstamo vencido"}</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Duración media</div>
          <div className="stat-num">{duracionMedia == null ? "—" : <><AnimatedNumber value={duracionMedia} /><span className="stat-unidad"> días</span></>}</div>
          <div className="stat-sub">Desde que se presta hasta que vuelve</div>
        </div>
      </div>

      <div className="stats-grid">
        <section className="card panel stats-mes">
          <h3>Préstamos por mes</h3>
          <p className="stats-lead">Últimos {MESES} meses</p>
          <div className="columnas" role="list">
            {porMes.map((m, i) => (
              <div key={m.clave} className={"columna" + (i === MESES - 1 ? " actual" : "")} role="listitem" aria-label={`${m.etiqueta}: ${m.total} préstamos`}>
                <div className="columna-area">
                  <span className="columna-valor">{m.total}</span>
                  <span className="columna-barra" style={{ height: `${(m.total / maxMes) * 82}%`, animationDelay: i * 60 + "ms" }} />
                </div>
                <span className="columna-mes">{m.etiqueta}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="card panel">
          <h3>Puntualidad</h3>
          <p className="stats-lead">Devoluciones dentro del plazo</p>
          {entregados.length ? (
            <div className="puntualidad">
              <Dona valor={aTiempo} total={entregados.length} />
              <ul className="leyenda">
                <li><span className="leyenda-punto bien" /> A tiempo <strong>{aTiempo}</strong></li>
                <li><span className="leyenda-punto tarde" /> Con retraso <strong>{conRetraso}</strong></li>
                <li><span className="leyenda-punto vacio" /> Vencidos sin devolver <strong>{vencidosAhora}</strong></li>
              </ul>
            </div>
          ) : (
            <p className="muted">Aún no hay devoluciones registradas.</p>
          )}
        </section>

        <section className="card panel">
          <h3>Libros más prestados</h3>
          <p className="stats-lead">Top 5</p>
          <ol className="barras">
            {top.map(({ libro, total }, i) => (
              <li key={libro.idLibro}>
                <div className="barra-cabecera">
                  <span className="barra-nombre"><span className="barra-pos">{i + 1}</span>{libro.titulo}</span>
                  <span className="barra-valor">{total}</span>
                </div>
                <div className="barra-pista"><span style={{ width: `${(total / maxTop) * 100}%`, background: genreColor(libro.idGenero), animationDelay: i * 60 + "ms" }} /></div>
              </li>
            ))}
          </ol>
        </section>

        <section className="card panel">
          <h3>Géneros más leídos</h3>
          <p className="stats-lead">Porcentaje de los préstamos</p>
          <ol className="barras">
            {porGenero.map((g, i) => {
              const pct = Math.round((g.total / totalGeneros) * 100);
              return (
                <li key={g.idGenero}>
                  <div className="barra-cabecera">
                    <span className="barra-nombre"><span className="genre-dot" style={{ background: genreColor(g.idGenero) }} />{g.nombre}</span>
                    <span className="barra-valor">{pct}%</span>
                  </div>
                  <div className="barra-pista"><span style={{ width: `${pct}%`, background: genreColor(g.idGenero), animationDelay: i * 60 + "ms" }} /></div>
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    </>
  );
}

function Dona({ valor, total }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const frac = total ? valor / total : 0;
  return (
    <svg className="dona" viewBox="0 0 140 140" role="img" aria-label={`${Math.round(frac * 100)}% de devoluciones a tiempo`}>
      <circle cx="70" cy="70" r={r} className="dona-fondo" />
      <circle cx="70" cy="70" r={r} className="dona-valor" strokeDasharray={`${frac * c} ${c}`} transform="rotate(-90 70 70)" />
      <text x="70" y="68" textAnchor="middle" className="dona-num">{Math.round(frac * 100)}%</text>
      <text x="70" y="88" textAnchor="middle" className="dona-sub">a tiempo</text>
    </svg>
  );
}
