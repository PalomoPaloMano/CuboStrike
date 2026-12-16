# Guía Oficial de Compilación y APK Android — CuboStrike

Este documento detalla la estructura nativa Android creada en `/android`, los requisitos, y las formas exactas de generar e instalar el archivo APK de **CuboStrike** conservando todo el diseño, controles táctiles, clanes, cuentas de Firebase, armas, skins VIP y sistema multijugador.

---

## 1. Arquitectura del Proyecto Android (`/android`)

La carpeta `/android` es un proyecto nativo completo de **Android Studio** configurado con:
- **Identificador de paquete**: `com.cubostrike.game`
- **SDK**: `minSdk 24` (Android 7.0+ compatible con el 99.2% de dispositivos activos), `targetSdk 34` (Android 14) y `compileSdk 34`.
- **Aceleración por Hardware y WebGL**: Activada al 100% en `AndroidManifest.xml` y en la ventana de `MainActivity.java`.
- **Modo Inmersivo (Pantalla Completa)**: `SYSTEM_UI_FLAG_IMMERSIVE_STICKY` oculta barras de estado y navegación para aprovechar toda la pantalla táctil en orientación horizontal (`sensorLandscape`).
- **Permisos del Sistema**:
  - `INTERNET` y `ACCESS_NETWORK_STATE`: Conexión multijugador en vivo con salas y Firebase Firestore.
  - `RECORD_AUDIO`: Chat de voz táctico por proximidad y por equipo.
  - `CAMERA`: Captura y subida de fotos personalizadas de perfil.
  - `VIBRATE`: Respuesta háptica táctil en disparos, eliminaciones e impactos.
  - `WAKE_LOCK`: Evita que la pantalla se apague en mitad de una ronda.
- **Puente JavaScript Nativo (`window.AndroidApp`)**:
  - `AndroidApp.vibrate(ms)`: Retroalimentación háptica.
  - `AndroidApp.isNativeApp()`: Detección automática en el cliente.
  - Redirección automática de WhatsApp (`wa.me`) para compras VIP directas a la app oficial de WhatsApp.
- **Selector de Fotos de Perfil**: `onShowFileChooser` permite al jugador pulsar sobre su avatar y elegir cualquier foto de la galería de su teléfono.

---

## 2. Método 1: Compilación Automática en GitHub Actions (Recomendado)

Se ha configurado el flujo de trabajo en `.github/workflows/build-apk.yml`.

### Pasos:
1. Sincroniza o sube tu repositorio a GitHub (puedes usar el botón **GitHub** en AI Studio).
2. Entra a tu repositorio en GitHub y ve a la pestaña **Actions**.
3. Verás el flujo **"Build CuboStrike Android APK"**.
4. Puedes pulsar el botón **"Run workflow"** para compilarlo manualmente en cualquier momento, o simplemente hacer un `push` a la rama `main`.
5. GitHub creará una máquina virtual con Ubuntu, Java 17 y Android SDK, compilará la app y generará los archivos:
   - `app-debug.apk`
   - `app-release-unsigned.apk`
6. Al finalizar la ejecución (tarda ~2 minutos), descarga el archivo comprimido **`CuboStrike-Android-APKs`** en la sección **Artifacts** al pie de la página de Actions.
7. Si creas una etiqueta (tag) como `v1.0.0`, GitHub creará automáticamente una **Release** con el APK listo para descargar directamente a tu teléfono móvil.

---

## 3. Método 2: Compilación con Android Studio

1. Abre **Android Studio**.
2. Selecciona **Open** (Abrir proyecto existente).
3. Selecciona la carpeta **`android`** dentro de tu proyecto CuboStrike.
4. Espera a que Gradle sincronice las dependencias (`Sync Project with Gradle Files`).
5. En el menú superior, ve a **Build** > **Build Bundle(s) / APK(s)** > **Build APK(s)**.
6. Android Studio compilará el archivo en:
   ```
   android/app/build/outputs/apk/debug/app-debug.apk
   ```
7. Pasa el archivo `app-debug.apk` a tu teléfono Android o conéctalo por cable USB con depuración activada y pulsa el botón verde **Run (Play)**.

---

## 4. Método 3: Compilación por Línea de Comandos (Terminal)

Si tienes instalado Java 17+ y el Android SDK en tu máquina:

```bash
# 1. Compilar y sincronizar los recursos del juego web
npm run android:sync

# 2. Entrar a la carpeta android y compilar el APK
cd android
./gradlew assembleDebug
```

Para Windows (`CMD` o `PowerShell`):
```cmd
npm run android:sync
cd android
gradlew.bat assembleDebug
```

El APK resultante se encontrará en:
`android/app/build/outputs/apk/debug/app-debug.apk`

---

## 5. Instalación en tu Dispositivo Android

1. Copia el archivo `.apk` a tu móvil (vía WhatsApp, Drive, cable USB o descarga directa desde GitHub Actions).
2. En tu móvil, abre el archivo APK.
3. Si Android te solicita permiso para instalar aplicaciones de fuentes desconocidas, pulsa **Permitir**.
4. ¡Listo! Abre **CuboStrike** desde tu pantalla de inicio con su icono táctico dorado y juega con controles táctiles nativos, salas online y Firebase.
