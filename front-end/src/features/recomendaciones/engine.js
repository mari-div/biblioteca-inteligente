/**
 * Elige un libro al azar para "Sorpréndeme": solo libros disponibles que el usuario no ha leído ni calificado,
 * con más probabilidad para los de géneros que ya calificó con 4★ o más y para los mejor valorados.
 * Devuelve { libro, motivo } o null si no queda ningún libro disponible. `excluirId` evita repetir el anterior.
 */
export function elegirSorpresa(viewer, store, excluirId) {
  const { libros, calificaciones, prestamos, generos } = store;
  const mias = calificaciones.items.filter((c) => viewer && c.idUsuario === viewer.idUsuario);
  const leidos = new Set([
    ...mias.map((c) => c.idLibro),
    ...prestamos.items.filter((p) => viewer && p.idUsuario === viewer.idUsuario).map((p) => p.idLibro),
  ]);

  const afinidad = {};
  mias.forEach((c) => {
    const libro = libros.items.find((l) => l.idLibro === c.idLibro);
    if (!libro) return;
    const a = (afinidad[libro.idGenero] ||= { suma: 0, n: 0 });
    a.suma += c.puntuacion;
    a.n += 1;
  });
  const gusto = (idGenero) => (afinidad[idGenero] ? afinidad[idGenero].suma / afinidad[idGenero].n : 0);
  const promedio = (idLibro) => {
    const rel = calificaciones.items.filter((c) => c.idLibro === idLibro);
    return rel.length ? rel.reduce((s, c) => s + c.puntuacion, 0) / rel.length : 0;
  };

  const disponibles = libros.items.filter((l) => l.disponible && l.idLibro !== excluirId);
  const nuevos = disponibles.filter((l) => !leidos.has(l.idLibro));
  const pool = nuevos.length ? nuevos : disponibles;
  if (!pool.length) return null;

  const pesos = pool.map((l) => 1 + (promedio(l.idLibro) / 5) * 2 + (gusto(l.idGenero) >= 4 ? 3 : 0));
  let tirada = Math.random() * pesos.reduce((a, b) => a + b, 0);
  let indice = 0;
  while (indice < pool.length - 1 && tirada >= pesos[indice]) tirada -= pesos[indice++];

  const libro = pool[indice];
  const genero = generos.items.find((g) => g.idGenero === libro.idGenero);
  const prom = promedio(libro.idLibro);
  let motivo = "Está disponible ahora mismo y aún no lo has explorado.";
  if (gusto(libro.idGenero) >= 4) motivo = `Porque calificaste con ${gusto(libro.idGenero).toFixed(1)}★ libros de ${genero?.nombre || "este género"}.`;
  else if (prom > 0) motivo = `Otros lectores lo valoran con ${prom.toFixed(1)}★.`;
  return { libro, motivo };
}

/**
 * Calcula recomendaciones para un usuario a partir de sus calificaciones.
 * Estrategia:
 *  1. Si el usuario ya calificó libros con 4 o más estrellas, prioriza otros
 *     libros de esos mismos géneros que aún no ha leído.
 *  2. Si no hay suficientes candidatos, completa con los libros mejor
 *     calificados por el resto de la comunidad.
 *  3. Si todavía faltan, completa con libros disponibles que el usuario
 *     no ha explorado.
 */
export function computeRecommendations(viewer, store) {
  if (!viewer) return [];
  const { libros, calificaciones, prestamos, generos } = store;

  const misCalif = calificaciones.items.filter((c) => c.idUsuario === viewer.idUsuario);
  const leidos = new Set([
    ...misCalif.map((c) => c.idLibro),
    ...prestamos.items.filter((p) => p.idUsuario === viewer.idUsuario).map((p) => p.idLibro),
  ]);

  const afinidad = {};
  misCalif.forEach((c) => {
    const libro = libros.items.find((l) => l.idLibro === c.idLibro);
    if (!libro) return;
    afinidad[libro.idGenero] = afinidad[libro.idGenero] || { sum: 0, n: 0 };
    afinidad[libro.idGenero].sum += c.puntuacion;
    afinidad[libro.idGenero].n += 1;
  });

  const generosFavoritos = Object.entries(afinidad)
    .map(([idGenero, v]) => ({ idGenero: Number(idGenero), avg: v.sum / v.n }))
    .filter((g) => g.avg >= 4)
    .sort((a, b) => b.avg - a.avg);

  const ratingPromedio = (idLibro) => {
    const rel = calificaciones.items.filter((c) => c.idLibro === idLibro);
    return rel.length ? rel.reduce((s, c) => s + c.puntuacion, 0) / rel.length : 0;
  };

  let candidatos = [];

  if (generosFavoritos.length) {
    generosFavoritos.forEach((gf) => {
      const genero = generos.items.find((g) => g.idGenero === gf.idGenero);
      libros.items
        .filter((l) => l.idGenero === gf.idGenero && !leidos.has(l.idLibro))
        .forEach((l) => {
          candidatos.push({
            libro: l,
            motivo: `Porque calificaste con ${gf.avg.toFixed(1)}★ libros de ${genero?.nombre || "este género"}.`,
            score: gf.avg * 10 + ratingPromedio(l.idLibro),
          });
        });
    });
  }

  if (candidatos.length < 3) {
    libros.items
      .filter((l) => !leidos.has(l.idLibro) && !candidatos.find((c) => c.libro.idLibro === l.idLibro))
      .forEach((l) => {
        const r = ratingPromedio(l.idLibro);
        if (r > 0) candidatos.push({ libro: l, motivo: `Es uno de los mejor calificados por otros lectores (${r.toFixed(1)}★).`, score: r });
      });
  }

  if (candidatos.length < 3) {
    libros.items
      .filter((l) => l.disponible && !leidos.has(l.idLibro) && !candidatos.find((c) => c.libro.idLibro === l.idLibro))
      .forEach((l) => {
        candidatos.push({ libro: l, motivo: "Disponible ahora mismo y aún no lo has explorado.", score: 1 });
      });
  }

  candidatos.sort((a, b) => b.score - a.score);
  const vistos = new Set();
  return candidatos.filter((c) => (vistos.has(c.libro.idLibro) ? false : (vistos.add(c.libro.idLibro), true))).slice(0, 6);
}
