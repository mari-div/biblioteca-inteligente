-- Reseñas de ejemplo para la base real (PostgreSQL / pgAdmin).
--
-- Cómo usarlo: abre la Query Tool de pgAdmin conectada a DbBibliotecaInteligente,
-- pega este archivo completo y ejecútalo (F5).
--
-- - Usa los usuarios y libros que YA existen en tu base (no depende de ids fijos).
-- - Crea hasta 3 reseñas por libro, de distintos usuarios, con 3 a 5 estrellas.
-- - Es seguro repetirlo: no duplica una reseña si ese usuario ya calificó ese libro.
-- - Para borrar solo estas reseñas de ejemplo, ver el DELETE comentado al final.
--
-- Nombres de columnas: Spring Boot usa snake_case (id_usuario, id_libro, ...).

WITH u AS (
    SELECT id_usuario,
           row_number() OVER (ORDER BY id_usuario) - 1 AS i
    FROM usuarios
),
cu AS (
    SELECT count(*) AS n FROM u
),
b AS (
    SELECT id_libro,
           row_number() OVER (ORDER BY id_libro) AS n
    FROM libros
),
r AS (
    SELECT b.id_libro,
           b.n AS nb,
           k,
           (3 + ((b.n * 7 + k * 5) % 3))::int AS puntuacion
    FROM b
    CROSS JOIN generate_series(1, 3) AS k
)
INSERT INTO calificaciones (id_usuario, id_libro, puntuacion, comentario, fecha)
SELECT DISTINCT ON (u.id_usuario, r.id_libro)
       u.id_usuario,
       r.id_libro,
       r.puntuacion,
       CASE r.puntuacion
           WHEN 5 THEN (ARRAY[
               'Una obra maestra, la volvería a leer.',
               'Lo recomiendo sin dudarlo, me encantó.',
               'Imposible dejarlo, lo terminé en pocos días.',
               'De lo mejor que he leído este año.',
               'Cada página vale la pena.'
           ])[1 + ((r.nb + r.k) % 5)::int]
           WHEN 4 THEN (ARRAY[
               'Muy bueno, con un final que se queda contigo.',
               'Me gustó mucho, aunque el comienzo es algo lento.',
               'Bien escrito y entretenido.',
               'Una lectura que deja pensando.',
               'Recomendable, sobre todo si te gusta el género.'
           ])[1 + ((r.nb + r.k) % 5)::int]
           ELSE (ARRAY[
               'Interesante, aunque esperaba un poco más.',
               'Tiene buenas ideas, pero se me hizo largo.',
               'Está bien, no es mi favorito del autor.',
               'Cumple, aunque no me conquistó del todo.',
               'Algunas partes brillan y otras se sienten flojas.'
           ])[1 + ((r.nb + r.k) % 5)::int]
       END AS comentario,
       now() - make_interval(days => (r.nb * 2 + r.k * 3)::int) AS fecha
FROM r
JOIN cu ON cu.n > 0
JOIN u ON u.i = (r.nb + r.k) % cu.n
WHERE NOT EXISTS (
    SELECT 1
    FROM calificaciones c
    WHERE c.id_usuario = u.id_usuario
      AND c.id_libro   = r.id_libro
)
ORDER BY u.id_usuario, r.id_libro, r.k;

-- Comprobación: debe mostrar reseñas por libro.
SELECT l.titulo, count(c.id_calificacion) AS resenas, round(avg(c.puntuacion), 1) AS promedio
FROM libros l
LEFT JOIN calificaciones c ON c.id_libro = l.id_libro
GROUP BY l.id_libro, l.titulo
ORDER BY l.id_libro;

-- Para quitar TODAS las reseñas de ejemplo (borra cualquiera con estos comentarios):
-- DELETE FROM calificaciones
-- WHERE comentario IN (
--   'Una obra maestra, la volvería a leer.', 'Lo recomiendo sin dudarlo, me encantó.',
--   'Imposible dejarlo, lo terminé en pocos días.', 'De lo mejor que he leído este año.',
--   'Cada página vale la pena.', 'Muy bueno, con un final que se queda contigo.',
--   'Me gustó mucho, aunque el comienzo es algo lento.', 'Bien escrito y entretenido.',
--   'Una lectura que deja pensando.', 'Recomendable, sobre todo si te gusta el género.',
--   'Interesante, aunque esperaba un poco más.', 'Tiene buenas ideas, pero se me hizo largo.',
--   'Está bien, no es mi favorito del autor.', 'Cumple, aunque no me conquistó del todo.',
--   'Algunas partes brillan y otras se sienten flojas.'
-- );
