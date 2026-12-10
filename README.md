# Gestor de Pádel — Americano Individual y Torneo de Duplas

Aplicación web interactiva para organizar y administrar torneos de pádel en tiempo real, con soporte para **Americano Individual** y **Torneo de Duplas** (fase de zonas + llaves eliminatorias), sincronización con **Google Sheets**, respaldo local/exportable y exportación rápida a **WhatsApp**.

---

## Características Principales

### 1. Dos Modalidades de Torneo
* **Torneo Individual (Americano):**
  * Configuración de **6, 8, 10 o 12 jugadores** y **1 a 3 canchas** simultáneas.
  * Algoritmo de rotación equilibrada para distribuir tiempos de juego y descansos entre los participantes.
  * Autocompletado rápido a **20 puntos** con confirmación explícita para evitar cargas accidentales.
  * Edición directa de partidos finalizados sin re-encolarlos.
  * Opción de **ocultar/mostrar la tabla de posiciones** para mantener el suspenso durante el torneo.
* **Torneo de Duplas (Zonas + Llaves Finales):**
  * Configuración de **8, 10, 12 o 16 parejas** distribuidas en zonas.
  * Generación de partidos en cada zona con **orden equilibrado**, intercalando cruces para que todas las parejas avancen a la par en cantidad de partidos jugados.
  * Reglas de partido configurables: **1 set** o **al mejor de 3 sets**, objetivo de **4 o 6 games**, umbral de tiebreak (**5-5** o **6-6**) y cierre de tiebreak (**muerte súbita a 7** o **diferencia de 2**).
  * Puntaje configurable por partido en zona (**Ganado / Empate / Perdido**) y tabla ordenada por puntos, diferencia de sets, diferencia de games y games a favor.
  * Generación automática de **Cuartos de Final, Semifinales y Gran Final** al completar las zonas.

### 2. Carga Ágil Sin Saltos de Scroll
* Al ingresar puntajes desde el teclado en zonas o llaves, los campos se actualizan en memoria y muestran/ocultan los controles de tiebreak sin re-renderizar toda la vista ni perder el foco o el desplazamiento de la página.
* El bloqueo de rueda del ratón (`wheel`) sobre inputs numéricos evita cambios accidentales de marcador.

### 3. Persistencia, Respaldo y Compartir
* **Sincronización con Google Sheets:** Guardado automático en la nube mediante Google Apps Script (`API_URL`), con indicador de estado (*Guardando...*, *Guardado*, *Sin conexión*) y respaldo en almacenamiento del navegador.
* **Respaldo y Restauración:** Modal para copiar un código JSON del estado actual del torneo y restaurarlo cuando sea necesario.
* **Resumen para WhatsApp:** Copia al portapapeles un resumen formateado con posiciones, resultados de zonas, fases finales (sets, tiebreaks y ganadores) y campeón.

---

## Tecnologías Utilizadas

* **HTML5** + **JavaScript (Vanilla)**
* **Tailwind CSS** (vía CDN) para el diseño responsive y modo oscuro
* **Font Awesome** para iconografía
* **Google Apps Script / Google Sheets** como persistencia remota

---

## Uso y Despliegue

1. Al tratarse de un archivo único (`index.html`), podés abrirlo directamente en el navegador o publicarlo en plataformas estáticas como **Netlify** o **GitHub Pages**.
2. Si utilizás persistencia remota, verificá que la URL del Web App de Google Apps Script esté configurada en la constante `API_URL` dentro del script.
3. Antes de iniciar un torneo o cargar resultados, recordá revisar el indicador de conexión/guardado en la barra superior.

---

## Notas del Proyecto

* Pensado para uso ágil desde celular, tablet o notebook durante la jornada del torneo.
* Incluye confirmación explícita para reiniciar un torneo (`REINICIAR`) y evitar borrados accidentales.
