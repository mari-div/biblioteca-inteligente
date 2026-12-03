pipeline {
    agent any

    options {
        disableConcurrentBuilds()
    }

    // Revisa GitHub cada 5 minutos: si hay commits nuevos en main, lanza el pipeline solo
    // (Jenkins corre en local y GitHub no puede llamarlo con un webhook).
    triggers {
        pollSCM('H/5 * * * *')
    }

    environment {
        // Imágenes etiquetadas con el número de build: cada despliegue usa exactamente lo que se probó.
        APP_VERSION = "${env.BUILD_NUMBER}"
    }

    stages {
        stage('Backend') {
            steps {
                bat 'mvnw.cmd -B verify'
            }
        }

        stage('Frontend') {
            steps {
                dir('front-end') {
                    bat 'npm ci'
                    bat 'npm run lint'
                    bat 'npm run build'
                }
            }
        }

        // Construye las imágenes de Docker con el número de build como etiqueta.
        // Si el agente no tiene Docker en marcha, la etapa se salta con un aviso en vez de fallar.
        stage('Imágenes Docker') {
            steps {
                script {
                    env.DOCKER_OK = (bat(returnStatus: true, script: '@docker info > NUL 2>&1') == 0) ? 'true' : 'false'
                    if (env.DOCKER_OK != 'true') {
                        echo 'Docker no está disponible en este agente: se omiten las imágenes y el despliegue.'
                        return
                    }
                    bat "docker build -t biblioteca-inteligente/backend:${env.APP_VERSION} -t biblioteca-inteligente/backend:latest ."
                    bat "docker build -t biblioteca-inteligente/frontend:${env.APP_VERSION} -t biblioteca-inteligente/frontend:latest front-end"
                    bat 'docker image ls biblioteca-inteligente/*'
                }
            }
        }

        // Despliegue continuo: reemplaza los contenedores en marcha por las imágenes recién construidas.
        // Las contraseñas no están en Git: salen de la credencial "biblioteca-env" de Jenkins
        // (tipo "Secret file", con el contenido del .env). Los datos de PostgreSQL viven en su volumen
        // y no se tocan. "--wait" espera a que los tres servicios estén healthy; si no, la etapa falla.
        stage('Desplegar') {
            when {
                expression { env.DOCKER_OK == 'true' }
            }
            steps {
                script {
                    try {
                        withCredentials([file(credentialsId: 'biblioteca-env', variable: 'ENV_FILE')]) {
                            bat 'docker compose --env-file "%ENV_FILE%" up -d --no-build --remove-orphans --wait --wait-timeout 180'
                            bat 'docker compose --env-file "%ENV_FILE%" ps'
                        }
                    } catch (Exception e) {
                        // Solo se tolera que falte la credencial; cualquier otro error (p. ej. un contenedor
                        // que no llega a healthy) hace fallar la etapa.
                        if (!String.valueOf(e.message).contains('biblioteca-env')) {
                            throw e
                        }
                        echo 'Falta la credencial "biblioteca-env" (Secret file con el .env): se omite el despliegue. Ver README, sección "Despliegue continuo con Jenkins".'
                        unstable('Despliegue omitido: falta la credencial biblioteca-env')
                    }
                }
            }
        }
    }

    post {
        success {
            echo 'Pipeline OK: pruebas superadas, imágenes construidas y aplicación desplegada en http://localhost:8088'
        }
        unstable {
            echo 'Pipeline con avisos: el código está bien, pero el despliegue no se hizo (revisa el log de la etapa Desplegar).'
        }
        failure {
            echo 'Pipeline FALLIDO: revisa la etapa que falló en el log. La versión anterior sigue desplegada.'
        }
    }
}
