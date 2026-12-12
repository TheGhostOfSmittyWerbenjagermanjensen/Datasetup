# Datasetup

![Versión](https://img.shields.io/badge/version-2.21.0-8f73d6)
![Licencia](https://img.shields.io/badge/license-MIT-blue)

[English](README.md) · **Español** · [日本語](README.ja.md) · [简体中文](README.zh.md)

*Esta traducción se hizo con ayuda de IA y no la ha revisado un hablante nativo; las correcciones son bienvenidas (como issue o pull request).*

**Etiquetas, descripciones y máscaras para conjuntos de imágenes de entrenamiento.** Basta indicarle una carpeta
de imágenes para escribir, etiquetar, describir y enmascarar todas ellas sin cargar los archivos de uno en uno.
Funciona en el navegador, en el propio equipo.

Todo se guarda como archivos sencillos junto a las imágenes, tal como los leen los entrenadores:

- **Etiquetas y descripciones** como archivos de texto: `name.txt` y `name.caption`, salvo que se elijan otras
  terminaciones.
- **Máscaras** como `name-masklabel.png`, que leen OneTrainer y Fizgig, o en una carpeta con el nombre de la
  propia imagen, que leen ai-toolkit y los scripts de kohya. El blanco se entrena, el negro no, y el gris cuenta
  en parte.

![El espacio de trabajo Etiquetas y descripciones: la lista de imágenes, la imagen, y sus etiquetas y su descripción a la derecha, con las etiquetas coloreadas por grupo](docs/images/tags.png)

*Etiquetas y descripciones: las etiquetas y la descripción de cada imagen junto a ella, con recuentos de tokens y las palabras de los grupos propios coloreadas.*

![El espacio de trabajo Máscaras: las herramientas, y una máscara que se pinta en rojo sobre el abrigo amarillo de una figura, dentro de un rectángulo de selección](docs/images/editor.png)

*Máscaras: la cabeza ya está enmascarada y el pincel está pintando el abrigo. Las zonas enmascaradas se tiñen de rojo.*

## Contenido

- [Funciones](#funciones)
- [Instalación](#instalación)
- [Ejecutar Datasetup](#ejecutar-datasetup)
- [Inicio rápido](#inicio-rápido)
- [La interfaz](#la-interfaz)
- [Etiquetas y descripciones](#etiquetas-y-descripciones)
- [Filtrado y detección de duplicados](#filtrado-y-detección-de-duplicados)
- [Exportar para entrenar](#exportar-para-entrenar)
- [Herramientas de máscara](#herramientas-de-máscara)
- [Selecciones](#selecciones)
- [Rueda de acciones](#rueda-de-acciones)
- [Atajos de teclado](#atajos-de-teclado)
- [Integración con SAM 3.1 (opcional)](#integración-con-sam-31-opcional)
- [Documentación](#documentación): la guía completa y la página de SAM

## Funciones

**Etiquetas y descripciones** (el espacio de trabajo en el que se abre Datasetup)

- **Editar las etiquetas y la descripción junto a la imagen**, con autocompletado de etiquetas de Danbooru o
  e621, recuentos de tokens en vivo para CLIP o T5 y resaltado en color de los grupos de palabras que se elijan.
- **Editar muchas imágenes a la vez:** añadir, quitar, sustituir o reordenar etiquetas en las imágenes
  seleccionadas o en todo el dataset.
- **Autoetiquetar (opcional)** con un modelo etiquetador: WD, JoyTag, PixAI, Camie y otros.
- **Autodescribir (opcional)** con un modelo de visión y lenguaje que se ejecuta en el propio ordenador: a
  través de LM Studio o un programa similar, o desde un archivo de modelo GGUF o safetensors.
- **Detectar etiquetas innecesarias:** se subrayan las etiquetas que probablemente se repiten entre sí, y también
  las que ya están implícitas en otra (`animal ears` junto a `cat ears`). Las etiquetas implícitas pueden
  quitarse o añadirse en todo el dataset.
- **Convertir nombres de etiquetas** entre las convenciones de Danbooru y las de e621, con una vista previa de
  cada cambio.
- **Traducir etiquetas y descripciones:** ver qué significa una etiqueta en otro idioma, o escribir etiquetas y
  descripciones traducidas para modelos entrenados con prompts en dos idiomas.

**Máscaras**

Una máscara marca en qué partes de una imagen debe centrarse el entrenamiento. Datasetup la guarda como un
archivo de imagen aparte.

- **Pintar a mano:** pincel y borrador con tamaño, suavidad e intensidad ajustables; rellenar una zona por
  color; o trazar un contorno con el lazo.
- **Detectar objetos automáticamente (opcional):** hacer clic en un objeto o describirlo con palabras, y SAM 3.1
  lo enmascara.
- **Retocar una máscara:** expandirla, contraerla, suavizar bordes, rellenar huecos, quitar motas, desenfocarla,
  aplicar un umbral o invertirla, o copiarla de otra imagen.
- **Trabajar solo en una zona:** dibujar una selección para limitar a esa zona las acciones de retoque y SAM.
- **Quitar partes no deseadas de una imagen (opcional):** pintar sobre una marca de agua o un objeto que sobra
  y hacer que se rellene, con el modelo LaMa o con un flujo de trabajo del ComfyUI propio.
- **Rueda de acciones:** un menú emergente junto al puntero con las acciones más usadas, que se puede
  reorganizar.

**Gestión del dataset**

- **Recorrer una carpeta entera:** cada imagen aparece con sus etiquetas, su descripción y su máscara. Cada
  imagen conserva sus cambios sin guardar y su propio historial de deshacer mientras se trabaja en otras.
- **Filtrar y ordenar:** buscar imágenes por nombre, por etiquetas o palabras (con OR, NOT y comodines) o por
  condición, como sin descripción, sin guardar o por encima del límite de tokens. Ordenar por nombre, fecha,
  tamaño, número de etiquetas o longitud de la descripción.
- **Resumen del dataset:** qué tiene cada imagen, los tamaños frente a la resolución de entrenamiento, los
  buckets por relación de aspecto, el uso de etiquetas y las longitudes en tokens. Cada cifra enlaza con las
  imágenes correspondientes.
- **Encontrar duplicados:** archivos idénticos, la misma imagen redimensionada o guardada de nuevo, y casi
  duplicados. Los sobrantes se mueven a una carpeta, nunca se eliminan.
- **Recortar** una imagen o muchas con el mismo rectángulo. Los originales se conservan.
- **Renombrar y numerar** las imágenes junto con sus archivos de etiquetas, descripción y máscara. Se puede
  deshacer.
- **Exportar para entrenar:** una copia limpia del dataset, opcionalmente redimensionada o convertida, con las
  máscaras donde las espera el entrenador.
- **Mostrar un archivo en el gestor de archivos:** un clic derecho en una imagen abre el Explorador de archivos,
  Finder o el gestor de archivos de Linux con la imagen, su archivo de etiquetas, su archivo de descripción o su
  máscara seleccionados.
- **Recuperación tras un cierre inesperado:** si el navegador falla o se cierra la pestaña, las etiquetas,
  descripciones y máscaras sin guardar se ofrecen de nuevo la próxima vez que se abre la carpeta.

Todos los atajos de teclado pueden cambiarse y todos los ajustes se recuerdan. Las funciones opcionales solo
descargan lo que necesitan cuando se pide, o usan un programa que ya se tenga.

## Instalación

- **Descarga:** tomar `Datasetup-v<version>.zip` de la
  [última versión publicada](https://github.com/TheGhostOfSmittyWerbenjagermanjensen/Datasetup/releases/latest) y
  descomprimirlo en cualquier lugar.
- **O con Git:** `git clone https://github.com/TheGhostOfSmittyWerbenjagermanjensen/Datasetup.git`, y
  `git pull` más adelante para actualizar.

No se instala nada. Para quitar Datasetup, basta eliminar su carpeta.

## Ejecutar Datasetup

Hay dos formas de ejecutarlo. Ambas editan los mismos archivos de la misma manera.

| | Abrir la página directamente | Usar el servidor local |
|---|---|---|
| Qué hay que hacer | Abrir `datasetup.html` en el navegador | Ejecutar el lanzador del sistema (abajo) |
| Requiere | Un navegador que pueda abrir carpetas (abajo) | [Python](https://www.python.org/downloads/) 3.8 o posterior |
| Funciona en | Chrome, Edge, Opera y la mayoría de los navegadores Chromium | Todos los navegadores |
| SAM, autoetiquetado, autodescripción, borrado, recuento de tokens | No (SAM solo conectándose a un servidor iniciado aparte) | Sí |

En caso de duda, usar el servidor: funciona en todas partes y hace falta para todas las partes opcionales. La
edición de etiquetas, descripciones y máscaras, los filtros, los duplicados, el recorte y la exportación
funcionan de las dos formas.

### Navegadores compatibles

Ordenados aproximadamente según lo extendido de su uso en equipos de escritorio.

| Navegador | Abrir la página directamente | Notas |
|---|---|---|
| Chrome | Sí | |
| Edge | Sí | |
| Safari | No | Usar el servidor. Safari no puede abrir una carpeta para una página. |
| Firefox | No | Usar el servidor. Firefox no puede abrir una carpeta para una página. |
| Opera | Sí | |
| Brave | Tras cambiar un ajuste | Ir a `brave://flags/#file-system-access-api`, ponerlo en Enabled y reiniciar. O usar el servidor. |
| Vivaldi, Arc y otros navegadores Chromium | Normalmente | Si **Abrir** indica que el navegador no puede hacerlo, usar el servidor. |

Datasetup se ha usado sobre todo en Chrome, Edge, Firefox y Brave. Safari, Opera y los demás deberían
comportarse como indica la tabla, pero se han probado menos; si alguno no lo hace, el servidor es la alternativa.

La primera vez que una página abre una carpeta directamente, el navegador pide permiso para ver y después para
editar los archivos que contiene. Hacen falta ambos.

### Notas por sistema operativo

**Windows.** Doble clic en `Start Datasetup.bat`. Inicia el servidor y abre
`http://127.0.0.1:8765/` en el navegador predeterminado. Arrastrar una carpeta de dataset sobre el `.bat` abre
esa carpeta directamente. Si no se encuentra ningún Python, pregunta una vez por la ruta de un `python.exe` que
ya se tenga (sirve uno de dentro de una carpeta de ComfyUI) y la recuerda en `local_settings.bat`.

**macOS.** En Terminal, desde la carpeta de Datasetup:

```bash
./start-datasetup.sh
```

macOS no trae Python hasta que se instala uno: desde [python.org](https://www.python.org/downloads/), con
`xcode-select --install` o con Homebrew (`brew install python`).

**Linux.** El mismo script:

```bash
./start-datasetup.sh
```

La mayoría de las distribuciones incluyen Python 3. La ventana de carpetas que muestra **Abrir** necesita
`python3-tk`, `zenity` o `kdialog`; sin ninguno de ellos, la página pide la ruta como texto.

**Cualquier sistema, a mano:**

```bash
python datasetup_server.py --open
```

Añadir `--folder "path/to/your/set"` para abrir una carpeta directamente, `--port 9000` para usar otro puerto y
`--help` para lo demás. Usar `python3` donde no se encuentre `python`.

El servidor solo escucha en el propio equipo (`127.0.0.1`) y se detiene solo al cerrar Datasetup.

## Inicio rápido

1. Pulsar **Abrir** y elegir la carpeta con las imágenes. Las subcarpetas pueden incluirse en Ajustes.
2. Elegir una imagen de la lista. Datasetup se abre en **Etiquetas & descripciones**: las etiquetas y la
   descripción de la imagen están a la derecha, para escribirlas o cambiarlas. Las pestañas de encima dan acceso
   a los cambios en muchas imágenes, al autoetiquetado y a la autodescripción.
3. Para las máscaras, pulsar **Máscaras** arriba a la izquierda. La máscara de la imagen, si la tiene, se muestra
   en rojo sobre la imagen.
4. Pintar con el **Pincel** (B); el clic derecho borra. **Rellenar** (G) inunda una zona. La rueda hace zoom, y
   mantener Espacio mientras se arrastra mueve la vista.
5. Pulir la máscara con el panel de la derecha: **Expandir**, **Suavizar**, **Rellenar huecos**, etc.
6. Pulsar **Ctrl+S** para guardar, o **Guardar todo** para todo lo cambiado. Después, **D** para la imagen
   siguiente.

Al dejar el puntero sobre cualquier control aparece una explicación de una línea sobre lo que hace.

## La interfaz

![La barra superior en el espacio de trabajo Etiquetas & descripciones](docs/images/toolbar-tags.png)

*La barra superior en Etiquetas & descripciones.*

![La barra superior en el espacio de trabajo Máscaras con las herramientas y, debajo, las opciones de la herramienta en uso](docs/images/toolbar.png)

*La barra superior en Máscaras, con las herramientas y, debajo, las opciones de la herramienta en uso.*

- **Barra superior:** los dos espacios de trabajo, Abrir, Guardar y Guardar todo (su flecha contiene Exportar),
  deshacer, las herramientas de máscara cuando se está en Máscaras, la navegación entre imágenes, Encajar,
  Recortar, el modo de vista, Teclas, Ajustes y Salir.
- **Barra de opciones** (solo en Máscaras): los ajustes de la herramienta en uso, y nada más.
- **Izquierda:** las imágenes de la carpeta, como lista o como cuadrícula, con un distintivo de lo que tiene cada
  una y de lo que está sin guardar. Encima de la lista están los filtros.
- **Panel derecho:** en Etiquetas & descripciones, las etiquetas y la descripción con sus pestañas; en Máscaras,
  las acciones sobre la máscara, toda ella o solo lo seleccionado.
- **Línea inferior:** el tamaño de la imagen y de la máscara, la posición del puntero y el valor de máscara bajo
  él, y el uso de memoria.

## Etiquetas y descripciones

El panel derecho tiene cinco pestañas:

| Pestaña | Para qué sirve |
|---|---|
| **Esta imagen** | Las etiquetas y la descripción de la imagen en pantalla, con los grupos de resaltado y las etiquetas del dataset debajo |
| **Seleccionadas** | Las etiquetas que comparten varias imágenes seleccionadas, y las que solo tienen algunas |
| **En lote** | Añadir, quitar, sustituir o mover etiquetas en las imágenes seleccionadas o en todas |
| **Autoetiquetar** | Sugerencias de un modelo etiquetador, para aceptarlas una a una o todas juntas |
| **Autodescribir** | Descripciones escritas por un modelo de visión y lenguaje, con un prompt propio |

- **Seleccionar varias imágenes** con Ctrl + clic, Shift + clic o Ctrl+A; **Las seleccionadas** las muestra una
  junto a otra.
- **Los recuentos de tokens** están junto a los de etiquetas y palabras, para CLIP (SD 1.5, SDXL, Illustrious) o
  T5 (Flux, SD3), con una marca en el texto donde termina cada tramo de 75 tokens de CLIP.
- **Las etiquetas que pueden ser redundantes** se subrayan: `dress` junto a `red dress`.

Más en la [guía completa](docs/guide.es.md#etiquetas-y-descripciones), que también trata el
[autoetiquetado](docs/guide.es.md#autoetiquetado) y la [autodescripción](docs/guide.es.md#autodescripción).

## Filtrado y detección de duplicados

<img src="docs/images/filters.png" alt="Los filtros sobre la lista de imágenes: una casilla de nombre, una fila de interruptores con iconos, dos de ellos activados y nombrados en una línea debajo, y la casilla de etiquetas o palabras" width="300">

El botón del gráfico que hay sobre la lista abre un **resumen** de todo el dataset. Sus cifras son enlaces a las
imágenes en cuestión.

<img src="docs/images/overview.png" alt="El panel de resumen: recuentos de lo que tiene cada imagen, tamaños de imagen frente al tamaño de entrenamiento, proporciones de los buckets, las etiquetas más usadas y las longitudes en tokens" width="560">

Tres cosas acotan la lista, y funcionan juntas:

- **Filtrar por nombre.**
- **Una fila de interruptores:** sin archivo de etiquetas, sin archivo de descripción, sin guardar, por encima
  del límite de tokens y duplicados; en Máscaras, con máscara, sin máscara y sin guardar. Puede haber cualquier
  número de ellos activados, y una línea bajo la fila los nombra.
- **Filtrar por etiquetas o palabras:** `red dress, -hat` encuentra las imágenes que tienen lo primero y no lo
  segundo.

![Tres copias de una misma imagen una junto a otra, cada una con su tamaño y lo que le pertenece, y los botones para apartar las demás](docs/images/duplicates.png)

*Duplicados: las imágenes de un grupo una junto a otra. Se propone conservar una; las demás se mueven a una
carpeta `duplicates` con sus etiquetas, descripciones y máscaras.*

Más en la guía: [el filtro](docs/guide.es.md#filtrado) y [buscar duplicados](docs/guide.es.md#detección-de-duplicados).

## Exportar para entrenar

<img src="docs/images/save-menu.png" alt="La flecha del botón Guardar todo, abierta, con Exportar para entrenar en su menú" width="420">

La flecha de **Guardar todo** abre **Exportar para entrenar…**. Copia las imágenes con sus etiquetas,
descripciones y máscaras a otra carpeta, excluye las carpetas `originals`, `backups` y `duplicates`, y pone las
máscaras donde las busca el entrenador que se indique: OneTrainer, Fizgig, ai-toolkit o los scripts de kohya. De
paso, las imágenes pueden reducirse para que no superen el tamaño de entrenamiento y escribirse en un mismo
formato; sus máscaras las siguen. Nada cambia en la carpeta abierta.

<img src="docs/images/export.png" alt="El diálogo de exportación: la carpeta de destino, el entrenador al que se destina la copia con lo que hay que decirle, y un recuento de lo que se copiará" width="420">

Algunos entrenadores, ai-toolkit entre ellos, leen como imágenes todas las carpetas que hay dentro de la carpeta
de imágenes, y para eso está la exportación. Más en la guía: [exportar](docs/guide.es.md#exportar-para-entrenar) y
[dónde se guardan las máscaras](docs/guide.es.md#dónde-se-guardan-las-máscaras).

## Herramientas de máscara

| Herramienta | Qué hace |
|---|---|
| **Pincel**, **Borrador** | Pintar o quitar máscara, con tamaño, suavidad, intensidad y nivel de gris |
| **Rellenar** | Inundar una zona, por valor de máscara o por color de la imagen |
| **Lazo** | Contornear una zona para rellenarla: a mano alzada, con líneas rectas o con una curva suave |
| **Seleccionar** | Limitar a una zona las acciones del panel y SAM |
| **Clic SAM** | Hacer clic en un objeto para enmascararlo (requiere [SAM](#integración-con-sam-31-opcional)) |
| **Retocar** | Marcar un lugar de la propia imagen para borrarlo o regenerarlo (véase [la guía](docs/guide.es.md#borrar-de-la-imagen-inpainting)) |
| **Desplazar** | Mover la vista |

El panel de la derecha actúa sobre la máscara entera o sobre la selección:

- **Expandir / contraer** el contorno un número de píxeles.
- **Suavizar bordes** para igualar los contornos dentados.
- **Rellenar huecos** y **Quitar motas** para limpiar pequeños defectos.
- **Copiar** una máscara de una imagen y pegarla en otra.
- **Desenfocar**, **B y N**, **Invertir**, **Vaciar**, **Rellenar todo** y **Eliminar archivo**.

**Recortar**, en la barra superior de ambos espacios de trabajo, corta la imagen en pantalla o todas las
seleccionadas con un mismo rectángulo y conserva los originales ([guía](docs/guide.es.md#recortar)).

Las opciones de cada herramienta se describen en la [guía completa](docs/guide.es.md#herramientas).

## Selecciones

Por defecto, las acciones del panel, y SAM, usan toda la máscara. La herramienta **Seleccionar** las limita a
una zona.

- **Dibujarla:** un rectángulo, un contorno a mano alzada, líneas rectas o una curva suave. Shift añade otra.
- **O hacer clic:** en el modo «Clic en zonas de máscara», un clic en una zona enmascarada la selecciona entera.
- **Ajustarla:** arrastrar dentro para moverla, arrastrar los tiradores para redimensionarla.
- **Quitarla:** Esc, o la ✕ de la línea superior del panel.
- **Verla:** las selecciones tienen un contorno discontinuo en movimiento; su color puede cambiarse en Ajustes.

La selección nunca limita las herramientas de pintura. Más en la [guía completa](docs/guide.es.md#selecciones).

## Rueda de acciones

<img src="docs/images/wheel.png" alt="La rueda de acciones abierta sobre una imagen, con Expandir resaltado y su cantidad en el centro" width="460">

Al mantener **Q** sobre la imagen se abre junto al puntero un anillo de ocho acciones. Mover hacia una y soltar
para ejecutarla. Soltar en el centro, o pulsar Esc, para cancelar.

- **Cantidades:** la rueda del ratón cambia la cantidad en píxeles de la acción resaltada.
- **Capas:** con Q mantenida, D y F pasan a la capa anterior y a la siguiente.
- **Toque rápido:** un toque de Q deja la rueda abierta, para hacer clic en una acción.
- **Una rueda propia:** **Teclas → Personalizar la rueda de acciones…** fija qué acción va en cada lugar, añade
  capas y cambia las teclas de capa.

Más en la [guía completa](docs/guide.es.md#rueda-de-acciones).

<img src="docs/images/wheel-editor.png" alt="El editor de la rueda: cada capa como una cuadrícula de opciones dispuestas como la rueda" width="420">

## Atajos de teclado

Las teclas por defecto quedan bajo la mano izquierda mientras la derecha sostiene el ratón. **Teclas**, en la
barra superior, las lista todas y permite cambiar cualquiera.

| Tecla | Acción |
|---|---|
| B / E / X | Pincel, borrador, alternar entre los dos |
| G / W / V / S / I / T | Rellenar, lazo, seleccionar, clic SAM, retocar, desplazar |
| 1 / 2, o Ctrl+rueda | Pincel más pequeño / más grande |
| 3 / 4, o Shift+rueda | Pincel más duro / más suave |
| A / D | Imagen anterior / siguiente |
| F | Encajar la imagen en la ventana |
| Q (mantener) | La rueda de acciones |
| C | Mostrar u ocultar la máscara |
| Ctrl+Z, Ctrl+Y | Deshacer, rehacer |
| Ctrl+S, Ctrl+Shift+S | Guardar esta imagen, guardar todo |
| Rueda, Espacio + arrastrar | Zoom, desplazar |
| Clic derecho | Lo contrario de la herramienta: borrar con el pincel, quitar con el clic SAM |

Mientras el cursor de texto está en una casilla de texto, las teclas de letras escriben, así que ahí solo actúan
Ctrl+S, Ctrl+Z y similares, y Page Up y Page Down cambian de imagen. La [lista completa](docs/guide.es.md#atajos-de-teclado)
tiene el resto.

## Integración con SAM 3.1 (opcional)

SAM enmascara un objeto a partir de un clic o de unas pocas palabras que lo describan. Necesita un Python con
PyTorch y el archivo de modelo de SAM 3.1 en el equipo. Iniciar Datasetup a través de su servidor y abrir
**Ajustes → Herramientas de IA → Configurar SAM…**.

<img src="docs/images/sam-setup.png" alt="El panel Configurar SAM: una carpeta de programa, un archivo de modelo y la instalación propia de Datasetup" width="440">

Hay dos formas de dar a SAM lo que necesita:

1. **Usar una instalación existente.** Si ComfyUI, Fizgig u otro programa de este equipo ya ejecuta SAM 3.1,
   indicar su carpeta principal: la que contiene tanto su entorno de Python como sus modelos. No se descarga
   nada, y allí no se cambia nada.
2. **Dejar que Datasetup lo instale.** Un solo botón crea un entorno de Python y descarga el modelo en la carpeta
   propia de Datasetup. Con una tarjeta NVIDIA son unos 5 GB. El modelo es de Meta y está sujeto a la SAM License
   de Meta, que restringe algunos usos; Datasetup muestra sus términos antes de descargar.

El panel indica lo que ha encontrado o lo que falta. [La página de SAM](docs/sam.es.md) explica qué carpeta indicar
para cada programa, qué significan los mensajes y cómo obtener mejores resultados con el clic SAM.

## Documentación

- [La guía completa](docs/guide.es.md): etiquetas y descripciones a fondo, autoetiquetado y autodescripción, las
  opciones de cada herramienta, todas las teclas, los ajustes, qué se guarda y dónde, y las protecciones de
  privacidad.
- [SAM 3.1](docs/sam.es.md): la instalación en detalle, y cómo trabajar con SAM.
- [Notas de desarrollo](DEVELOPMENT.md): cómo se construye y se prueba.
- [Política de seguridad](SECURITY.md).

## Créditos

Datasetup fue diseñado, dirigido y probado por
[TheGhostOfSmittyWerbenjagermanjensen](https://github.com/TheGhostOfSmittyWerbenjagermanjensen), y escrito por
[Claude](https://claude.com/claude-code), el modelo de IA de Anthropic, siguiendo esa dirección.

## Licencia

Datasetup se publica bajo la [MIT License](LICENSE).

La carpeta `sam_engine` es la excepción. Contiene el código que ejecuta SAM 3.1, tomado de la adaptación de
Fizgig del soporte de SAM 3 de ComfyUI, y está bajo la **GNU General Public License v3.0** (véanse
[`sam_engine/LICENSE`](sam_engine/LICENSE) y [`sam_engine/README.md`](sam_engine/README.md)). Se ejecuta en un
proceso propio. Si se distribuye una copia de Datasetup que incluya esa carpeta, se le aplican los términos de
la GPL.

SAM, el autoetiquetado, la autodescripción, el borrado, el recuento de tokens de T5 y el autocompletado de
etiquetas usan modelos, listas y paquetes de Python que no forman parte de Datasetup. El equipo los obtiene
solo cuando se pide, y cada uno conserva la licencia de su propietario; [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)
los enumera.

Los iconos de la barra de herramientas son de [Lucide](https://lucide.dev) y conservan sus propias licencias: la
ISC License, y la MIT License para los iconos derivados de Feather. Ambas se reproducen íntegras en
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) y al principio de `datasetup.html`, de modo que la página
pueda distribuirse por sí sola.
