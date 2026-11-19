import { useState } from "react";
import Modal from "../../components/common/Modal.jsx";
import Field from "../../components/common/Field.jsx";
import Icon from "../../components/Icon.jsx";
import { useInstalar } from "../../hooks/useInstalar.js";
import { RECORDATORIOS_KEY, recordatoriosSoportados } from "../../hooks/useRecordatorios.js";
import { writeLocal } from "../../utils/storage.js";

export default function SettingsModal({ mode, setMode, baseUrl, setBaseUrl, onClose, pushToast, recordatorios, setRecordatorios }) {
  const [url, setUrl] = useState(baseUrl);
  const [testing, setTesting] = useState(false);
  const { puedeInstalar, instalada, instalar } = useInstalar();
  const permiso = recordatoriosSoportados() ? Notification.permission : "unsupported";

  // Pide permiso al navegador la primera vez; después solo activa o desactiva el aviso.
  const alternarRecordatorios = async () => {
    if (recordatorios) { setRecordatorios(false); writeLocal(RECORDATORIOS_KEY, false); return; }
    const resultado = permiso === "granted" ? "granted" : await Notification.requestPermission();
    if (resultado === "granted") {
      setRecordatorios(true);
      writeLocal(RECORDATORIOS_KEY, true);
      pushToast("success", "Recordatorios activados: te avisaremos de las devoluciones próximas al abrir la app.");
    } else {
      pushToast("error", "El navegador bloqueó los avisos. Puedes permitirlos desde el candado de la barra de direcciones.");
    }
  };

  const test = async () => {
    setTesting(true);
    try {
      const res = await fetch(`${url}/libros`);
      // 401/403 significa que el backend respondió pero exige sesión: la conexión es válida.
      if (!res.ok && res.status !== 401 && res.status !== 403) throw new Error("HTTP " + res.status);
      pushToast("success", "Conexión exitosa. El backend respondió correctamente.");
      setBaseUrl(url);
      setMode("live");
    } catch (err) {
      pushToast("error", "No se pudo contactar el backend. Verifica que esté corriendo y que CORS lo permita.");
    } finally {
      setTesting(false);
    }
  };

  return (
    <Modal
      title="Conexión y datos"
      onClose={onClose}
      footer={<button className="btn" onClick={onClose}>Cerrar</button>}
    >
      <div className="field">
        <label>Origen de los datos</label>
        <div style={{ display: "flex", gap: "10px", marginTop: "6px" }}>
          <button className={"btn" + (mode === "demo" ? " btn-primary" : "")} onClick={() => setMode("demo")}>
            <Icon name="book" size={15} /> Modo demostración
          </button>
          <button className={"btn" + (mode === "live" ? " btn-primary" : "")} onClick={() => setMode("live")}>
            <Icon name="server" size={15} /> Backend real
          </button>
        </div>
        <div className="hint">
          {mode === "demo"
            ? "Los datos viven en tu navegador (localStorage) y siguen exactamente el modelo del backend, listos para migrarse."
            : "Se harán peticiones reales a tu API de Spring Boot con los mismos endpoints y campos que definiste en los controllers."}
        </div>
      </div>

      <Field label="URL base de tu API">
        <input value={url} onChange={(ev) => setUrl(ev.target.value)} placeholder="/api" />
      </Field>

      <button className="btn btn-primary" onClick={test} disabled={testing}>
        <Icon name="wifi" size={15} /> {testing ? "Probando..." : "Probar conexión y usar este backend"}
      </button>

      <div className="field" style={{ marginTop: "22px" }}>
        <label>Esta aplicación en tu dispositivo</label>
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "6px" }}>
          {instalada ? (
            <span className="muted">Ya la estás usando como aplicación instalada.</span>
          ) : (
            <button className="btn" onClick={instalar} disabled={!puedeInstalar}>
              <Icon name="plus" size={15} /> Instalar aplicación
            </button>
          )}
          {recordatoriosSoportados() && (
            <button className={"btn" + (recordatorios ? " btn-primary" : "")} onClick={alternarRecordatorios} aria-pressed={recordatorios}>
              <Icon name="bell" size={15} /> {recordatorios ? "Recordatorios activados" : "Activar recordatorios de devolución"}
            </button>
          )}
        </div>
        <div className="hint">
          {!instalada && !puedeInstalar && "La instalación está disponible en la versión compilada (npm run build) y desde un navegador compatible. "}
          Los recordatorios avisan de los préstamos que vencen en 2 días o menos, pero solo mientras la aplicación esté abierta.
          {permiso === "denied" && " El navegador tiene los avisos bloqueados para este sitio."}
        </div>
      </div>

      <p className="hint" style={{ marginTop: "12px" }}>
        En desarrollo, deja <code>/api</code>: Vite reenvía esas peticiones a tu backend en{" "}
        <code>http://localhost:8765</code> (mira <code>vite.config.js</code>), así que no necesitas CORS mientras
        programas. En producción, si sirves el build compilado desde el propio Spring Boot, tampoco lo necesitarás
        porque todo queda en el mismo origen.
      </p>
    </Modal>
  );
}
