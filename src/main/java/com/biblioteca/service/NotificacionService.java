package com.biblioteca.service;

import com.biblioteca.exception.RecursoNoEncontradoException;
import com.biblioteca.model.Notificacion;
import com.biblioteca.repository.NotificacionRepository;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Optional;

@Service
public class NotificacionService {

    private final NotificacionRepository notificacionRepository;

    public NotificacionService(NotificacionRepository notificacionRepository) {
        this.notificacionRepository = notificacionRepository;
    }

    public List<Notificacion> listar() {
        return notificacionRepository.findAll();
    }

    public Optional<Notificacion> buscarPorId(Long id) {
        return notificacionRepository.findById(id);
    }

    public Notificacion guardar(Notificacion notificacion) {
        return notificacionRepository.save(notificacion);
    }

    public Notificacion actualizar(Long id, Notificacion notificacion) {
        Notificacion existente = notificacionRepository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException(
                        "No existe la notificación con id " + id
                ));

        existente.setMensaje(notificacion.getMensaje());
        existente.setTipo(notificacion.getTipo());

        return notificacionRepository.save(existente);
    }

    public void eliminar(Long id) {
        Notificacion notificacion = notificacionRepository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException(
                        "No existe la notificación con id " + id
                ));

        notificacionRepository.delete(notificacion);
    }
}
