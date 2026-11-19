package com.biblioteca.service;

import com.biblioteca.model.Notificacion;
import com.biblioteca.repository.NotificacionRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Optional;

@Service
public class NotificacionService {

    private final NotificacionRepository notificacionRepository;
    private final ApplicationEventPublisher eventos;

    public NotificacionService(NotificacionRepository notificacionRepository, ApplicationEventPublisher eventos) {
        this.notificacionRepository = notificacionRepository;
        this.eventos = eventos;
    }

    public List<Notificacion> listar() {
        return notificacionRepository.findAll();
    }

    public Optional<Notificacion> buscarPorId(Long id) {
        return notificacionRepository.findById(id);
    }

    public Notificacion guardar(Notificacion notificacion) {
        Notificacion guardada = notificacionRepository.save(notificacion);
        eventos.publishEvent(new NotificacionCreada(guardada));
        return guardada;
    }

    public Notificacion actualizar(Long id, Notificacion notificacion) {
        notificacion.setIdNotificacion(id);
        return notificacionRepository.save(notificacion);
    }

    public void eliminar(Long id) {
        notificacionRepository.deleteById(id);
    }
}