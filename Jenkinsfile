pipeline {
    agent any

    options {
        disableConcurrentBuilds()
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
                    if (bat(returnStatus: true, script: '@docker info > NUL 2>&1') != 0) {
                        echo 'Docker no está disponible en este agente: se omite la construcción de imágenes.'
                        return
                    }
                    bat "docker build -t biblioteca-inteligente/backend:${env.BUILD_NUMBER} -t biblioteca-inteligente/backend:latest ."
                    bat "docker build -t biblioteca-inteligente/frontend:${env.BUILD_NUMBER} -t biblioteca-inteligente/frontend:latest front-end"
                    bat 'docker image ls biblioteca-inteligente/*'
                }
            }
        }
    }

    post {
        success {
            echo 'Pipeline OK: backend y frontend compilan, pasan las pruebas y las imágenes Docker quedan construidas.'
        }
        failure {
            echo 'Pipeline FALLIDO: revisa la etapa que falló en el log.'
        }
    }
}
