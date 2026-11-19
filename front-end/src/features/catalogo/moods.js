/**
 * "¿Qué te apetece hoy?": filtros por ánimo. Los libros no tienen etiquetas propias, así que cada ánimo
 * se deduce del género y de palabras clave del título y la descripción (sin tildes ni mayúsculas).
 * Es una heurística: si un libro no encaja donde esperas, ajusta las palabras de aquí.
 */
const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const incluye = (texto, palabras) => palabras.some((p) => texto.includes(p));

export const MOODS = [
  {
    id: "pensar",
    label: "Para pensar",
    test: ({ genero, texto }) =>
      incluye(genero, ["ensayo", "ciencia ficcion"]) ||
      incluye(texto, ["reflexion", "futuro", "sociedad", "identidad", "humanidad", "anarquismo", "retos"]),
  },
  {
    id: "escapar",
    label: "Para escapar",
    test: ({ genero, texto }) =>
      incluye(genero, ["fantasia", "ciencia ficcion"]) ||
      incluye(texto, ["mago", "magia", "planeta", "mundos", "archipielago"]),
  },
  {
    id: "amor",
    label: "Historias de amor",
    test: ({ texto }) => incluye(texto, ["amor", "pasion", "romance"]),
  },
  {
    id: "breve",
    label: "Lecturas breves",
    test: ({ genero, texto }) => incluye(genero, ["cuento"]) || incluye(texto, ["relatos", "cuentos"]),
  },
  {
    id: "pasado",
    label: "Viajar al pasado",
    test: ({ genero, texto }) =>
      incluye(genero, ["historica"]) || incluye(texto, ["generaciones", "dictadura", "decadas", "historia de la humanidad"]),
  },
];

export function coincideMood(mood, libro, nombreGenero) {
  return mood.test({ genero: norm(nombreGenero), texto: norm(`${libro.titulo} ${libro.descripcion || ""}`) });
}
