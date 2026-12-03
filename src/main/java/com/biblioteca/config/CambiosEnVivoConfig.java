package com.biblioteca.config;

import com.biblioteca.service.NotificacionStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.util.Set;

/**
 * Cuando una petición crea, edita o borra préstamos, reservas, libros, autores, géneros o calificaciones
 * y termina bien, avisa por el canal de tiempo real (SSE) a todos los conectados de que esa lista cambió.
 * Así, por ejemplo, la bibliotecaria ve aparecer una solicitud de préstamo sin recargar la página.
 *
 * El aviso solo lleva el nombre de la lista ("prestamos"), nunca datos: cada navegador vuelve a pedirla
 * a la API con su propio token, y la API decide qué puede ver.
 */
@Configuration
public class CambiosEnVivoConfig implements WebMvcConfigurer {

    private static final Set<String> LISTAS = Set.of(
            "prestamos", "reservas", "libros", "autores", "generos", "calificaciones");

    private final NotificacionStream notificacionStream;

    public CambiosEnVivoConfig(NotificacionStream notificacionStream) {
        this.notificacionStream = notificacionStream;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override
            public void afterCompletion(HttpServletRequest request, HttpServletResponse response,
                                        Object handler, Exception ex) {
                if (ex != null || response.getStatus() >= 400 || "GET".equals(request.getMethod())
                        || "OPTIONS".equals(request.getMethod())) {
                    return;
                }
                // /api/prestamos/12/aprobar -> "prestamos"
                String[] partes = request.getRequestURI().split("/");
                if (partes.length > 2 && LISTAS.contains(partes[2])) {
                    notificacionStream.publicarCambio(partes[2]);
                }
            }
        }).addPathPatterns("/api/**");
    }
}
