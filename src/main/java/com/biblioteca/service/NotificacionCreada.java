package com.biblioteca.service;

import com.biblioteca.model.Notificacion;

/** Evento interno: se publica cada vez que se guarda una notificación, para avisar en tiempo real a su destinatario. */
public record NotificacionCreada(Notificacion notificacion) {
}
