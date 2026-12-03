package com.biblioteca.service;

import com.biblioteca.model.Libro;
import com.biblioteca.model.Notificacion;
import com.biblioteca.model.Usuario;
import com.biblioteca.repository.CalificacionRepository;
import com.biblioteca.repository.LibroRepository;
import com.biblioteca.repository.NotificacionRepository;
import com.biblioteca.repository.UsuarioRepository;
import com.biblioteca.security.JwtService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Avisos en tiempo real. Estas pruebas NO son @Transactional a propósito: el aviso se envía cuando la
 * notificación queda guardada de verdad, y dentro de una transacción de prueba (que se revierte) nunca ocurriría.
 */
@SpringBootTest
@AutoConfigureMockMvc
class NotificacionStreamTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private NotificacionRepository notificacionRepository;

    @Autowired
    private NotificacionService notificacionService;

    @Autowired
    private NotificacionStream notificacionStream;

    @Autowired
    private LibroRepository libroRepository;

    @Autowired
    private CalificacionRepository calificacionRepository;

    private Usuario ana;
    private Usuario beto;

    @BeforeEach
    void usuarios() {
        ana = usuario("Ana Stream", "ana-stream@api.com");
        beto = usuario("Beto Stream", "beto-stream@api.com");
    }

    @AfterEach
    void limpiar() {
        notificacionRepository.findAll().stream()
                .filter(n -> ana.getIdUsuario().equals(n.getIdUsuario()) || beto.getIdUsuario().equals(n.getIdUsuario()))
                .forEach(notificacionRepository::delete);
        usuarioRepository.delete(ana);
        usuarioRepository.delete(beto);
    }

    @Test
    void sinTokenElFlujoDeAvisosNoSeAbre() throws Exception {
        mockMvc.perform(get("/api/notificaciones/stream")).andExpect(status().isUnauthorized());
    }

    @Test
    void unUsuarioRecibeSusAvisosAlInstanteYNoLosAjenos() throws Exception {
        MvcResult flujo = mockMvc.perform(get("/api/notificaciones/stream")
                        .header("Authorization", "Bearer " + jwtService.generarToken(ana)))
                .andExpect(request().asyncStarted())
                .andReturn();
        assertThat(notificacionStream.conexionesAbiertas()).isGreaterThanOrEqualTo(1);

        notificacionService.guardar(nueva(ana, "Tu solicitud fue aprobada"));
        notificacionService.guardar(nueva(beto, "Aviso privado de otro usuario"));

        String recibido = flujo.getResponse().getContentAsString();
        assertThat(recibido)
                .contains("event:conectado")
                .contains("event:notificacion")
                .contains("Tu solicitud fue aprobada")
                .doesNotContain("Aviso privado de otro usuario");
    }

    @Test
    void cuandoOtroUsuarioCambiaUnaListaLlegaUnAvisoDeCambioSinDatos() throws Exception {
        Libro libro = new Libro();
        libro.setTitulo("Libro del aviso de cambio");
        libro = libroRepository.save(libro);
        try {
            MvcResult flujo = mockMvc.perform(get("/api/notificaciones/stream")
                            .header("Authorization", "Bearer " + jwtService.generarToken(ana)))
                    .andExpect(request().asyncStarted())
                    .andReturn();

            mockMvc.perform(post("/api/calificaciones")
                            .header("Authorization", "Bearer " + jwtService.generarToken(beto))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"idUsuario\":" + beto.getIdUsuario() + ",\"idLibro\":" + libro.getIdLibro()
                                    + ",\"puntuacion\":4,\"comentario\":\"Reseña privada de Beto\"}"))
                    .andExpect(status().isOk());

            assertThat(flujo.getResponse().getContentAsString())
                    .contains("event:cambio")
                    .contains("data:calificaciones")
                    .doesNotContain("Reseña privada de Beto");
        } finally {
            Long idLibro = libro.getIdLibro();
            calificacionRepository.findAll().stream()
                    .filter(c -> idLibro.equals(c.getIdLibro()))
                    .forEach(calificacionRepository::delete);
            libroRepository.delete(libro);
        }
    }

    private Notificacion nueva(Usuario destinatario, String mensaje) {
        Notificacion notificacion = new Notificacion();
        notificacion.setIdUsuario(destinatario.getIdUsuario());
        notificacion.setMensaje(mensaje);
        notificacion.setTipo("sistema");
        return notificacion;
    }

    private Usuario usuario(String nombre, String email) {
        Usuario usuario = new Usuario();
        usuario.setNombre(nombre);
        usuario.setEmail(email);
        usuario.setPassword("x");
        usuario.setRol("lector");
        return usuarioRepository.save(usuario);
    }
}
