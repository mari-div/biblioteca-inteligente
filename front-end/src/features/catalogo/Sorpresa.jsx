import { useEffect, useState } from "react";
import Modal from "../../components/common/Modal.jsx";
import Icon from "../../components/Icon.jsx";
import BookCover from "../../components/common/BookCover.jsx";
import EmptyState from "../../components/common/EmptyState.jsx";
import { elegirSorpresa } from "../recomendaciones/engine.js";

/** "Sorpréndeme": una carta boca abajo que se voltea y revela un libro disponible elegido al azar según tus gustos. */
export default function Sorpresa({ store, viewer, onClose, onVerFicha }) {
  const [elegido, setElegido] = useState(() => elegirSorpresa(viewer, store));
  const [volteada, setVolteada] = useState(false);

  // Cada vez que sale un libro nuevo, la carta se voltea tras una breve pausa.
  useEffect(() => {
    const t = setTimeout(() => setVolteada(true), 300);
    return () => clearTimeout(t);
  }, [elegido]);

  const otro = () => {
    setVolteada(false);
    setTimeout(() => setElegido((actual) => elegirSorpresa(viewer, store, actual?.libro.idLibro)), 450);
  };

  const autor = elegido && store.autores.items.find((a) => a.idAutor === elegido.libro.idAutor);

  return (
    <Modal
      title="Sorpréndeme"
      onClose={onClose}
      footer={elegido && (
        <>
          <button className="btn" onClick={otro}><Icon name="sparkles" size={15} /> Otro libro</button>
          <button className="btn btn-primary" onClick={() => onVerFicha(elegido.libro)}>Ver ficha</button>
        </>
      )}
    >
      {elegido ? (
        <>
          <div className="flip-scene">
            <div className={"flip-card" + (volteada ? " volteada" : "")}>
              <div className="flip-face flip-back" aria-hidden="true">?</div>
              <div className="flip-face flip-front">
                <BookCover libro={elegido.libro} autor={autor?.nombre} size="L" />
              </div>
            </div>
          </div>
          <div className={"sorpresa-info" + (volteada ? " visible" : "")} aria-live="polite">
            <h4>{elegido.libro.titulo}</h4>
            <div className="book-author">{autor?.nombre || "Autor desconocido"}</div>
            <p className="rec-why">{elegido.motivo}</p>
          </div>
        </>
      ) : (
        <EmptyState title="No hay libros disponibles" sub="Cuando se devuelva alguno, podrás volver a intentarlo." />
      )}
    </Modal>
  );
}
