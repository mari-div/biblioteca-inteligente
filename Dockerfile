# Imagen del backend (Spring Boot). Construcción en dos etapas:
#  1) "build": JDK + Maven compilan el proyecto y generan el .jar.
#  2) "runtime": solo el JRE y el .jar. La imagen final no lleva Maven, el código fuente ni el JDK,
#     así que pesa menos y tiene menos superficie de ataque.

# ---------- Etapa 1: compilación ----------
FROM eclipse-temurin:21-jdk-jammy AS build
WORKDIR /app

# Primero solo lo necesario para descargar dependencias: esta capa se reutiliza (caché)
# mientras pom.xml no cambie, y los builds siguientes son mucho más rápidos.
COPY mvnw pom.xml ./
COPY .mvn .mvn
# Maven Central a veces corta las descargas a los runners compartidos (429 / "Failed to fetch"):
# se reintenta con espera creciente antes de dar el build por fallido.
ENV MAVEN_ARGS="-B -q -Daether.connector.http.retryHandler.count=5"
RUN chmod +x mvnw \
    && for intento in 1 2 3 4 5; do \
         ./mvnw dependency:go-offline && break; \
         [ "$intento" = 5 ] && exit 1; \
         echo "Descarga fallida (intento $intento), reintentando..."; sleep $((intento * 15)); \
       done

# Después el código. Las pruebas se ejecutan en el pipeline (Jenkins / GitHub Actions),
# aquí solo se empaqueta.
COPY src src
RUN for intento in 1 2 3; do \
         ./mvnw package -DskipTests && break; \
         [ "$intento" = 3 ] && exit 1; \
         sleep $((intento * 15)); \
       done \
    && cp target/*.jar app.jar

# ---------- Etapa 2: ejecución ----------
FROM eclipse-temurin:21-jre-jammy AS runtime
WORKDIR /app

# Usuario sin privilegios: el proceso no corre como root dentro del contenedor.
RUN groupadd --system biblioteca && useradd --system --gid biblioteca --no-create-home biblioteca \
    && apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/*

COPY --from=build --chown=biblioteca:biblioteca /app/app.jar app.jar
USER biblioteca

ENV SERVER_PORT=8765 \
    JAVA_OPTS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
EXPOSE 8765

# Docker marca el contenedor como "healthy" solo cuando Spring responde UP.
HEALTHCHECK --interval=10s --timeout=3s --start-period=60s --retries=5 \
    CMD curl -fs http://localhost:${SERVER_PORT}/actuator/health || exit 1

ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar app.jar"]
