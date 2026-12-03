import { useState, useEffect, useCallback } from "react";
import Sidebar from "./components/Sidebar.jsx";
import Topbar from "./components/Topbar.jsx";
import ToastStack from "./components/common/ToastStack.jsx";
import SettingsModal from "./features/settings/SettingsModal.jsx";
import CatalogManagerModal from "./features/catalogo/CatalogManagerModal.jsx";
import LoginScreen from "./features/auth/LoginScreen.jsx";
import Dashboard from "./features/dashboard/Dashboard.jsx";
import Catalogo from "./features/catalogo/Catalogo.jsx";
import Usuarios from "./features/usuarios/Usuarios.jsx";
import Prestamos from "./features/prestamos/Prestamos.jsx";
import Reservas from "./features/reservas/Reservas.jsx";
import Recomendaciones from "./features/recomendaciones/Recomendaciones.jsx";
import Notificaciones from "./features/notificaciones/Notificaciones.jsx";
import Estadisticas from "./features/estadisticas/Estadisticas.jsx";
import { useEntity } from "./hooks/useEntity.js";
import { useAuth } from "./hooks/useAuth.js";
import { useRecordatorios, RECORDATORIOS_KEY } from "./hooks/useRecordatorios.js";
import { useNotificacionesEnVivo } from "./hooks/useNotificacionesEnVivo.js";
import { readLocal, writeLocal } from "./utils/storage.js";
import { uid } from "./utils/format.js";
import { permissions } from "./utils/permissions.js";
import {
  seedAutores, seedGeneros, seedLibros, seedUsuarios,
  seedPrestamos, seedReservas, seedCalificaciones, seedNotificaciones, seedRecomendaciones,
} from "./data/seed.js";

const TITLES_LECTOR = {
  dashboard: ["Mi panel", "Tu actividad en la biblioteca"],
  catalogo: ["Catálogo", "Explora, pide prestado y reserva los libros disponibles"],
  prestamos: ["Mis préstamos", "Tus préstamos y sus fechas de devolución"],
  reservas: ["Mis reservas", "El estado de tus reservas"],
  recomendaciones: ["Recomendaciones", "Sugerencias según tus calificaciones"],
  notificaciones: ["Notificaciones", "Tus avisos de préstamos y reservas"],
};

const TITLES = {
  dashboard: ["Panel general", "Un vistazo rápido a la actividad de la biblioteca hoy"],
  catalogo: ["Catálogo", "Explora, presta y reserva los libros disponibles"],
  usuarios: ["Usuarios", "Lectores, bibliotecarios y administradores registrados"],
  prestamos: ["Préstamos", "Registro y seguimiento de los préstamos activos"],
  reservas: ["Reservas", "Solicitudes de apartado organizadas por estado"],
  recomendaciones: ["Recomendaciones", "Sugerencias calculadas a partir de calificaciones"],
  notificaciones: ["Notificaciones", "Avisos del sistema para el usuario en sesión"],
  estadisticas: ["Estadísticas", "Cómo se usa la biblioteca: préstamos, lecturas y puntualidad"],
};

