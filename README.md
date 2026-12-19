# TubeVault

Descargador de videos y playlists de YouTube para Windows, hecho con Electron + yt-dlp + FFmpeg.

## Instalar

Ejecuta `dist\TubeVault Setup 1.0.0.exe`. Como el instalador no está firmado, Windows SmartScreen puede avisar: pulsa **Más información → Ejecutar de todas formas**.

La primera vez que abras la app se descargará yt-dlp (unos segundos). Luego se actualiza solo cada pocos días.

## Dónde se guardan las cosas

```
<Carpeta de descargas>          (por defecto: Videos\TubeVault)
├── Videos\                     videos sueltos, todos juntos
└── Playlists\
    ├── Nombre de playlist A\   una carpeta por playlist
    └── Nombre de playlist B\
```

Cada carpeta de playlist tiene un archivo oculto `.tubevault-archive.txt` con los videos ya descargados. Gracias a él, al buscar videos nuevos solo se bajan los que faltan. Si borras un video desde la Biblioteca puedes elegir si debe volver a descargarse.

Los ajustes, la cola y la lista de playlists están en `%APPDATA%\TubeVault`.

## Desarrollo

```powershell
npm install
node node_modules\electron\install.js   # solo si npm bloqueó la descarga de Electron
npm start                               # abrir en modo desarrollo
npm run dist                            # generar el instalador en dist\
```

## Estructura

| Archivo | Función |
|---|---|
| `src/main/main.js` | Ventana, bandeja del sistema, notificaciones, IPC |
| `src/main/downloads.js` | Cola de descargas: pausar, reanudar, cancelar, concurrencia |
| `src/main/playlists.js` | Playlists seguidas y sincronización (revisar, pausar, detener, programación) |
| `src/main/ytdlp.js` | Análisis de enlaces y argumentos de yt-dlp |
| `src/main/binaries.js` | Descarga y actualización de yt-dlp, ruta de FFmpeg |
| `src/main/library.js` | Lectura de la biblioteca de archivos |
| `src/renderer/` | Interfaz (HTML/CSS/JS sin frameworks) |
