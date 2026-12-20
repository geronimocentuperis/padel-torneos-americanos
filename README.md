# Gestor de Torneos — Americano Individual y Torneo de Duplas

Aplicación web interactiva (con soporte **PWA offline**) para organizar y administrar torneos de pádel en tiempo real, con soporte para **Americano Individual** y **Torneo de Duplas** (fase de zonas + llaves eliminatorias), historial local, respaldo en `.json`, exportación a **Excel** y resumen rápido para **WhatsApp**.

---

## Características Principales

### 1. Dos Modalidades de Torneo
* **Torneo Individual (Americano):**
  * Configuración de **6, 8, 10 o 12 jugadores** y **1 a 3 canchas** simultáneas (ajustable incluso con el torneo en curso).
  * Puntaje configurable por partido (**16, 20, 21, 24, 32 puntos** con autocompletado, o **puntaje libre**).
  * Edición/reemplazo de nombres de jugadores sobre la marcha (útil ante errores de tipeo o lesiones) sin perder los partidos ya cargados.
  * Algoritmo de rotación equilibrada para distribuir tiempos de juego y descansos entre los participantes.
  * Edición directa de partidos finalizados sin re-encolarlos y opción de **ocultar/mostrar la tabla de posiciones**.
* **Torneo de Duplas (Zonas + Llaves Finales):**
  * Configuración de **8, 10, 12 o 16 parejas** distribuidas en zonas.
  * Generación de partidos en cada zona con **orden equilibrado**, intercalando cruces para que todas las parejas avancen a la par en cantidad de partidos jugados.
  * Reglas de partido configurables: **1 set** o **al mejor de 3 sets**, objetivo de **4 o 6 games**, umbral de tiebreak acorde (**3-3 / 4-4** o **5-5 / 6-6**) y cierre de tiebreak (**muerte súbita a 7** o **diferencia de 2**).
  * Puntaje configurable por partido en zona (**Ganado / Empate / Perdido**, incluyendo 0 puntos por empate) y tabla ordenada por puntos, diferencia de sets, diferencia de games, games a favor y enfrentamiento directo.
  * Validación de resultados en llaves eliminatorias (evita empates o tiebreaks incompletos/inconsistentes) y armado automático de **Cuartos de Final, Semifinales y Gran Final**.

### 2. Uso en Club, TV y Modo Offline
* **Temporizador de ronda:** Cronómetro con accesos rápidos (`10m`, `15m`, `20m`, `25m` o personalizado) y alerta sonora offline al finalizar el tiempo.
* **Modo TV / Proyector:** Vista limpia de solo lectura en pantalla completa para proyectar canchas activas, tabla de posiciones o llaves en una pantalla del club.
* **PWA Offline:** Incluye `manifest.webmanifest` y `sw.js` (Service Worker) para instalar la app y seguir operando sin señal tras la primera carga.
* **Carga ágil sin saltos de scroll:** Tanto la escritura por teclado como los botones `▲` / `▼` actualizan los controles sin re-renderizar toda la grilla.

### 3. Persistencia, Historial, Exportación y Compartir
* **Historial de Torneos:** Guardado automático al reiniciar un torneo con progreso (o manual en cualquier momento) para volver a abrir, consultar o exportar torneos anteriores.
* **Respaldo y Restauración:** Copiar/pegar código JSON o descargar/subir un archivo `.json`.
* **Exportación a Excel (`.xlsx`):** Planilla con título y fecha configurables, hojas de ranking/nivelación (con columnas de categoría y fórmula automática de suma), tablas de zonas y detalle completo de partidos.
* **Resumen para WhatsApp:** Copia al portapapeles un resumen formateado con posiciones, resultados de zonas, fases finales y campeón.

---

## Estructura y Tecnologías

* **HTML5** + **JavaScript (Vanilla)** organizado en módulos:
  * `js/logic.js`: Lógica pura de generación de cruces, evaluación de sets/tiebreaks, tablas y llaves.
  * `js/storage.js`: Persistencia local (`localStorage` / `sessionStorage`), historial y portapapeles.
  * `js/individual.js`: Flujo y UI de Americano Individual.
  * `js/doubles.js`: Flujo y UI de Torneo de Duplas.
  * `js/excel.js`: Generación de libros Excel con **ExcelJS**.
  * `js/app.js`: Inicialización, temporizador, Modo TV, PWA y modales compartidos.
* **Tailwind CSS** precompilado y minificado en `css/styles.css` (sin dependencia del CDN en tiempo de ejecución) y **Font Awesome** para diseño responsive en modo oscuro.

---

## Uso, Despliegue y Tests

1. Funciona sin paso de compilación: podés abrir `index.html` o publicarlo directamente en **GitHub Pages** / **Netlify**.
2. Si modificás clases de Tailwind en `index.html` o `js/*.js`, recompilá el CSS minificado con:

```bash
npx --yes tailwindcss@3.4.17 -c tailwind.config.js -i src/input.css -o css/styles.css --minify
```

3. Para ejecutar los tests unitarios de la lógica del torneo (requiere Node.js 18+):

```bash
node --test tests/logic.test.js
```
