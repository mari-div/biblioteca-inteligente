import { useState } from "react";
import Modal from "../../components/common/Modal.jsx";
import Icon from "../../components/Icon.jsx";
import ReservaForm from "./ReservaForm.jsx";
import { fmtDate } from "../../utils/dates.js";

const COLS = [
  { id: "pendiente", label: "Pendientes" },
  { id: "lista", label: "Listas para recoger" },
  { id: "cancelada", label: "Canceladas" },
];

/**
 * Puesto de una reserva pendiente en la cola de su libro (1 = la siguiente en recibirlo) y cuántas hay.
 * `todas` son las reservas de todos los usuarios: un lector solo ve las suyas en pantalla, pero su puesto
 * depende también de las de los demás.
 */
export function puestoEnCola(reserva, todas) {
  const cola = todas
    .filter((r) => r.estado === "pendiente" && r.idLibro === reserva.idLibro)
    .sort((a, b) => (a.fechaReserva === b.fechaReserva ? a.idReserva - b.idReserva : a.fechaReserva < b.fechaReserva ? -1 : 1));
  return { puesto: cola.findIndex((r) => r.idReserva === reserva.idReserva) + 1, total: cola.length };
}

export default function Reservas({ store, todas, canManage, pushToast }) {
  const { reservas, usuarios, libros } = store;
  const todasLasReservas = todas || reservas.items;
  const [creating, setCreating] = useState(false);

  const userName = (id) => usuarios.items.find((u) => u.idUsuario === id)?.nombre || "—";
  const bookTitle = (id) => libros.items.find((l) => l.idLibro === id)?.titulo || "—";

  const move = async (r, estado) => { await reservas.update(r.idReserva, { ...r, estado }); pushToast("success", "Reserva actualizada."); };
  const save = async (form) => { await reservas.create(form); setCreating(false); pushToast("success", "Reserva registrada."); };

  return (
    <>
      <div className="section-head">
        <div className="section-note">
          {canManage ? "" : "Para reservar un libro prestado, ve al Catálogo."}
        </div>
        {canManage && (
          <button className="btn btn-primary" onClick={() => setCreating(true)}>
            <Icon name="plus" size={15} /> Nueva reserva
          </button>
        )}
      </div>

      <div className="board">
        {COLS.map((col) => {
          const items = reservas.items.filter((r) => r.estado === col.id);
          return (
            <div key={col.id} className="board-col">
              <h4>{col.label}<span>{items.length}</span></h4>
              {items.length ? (
                items.map((r) => (
                  <div key={r.idReserva} className="res-card">
                    <div className="titulo">{bookTitle(r.idLibro)}</div>
                    <div className="meta">{canManage ? `${userName(r.idUsuario)} · ` : ""}{fmtDate(r.fechaReserva)}</div>
                    {col.id === "pendiente" && <PuestoCola {...puestoEnCola(r, todasLasReservas)} propio={!canManage} />}
                    {canManage && (
                      <div className="actions">
                        {col.id === "pendiente" && (
                          <>
                            <button className="btn btn-sm" onClick={() => move(r, "lista")}>Marcar lista</button>
                            <button className="btn btn-sm btn-danger" onClick={() => move(r, "cancelada")}>Cancelar</button>
                          </>
                        )}
                        {col.id === "lista" && (
                          <button className="btn btn-sm" onClick={() => reservas.remove(r.idReserva)}>Entregada · cerrar</button>
                        )}
                        {col.id === "cancelada" && (
                          <button className="btn btn-sm" onClick={() => move(r, "pendiente")}>Reactivar</button>
                        )}
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <p className="muted">Nada por aquí.</p>
              )}
            </div>
          );
        })}
      </div>

      {creating && (
        <Modal title="Nueva reserva" onClose={() => setCreating(false)}>
          <ReservaForm usuarios={usuarios.items.filter((u) => u.rol === "lector")} libros={libros.items} onSubmit={save} onCancel={() => setCreating(false)} />
        </Modal>
      )}
    </>
  );
}

function PuestoCola({ puesto, total, propio }) {
  if (!puesto) return null;
  const texto = propio
    ? puesto === 1 ? "Eres el primero en la lista" : `Eres el ${puesto}.º en la lista`
    : puesto === 1 ? `Siguiente en recibirlo${total > 1 ? ` · ${total} en cola` : ""}` : `Puesto ${puesto} de ${total} en la cola`;
  return (
    <div className={"cola-puesto" + (puesto === 1 ? " primero" : "")}>
      <span className="cola-num" aria-hidden="true">{puesto}</span>
      {texto}
    </div>
  );
}
