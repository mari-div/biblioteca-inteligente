package com.biblioteca.config;

import com.biblioteca.model.Autor;
import com.biblioteca.model.Calificacion;
import com.biblioteca.model.Genero;
import com.biblioteca.model.Libro;
import com.biblioteca.model.Usuario;
import com.biblioteca.repository.AutorRepository;
import com.biblioteca.repository.CalificacionRepository;
import com.biblioteca.repository.GeneroRepository;
import com.biblioteca.repository.LibroRepository;
import com.biblioteca.repository.UsuarioRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Carga un catálogo de ejemplo cuando la base de datos está vacía, para que un despliegue nuevo
 * (por ejemplo con Docker Compose) se pueda probar al momento.
 *
 * Solo se activa con app.datos-demo=true (APP_DATOS_DEMO=true en Docker) y solo si no hay ningún libro:
 * nunca toca una base con datos reales. La contraseña de las cuentas de ejemplo sale de
 * app.datos-demo.password (por defecto "demo1234").
 */
@Component
@ConditionalOnProperty(name = "app.datos-demo", havingValue = "true")
public class DatosDemoRunner implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DatosDemoRunner.class);

    private final LibroRepository libroRepository;
    private final AutorRepository autorRepository;
    private final GeneroRepository generoRepository;
    private final UsuarioRepository usuarioRepository;
    private final CalificacionRepository calificacionRepository;
    private final PasswordEncoder passwordEncoder;
    private final String passwordDemo;

    public DatosDemoRunner(LibroRepository libroRepository,
                           AutorRepository autorRepository,
                           GeneroRepository generoRepository,
                           UsuarioRepository usuarioRepository,
                           CalificacionRepository calificacionRepository,
                           PasswordEncoder passwordEncoder,
                           @org.springframework.beans.factory.annotation.Value("${app.datos-demo.password:demo1234}") String passwordDemo) {
        this.libroRepository = libroRepository;
        this.autorRepository = autorRepository;
        this.generoRepository = generoRepository;
        this.usuarioRepository = usuarioRepository;
        this.calificacionRepository = calificacionRepository;
        this.passwordEncoder = passwordEncoder;
        this.passwordDemo = passwordDemo;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (libroRepository.count() > 0) {
            log.info("Datos de ejemplo: la base ya tiene libros, no se carga nada.");
            return;
        }

        List<Genero> generos = List.of("Realismo mágico", "Ciencia ficción", "Ensayo", "Cuento", "Novela histórica", "Fantasía")
                .stream().map(nombre -> {
                    Genero g = new Genero();
                    g.setNombre(nombre);
                    return generoRepository.save(g);
                }).toList();

        List<Autor> autores = List.of("Gabriel García Márquez", "Isabel Allende", "Jorge Luis Borges",
                        "Mario Vargas Llosa", "Ursula K. Le Guin", "Yuval Noah Harari")
                .stream().map(nombre -> {
                    Autor a = new Autor();
                    a.setNombre(nombre);
                    return autorRepository.save(a);
                }).toList();

        // { título, ISBN, autor (índice), género (índice), descripción }
        Object[][] libros = {
                {"Cien años de soledad", "978-0307474728", 0, 0, "La saga de la familia Buendía en el pueblo de Macondo, a través de generaciones marcadas por el destino."},
                {"El amor en los tiempos del cólera", "978-1400034459", 0, 0, "Una historia de amor que se extiende a lo largo de más de cinco décadas."},
                {"La casa de los espíritus", "978-8401242240", 1, 0, "Cuatro generaciones de la familia Trueba narradas con un realismo mágico propio."},
                {"Ficciones", "978-8420633125", 2, 3, "Una colección de cuentos que exploran laberintos, espejos e infinitos."},
                {"El Aleph", "978-8420639826", 2, 3, "Relatos breves que cuestionan el tiempo, la identidad y el espacio."},
                {"La ciudad y los perros", "978-8420471861", 3, 4, "La vida de un grupo de cadetes en un colegio militar de Lima."},
                {"Conversación en La Catedral", "978-8420471915", 3, 4, "Un retrato de la dictadura peruana contado desde una conversación de bar."},
                {"Un mago de Terramar", "978-8445077893", 4, 5, "El aprendizaje de un joven mago en un archipiélago gobernado por la magia del nombre verdadero."},
                {"La mano izquierda de la oscuridad", "978-8445001274", 4, 1, "Un enviado humano intenta comprender una sociedad sin género fijo en un planeta helado."},
                {"Los desposeídos", "978-8445001489", 4, 1, "Una reflexión sobre el anarquismo y el capitalismo a través de dos mundos gemelos."},
                {"Sapiens: de animales a dioses", "978-9500763870", 5, 2, "Un recorrido por la historia de la humanidad desde la revolución cognitiva."},
                {"Homo Deus", "978-9500766363", 5, 2, "Una mirada especulativa sobre el futuro de la especie humana."},
                {"21 lecciones para el siglo XXI", "978-9500767766", 5, 2, "Un análisis de los grandes retos contemporáneos: tecnología, trabajo y política."},
                {"Eva Luna", "978-8401242370", 1, 0, "La vida de una narradora nata que convierte su propia historia en cuentos."},
        };
        List<Libro> guardados = java.util.Arrays.stream(libros).map(fila -> {
            Libro l = new Libro();
            l.setTitulo((String) fila[0]);
            l.setIsbn((String) fila[1]);
            l.setIdAutor(autores.get((Integer) fila[2]).getIdAutor());
            l.setIdGenero(generos.get((Integer) fila[3]).getIdGenero());
            l.setDescripcion((String) fila[4]);
            l.setDisponible(true);
            return libroRepository.save(l);
        }).toList();

        // { nombre, email, rol }
        String[][] usuarios = {
                {"Camila Rojas", "camila.rojas@correo.com", "lector"},
                {"Diego Fernández", "diego.fernandez@correo.com", "lector"},
                {"Valentina Cruz", "valentina.cruz@correo.com", "bibliotecario"},
                {"Renata Paredes", "renata.paredes@correo.com", "administrador"},
        };
        String hash = passwordEncoder.encode(passwordDemo);
        List<Usuario> cuentas = java.util.Arrays.stream(usuarios)
                .filter(u -> usuarioRepository.findByEmail(u[1]).isEmpty())
                .map(u -> {
                    Usuario usuario = new Usuario();
                    usuario.setNombre(u[0]);
                    usuario.setEmail(u[1]);
                    usuario.setRol(u[2]);
                    usuario.setPassword(hash);
                    return usuarioRepository.save(usuario);
                }).toList();

        // Algunas reseñas para que las recomendaciones tengan con qué trabajar: { usuario, libro, estrellas, comentario }
        Object[][] resenas = {
                {0, 0, 5, "Una obra maestra, la volvería a leer."},
                {0, 3, 4, "Los cuentos de Borges siempre sorprenden."},
                {1, 5, 4, "Dura, pero muy bien construida."},
                {2, 0, 5, "Denso pero absolutamente memorable."},
                {2, 11, 4, "Provocador, deja mucho para pensar."},
                {3, 8, 5, "Ciencia ficción con una idea central brillante."},
                {1, 2, 5, "Allende cuenta generaciones enteras con una ternura brutal."},
                {3, 4, 5, "Solo «El Aleph» ya justifica el libro."},
        };
        if (cuentas.size() == usuarios.length) {
            for (int i = 0; i < resenas.length; i++) {
                Object[] r = resenas[i];
                Calificacion c = new Calificacion();
                c.setIdUsuario(cuentas.get((Integer) r[0]).getIdUsuario());
                c.setIdLibro(guardados.get((Integer) r[1]).getIdLibro());
                c.setPuntuacion((Integer) r[2]);
                c.setComentario((String) r[3]);
                c.setFecha(LocalDateTime.now().minusDays(resenas.length - i));
                calificacionRepository.save(c);
            }
        }

        log.info("Datos de ejemplo cargados: {} libros, {} usuarios.", guardados.size(), cuentas.size());
    }
}
