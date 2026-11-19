import { useState } from "react";
import Modal from "../../components/common/Modal.jsx";
import Icon from "../../components/Icon.jsx";
import EmptyState from "../../components/common/EmptyState.jsx";
import BookCover from "../../components/common/BookCover.jsx";
import AvgStars from "../../components/common/AvgStars.jsx";
import LibroForm from "./LibroForm.jsx";
import LibroDetailModal from "./LibroDetailModal.jsx";
import Sorpresa from "./Sorpresa.jsx";
import PrestamoForm from "../prestamos/PrestamoForm.jsx";
import { MOODS, coincideMood } from "./moods.js";
import { genreColor } from "../../utils/format.js";
import { today, iso, addDays } from "../../utils/dates.js";
import { conTransicion, esperarImagen, inclinacion } from "../../utils/transitions.js";

const NOMBRE_VT = "portada-libro"; // mismo nombre que la portada grande de LibroDetailModal
const portadaTarjeta = (id) => document.querySelector(`[data-libro="${id}"] .book-cover`);

export default function Catalogo({ store, viewer, mode, canManage, onManage, pushToast, generoInicial = "todos" }) {
  const { libros, autores, generos, prestamos, reservas, calificaciones, usuarios } = store;
  const [q, setQ] = useState("");
  const [genFilter, setGenFilter] = useState(generoInicial);
  const [availFilter, setAvailFilter] = useState("todos");
  const [mood, setMood] = useState(null);
  const [sorpresa, setSorpresa] = useState(false);
  const cargando = mode === "live" && libros.loading;
  const [editing, setEditing] = useState(null); // libro | "new" | null
  const [detail, setDetail] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [prestando, setPrestando] = useState(null); // libro que el personal presta a un lector
  const lectores = usuarios.items.filter((u) => u.rol === "lector");

  const nombreGenero = (idGenero) => generos.items.find((g) => g.idGenero === idGenero)?.nombre || "";

  // Búsqueda, género y disponibilidad. El ánimo se aplica aparte para que cada chip cuente lo que realmente saldría.
  const pasaFiltros = (l) => {
    if (genFilter !== "todos" && l.idGenero !== Number(genFilter)) return false;
    if (availFilter === "disp" && !l.disponible) return false;
    if (availFilter === "prest" && l.disponible) return false;
    if (q) {
      const autorNombre = autores.items.find((a) => a.idAutor === l.idAutor)?.nombre || "";
      if (!l.titulo.toLowerCase().includes(q.toLowerCase()) && !autorNombre.toLowerCase().includes(q.toLowerCase())) return false;
    }
    return true;
  };
  const base = libros.items.filter(pasaFiltros);
  const moodsConLibros = MOODS
    .map((m) => ({ ...m, n: base.filter((l) => coincideMood(m, l, nombreGenero(l.idGenero))).length }))
    .filter((m) => m.n > 0 || m.id === mood);

  // La portada "vuela" de la tarjeta a la ficha (y vuelve al cerrar) con una View Transition.
  const abrirFicha = (l) => {
    const el = portadaTarjeta(l.idLibro);
    if (el) el.style.viewTransitionName = NOMBRE_VT;
    conTransicion(() => setDetail(l), {
      antes: () => { if (el) el.style.viewTransitionName = ""; },
      despues: () => esperarImagen(".modal .book-cover img"),
    });
  };
  const cerrarFicha = () => {
    const id = detail?.idLibro;
    let el = null;
    const t = conTransicion(() => setDetail(null), {
      despues: () => { el = portadaTarjeta(id); if (el) el.style.viewTransitionName = NOMBRE_VT; },
    });
    const limpiar = () => { if (el) el.style.viewTransitionName = ""; };
    if (t) t.finished.finally(limpiar); else limpiar();
  };

  const moodActivo = MOODS.find((m) => m.id === mood);
  const filtered = moodActivo ? base.filter((l) => coincideMood(moodActivo, l, nombreGenero(l.idGenero))) : base;

  const saveLibro = async (form) => {
    if (editing === "new") { await libros.create(form); pushToast("success", "Libro agregado al catálogo."); }
    else { await libros.update(editing.idLibro, form); pushToast("success", "Libro actualizado."); }
    setEditing(null);
  };

  // El hook ya avisa del error (por ejemplo, una regla de negocio), así que aquí solo se evita seguir.
  const yaSolicitado = (libro) =>
    prestamos.items.some((p) => p.idLibro === libro.idLibro && p.idUsuario === viewer?.idUsuario && p.estado === "solicitado");

  // El lector no presta directamente: envía una solicitud que el bibliotecario aprueba al entregar el libro.
  const solicitar = async (libro) => {
    if (!viewer) return;
    try {
      await prestamos.create({ idUsuario: viewer.idUsuario, idLibro: libro.idLibro, fechaPrestamo: iso(today), estado: "solicitado" });
      pushToast("success", "Solicitud enviada. El bibliotecario la revisará y te avisará.");
    } catch { /* ya notificado */ }
  };

  // Préstamo en mostrador: el personal elige a qué lector se lo entrega.
  const prestarALector = async (form) => {
    const libro = prestando;
    try {
      await prestamos.create({ ...form, estado: "activo" });
      // En modo live el backend ya marca el libro como no disponible; solo se vuelve a leer.
      if (mode === "demo") await libros.update(libro.idLibro, { ...libro, disponible: false });
      else await libros.refresh();
      const lector = usuarios.items.find((u) => u.idUsuario === form.idUsuario);
      pushToast("success", `Préstamo de "${libro.titulo}" registrado para ${lector?.nombre || "el lector"}.`);
      setPrestando(null);
    } catch { /* ya notificado */ }
  };
  const quickReservar = async (libro) => {
    if (!viewer) return;
    try {
      await reservas.create({ idUsuario: viewer.idUsuario, idLibro: libro.idLibro, estado: "pendiente" });
      pushToast("success", canManage ? `Reserva registrada para ${viewer.nombre}.` : "Reserva registrada. Te avisaremos cuando el libro esté listo.");
    } catch { /* ya notificado */ }
  };

  return (
    <>
      <div className="section-head">
        <div className="toolbar">
          <div className="search">
            <Icon name="search" size={15} />
            <input type="search" aria-label="Buscar libros" value={q} onChange={(ev) => setQ(ev.target.value)} placeholder="Buscar por título o autor" />
          </div>
          <select className="filter" aria-label="Filtrar por género" value={genFilter} onChange={(ev) => setGenFilter(ev.target.value)}>
            <option value="todos">Todos los géneros</option>
            {generos.items.map((g) => (
              <option key={g.idGenero} value={g.idGenero}>{g.nombre}</option>
            ))}
          </select>
          <select className="filter" aria-label="Filtrar por disponibilidad" value={availFilter} onChange={(ev) => setAvailFilter(ev.target.value)}>
            <option value="todos">Disponibilidad</option>
            <option value="disp">Disponibles</option>
            <option value="prest">Prestados</option>
          </select>
          <button type="button" className="btn" onClick={() => setSorpresa(true)}>
            <Icon name="sparkles" size={15} /> Sorpréndeme
          </button>
        </div>
        {canManage && (
          <div className="toolbar">
            <button className="btn" onClick={onManage}>Autores y géneros</button>
            <button className="btn btn-primary" onClick={() => setEditing("new")}>
              <Icon name="plus" size={15} /> Nuevo libro
            </button>
          </div>
        )}
      </div>

      {moodsConLibros.length > 0 && (
        <div className="mood-row" role="group" aria-label="¿Qué te apetece hoy?">
          <span className="mood-label">¿Qué te apetece hoy?</span>
          {moodsConLibros.map((m) => (
            <button
              key={m.id}
              type="button"
              className={"chip" + (mood === m.id ? " active" : "")}
              aria-pressed={mood === m.id}
              onClick={() => setMood(mood === m.id ? null : m.id)}
            >
              {m.label} <span className="chip-n">{m.n}</span>
            </button>
          ))}
        </div>
      )}

      {cargando ? (
        <div className="book-grid" aria-busy="true" aria-label="Cargando catálogo">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="book-card skeleton-card" aria-hidden="true">
              <div className="skeleton skel-cover" />
              <div className="skeleton skel-line" />
              <div className="skeleton skel-line short" />
            </div>
          ))}
        </div>
      ) : filtered.length ? (
        <div className="book-grid">
          {filtered.map((l, i) => {
            const autor = autores.items.find((a) => a.idAutor === l.idAutor);
            const genero = generos.items.find((g) => g.idGenero === l.idGenero);
            return (
              <article key={l.idLibro} className="book-card" data-libro={l.idLibro} style={{ "--i": Math.min(i, 16) }}>
                {/* La portada y el título abren la ficha: el resto de la tarjeta queda para la acción. */}
                <button type="button" className="book-cover-btn" aria-label={`Ver ficha de ${l.titulo}`} onClick={() => abrirFicha(l)} {...inclinacion}>
                  <BookCover libro={l} autor={autor?.nombre} />
                </button>
                <div className="book-info">
                  <button type="button" className="book-title" onClick={() => abrirFicha(l)}>{l.titulo}</button>
                  <div className="book-author">{autor?.nombre || "Autor desconocido"}</div>
                </div>
                {genero && (
                  <span className="genre-badge" style={{ background: genreColor(l.idGenero) + "22" }}>
                    <span className="genre-dot" style={{ background: genreColor(l.idGenero) }} />
                    {genero.nombre}
                  </span>
                )}
                <div className="book-meta">
                  <span className="avail">
                    <span className={"dot " + (l.disponible ? "on" : "off")} />
                    {l.disponible ? "Disponible" : "Prestado"}
                  </span>
                  <button type="button" className="rating-link" title="Ver y dejar reseñas" aria-label={`Ver reseñas de ${l.titulo}`} onClick={() => abrirFicha(l)}>
                    <AvgStars items={calificaciones.items} idLibro={l.idLibro} />
                  </button>
                </div>
                <button type="button" className="book-more" onClick={() => abrirFicha(l)}>
                  <Icon name="star" size={13} /> Ver ficha y reseñas
                </button>
                <div className="book-actions">
                  {l.disponible && canManage ? (
                    <button className="btn btn-sm btn-primary" onClick={() => setPrestando(l)}>Prestar</button>
                  ) : l.disponible && yaSolicitado(l) ? (
                    <button className="btn btn-sm" disabled>Solicitado</button>
                  ) : l.disponible ? (
                    <button className="btn btn-sm btn-primary" onClick={() => solicitar(l)}>Solicitar préstamo</button>
                  ) : (
                    <button className="btn btn-sm" onClick={() => quickReservar(l)}>Reservar</button>
                  )}
                  {canManage && (
                    <>
                      <button type="button" className="icon-btn sm" title="Editar" aria-label={`Editar ${l.titulo}`} onClick={() => setEditing(l)}>
                        <Icon name="edit" size={14} />
                      </button>
                      <button type="button" className="icon-btn sm" title="Eliminar" aria-label={`Eliminar ${l.titulo}`} onClick={() => setConfirmDelete(l)}>
                        <Icon name="trash" size={14} />
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="card">
          <EmptyState title="No hay libros que coincidan" sub="Ajusta la búsqueda, los filtros o el ánimo elegido, o agrega un nuevo libro al catálogo." />
        </div>
      )}

      {editing && (
        <Modal title={editing === "new" ? "Nuevo libro" : "Editar libro"} onClose={() => setEditing(null)}>
          <LibroForm
            initial={editing === "new" ? null : editing}
            autores={autores.items}
            generos={generos.items}
            onSubmit={saveLibro}
            onCancel={() => setEditing(null)}
          />
        </Modal>
      )}

      {prestando && (
        <Modal title={`Prestar "${prestando.titulo}"`} onClose={() => setPrestando(null)}>
          <PrestamoForm
            key={prestando.idLibro}
            nuevo
            initial={{ idUsuario: lectores[0]?.idUsuario, idLibro: prestando.idLibro, fechaPrestamo: iso(today), fechaDevolucion: iso(addDays(today, 14)), estado: "activo" }}
            usuarios={lectores}
            libros={[prestando]}
            onSubmit={prestarALector}
            onCancel={() => setPrestando(null)}
          />
        </Modal>
      )}

      {detail && <LibroDetailModal libro={detail} store={store} viewer={viewer} onClose={cerrarFicha} pushToast={pushToast} />}

      {sorpresa && (
        <Sorpresa
          store={store}
          viewer={viewer}
          onClose={() => setSorpresa(false)}
          onVerFicha={(libro) => { setSorpresa(false); setDetail(libro); }}
        />
      )}

      {confirmDelete && (
        <Modal
          title="Eliminar libro"
          onClose={() => setConfirmDelete(null)}
          footer={
            <>
              <button className="btn" onClick={() => setConfirmDelete(null)}>Cancelar</button>
              <button
                className="btn btn-danger"
                onClick={async () => { await libros.remove(confirmDelete.idLibro); setConfirmDelete(null); pushToast("success", "Libro eliminado."); }}
              >
                Eliminar
              </button>
            </>
          }
        >
          <p>{`¿Eliminar "${confirmDelete.titulo}" del catálogo? Esta acción no se puede deshacer.`}</p>
        </Modal>
      )}
    </>
  );
}
