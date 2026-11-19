import { useState, useEffect, useCallback } from "react";
import { readLocal, writeLocal } from "../utils/storage.js";
import { SEED_VERSION } from "../data/seed.js";

// Recursos públicos cuya última lectura se guarda para el modo sin conexión.
const CACHEABLES = ["libros", "autores", "generos"];
let avisoSinConexion = false; // evita tres avisos seguidos (uno por recurso) cuando no hay conexión

/**
 * Hook genérico de CRUD para una entidad de la API.
 * En modo "demo" guarda todo en localStorage (mismo esquema que el backend).
 * En modo "live" llama a los endpoints REST reales: GET/POST/PUT/DELETE en `${baseUrl}/${name}`.
 *
 * @param {string} name       nombre del recurso, igual al path del controller (ej. "libros")
 * @param {string} idField    nombre del campo id (ej. "idLibro")
 * @param {Array}  seed       datos de ejemplo para modo demo
 * @param {"demo"|"live"} mode
 * @param {string} baseUrl    ej. "/api"
 * @param {(type:string, msg:string)=>void} pushToast
 * @param {string|null} token  token JWT de la sesión actual (solo aplica en modo "live")
 * @param {()=>void} onUnauthorized  se llama si el backend responde 401 (sesión vencida/ inválida)
 * @param {boolean} enabled  en modo "live", false evita pedir el recurso (el rol no tiene acceso)
 */
export function useEntity(name, idField, seed, mode, baseUrl, pushToast, token, onUnauthorized, enabled = true) {
  const storageKey = `bi_demo_v${SEED_VERSION}_${name}`;
  const [items, setItems] = useState(() => readLocal(storageKey, seed));
  const [loading, setLoading] = useState(false);

  const authHeaders = useCallback(
    (extra) => ({ ...(extra || {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }),
    [token]
  );

  // El backend explica el motivo en el campo "mensaje" (validaciones, reglas de negocio, duplicados);
  // lo mostramos en vez de un "HTTP 400" que no dice qué corregir.
  const handleHttpError = useCallback(
    async (res) => {
      if (res.status === 401 && onUnauthorized) onUnauthorized();
      if (res.status === 403) throw new Error("no tienes permiso para hacer esto con tu rol actual");
      const cuerpo = await res.json().catch(() => null);
      throw new Error(cuerpo?.mensaje || "HTTP " + res.status);
    },
    [onUnauthorized]
  );

  useEffect(() => {
    if (mode === "demo") writeLocal(storageKey, items);
  }, [items, mode, storageKey]);

  const refresh = useCallback(async () => {
    if (mode !== "live" || !enabled) return;
    setLoading(true);
    try {
      const res = await fetch(`${baseUrl}/${name}`, { headers: authHeaders() });
      if (!res.ok) return await handleHttpError(res);
      const data = await res.json();
      setItems(data);
      // Copia del catálogo para poder consultarlo sin conexión (solo datos públicos, nunca préstamos ni usuarios).
      if (CACHEABLES.includes(name)) { writeLocal(`bi_cache_${name}`, data); avisoSinConexion = false; }
    } catch (err) {
      // Un TypeError es un fallo de red (sin conexión, servidor caído): si hay copia reciente del catálogo, se usa.
      const copia = CACHEABLES.includes(name) && err instanceof TypeError ? readLocal(`bi_cache_${name}`, null) : null;
      if (copia) {
        setItems(copia);
        if (!avisoSinConexion) { avisoSinConexion = true; pushToast("info", "Sin conexión con el servidor: se muestra la última copia del catálogo."); }
      } else {
        pushToast("error", `No se pudo cargar ${name} desde el backend (${err.message}).`);
      }
    } finally {
      setLoading(false);
    }
  }, [mode, baseUrl, name, enabled, pushToast, authHeaders, handleHttpError]);

  useEffect(() => {
    if (mode !== "live") return;
    if (!enabled) { setItems([]); return; }
    if (token) refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, baseUrl, token, enabled]);

  const create = useCallback(
    async (payload) => {
      if (mode === "demo") {
        let record;
        setItems((prev) => {
          const nextId = prev.length ? Math.max(...prev.map((i) => i[idField] || 0)) + 1 : 1;
          record = { ...payload, [idField]: nextId };
          return [...prev, record];
        });
        return record;
      }
      try {
        const res = await fetch(`${baseUrl}/${name}`, {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify(payload),
        });
        if (!res.ok) return await handleHttpError(res);
        const record = await res.json();
        setItems((prev) => [...prev, record]);
        return record;
      } catch (err) {
        pushToast("error", `No se pudo crear el registro (${err.message}).`);
        throw err;
      }
    },
    [mode, baseUrl, name, idField, pushToast, authHeaders, handleHttpError]
  );

  const update = useCallback(
    async (id, payload) => {
      if (mode === "demo") {
        setItems((prev) => prev.map((i) => (i[idField] === id ? { ...i, ...payload, [idField]: id } : i)));
        return;
      }
      try {
        const res = await fetch(`${baseUrl}/${name}/${id}`, {
          method: "PUT",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify(payload),
        });
        if (!res.ok) return await handleHttpError(res);
        const record = await res.json();
        setItems((prev) => prev.map((i) => (i[idField] === id ? record : i)));
      } catch (err) {
        pushToast("error", `No se pudo actualizar el registro (${err.message}).`);
        throw err;
      }
    },
    [mode, baseUrl, name, idField, pushToast, authHeaders, handleHttpError]
  );

  const remove = useCallback(
    async (id) => {
      if (mode === "demo") {
        setItems((prev) => prev.filter((i) => i[idField] !== id));
        return;
      }
      try {
        const res = await fetch(`${baseUrl}/${name}/${id}`, { method: "DELETE", headers: authHeaders() });
        if (!res.ok && res.status !== 204) return await handleHttpError(res);
        setItems((prev) => prev.filter((i) => i[idField] !== id));
      } catch (err) {
        pushToast("error", `No se pudo eliminar el registro (${err.message}).`);
        throw err;
      }
    },
    [mode, baseUrl, name, idField, pushToast, authHeaders, handleHttpError]
  );

  // Acción propia de un recurso, p. ej. PUT /prestamos/5/aprobar. En demo aplica `demoPatch` localmente.
  const action = useCallback(
    async (id, path, demoPatch) => {
      if (mode === "demo") {
        setItems((prev) => prev.map((i) => (i[idField] === id ? { ...i, ...demoPatch } : i)));
        return;
      }
      try {
        const res = await fetch(`${baseUrl}/${name}/${id}/${path}`, { method: "PUT", headers: authHeaders() });
        if (!res.ok) return await handleHttpError(res);
        const record = await res.json();
        setItems((prev) => prev.map((i) => (i[idField] === id ? record : i)));
      } catch (err) {
        pushToast("error", `No se pudo completar la acción (${err.message}).`);
        throw err;
      }
    },
    [mode, baseUrl, name, idField, pushToast, authHeaders, handleHttpError]
  );

  return { items, setItems, loading, create, update, remove, refresh, action };
}
