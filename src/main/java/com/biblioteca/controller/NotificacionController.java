package com.biblioteca.controller;

import com.biblioteca.model.Notificacion;
import com.biblioteca.security.UsuarioActual;
import com.biblioteca.service.NotificacionService;
import com.biblioteca.service.NotificacionStream;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.List;

@RestController
@RequestMapping("/api/notificaciones")
public class NotificacionController {

    private final NotificacionService notificacionService;
    private final NotificacionStream notificacionStream;
    private final UsuarioActual usuarioActual;

    public NotificacionController(NotificacionService notificacionService,
                                  NotificacionStream notificacionStream,
                                  UsuarioActual usuarioActual) {
        this.notificacionService = notificacionService;
        this.notificacionStream = notificacionStream;
        this.usuarioActual = usuarioActual;
    }

    /**
     * Avisos en tiempo real (Server-Sent Events) para el usuario del token. El navegador abre este flujo con
     * fetch y el header Authorization, y recibe un evento "notificacion" cada vez que le llega una nueva.
     */
    @GetMapping(path = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream(Authentication authentication) {
        return notificacionStream.suscribir(usuarioActual.idDe(authentication));
    }

    @GetMapping
    public List<Notificacion> listar() {
        return notificacionService.listar();
    }

    @GetMapping("/{id}")
    public ResponseEntity<Notificacion> buscarPorId(@PathVariable Long id) {
        return notificacionService.buscarPorId(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping
    public Notificacion guardar(@RequestBody Notificacion notificacion) {
        return notificacionService.guardar(notificacion);
    }

    @PutMapping("/{id}")
    public Notificacion actualizar(
            @PathVariable Long id,
            @RequestBody Notificacion notificacion) {
        return notificacionService.actualizar(id, notificacion);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> eliminar(@PathVariable Long id) {
        notificacionService.eliminar(id);
        return ResponseEntity.noContent().build();
    }
}