export default function App() {
  // Sin preferencia guardada se respeta el tema del sistema (antes se forzaba el oscuro).
  const [theme, setTheme] = useState(() =>
    readLocal("bi_theme", window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  useEffect(() => { document.documentElement.setAttribute("data-theme", theme); writeLocal("bi_theme", theme); }, [theme]);

  // Modo inicial: "demo" (datos de ejemplo en el navegador) salvo que el build diga otra cosa.
  // La imagen Docker se compila con VITE_MODO_INICIAL=live para conectarse directamente al backend.
  const [mode, setMode] = useState(() => readLocal("bi_mode", import.meta.env.VITE_MODO_INICIAL || "demo"));
  const [baseUrl, setBaseUrl] = useState(() => readLocal("bi_baseurl", "/api"));
  useEffect(() => writeLocal("bi_mode", mode), [mode]);
  useEffect(() => writeLocal("bi_baseurl", baseUrl), [baseUrl]);

  const [toasts, setToasts] = useState([]);
  const pushToast = useCallback((type, msg) => {
    const id = uid();
    setToasts((prev) => [...prev, { id, type, msg }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4200);
  }, []);

  const auth = useAuth(baseUrl, mode);
  const onUnauthorized = useCallback(() => {
    auth.logout();
    pushToast("error", "Tu sesión expiró. Vuelve a iniciar sesión.");
  }, [auth, pushToast]);

  const [tab, setTab] = useState("dashboard");
  // Género con el que se abre el catálogo cuando llegas desde un lomo del panel.
  const [generoInicial, setGeneroInicial] = useState("todos");
  const irA = useCallback((id) => { setGeneroInicial("todos"); setTab(id); }, []);
  const irAGenero = useCallback((idGenero) => { setGeneroInicial(String(idGenero)); setTab("catalogo"); }, []);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [catalogMgrOpen, setCatalogMgrOpen] = useState(false);

  const authArgs = [mode, baseUrl, pushToast, auth.token, onUnauthorized];
  // En modo live, la lista de usuarios solo la entrega el backend al personal de biblioteca.
  const puedeListarUsuarios = mode !== "live" || permissions.verTodosLosRegistros(auth.user?.rol);
  const autores = useEntity("autores", "idAutor", seedAutores, ...authArgs);
  const generos = useEntity("generos", "idGenero", seedGeneros, ...authArgs);
  const libros = useEntity("libros", "idLibro", seedLibros, ...authArgs);
  const usuarios = useEntity("usuarios", "idUsuario", seedUsuarios, ...authArgs, puedeListarUsuarios);
  const prestamos = useEntity("prestamos", "idPrestamo", seedPrestamos, ...authArgs);
  const reservas = useEntity("reservas", "idReserva", seedReservas, ...authArgs);
  const calificaciones = useEntity("calificaciones", "idCalificacion", seedCalificaciones, ...authArgs);
  const notificaciones = useEntity("notificaciones", "idNotificacion", seedNotificaciones, ...authArgs);
  const recomendaciones = useEntity("recomendaciones", "idRecomendacion", seedRecomendaciones, ...authArgs);

  const rawStore = { autores, generos, libros, usuarios, prestamos, reservas, calificaciones, notificaciones, recomendaciones };

  // En modo demo, "viendo como" simula cualquier usuario de ejemplo.
  // En modo live, el "viewer" es siempre la persona realmente logueada.
  const [viewerId, setViewerId] = useState(1);
  useEffect(() => {
    if (mode === "demo" && usuarios.items.length && !usuarios.items.find((u) => u.idUsuario === viewerId)) {
      setViewerId(usuarios.items[0].idUsuario);
    }
  }, [usuarios.items, viewerId, mode]);

  const viewer = mode === "live" ? auth.user : usuarios.items.find((u) => u.idUsuario === viewerId) || usuarios.items[0] || null;
  const canManageCatalogo = permissions.gestionarCatalogo(viewer?.rol);
  const canManageUsuarios = permissions.gestionarUsuarios(viewer?.rol);
  const canManagePrestamos = permissions.gestionarPrestamos(viewer?.rol);
  const canManageReservas = permissions.gestionarReservas(viewer?.rol);
  const canSeeAll = permissions.verTodosLosRegistros(viewer?.rol);

  // Avisos en vivo (solo con el backend real y sesión iniciada): cuando llega una notificación, se muestra al
  // instante y se vuelven a leer los datos que pudo cambiar (un préstamo aprobado, una reserva lista...).
  useNotificacionesEnVivo({
    activo: mode === "live",
    baseUrl,
    token: auth.token,
    onNueva: (n) => {
      pushToast("info", n.mensaje || "Tienes una notificación nueva.");
      notificaciones.refresh();
      prestamos.refresh();
      reservas.refresh();
      libros.refresh();
    },
    // Otro usuario cambió una lista compartida: se vuelve a pedir solo esa (prestar o devolver también cambia libros).
    onCambio: (lista) => {
      const porLista = { prestamos, reservas, libros, autores, generos, calificaciones };
      porLista[lista]?.refresh();
      if (lista === "prestamos" || lista === "reservas") libros.refresh();
    },
  });

  // Recordatorios de devolución del navegador (se activan en "Conexión y datos").
  const [recordatorios, setRecordatorios] = useState(() => readLocal(RECORDATORIOS_KEY, false));
  useRecordatorios({ prestamos: prestamos.items, libros: libros.items, viewer, activo: recordatorios });

  // Un lector solo ve lo suyo; el personal de biblioteca ve todo.
  const propios = (entity) => ({ ...entity, items: entity.items.filter((x) => x.idUsuario === viewer?.idUsuario) });
  const store = canSeeAll
    ? rawStore
    : { ...rawStore, prestamos: propios(prestamos), reservas: propios(reservas), notificaciones: propios(notificaciones), recomendaciones: propios(recomendaciones) };

  const navItems = [
    { id: "dashboard", label: "Panel", icon: "dashboard" },
    { id: "catalogo", label: "Catálogo", icon: "book", count: libros.items.length },
    canManageUsuarios && { id: "usuarios", label: "Usuarios", icon: "users", count: usuarios.items.length },
    // Para el personal, el número del menú son las solicitudes por revisar; para el lector, lo que tiene en curso.
    { id: "prestamos", label: canSeeAll ? "Préstamos" : "Mis préstamos", icon: "exchange", count: store.prestamos.items.filter((p) => (canSeeAll ? p.estado === "solicitado" : p.estado === "activo" || p.estado === "solicitado")).length || undefined },
    { id: "reservas", label: canSeeAll ? "Reservas" : "Mis reservas", icon: "bookmark", count: store.reservas.items.filter((r) => r.estado !== "cancelada").length },
    { id: "recomendaciones", label: "Recomendaciones", icon: "sparkles" },
    canSeeAll && { id: "estadisticas", label: "Estadísticas", icon: "chart" },
    { id: "notificaciones", label: "Notificaciones", icon: "bell", count: store.notificaciones.items.filter((n) => !n.leida && n.idUsuario === viewer?.idUsuario).length || undefined },
  ].filter(Boolean);

  useEffect(() => {
    if ((tab === "usuarios" && !canManageUsuarios) || (tab === "estadisticas" && !canSeeAll)) setTab("dashboard");
  }, [tab, canManageUsuarios, canSeeAll]);

  // Modo live sin sesión activa: mostramos la pantalla de login en vez del panel.
  if (mode === "live" && !auth.user && auth.checking) {
    return <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--muted)" }}>Verificando sesión...</div>;
  }
  if (mode === "live" && !auth.user) {
    return (
      <>
        <LoginScreen
          onLogin={(email, password) => auth.login(email, password).then(() => pushToast("success", "Sesión iniciada."))}
          onRegister={(nombre, email, password) => auth.register(nombre, email, password).then(() => pushToast("success", "Cuenta creada."))}
          onBackToDemo={() => setMode("demo")}
        />
        <ToastStack toasts={toasts} />
      </>
    );
  }

  return (
    <>
      <div className="app-shell">
        <Sidebar navItems={navItems} tab={tab} setTab={irA} mode={mode} onOpenSettings={() => setSettingsOpen(true)} />

        <div className="main">
          <Topbar
            title={canSeeAll ? TITLES[tab][0] : (TITLES_LECTOR[tab] || TITLES[tab])[0]}
            subtitle={canSeeAll ? TITLES[tab][1] : (TITLES_LECTOR[tab] || TITLES[tab])[1]}
            mode={mode}
            usuarios={usuarios.items}
            viewerId={viewerId}
            setViewerId={setViewerId}
            sessionUser={auth.user}
            onLogout={auth.logout}
            theme={theme}
            setTheme={setTheme}
            onOpenSettings={() => setSettingsOpen(true)}
          />

          <div className="content">
            {tab === "dashboard" && <Dashboard store={store} viewer={viewer} onGoToGenre={irAGenero} />}
            {tab === "catalogo" && (
              <Catalogo store={store} viewer={viewer} mode={mode} canManage={canManageCatalogo} onManage={() => setCatalogMgrOpen(true)} pushToast={pushToast} generoInicial={generoInicial} />
            )}
            {tab === "usuarios" && <Usuarios store={store} pushToast={pushToast} />}
            {tab === "prestamos" && <Prestamos store={store} viewer={viewer} canManage={canManagePrestamos} pushToast={pushToast} />}
            {tab === "reservas" && <Reservas store={store} todas={reservas.items} viewer={viewer} canManage={canManageReservas} pushToast={pushToast} />}
            {tab === "recomendaciones" && <Recomendaciones store={store} viewer={viewer} pushToast={pushToast} />}
            {tab === "estadisticas" && canSeeAll && <Estadisticas store={store} />}
            {tab === "notificaciones" && <Notificaciones store={store} viewer={viewer} canSend={permissions.enviarNotificaciones(viewer?.rol)} pushToast={pushToast} />}
          </div>
        </div>
      </div>

      {settingsOpen && (
        <SettingsModal mode={mode} setMode={setMode} baseUrl={baseUrl} setBaseUrl={setBaseUrl} onClose={() => setSettingsOpen(false)} pushToast={pushToast} recordatorios={recordatorios} setRecordatorios={setRecordatorios} />
      )}
      {catalogMgrOpen && <CatalogManagerModal store={store} onClose={() => setCatalogMgrOpen(false)} />}

      <ToastStack toasts={toasts} />
    </>
  );
}
