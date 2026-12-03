package com.biblioteca.service;

import com.biblioteca.model.Notificacion;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Avisos en tiempo real (Server-Sent Events). Cada usuario puede tener varias conexiones abiertas
 * (varias pestañas o dispositivos) y recibe únicamente las notificaciones dirigidas a él.
 *
 * Las conexiones viven en memoria de este servidor: si algún día se ejecutan varias instancias del backend,
 * habría que repartir los eventos con un broker (Redis, RabbitMQ...). Con una sola instancia no hace falta.
 */
@Component
public class NotificacionStream {

    private static final Logger log = LoggerFactory.getLogger(NotificacionStream.class);

    /** Pasado este tiempo la conexión se cierra y el navegador se reconecta solo. */
    private static final long TIEMPO_MAXIMO_MS = 30 * 60 * 1000L;

    private final Map<Long, List<SseEmitter>> conexiones = new ConcurrentHashMap<>();

    /** Abre una conexión para ese usuario. */
    public SseEmitter suscribir(Long idUsuario) {
        SseEmitter emisor = new SseEmitter(TIEMPO_MAXIMO_MS);
        conexiones.computeIfAbsent(idUsuario, id -> new CopyOnWriteArrayList<>()).add(emisor);

        Runnable cerrar = () -> quitar(idUsuario, emisor);
        emisor.onCompletion(cerrar);
        emisor.onTimeout(cerrar);
        emisor.onError(error -> cerrar.run());

        enviar(idUsuario, emisor, SseEmitter.event().name("conectado").data("ok"));
        return emisor;
    }

    /** Se ejecuta cuando la transacción que guardó la notificación termina bien (o sin transacción). */
    @TransactionalEventListener(fallbackExecution = true)
    public void alCrearse(NotificacionCreada evento) {
        publicar(evento.notificacion());
    }

    /** Envía la notificación a todas las conexiones abiertas de su destinatario. */
    public void publicar(Notificacion notificacion) {
        if (notificacion == null || notificacion.getIdUsuario() == null) {
            return;
        }
        List<SseEmitter> destino = conexiones.get(notificacion.getIdUsuario());
        if (destino == null) {
            return;
        }
        for (SseEmitter emisor : destino) {
            enviar(notificacion.getIdUsuario(), emisor,
                    SseEmitter.event().name("notificacion").data(notificacion, MediaType.APPLICATION_JSON));
        }
    }

    /**
     * Avisa a todas las conexiones abiertas de que una lista ("prestamos", "reservas"...) cambió, para que
     * cada pantalla la vuelva a pedir. Solo viaja el nombre de la lista, ningún dato.
     */
    public void publicarCambio(String lista) {
        conexiones.forEach((idUsuario, destino) -> destino.forEach(emisor ->
                enviar(idUsuario, emisor, SseEmitter.event().name("cambio").data(lista))));
    }

    /** Un comentario cada 20 s mantiene viva la conexión frente a proxys y balanceadores que cortan las inactivas. */
    @Scheduled(fixedRate = 20_000)
    public void latido() {
        conexiones.forEach((idUsuario, lista) ->
                lista.forEach(emisor -> enviar(idUsuario, emisor, SseEmitter.event().comment("latido"))));
    }

    /** Número de conexiones abiertas (útil para pruebas y diagnóstico). */
    public int conexionesAbiertas() {
        return conexiones.values().stream().mapToInt(List::size).sum();
    }

    private void enviar(Long idUsuario, SseEmitter emisor, SseEmitter.SseEventBuilder evento) {
        try {
            emisor.send(evento);
        } catch (IOException | IllegalStateException e) {
            // El cliente se fue (cerró la pestaña, perdió la red): se descarta la conexión.
            log.debug("Conexión de avisos cerrada para el usuario {}", idUsuario);
            quitar(idUsuario, emisor);
        }
    }

    private void quitar(Long idUsuario, SseEmitter emisor) {
        List<SseEmitter> lista = conexiones.get(idUsuario);
        if (lista == null) {
            return;
        }
        lista.remove(emisor);
        if (lista.isEmpty()) {
            conexiones.remove(idUsuario, lista);
        }
    }
}
