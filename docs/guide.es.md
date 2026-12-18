# Datasetup: la guía completa

[English](guide.md) · **Español** · [日本語](guide.ja.md) · [简体中文](guide.zh.md)

*Traducción realizada con ayuda de IA y no revisada por un hablante nativo; las correcciones son bienvenidas (como issue o pull request).*

Todo lo que el [README](../README.es.md) deja fuera. Para SAM, véase [sam.es.md](sam.es.md).

- [La lista de imágenes](#la-lista-de-imágenes)
  - [Vistas de la lista de imágenes](#vistas-de-la-lista-de-imágenes)
  - [Seleccionar varias imágenes](#seleccionar-varias-imágenes)
  - [Filtrado](#filtrado)
  - [Ordenación](#ordenación)
  - [Distintivos de cambios sin guardar](#distintivos-de-cambios-sin-guardar)
  - [Mostrar un archivo en el gestor de archivos](#mostrar-un-archivo-en-el-gestor-de-archivos)
- [Etiquetas y descripciones](#etiquetas-y-descripciones)
  - [Pestañas del panel derecho](#pestañas-del-panel-derecho)
  - [Edición](#edición)
  - [Autocompletado de etiquetas](#autocompletado-de-etiquetas)
  - [Recuentos de tokens](#recuentos-de-tokens)
  - [Mover etiquetas](#mover-etiquetas)
  - [El menú de una etiqueta](#el-menú-de-una-etiqueta)
  - [Grupos de resaltado](#grupos-de-resaltado)
  - [Seleccionadas](#seleccionadas)
  - [En lote](#en-lote)
  - [Etiquetas del dataset](#etiquetas-del-dataset)
  - [Etiquetas redundantes](#etiquetas-redundantes)
  - [Etiquetas implícitas](#etiquetas-implícitas)
  - [Convertir nombres de etiquetas entre Danbooru y e621](#convertir-nombres-de-etiquetas-entre-danbooru-y-e621)
  - [Traducciones](#traducciones)
  - [Guardar](#guardar)
- [Autoetiquetado](#autoetiquetado)
- [Autodescripción](#autodescripción)
- [Liberar la tarjeta gráfica](#liberar-la-tarjeta-gráfica)
- [Herramientas de máscara](#herramientas-de-máscara)
  - [Pincel y borrador](#pincel-y-borrador)
  - [Rellenar](#rellenar)
  - [Lazo](#lazo)
  - [Seleccionar, Clic SAM y Desplazar](#seleccionar-clic-sam-y-desplazar)
  - [Expandir, contraer y suavizar](#expandir-contraer-y-suavizar)
  - [Limpiar](#limpiar)
  - [Copiar una máscara entre imágenes](#copiar-una-máscara-entre-imágenes)
  - [Toda la máscara](#toda-la-máscara)
  - [Las máscaras vacías no se guardan](#las-máscaras-vacías-no-se-guardan)
- [Selecciones](#selecciones)
  - [Dibujar una selección](#dibujar-una-selección)
  - [Modificar una selección de líneas o de curva](#modificar-una-selección-de-líneas-o-de-curva)
  - [Seleccionar zonas de máscara](#seleccionar-zonas-de-máscara)
  - [Cómo se muestra una selección](#cómo-se-muestra-una-selección)
  - [Actuar sobre una selección](#actuar-sobre-una-selección)
- [Borrar y generar](#borrar-y-generar)
  - [Borrar de la imagen (inpainting)](#borrar-de-la-imagen-inpainting)
  - [Generar en la zona marcada (mediante ComfyUI)](#generar-en-la-zona-marcada-mediante-comfyui)
- [Rueda de acciones](#rueda-de-acciones)
  - [Capas](#capas)
  - [Personalización](#personalización)
- [Gestión del dataset](#gestión-del-dataset)
  - [Resumen del dataset](#resumen-del-dataset)
  - [Detección de duplicados](#detección-de-duplicados)
  - [Recortar](#recortar)
  - [Renombrar y numerar](#renombrar-y-numerar)
  - [Exportar para entrenar](#exportar-para-entrenar)
- [Archivos y seguridad](#archivos-y-seguridad)
  - [Dónde se guardan las máscaras](#dónde-se-guardan-las-máscaras)
  - [Subcarpetas](#subcarpetas)
  - [Copias de seguridad](#copias-de-seguridad)
  - [Recuperación tras un cierre inesperado](#recuperación-tras-un-cierre-inesperado)
  - [Memoria y datos de la sesión](#memoria-y-datos-de-la-sesión)
- [Referencia](#referencia)
  - [Atajos de teclado](#atajos-de-teclado)
  - [Ajustes](#ajustes)
  - [Funciones opcionales y sugerencias](#funciones-opcionales-y-sugerencias)
  - [Elegir un color](#elegir-un-color)
  - [Modo servidor, salir y privacidad](#modo-servidor-salir-y-privacidad)

## La lista de imágenes

El interruptor situado a la izquierda de la barra superior cambia entre **Etiquetas & descripciones** y
**Máscaras**. Ambos trabajan sobre la misma carpeta y la misma lista de imágenes. Datasetup se abre en Etiquetas
& descripciones la primera vez, y después en el que se usó por última vez. Un enlace puede indicar en cuál abrir:
añadir `?ws=masks` o `?ws=tags` a la dirección de la página.

### Vistas de la lista de imágenes

Los dos botones de la parte superior de la columna izquierda cambian entre una lista y una cuadrícula de
miniaturas, en cualquiera de los dos espacios de trabajo. En la cuadrícula, el deslizador que hay junto a ellos
fija el tamaño de las miniaturas. Arrastrar el borde derecho de la columna para ensancharla; una columna ancha
sigue siendo una lista hasta que se pulsa el botón de cuadrícula.

Las miniaturas se crean una sola vez y se guardan en memoria hasta que se abre otra carpeta; no se escribe nada
en el disco. Las que no están a la vista se preparan por adelantado, hasta 1000 imágenes, para que estén listas al
desplazarse. Si leer toda la carpeta es lento, como en una unidad de red, se puede desactivar en
Ajustes → Visualización.

### Seleccionar varias imágenes

En Etiquetas & descripciones se pueden elegir varias imágenes a la vez:

- La **casilla** sobre la miniatura de una imagen, o **Ctrl + clic**, la añade a la selección o la saca de ella. Dos
  botones sobre la lista seleccionan todas las imágenes y vuelven a una sola. **Shift + clic** selecciona un intervalo.
  **Ctrl+A** selecciona todas las imágenes que muestra la lista. Un clic normal, o Esc, vuelve a una sola imagen.
- La imagen en pantalla es siempre una de las seleccionadas. Una barra sobre ella indica cuál, y sus flechas y
  las teclas de flecha recorren solo las imágenes seleccionadas.
- **Las seleccionadas** las muestra una junto a otra, tan grandes como permita que quepan todas. Un clic en una
  la abre sola.

### Filtrado

<img src="images/filters.png" alt="Los filtros sobre la lista de imágenes: una casilla de nombre, una fila de interruptores con iconos, dos de ellos activados y nombrados en una línea debajo, y la casilla de etiquetas o palabras" width="300">

Tres cosas acotan la lista de imágenes, y actúan juntas: una imagen solo se lista si las supera todas.

- **Filtrar por nombre** conserva las imágenes cuyos nombres de archivo contienen lo que se escribe.
- **La fila de pequeños interruptores** que hay debajo. Puede haber cualquier número de ellos activados a la vez;
  los activados aparecen rellenos, y una línea bajo la fila los nombra, con una × que los desactiva todos. En
  Etiquetas & descripciones: sin archivo de etiquetas, sin archivo de descripción, cambios sin guardar, por
  encima del límite de tokens (mientras se cuentan los tokens) y duplicados, que queda aparte porque además
  agrupa la lista en grupos. En Máscaras: con máscara, sin máscara, cambios sin guardar. Dejar el puntero sobre
  un interruptor para ver cuál es. El número al final de la fila es cuántas imágenes se listan, y de cuántas.
- **Filtrar por etiquetas o palabras**, que se describe a continuación.

La casilla «Filtrar por etiquetas o palabras» muestra solo las imágenes cuyas etiquetas o descripción contienen
lo que se escribe. Las ediciones sin guardar cuentan, y no se escribe nada.

- Separar las condiciones con comas: `red dress, smile`. **Todo** exige todas las condiciones; **Cualquiera**
  exige una.
- Un signo menos delante significa que el término debe faltar: `red dress, -hat`. La palabra `NOT` hace lo mismo:
  `NOT hat`. Un término que debe faltar vale tanto si se elige Todo como Cualquiera.
- `|` entre términos, o la palabra `OR`, significa que sirve cualquiera de ellos: `red dress | blue dress, smile`
  encuentra imágenes con sonrisa y con uno u otro vestido.
- La palabra `AND` une términos dentro de una alternativa así, y liga con más fuerza que OR:
  `red dress AND hat OR blue dress AND scarf`.
- `*` representa cualquier secuencia de caracteres y `?` exactamente uno: `* hair` encuentra todas las etiquetas
  que terminan en « hair», `blue*` todas las que empiezan por «blue», y `?girl` encuentra `1girl`.
- `OR`, `AND` y `NOT` solo cuentan en mayúsculas; escritas en minúsculas son palabras corrientes.
- Las comillas dobles toman lo que hay dentro tal como está escrito, incluidos una coma, estas palabras y los dos
  signos: `"a portrait, indoors"`, `"rock AND roll"`.
- Se puede escribir cualquier palabra, no solo etiquetas, y nada se completa ni se sustituye mientras se escribe.
- Las mayúsculas y minúsculas nunca importan, y un espacio y un guion bajo cuentan como lo mismo.

El menú que hay junto a Todo / Cualquiera fija cómo debe coincidir un término:

| Ajuste | `hat` encuentra |
|---|---|
| Etiquetas enteras | la etiqueta `hat`, y la palabra «hat» en una descripción |
| Palabras enteras | también la etiqueta `red hat` |
| Cualquier parte | también `that` |

### Ordenación

El botón con dos flechas que hay sobre la lista fija el orden: por **nombre** (tal como se lee la carpeta),
**fecha de cambio** (primero las más antiguas), **tamaño de imagen** en píxeles, **tamaño de archivo**, **número
de etiquetas** o **longitud de la descripción**, cada uno de menor a mayor; **Invertido** le da la vuelta. Las
imágenes que son iguales quedan en el orden de sus nombres. El botón aparece relleno mientras hay elegido un
orden distinto del de nombre, y la elección se conserva para la próxima vez.

Todo lo que recorre la lista sigue el orden: A y D, un intervalo elegido con Shift, y los números que da
[Renombrar y numerar](#renombrar-y-numerar). Los órdenes por etiquetas y por descripción toman los textos tal
como están cuando se elige el orden; una imagen no se mueve mientras se edita. Elegir el orden de nuevo para
actualizarlo.

### Distintivos de cambios sin guardar

Bajo el nombre de una imagen, un distintivo verde (`mask`, `tags`, `caption`) significa que ese archivo existe y
está guardado. Un distintivo naranja con un punto significa que ese elemento tiene cambios sin guardar. Los
elementos del otro espacio de trabajo solo aparecen mientras están sin guardar, de modo que una máscara sin
guardar se ve desde Etiquetas & descripciones y un texto sin guardar desde Máscaras.

### Mostrar un archivo en el gestor de archivos

Un clic derecho en una imagen de la lista o de la cuadrícula muestra uno de sus archivos en el gestor de
archivos del sistema (el Explorador de archivos, Finder o el del escritorio Linux), con el archivo seleccionado.
El menú enumera los archivos que existen: la imagen, su archivo de etiquetas, su archivo de descripción y su
máscara.

- El mismo menú se abre desde el nombre de archivo que hay sobre el cuadro de etiquetas o de descripción, desde
  el nombre de la imagen en la barra de estado y desde una miniatura cuando se muestran varias imágenes juntas.
- Un archivo de etiquetas o de descripción que aún no se ha guardado no se ofrece.
- Requiere el servidor, y solo funciona en el ordenador donde se ejecuta el servidor. En Linux, un gestor de
  archivos al que no se le puede indicar qué archivo seleccionar abre la carpeta.
- Mantener Mayús al hacer clic derecho abre el menú propio del navegador.

## Etiquetas y descripciones

Cada imagen puede tener junto a ella dos archivos de texto, con el nombre de la imagen:

- **Etiquetas** en `name.txt`: una lista separada por comas.
- **Descripción** en `name.caption`: una descripción en frases.

Ambas terminaciones pueden cambiarse en Ajustes. La lista muestra qué imágenes tienen qué archivo, y su filtro
puede mostrar solo las imágenes sin archivo de etiquetas o sin archivo de descripción.

### Pestañas del panel derecho

El interruptor de la parte superior del panel derecho elige lo que este muestra:

- **Esta imagen:** las etiquetas y la descripción de la imagen en pantalla.
- **Seleccionadas:** lo que comparten las imágenes seleccionadas y en qué difieren. El panel pasa a esta pestaña
  por sí solo cuando se selecciona más de una imagen.
- **En lote:** añadir, quitar y sustituir en muchas imágenes.
- **Autoetiquetar:** dejar que un modelo etiquetador sugiera etiquetas (véase [Autoetiquetado](#autoetiquetado)).
- **Autodescribir:** dejar que un modelo de visión y lenguaje escriba descripciones (véase
  [Autodescripción](#autodescripción)).

Todo lo de Seleccionadas, En lote, Autoetiquetar y Autodescribir cambia el texto en memoria, exactamente igual que al teclear: las imágenes quedan sin guardar,
no se escribe nada hasta guardar, y cada acción es un paso para Deshacer.

- Arrastrar las barras que hay entre las secciones para cambiar su tamaño, y el borde izquierdo del panel para
  ensancharlo. Un doble clic en una barra o en un borde lo devuelve a su tamaño habitual. La barra que hay sobre
  la sección de resaltado funciona en todas las pestañas: reparte el espacio entre la pestaña y el resaltado.

### Edición

- Cada archivo tiene su propia casilla de texto sin formato. Escribir, pegar y seleccionar como en cualquier
  casilla de texto.
- El cuadro de descripción usa la revisión ortográfica del propio navegador, con líneas rojas bajo las palabras que el
  navegador no conoce. No se le pueden enseñar sus etiquetas: haga clic derecho en una palabra para añadirla al
  diccionario del navegador, o desactive la revisión en Ajustes → Etiquetas y descripciones → **Revisar la ortografía
  en el cuadro de descripción**. El cuadro de etiquetas nunca se revisa.
- El pequeño botón **⤢** en la esquina superior derecha de un cuadro de texto lo abre en el **cuadro de texto
  emergente**: una ventana que flota sobre la página, que se arrastra por su barra y se redimensiona por su esquina
  (el tamaño se recuerda). Es el mismo cuadro, con sus colores, sugerencias, menú y Deshacer, y la imagen y los paneles
  siguen en uso a su lado. Esc, la ✕ o el mismo botón lo devuelven a su sitio. Todos los cuadros que pueden contener
  mucho texto tienen el botón: entre ellos las instrucciones del generador de descripciones, las listas de Ajustes y
  los prompts para ComfyUI.
- **Ctrl+F** con el cursor en uno de estos cuadros de texto, o el botón de la lupa sobre el cuadro, abre una **barra de búsqueda** unida al borde inferior del
  cuadro, que busca solo en ese cuadro (en cualquier otro lugar, Ctrl+F sigue siendo la búsqueda del navegador en la
  página). Cada coincidencia se marca y se cuenta; Enter o F3 va a la siguiente, Mayús+Enter a la anterior, **Aa**
  distingue mayúsculas y Esc cierra la barra. Con el cuadro abierto en el cuadro de texto emergente, la barra aparece
  allí debajo de él.
- Ctrl+Z y Ctrl+Y deshacen y rehacen en la casilla en la que se está escribiendo. Como ocurre con las máscaras,
  cada imagen conserva su texto sin guardar y su historial de deshacer mientras se miran otras.
- Page Up y Page Down pasan a la imagen anterior y a la siguiente sin salir de la casilla.
- El botón de copiar que hay sobre una casilla la copia entera.

### Autocompletado de etiquetas

Mientras se escribe una etiqueta, aparece debajo una lista corta de etiquetas que empiezan por lo escrito.
Funciona en la casilla Etiquetas, en «Etiquetas en todas» y en las casillas Añadir, Quitar, Sustituir y Al frente
de En lote (para etiquetas, no para descripciones). El filtro se deja como está: ahí no se sugiere nada.

- **Nada se rellena por sí solo.** Al seguir escribiendo, la lista acompaña; una etiqueta que no está en ninguna
  lista es válida.
- **Tab** o **Enter** pone la sugerencia resaltada en lugar de lo escrito, las flechas arriba y abajo eligen otra, un clic
  también sirve, y Esc retira la lista. Tras la última etiqueta de una casilla que admite varias, se añade una
  coma para poder escribir la siguiente. Una etiqueta escrita desde su primera letra justo delante de otra
  (`tag1, |tag2`) también recibe sugerencias, y al aceptar una queda separada con una coma; escribir dentro de una
  etiqueta que ya existe no sugiere nada.
- **De dónde proceden las sugerencias.** Primero van las etiquetas que el dataset ya usa, con el número de
  imágenes en que están. Después van las etiquetas de una lista general, primero las más comunes, coloreadas por
  tipo (personaje, copyright, artista, meta, especie). Una etiqueta también se encuentra por sus otros nombres:
  al escribir `longhair` se sugiere `long hair`.
- **Ajustes** lo tiene todo: sugerencias activadas o desactivadas; la lista (la de Danbooru, las de Danbooru y
  e621, la de e621, un archivo propio, o solo las etiquetas del dataset); la tecla que acepta una sugerencia
  (Tab, Enter, cualquiera de las dos, o la flecha derecha); y si las etiquetas de una lista se escriben con
  espacios o con guiones bajos. Las etiquetas del propio dataset se escriben siempre como las tiene el dataset.
- **Las listas de Danbooru y e621 no forman parte de Datasetup.** Descargar la elegida (5,6 MB y 3,8 MB) con el botón
  de Ajustes → Ayuda con etiquetas, desde la lista de [Funciones opcionales](#funciones-opcionales-y-sugerencias), o
  desde la sugerencia de una línea que aparece bajo la casilla Etiquetas la primera vez que se escribe una etiqueta
  sin tener ninguna. Proceden del repositorio de DraconicDragon en GitHub, que está cedido al dominio público, y se
  guardan en `tag_lists`, junto al servidor. Hasta entonces, y cuando Datasetup se ejecuta sin su servidor, las
  sugerencias proceden solo de las etiquetas del dataset.
- **Una lista propia** es un archivo `.csv` o `.txt`: una etiqueta por línea, o líneas de
  `tag,category,count,"other names"` como las de las listas de autocompletado al estilo de Danbooru.

### Recuentos de tokens

Junto al número de etiquetas y al número de palabras, cada casilla muestra cuántos **tokens** supone su texto
para el codificador de texto del modelo que se entrena. Elegir cuál en Ajustes, en Etiquetas y descripciones:

- **CLIP**, para Stable Diffusion 1.5, SDXL y los modelos basados en ellos (Illustrious, Pony, NoobAI). Con el
  servidor no necesita ninguna descarga. CLIP lee 75 tokens cada vez, y muchos entrenadores unen hasta tres de esos tramos (225 tokens).
  Pasados los 75, el recuento indica cuántos tramos ocupa el texto, como `119 tokens · 2 of 3 runs`, y una fina
  marca naranja en el texto muestra dónde empieza cada nuevo tramo: una etiqueta cortada por una marca queda
  repartida entre dos tramos.
- **T5**, para Flux, SD3, Chroma y otros. Su vocabulario es un archivo de 0,8 MB que Ajustes ofrece descargar
  (el T5 v1.1 de Google, de Hugging Face, Apache License 2.0), y que se guarda en `tokenizers`, junto al servidor.
- **Desactivado**.

**Señalar recuentos sobre** fija el número a partir del cual un recuento se pone naranja, por separado para cada
uno (225 y 512 al principio; 0 no señala nunca). Fijar 75 para CLIP si el entrenador corta ahí en lugar de unir tramos. Los recuentos no incluyen los marcadores de inicio y fin que añade un entrenador. Son exactos: se han comprobado
con los tokenizadores que usan los entrenadores, con etiquetas, frases, signos y otras escrituras. Los tokens
solo se cuentan cuando Datasetup se ejecuta a través de su servidor, que entrega el vocabulario a la página.

**Encontrar los largos.** **Por encima del límite de tokens**, uno de los interruptores que hay bajo «Filtrar por nombre», lista solo las imágenes
cuyas etiquetas o descripción suman más que el límite fijado para el tokenizador en uso. Cada fila indica qué
texto lo supera, y por cuánto: `tags 241`. Las ediciones sin guardar cuentan, así que una imagen que se recorta
hasta quedar dentro del límite sale de la lista un momento después. Puede combinarse con los demás filtros. El
interruptor solo está ahí mientras se cuentan los tokens.

### Mover etiquetas

- **En la casilla:** mantener Alt y arrastrar una etiqueta a otro lugar. Una barra muestra dónde caerá: antes de
  una etiqueta cuando se está sobre su primera mitad, después de ella sobre la segunda. Con texto seleccionado,
  todas las etiquetas que toca la selección se mueven juntas. Esc cancela. Las etiquetas se escriben entonces con
  un solo separador entre ellas.
- **Sin tecla:** seleccione una o varias etiquetas enteras y arrastre la selección, como se arrastra texto en
  cualquier parte. Cae entre etiquetas del mismo modo, con las comas en su sitio. Una selección dentro de una sola
  etiqueta se sigue moviendo como texto normal, para reescribir una etiqueta.
- **Una por línea:** el botón que hay junto al de copiar muestra las mismas etiquetas como lista, una por línea.
  Arrastrar una línea por su asa para moverla; mantenida en el borde superior o inferior, la lista se desplaza. Escribir en una línea para cambiar la etiqueta, pulsar Enter para una nueva línea después de ella, y vaciar una línea
  para quitarla. La última línea añade etiquetas; una coma divide lo escrito en varias. El botón vuelve a la vista
  anterior.

Cada una es un paso para Deshacer.

### El menú de una etiqueta

Un clic derecho en una etiqueta, en el cuadro de etiquetas o en la vista de una por línea, muestra lo que se puede
hacer con ella:

- **Quitar de esta imagen.**
- **Quitar de las imágenes seleccionadas**, cuando hay varias seleccionadas; **de las imágenes listadas**, cuando
  un filtro reduce la lista; o **de todas las imágenes de la carpeta**. Antes dice cuántas imágenes tienen la
  etiqueta y pregunta. Es un solo paso para Deshacer, en cualquier pestaña, y no se escribe nada hasta guardar.
- **No sugerir nunca** pone la etiqueta en la lista de etiquetas que nunca se sugieren: los resultados del
  etiquetador la omiten, y también las sugerencias al escribir. La etiqueta sigue en las imágenes que la tienen.
  La misma entrada pasa a decir **Volver a sugerir**. Es un ajuste, así que Deshacer no lo revierte.
- En una etiqueta subrayada, primero van las opciones del par (véase [Etiquetas redundantes](#etiquetas-redundantes)) y después
  estas.
- Los chips de las pestañas **Seleccionadas** y **Etiquetas del dataset** abren el mismo menú, sin «esta imagen».
- La lista está en Ajustes → Ayuda con etiquetas → **Etiquetas que nunca se sugieren**: se puede ampliar, editar
  o **Vaciar la lista**. Es la lista **Excluir** del etiquetador.
- **Cortar**, **Copiar** y **Pegar** actúan sobre el texto seleccionado en el cuadro, como en el menú propio del
  navegador. Sin nada seleccionado, Cortar y Copiar toman la etiqueta en la que se hizo clic.
- Mantener Mayús al hacer clic derecho abre el menú propio del navegador.

### Grupos de resaltado

Un grupo es una lista de palabras con nombre y con un color. Sus palabras se colorean dondequiera que aparezcan,
en las etiquetas y en la descripción, de modo que una revisión pueda guiarse por el color: la ropa en uno, el
pelo en otro, y en un tercero las palabras que nunca deberían estar.

- El botón **+** añade uno. No hay límite en su número, y cada uno tiene su propio color: un clic en su muestra
  de color lo cambia.
- Las palabras de un grupo ocupan una línea hasta que se hace clic en ellas; entonces la casilla se abre para
  mostrarlas todas y se cierra de nuevo al salir. La flecha que hay junto a un grupo lo mantiene abierto; los dos
  botones de la parte superior abren o cierran todos los grupos.
- Arrastrar la esquina de una casilla de palabras para darle una altura propia. Conserva esa altura hasta que el
  grupo se cierra.
- Una palabra coincide entera, con cualesquiera mayúsculas y minúsculas, y un espacio y un guion bajo cuentan
  como lo mismo: `long hair` también colorea `Long_Hair`, pero `hat` no colorea `hats`.
- Arrastre un grupo por el asidero de su izquierda para subirlo o bajarlo; con el teclado sobre el asidero, las
  flechas arriba y abajo hacen lo mismo.
- La casilla de verificación desactiva un grupo sin perder sus palabras.
- Los grupos se guardan con los ajustes.

### Seleccionadas

- **Etiquetas en todas** es una casilla de texto que lista las etiquetas que tienen todas las imágenes
  seleccionadas. Escribir una etiqueta y pulsar Enter para añadirla a todas; eliminar una para quitarla de todas;
  cambiar una para renombrarla en su sitio. Esc abandona la edición.
- **Etiquetas en algunas** muestra el resto como fichas, cada una con el número de imágenes seleccionadas que la
  tienen. Un clic en una ficha solo la elige, y un clic en otras las elige también (un segundo clic suelta una, y la ✕ de la
  barra, todas). Aparece entonces una barra con botones:
  añadir a las imágenes que no las tienen, quitar de las que las tienen, renombrar (una sola etiqueta) o filtrar
  la lista por ellas. Cada botón indica cuántas imágenes cambiaría; la cruz no elige ninguna.

### En lote

<img src="images/bulk.png" alt="La pestaña En lote: a qué imágenes y a qué archivos se aplica, y después filas para añadir, quitar, sustituir y mover etiquetas, depurarlas, y convertirlas o traducirlas" width="420">

- **Aplicar a** las imágenes seleccionadas, las imágenes que muestra la lista, o todas.
- **En** los archivos de etiquetas o los archivos de descripción.
- **Añadir** al final, al principio o justo después de una etiqueta que se indique (solo en las imágenes que
  tienen esa etiqueta).
- **Quitar** y **Sustituir**. Una etiqueta puede sustituirse por varias, que ocupan su lugar.
- **Al frente** lleva etiquetas, como una palabra de activación, al principio de todas las imágenes que las
  tienen.
- **Quitar etiquetas duplicadas**, y **Quitar etiquetas redundantes** (véase más abajo).
- **Implícitas:** **Quitar etiquetas implícitas** y **Añadir etiquetas implícitas**, en las mismas imágenes (véase [Etiquetas implícitas](#etiquetas-implícitas)).
- **Nombres:** **Convertir nombres de etiquetas** entre los de Danbooru y los de e621 (véase [Convertir nombres de etiquetas](#convertir-nombres-de-etiquetas-entre-danbooru-y-e621)).
- **Idioma:** **Traducir** las etiquetas o las descripciones (véase [Traducciones](#traducciones)).

Una acción que cambiaría más de una imagen indica antes cuántas y pregunta. Una etiqueta coincide sean cuales
sean sus mayúsculas y minúsculas, y un espacio y un guion bajo cuentan como lo mismo. Un archivo de etiquetas
solo se reescribe cuando la acción lo cambia de verdad.

### Etiquetas del dataset

La pestaña **Etiquetas del dataset**, en la parte inferior del panel, lista todas las etiquetas de la carpeta
como fichas con el número de imágenes en que están, con una casilla de búsqueda y dos órdenes. Elegir una ficha
para añadirla a las imágenes seleccionadas, filtrar por ella, renombrarla en todas partes o quitarla de todas
partes.

### Etiquetas redundantes

En la casilla Etiquetas, y en su vista de una por línea, unos subrayados ondulados señalan las etiquetas que
merecen una segunda mirada:

- **Rojo:** una etiqueta más larga de la misma imagen ya lo dice, como `dress` junto a `red dress`.
- **Naranja:** dos etiquetas que pueden decir lo mismo. O bien una es una forma más fuerte de la otra (`long hair`
  junto a `very long hair`), o bien dan a una misma cosa dos valores de la misma escala (`medium hair` junto a `long
  hair`, o dos colores de pelo). Ambas pueden ser correctas, por ejemplo con dos personas en la imagen.

Un clic derecho en una etiqueta señalada permite quitarla, quitar la otra, indicar que **ambas son correctas en
esta imagen**, o elegir **no subrayar nunca este par** en ninguna imagen. (Shift con el clic derecho da el menú
propio del navegador.) Ajustes lista los pares que no subrayar nunca, uno por línea como `first tag | second tag`,
donde se pueden añadir, cambiar y eliminar; también puede desactivar el subrayado y olvidar las elecciones hechas
para imágenes concretas. Estas se guardan con los ajustes de Datasetup, no en el dataset, y siguen a una imagen
cuando un recorte o un borrado la renombra.

Las escalas se pueden cambiar, en Ajustes, bajo la lista de pares: una escala por línea (`short, medium, long`),
las palabras que se toman como colores, y las palabras ante las cuales cuentan dos colores (`hair`, `eyes`,
etcétera, de modo que dos vestidos de distinto color no se señalan). Un botón recupera las integradas.

**Quitar etiquetas redundantes**, en En lote, quita solo las rojas. Las naranjas se dejan siempre a criterio del
usuario.

### Etiquetas implícitas

En los sitios de los que proceden las etiquetas, algunas etiquetas implican otras: `cat ears` implica
`animal ears`, y un personaje implica la serie de la que procede. El entrenamiento rara vez necesita ambas: la
etiqueta más específica lleva consigo la más general, y un LoRA entrenado con ambas puede acabar pidiendo ambas
en el prompt. Por eso, una etiqueta implícita que está junto a la etiqueta que la implica se subraya con puntos
verdes.

- **Clic derecho** en la etiqueta para ver qué hacer: quitarla, quitar la otra, indicar que ambas son correctas
  en esta imagen, o no volver a señalar nunca ese par. Son las mismas opciones que para una etiqueta redundante.
- **En lote → Implícitas → Quitar etiquetas implícitas** las saca de las imágenes seleccionadas, de las
  filtradas o de todas. Los pares que se han dado por buenos se dejan. **Añadir etiquetas implícitas** hace lo
  contrario, para entrenar con todas las etiquetas implícitas escritas: añade, al final, las que le faltan a una
  imagen.
- **Las implicaciones de quién:** Ajustes → Ayuda con etiquetas → **Implicaciones de etiquetas** ofrece las de
  Danbooru (21.241 implicaciones, a junio de 2024), las de e621 (52.868, a mayo de 2025), ambas, o un archivo
  propio. El servidor descarga una lista una sola vez, cuando se pide, y la conserva; no se envía nada sobre las
  imágenes. Las etiquetas que los sitios han añadido desde esas fechas no tienen implicaciones aquí.
- **Un archivo propio** puede consistir en líneas como `cat ears -> animal ears`, un CSV con las columnas
  `antecedent_name` y `consequent_name`, o un objeto JSON de `"tag": ["implied", …]`. Con la página abierta como
  archivo, sin el servidor, solo se ofrece esto.
- Las implicaciones se siguen en cadena: `kitsune` implica `fox ears`, que implica `animal ears`.
- **Bajo la casilla Etiquetas, listar las implícitas que le faltan a la imagen** (desactivado al principio)
  muestra las que faltan como botones que las añaden.

### Convertir nombres de etiquetas entre Danbooru y e621

Los dos sitios nombran muchas cosas igual y algunas de forma distinta: `thighhighs` en Danbooru es `thigh highs`
en e621, y `large breasts` es `big breasts`. **En lote → Nombres → Convertir nombres de etiquetas** renombra las
etiquetas de un dataset de los nombres de un sitio a los del otro, en las imágenes a las que se aplica En lote.

- **En qué se basa:** en las dos listas de etiquetas que usa el autocompletado, cada una con los otros nombres de
  sus etiquetas. Si aún no están en el equipo, se pregunta antes de descargarlas.
- **La tabla** muestra todas las etiquetas que cambiarían, el nombre que recibirían y en cuántas imágenes están,
  primero las más usadas. Se convierten todas las filas marcadas; desmarcar lo que no se quiera. Una casilla
  busca una etiqueta, y dos botones marcan o desmarcan todas.
- **Seguras y supuestas:** una fila está marcada al principio cuando el propio otro sitio lista el nombre de la
  etiqueta como otro nombre de una de sus etiquetas, o cuando cada sitio lista el nombre del otro. Una fila
  hallada solo a través de los otros nombres de la etiqueta en su propio sitio se señala como **suposición** y
  queda sin marcar, porque esos nombres suelen ser palabras más generales o más específicas. Aun así, algunas
  filas seguras pierden detalle, donde el otro sitio no tiene esa etiqueta y remite el nombre a una más general
  (`multiple girls` pasa a ser `female` en e621): conviene repasar la tabla.
- **Qué se queda:** las etiquetas que son iguales en ambos sitios, y las que el otro sitio no conoce. La línea
  que hay bajo la tabla indica cuántas hay de estas últimas.
- **Los pares propios** (Ajustes → Ayuda con etiquetas → **Conversión de nombres de etiquetas**) van primero:
  uno por línea, con el nombre de Danbooru a la izquierda, `a = b` para ambos sentidos, `a > b, c` solo hacia
  e621, `a < b` solo hacia Danbooru. Hay dos al principio (`1girl > female`, `1boy > male`); cambiarlos y añadir
  lo que resulte útil.
- Es un paso para Deshacer, y no se escribe nada hasta guardar.

### Traducciones

Hay dos usos, y ambos se configuran en Ajustes → Ayuda con etiquetas → **Traducciones**.

**Como ayuda para leer y encontrar etiquetas.** Elegir una fuente para «Mostrar significado de etiquetas»:

- **Del diccionario de japonés:** nombres en japonés de unas 151.000 etiquetas de Danbooru (36.000 etiquetas
  generales; el resto, personajes y series). El servidor lo descarga una sola vez, cuando se pide (6,9 MB, del
  dataset de p1atdev en Hugging Face, octubre de 2024). Los nombres proceden de la wiki de Danbooru, con las
  lagunas rellenadas por un modelo de lenguaje y sin revisión de una persona, así que algunos no son correctos.
- **De mi propio modelo de lenguaje:** se pregunta al modelo configurado para las descripciones, una vez por cada
  etiqueta, en el idioma que se indique. **Traducir ahora las etiquetas de esta carpeta** pregunta por todas de
  una vez; lo que responde se guarda en el almacenamiento del navegador.

Después, al dejar el puntero sobre una etiqueta en la casilla Etiquetas se muestra cómo se llama, y las
sugerencias al escribir lo muestran junto a cada etiqueta. Con el diccionario, al escribir en japonés se
encuentra la etiqueta, que se escribe con su propio nombre. Nada de esto cambia los archivos de etiquetas.

**Como texto para entrenar.** Algunos modelos admiten prompts en dos idiomas (Qwen-Image, Z-Image, Kolors,
HunyuanDiT, HunyuanImage 2.1, Wan y CogView4 lo indican para el inglés y el chino). No está resuelto si las
descripciones en el segundo idioma ayudan a un LoRA: ni los autores de ningún modelo ni la documentación de ningún
entrenador dicen en qué idioma describir, y no se encontró ninguna comparación. **En lote → Idioma → Traducir**
permite probarlo:

- Traduce las etiquetas o las descripciones (el «En» de En lote) de las imágenes a las que se aplica En lote, al
  idioma que se indique, con el modelo de lenguaje configurado para las descripciones. Las etiquetas que tiene el
  diccionario pueden tomarse de él en su lugar.
- **Un segundo archivo por imagen** (la opción habitual): `name.zh.txt` junto a `name.txt`, o `name.zh.caption`.
  El texto propio no se toca. Indicar al entrenador una terminación o la otra, o ambas como dos datasets. Estos
  archivos se escriben de inmediato, y uno que ya exista se sustituye.
- **Una segunda línea en el mismo archivo** (solo descripciones): para los entrenadores que toman al azar una
  línea de un archivo de descripción (los scripts de kohya con `enable_wildcard`, OneTrainer, SimpleTuner).
- **En lugar del texto:** como un cambio sin guardar que Deshacer revierte.
- Requiere el servidor, y un modelo de lenguaje que responda a preguntas solo con palabras. Cada descripción es
  una pregunta; las etiquetas van de treinta en treinta por pregunta, y por una etiqueta solo se pregunta una
  vez.

### Guardar

No se escribe nada hasta guardar, y recorrer las imágenes nunca cambia ni crea un archivo. Ctrl+S guarda la
imagen en pantalla; Guardar todo guarda todas las imágenes con cambios sin guardar, máscaras incluidas.

Cuando se guarda un archivo de etiquetas, este se depura, y la casilla muestra entonces exactamente lo que se
escribió:

- un solo separador (`, `) entre etiquetas, y un salto de línea cuenta como una coma;
- sin espacios en los extremos de una etiqueta, y sin etiquetas vacías;
- una etiqueta que aparece dos veces se conserva solo donde aparece primero.

Una descripción solo pierde los espacios de sus extremos. Cada una de estas cosas puede cambiarse en Ajustes, y
**Guardar etiquetas y descripciones tal como se escribieron** lo desactiva todo. Una casilla guardada vacía
elimina su archivo.

## Autoetiquetado

Un modelo etiquetador examina cada imagen e indica lo seguro que está de cada etiqueta que conoce. El modelo se
ejecuta en un proceso auxiliar del servidor, como SAM, así que el autoetiquetado requiere que Datasetup se inicie
a través de su servidor.

**Los modelos.** Datasetup ejecuta modelos etiquetadores en formato ONNX. Puede descargar estos:

| Modelo | Adecuado para | Tamaño | Licencia |
|---|---|---|---|
| WD v3: `wd-eva02-large-tagger-v3`, `wd-vit-large-tagger-v3`, `wd-swinv2-tagger-v3`, `wd-convnext-tagger-v3`, `wd-vit-tagger-v3` (SmilingWolf) | Imágenes dibujadas y de estilo anime, etiquetas de Danbooru. Los grandes son los más precisos; los pequeños, los más rápidos | De 0,4 a 1,3 GB | Apache-2.0 |
| WD 1.4 v2: `moat`, `swinv2`, `convnextv2`, `convnext`, `vit` (SmilingWolf) | Lo mismo, más antiguos (etiquetas hasta principios de 2023) | De 0,3 a 0,5 GB | Apache-2.0 |
| `pixai-tagger-v0.9` (PixAI, en la versión ONNX de deepghs) | Etiquetas de Danbooru, fuerte en personajes; no da clasificación | 1,3 GB | Apache-2.0 |
| `joytag` (fancyfeast) | Etiquetas al estilo de Danbooru, entrenado también con fotografías. Una sola lista: sin personajes ni clasificación aparte | 0,4 GB | Apache-2.0 |
| `idolsankaku-eva02-large-tagger-v1`, `idolsankaku-swinv2-tagger-v1` (deepghs) | Fotografías reales de personas | De 0,4 a 1,2 GB | Apache-2.0 |
| `camie-tagger-v2` (Camais03) | 70.527 etiquetas de Danbooru, además con artistas, copyrights y años | 0,8 GB | GPL-3.0 |

Cualquier otro modelo de estos tipos funciona cuando se indica su carpeta, por ejemplo un etiquetador WD más
antiguo. También **Z3D-E621-Convnext** (etiquetas de e621) si se tiene una copia: Datasetup no ofrece
descargarlo, porque se publicó sin licencia. El tipo de un modelo se deduce de la lista de etiquetas que tiene al
lado: `selected_tags.csv`, `tags-selected.csv`, `top_tags.txt`, o un archivo con el nombre del modelo y terminado
en `-metadata.json`.

**Configurarlo** (Ajustes → Herramientas de IA → **Configurar el etiquetador**, o **Configurar** en la pestaña Autoetiquetar). Hacen falta dos cosas,
y cada una puede ser propia o una que Datasetup descargue:

- **Un Python que tenga `onnxruntime`.** Indicar la carpeta principal de un programa cuyo Python lo tenga (la
  carpeta que contiene su `venv`, `.venv` o `python_embeded`). Allí no se instala ni se cambia nada.
- **Un modelo.** Indicar la carpeta que contiene el archivo `.onnx` y su lista de etiquetas, o el propio archivo
  `.onnx`.
- **O dejar que Datasetup los descargue.** Elegir un modelo en la lista; la línea que hay debajo indica qué es,
  de dónde procede y su licencia. El botón que hay al lado descarga el modelo en `models`, junto al servidor, y,
  cuando no se ha indicado ningún Python, crea un entorno de Python en `tag_env`. Con una tarjeta NVIDIA instala
  la versión de onnxruntime para tarjeta gráfica, que trae consigo las bibliotecas CUDA y cuDNN de NVIDIA (alrededor de 1 GB
  más). Sin ella, el modelo se ejecuta en el procesador, uno o dos segundos por imagen.
- **Varios modelos** pueden descargarse. El mismo botón cambia a uno que ya esté ahí, **Eliminar este modelo**
  quita uno, y **Quitar la instalación propia de Datasetup** los quita todos junto con el entorno. Con más de
  uno, la pestaña Autoetiquetar muestra una lista **Modelo** para cambiar entre ellos; los resultados se
  descartan al cambiar, porque pertenecen al modelo que los dio. Para combinar dos modelos, ejecutar uno, pulsar
  Añadir las nuevas, cambiar, y hacer lo mismo otra vez.
- **Las licencias:** cada modelo conserva la licencia de quien lo publica, que se muestra en la lista y por la
  que se pregunta antes de una descarga. onnxruntime es de Microsoft, bajo la MIT License. Las bibliotecas de
  NVIDIA están sujetas a los términos de licencia propios de NVIDIA. Ninguna de ellas forma parte de Datasetup.

**Ejecutarlo.** En la pestaña **Autoetiquetar**:

- **Imágenes** elige qué examina el etiquetador, y qué cambian los botones de aplicar: esta imagen, las imágenes
  seleccionadas, las imágenes que muestra la lista, o todas.
- **Ejecutar el etiquetador** examina las imágenes elegidas que aún no tienen resultados. Una vez que todas los
  tienen, ofrece ejecutarse de nuevo. Una barra muestra el progreso, y **Detener** termina la ejecución tras la
  imagen en curso. La primera imagen tarda más porque se carga el modelo. La ejecución no escribe nada: los
  resultados se guardan en memoria hasta que se cierra la carpeta.
- **General** y **Personaje** son lo seguro que debe estar el etiquetador para que se sugiera una etiqueta. Los
  personajes tienen su propio umbral, más alto, porque un nombre equivocado hace más daño que uno que falta. Al
  mover cualquiera de los dos, los resultados se reordenan de inmediato; el etiquetador no se ejecuta de nuevo.
- **Incluir** los nombres de personajes, y la clasificación de la imagen (escrita como `rating:general`,
  etcétera). Un modelo que tiene más tipos de etiqueta (los artistas, copyrights, años y etiquetas meta de Camie,
  por ejemplo) recibe una casilla de verificación para cada uno una vez que se ha ejecutado; están desactivados
  hasta que se marcan y usan el umbral de General.
- **Escribir** las etiquetas con espacios en vez de guiones bajos (las caras como `^_^` conservan los suyos), y
  los paréntesis como `\(` y `\)` para los entrenadores que lo necesitan.
- **Excluir** lista las etiquetas que no se sugieren nunca, para ninguna imagen. Es una casilla de texto
  corriente: sacar una etiqueta para que vuelva a sugerirse. Ajustes muestra la misma lista en una casilla mayor.

**Comparar.** Para la imagen en pantalla, la pestaña muestra dos conjuntos de fichas:

- **Sugeridas para esta imagen:** las etiquetas de las que el etiquetador está lo bastante seguro y que el
  archivo de etiquetas no tiene, primero los personajes y después el resto de más a menos seguro, cada una con su
  porcentaje.
- **En el archivo, no sugeridas:** las etiquetas del archivo que el etiquetador no da con estos umbrales, con su
  porcentaje donde lo tiene. Son o bien cosas que solo sabe el usuario (una palabra de activación, un nombre) o
  bien posibles errores.

Un clic elige una ficha, y los clics en otras las eligen también. Los botones actúan entonces sobre las etiquetas elegidas:

- **Añadir a esta imagen**, o **Quitar de esta imagen** para las etiquetas del archivo.
- **No para esta imagen** excluye una sugerencia solo de esta imagen. Añadir las nuevas y Sustituir etiquetas la
  omiten aquí.
- **No sugerir nunca** la pone en Excluir, para todas las imágenes.
- **Filtrar por** la añade al filtro de la lista de imágenes.

Las sugerencias que se están excluyendo se muestran en un tercer conjunto, **Excluidas**, cada una señalada con
«siempre» o «esta imagen». Elegir una y pulsar **Sugerir de nuevo** para sacarla de su lista. Ajustes tiene un
botón que olvida de una vez todos los «No para esta imagen».

**Aplicar.** **Añadir las nuevas** añade, al final, las sugerencias que cada imagen aún no tiene. **Sustituir
etiquetas** deja cada imagen exactamente con las etiquetas del etiquetador. Ambas se aplican a las imágenes
elegidas que tienen resultados, preguntan antes cuando son más de una, no cambian nada en disco hasta guardar, y
son un paso para Deshacer.

## Autodescripción

Un modelo de visión y lenguaje (uno que puede mirar una imagen) escribe la descripción de cada imagen a partir de
las instrucciones dadas y de las etiquetas de la imagen. Datasetup no incluye ningún modelo: usa uno que ejecuta
el propio usuario. Requiere que Datasetup se inicie a través de su servidor.

**Llegar al modelo** (Ajustes → Herramientas de IA → **Configurar el descriptor**, o **Configurar** en la pestaña Autodescribir). Hay
tres formas:

- **El servidor de un programa:** LM Studio, el servidor de llama.cpp, KoboldCpp, Ollama, o cualquier otro que
  responda en el formato de chat de OpenAI. Cargar allí un modelo de visión y activar su servidor (en LM Studio: el interruptor de arriba a la izquierda en la página Model Server, que en versiones anteriores se llama Developer), y después indicar su dirección, normalmente `http://127.0.0.1:1234`
  para LM Studio. Dejar **Modelo** vacío para usar el que el servidor tenga cargado, o elegir uno de los nombres
  que lista. Una **Clave de API** es solo para los servidores que la piden; se guarda en `local_caption.json`,
  junto al servidor de Datasetup, y no vuelve a mostrarse nunca.
- **Un archivo GGUF:** para un modelo que se tiene en archivos. Indicar la carpeta principal de un programa cuyo
  Python tenga `llama-cpp-python` (un ComfyUI con nodos de modelos de lenguaje GGUF, por ejemplo), el archivo
  `.gguf` del modelo y su archivo proyector, que suele llamarse `mmproj…gguf`; pueden estar en unidades
  distintas. Datasetup ejecuta el modelo en un proceso auxiliar con ese Python y allí no cambia nada. **Gestor de
  chat** es mejor dejarlo en Automático: las compilaciones más recientes de llama-cpp-python usan la plantilla
  propia del modelo, y a las más antiguas se les da un gestor elegido a partir del nombre de archivo del modelo.
  Si las descripciones salen sin sentido, elegir por su nombre el gestor de la familia del modelo. **Contexto** y
  **Capas en la tarjeta gráfica** se pasan al modelo tal cual. **Avanzado** contiene las demás opciones de carga:
  tamaño de lote y de microlote, el máximo de tokens por imagen, puntos de control del contexto, la caché completa de ventana deslizante, el registro propio de llama.cpp, hilos, qué tarjeta gráfica, flash attention, mapeo en memoria, bloqueo en memoria, y si la
  caché de atención se queda en la tarjeta.
- **Un modelo safetensors:** para un modelo guardado como una carpeta de archivos safetensors, tal como se
  publica en Hugging Face. Indicar la carpeta principal de un programa cuyo Python tenga PyTorch y un
  `transformers` reciente (un ComfyUI, por ejemplo) y la carpeta del modelo, la que contiene `config.json`. Si
  existe la instalación propia de SAM de Datasetup, la carpeta del programa puede dejarse vacía: ese entorno
  tiene ambos. **Ejecutar en** y **Tipo numérico** pueden dejarse en Automático (la tarjeta gráfica cuando
  PyTorch puede usarla, en bfloat16; si no, el procesador, en float32). Los modelos que solo funcionan con código
  propio («trust remote code») no se admiten: Datasetup nunca ejecuta código que traiga consigo la carpeta de un
  modelo. De los ajustes de Avanzado, esta forma usa Top P, Top K, Typical P, la penalización por repetición, la
  semilla, las secuencias de parada y Razonamiento; los demás son de llama.cpp y se ignoran.

**El llama-cpp-python propio de Datasetup**, para la forma GGUF cuando ningún programa del equipo lo tiene:

- **Instalar dentro de Datasetup** crea un entorno de Python en
  `cap_env`, junto al servidor, e instala en él la compilación ya preparada de llama-cpp-python de JamePeng (MIT
  License, de sus publicaciones en GitHub, unos 220 MB). Con una tarjeta NVIDIA instala también las bibliotecas
  de ejecución CUDA de NVIDIA (unos 700 MB, sujetas a los términos de licencia propios de NVIDIA); sin ella, el
  modelo se ejecuta en el procesador. Requiere que Datasetup se ejecute con Python 3.10 a 3.14, y no descarga
  ningún modelo. **Quitar la instalación propia de Datasetup** lo elimina.
- **Qué versión, y qué encaja con qué.** La versión instalada es aquella con la que se probó Datasetup, no la
  más reciente que haya. **Buscar actualizaciones** pregunta a GitHub qué versiones tienen una compilación para el
  equipo, y la lista que hay al lado permite entonces instalar una de ellas en su lugar, o volver atrás; una
  versión más reciente puede ser necesaria para un modelo más reciente, pero no se ha probado con Datasetup. Sea
  cual sea la versión, la compilación se elige para que encaje: es la hecha para el Python con el que se ejecuta
  Datasetup y para el sistema, en la variante CUDA 12.8 cuando el controlador gráfico la admite y en la variante
  12.4 cuando es más antiguo, con las bibliotecas de ejecución de NVIDIA de la misma serie instaladas al lado.
  Un controlador anterior a CUDA 12.4, o un Python fuera de 3.10 a 3.14, se rechaza indicando el motivo. No hace
  falta instalar en el equipo ningún kit de herramientas de CUDA.

Una dirección que no sea este equipo ni la red local se admite, para servicios en línea, pero el panel lo indica
y la primera ejecución pregunta antes: cada imagen, sus etiquetas y las instrucciones se envían allí.

**Las instrucciones.**

- **Instrucciones** es el prompt de sistema: lo que se le dice al modelo antes de que vea la imagen. **Petición**
  es el mensaje corto que se envía con cada imagen.
- En cualquiera de los dos, `{tags}` se convierte en las etiquetas de la imagen tal como están ahora en Datasetup
  (guardadas o no), `{caption}` en su descripción actual, y `{name}` en su nombre de archivo.
- Al modelo se le dan las etiquetas solo donde está escrito `{tags}`. Si se omite, la descripción se escribe solo
  a partir de la imagen.
- **Por defecto** recupera las instrucciones con las que empieza Datasetup.

**Los demás ajustes.**

- **Imágenes:** esta imagen, las imágenes seleccionadas, las imágenes que muestra la lista, o todas.
- **Si ya tiene:** dejar las imágenes que ya tienen descripción (no se envían al modelo), sustituir la
  descripción, o añadir la nueva después de ella.
- **Máx. tokens** es lo máximo que puede escribir el modelo, en tokens. Un modelo que razona antes de responder
  necesita espacio también para eso; su razonamiento (un bloque `<think>`) se quita de la descripción.
  El valor por defecto, 8192, deja espacio para ello, y una descripción que termina antes no se alarga.
- **Temperatura**: 0 da la misma descripción cada vez, y los valores más altos varían más.
- **Contexto** es todo lo que el modelo retiene para una descripción: las instrucciones, la imagen, su razonamiento y la
  descripción. Tiene que ser mayor que Máx. tokens, y Datasetup avisa cuando no lo es. Con un archivo GGUF que ejecuta
  Datasetup, el campo lo fija (16384 al empezar); cambiarlo vuelve a cargar el modelo. Con el servidor de un programa
  muestra lo que el programa dice que se usó al cargar el modelo, o lo máximo que admite el modelo, y se cambia en ese
  programa: LM Studio, el servidor de llama.cpp y Ollama lo indican; otros quizá no, y entonces no se muestra nada. Con
  un modelo safetensors muestra lo máximo que admite el modelo, que es fijo.
- **Carga del modelo** contiene, para un modelo que ejecuta Datasetup, las mismas opciones de carga que **Configurar**:
  el gestor de chat, las capas en la tarjeta gráfica y lo demás para un archivo GGUF, o el dispositivo y el tipo numérico
  para un modelo safetensors. Ambos se mantienen sincronizados, y un cambio vuelve a cargar el modelo con la próxima
  descripción. La ubicación de los archivos del modelo se fija solo en **Configurar**. El encabezado cuenta y
  nombra las opciones que no están en su valor predeterminado, cada una aparece con un contorno, y **Restablecer todo**
  las devuelve a él.
- **En una sola línea** (activado al empezar) une lo que escribe el modelo en una sola línea: los saltos de línea y las
  líneas en blanco entre párrafos pasan a ser espacios simples. La mayoría de los entrenadores leen un archivo de
  descripción como una sola línea.
- **Imagen** es el tamaño con el que se envía la imagen. Más pequeña es más rápida y usa menos del contexto del
  modelo.
- **Avanzado** contiene el resto de lo que llama.cpp permite fijar para cada descripción: Top P, Top K, Min P,
  Typical P, las penalizaciones por repetición, presencia y frecuencia, una semilla, Mirostat con su tau y su
  eta, secuencias de parada, y **Razonamiento** (como decida el modelo, desactivado o activado) y **Esfuerzo de razonamiento** (bajo, alto o muy alto,
  para los modelos que tienen niveles, como Qwen4; los demás lo pasan por alto, y Razonamiento desactivado tiene prioridad). Una casilla que
  se deja vacía no se envía en absoluto, así que el modelo o su servidor usa su propio valor por defecto; el
  encabezado indica cuántos están definidos y, bajo el puntero, cuáles; cada uno aparece resaltado con un contorno, y
  **Restablecer todo** los vacía. Un servidor que no conoce un ajuste lo ignora o lo indica. Con un
  archivo GGUF, cambiar Razonamiento vuelve a cargar el modelo, y que un modelo lo obedezca depende del modelo y
  de la compilación de llama-cpp-python. A algunos modelos (Qwen4 es uno) se les indica cuánto razonar con una línea
  que abre el prompt, y algunos archivos GGUF omiten esa línea en cuanto hay instrucciones; Datasetup la repone entonces,
  y lo indica en la Transmisión en vivo.

**Adónde van las descripciones.**

- Normalmente cada descripción va directamente a la descripción de su imagen según llega. Es texto sin guardar
  como cualquier otra edición, y toda la ejecución es un paso para Deshacer.
- **Guardar cada una al escribirse** escribe en disco de inmediato los archivos de texto de esa imagen, de modo
  que una ejecución larga no pueda perderse. Las etiquetas sin guardar de esa imagen se guardan con ella.
- **Revisar antes de aplicar** retiene las descripciones en su lugar. La de la imagen en pantalla aparece en una
  casilla propia, donde puede editarse; **Usar como descripción** (o **Sustituir descripción**), **Añadir a la
  descripción** y **Descartar** actúan sobre ella, y **Aplicar todas** incorpora todas las descripciones que
  esperan en las imágenes elegidas.
- Una barra muestra el progreso y **Detener** termina la ejecución al momento, sin acabar la descripción en curso. La primera
  imagen tarda más cuando hay que cargar el modelo.
- La **Transmisión en vivo**, bajo el botón, muestra lo que hace y escribe el generador según ocurre: para cada imagen,
  lo que dice el ayudante mientras carga un modelo que ejecuta Datasetup y lee la imagen, luego el razonamiento, la
  descripción, la espera hasta el primer token y un recuento aproximado de tokens por segundo. No se quita nada hasta
  que pulse **Vaciar**. El ⤢ de su esquina la abre en el cuadro de texto emergente, para seguir una ejecución larga.

## Liberar la tarjeta gráfica

Un modelo se queda en la tarjeta gráfica una vez usado, hasta que se detiene su proceso auxiliar. Cada modelo que
Datasetup ejecuta por sí mismo puede soltarse sin cerrar Datasetup, por ejemplo antes de un entrenamiento:

- **El descriptor:** ⏏ junto a **Configurar** en la pestaña Autodescribir, o **Descargar el modelo de memoria** en su
  panel de configuración.
- **El etiquetador y el modelo que borra**, que comparten un proceso auxiliar: ⏏ junto a **Configurar** en la pestaña
  Autoetiquetar o en la barra de la herramienta Retocar, o **Descargar el modelo de memoria** en el panel de
  configuración del etiquetador.
- **SAM:** **Descargar el modelo de memoria** en el panel de configuración de SAM y en Ajustes → Herramientas de IA.

Un botón aparece atenuado mientras su modelo no está cargado, y el modelo vuelve a cargarse la próxima vez que haga
falta. Un modelo que tiene cargado otro programa (LM Studio, ComfyUI) se descarga de memoria en ese programa.

## Herramientas de máscara

### Pincel y borrador

Tamaño, suavidad, intensidad y nivel de gris. **Fusión** puede ponerse en solo aclarar o solo oscurecer. El clic
derecho pinta lo contrario, y Shift + clic traza una línea recta desde el último punto. El botón **Líneas
rectas**, al final de la barra, hace eso con cada clic mientras está activado, de modo que una serie de clics traza
una línea de varios tramos.

### Rellenar

- **Muestra: Valores de la máscara** rellena la zona conectada de valor de máscara similar.
- **Muestra: Colores de la imagen** rellena hacia fuera a través de colores similares, como una selección difusa
  que rellena.
- **Umbral** puede cambiarse justo después de un clic: el mismo relleno se rehace con el nuevo valor, así que se
  puede subir o bajar con la rueda hasta que la zona sea la correcta.
- **Desvanecer** suaviza el borde, **Contiguo** desactivado rellena todas las zonas que coinciden, y **Detenerse
  en la máscara existente** impide que un relleno pase de los bordes pintados.
- **Rellenar hasta la máscara** (activado por defecto) hace que un solo clic rellene por completo una zona
  cerrada. El relleno sube por el borde difuminado de un contorno hecho con el pincel y absorbe los huecos y
  píxeles sueltos de un borde irregular, de modo que no queda ninguna costura tenue entre el relleno y la máscara
  que lo rodea. Desvanecer suaviza entonces el relleno solo hacia fuera.

### Lazo

Contornear una zona para rellenarla.

- **A mano alzada:** arrastrar.
- **Líneas rectas** o **curva suave:** hacer clic en los puntos, y después Enter o doble clic para cerrar.
  Mientras se colocan los puntos, la barra muestra **Cerrar forma**, **Deshacer punto** (Retroceso) y **Cancelar**
  (Esc) en lugar de su texto de ayuda.
- El antialias puede desactivarse, y un desvanecido suaviza el borde.
- Si se empieza con el botón derecho del ratón, la zona se borra en lugar de rellenarse.

### Seleccionar, Clic SAM y Desplazar

- **Seleccionar** (V) limita a una zona las acciones del panel y SAM; véase [Selecciones](#selecciones).
- **Clic SAM** (S) enmascara el objeto en el que se hace clic; véase [la página de SAM](sam.es.md).
- **Desplazar** (T) mueve la vista. Mantener Espacio mientras se arrastra hace lo mismo desde cualquier herramienta.

### Expandir, contraer y suavizar

- **Expandir / contraer** desplazan el contorno un número de píxeles, con un nuevo borde suave o duro.
- **Suavizar bordes** iguala los contornos dentados, las muescas y los bultos (típicos de las máscaras de SAM)
  sin expandir la máscara. **Fundido del borde** fija lo suave que queda el borde suavizado; 0 da un borde duro.

### Limpiar

Ambas actúan sobre cosas de hasta el ancho fijado, y dejan todo lo mayor exactamente como está.

- **Rellenar huecos** rellena los huecos y resquicios encerrados, como los puntos que Rellenar deja a lo largo de
  un borde hecho con el pincel.
- **Quitar motas** elimina los puntos aislados y las líneas finas, como las manchas sueltas de SAM.

Cómo elige Rellenar huecos el relleno:

- El hueco, y el tenue anillo gris que lo rodea, se elevan al nivel de la máscara sólida que tienen alrededor. Un
  hueco en una zona blanca pasa a ser blanco puro; un hueco en una zona de gris uniforme pasa a ser ese gris.
- Las tenues depresiones grises encerradas en la máscara se elevan del mismo modo.
- El anillo no se sigue más allá del ancho fijado desde el hueco, y nunca más cerca del exterior de la máscara
  que del hueco, así que un borde exterior suave sigue siendo suave.

### Copiar una máscara entre imágenes

Copiar la máscara de una imagen y pegarla en otra, redimensionada para que encaje. **Pegar como** elige si
sustituye la máscara que haya allí o se combina con ella. **Pegar anterior** pega la máscara de la imagen
anterior en un solo paso.

### Toda la máscara

Desenfocar, umbral de blanco y negro, invertir, vaciar y rellenar.

**Eliminar archivo** quita de la carpeta el archivo de máscara de la imagen, de modo que la imagen no tiene
ninguna máscara. Antes se pregunta, y se guarda una copia cuando las copias de seguridad están activadas y aún no
existe ninguna (véase [Copias de seguridad](#copias-de-seguridad)).

### Las máscaras vacías no se guardan

Guardar una máscara completamente negra no escribe ningún archivo. Si la imagen ya tenía un archivo de máscara,
este se elimina (se guarda una copia cuando las copias de seguridad están activadas), así que una imagen vaciada
es simplemente una imagen sin máscara.

## Selecciones

Por defecto, las acciones del panel derecho, y SAM, usan toda la máscara. La herramienta **Seleccionar** las
limita. La selección nunca limita las herramientas de pintura: el pincel, el borrador, el relleno y el lazo
siguen pintando en cualquier parte.

### Dibujar una selección

- **Rectángulo, contorno a mano alzada, líneas rectas, curva suave:** dibujar la zona.
- **Nueva / Añadir**, en la barra, indica qué hace una forma que se dibuja: Nueva la convierte en la selección, Añadir
  la une a la selección. Mantener Shift invierte la opción elegida. Con Añadir activado, un clic dentro de una forma
  empieza otra; solo los tiradores mueven la primera.
- Arrastrar dentro de una selección para moverla, y arrastrar sus tiradores para redimensionarla.
- Arrastrar los puntos de una curva para cambiar su forma.

### Modificar una selección de líneas o de curva

Las formas hechas con **Líneas rectas** o **Curva suave** conservan sus puntos, mostrados como pequeños círculos.

- **Mover un punto:** arrastrar su círculo.
- **Añadir un punto:** pulsar sobre el contorno donde se quiera. El nuevo punto ya queda agarrado, así que basta
  con seguir arrastrando para colocarlo.
- **Quitar un punto:** clic derecho en él y elegir **Quitar este punto**, o Alt + clic en él. Una forma conserva
  al menos tres.

Los tiradores cuadrados de redimensionado quedan justo fuera de la forma, así que nunca tapan un punto ni el
contorno.

### Seleccionar zonas de máscara

En el modo «Clic en zonas de máscara», un clic en una zona enmascarada conectada la selecciona entera, sin tener
que dibujar ningún contorno.

- Una zona es lo que está unido a media intensidad o más. Dos zonas cuyos tenues bordes suaves solo se tocan son
  distintas, y cada una se lleva su propio borde suave.

- Shift + clic, o un clic con **Añadir** elegido en la barra, añade o quita zonas.
- Expandir, contraer, suavizar, desenfocar y Rellenar huecos actúan entonces solo sobre esas zonas, incluso donde
  crecen más allá de sus bordes anteriores.

### Cómo se muestra una selección

- Los contornos, y las zonas de máscara elegidas con un clic, se dibujan en el color de selección. Si se parece
  demasiado a los colores de la propia imagen, cambiarlo en **Ajustes → Visualización**.
- Con **Contorno en movimiento** activado (el valor por defecto), las selecciones tienen un contorno discontinuo
  que se mueve, como en los editores de imagen, de modo que su borde destaca sobre cualquier imagen. Desactivarlo
  allí para tener un contorno fijo.
- **Tamaño de los tiradores**, en el mismo lugar, hace los tiradores cuadrados y redondos más grandes y fáciles
  de agarrar.

### Actuar sobre una selección

- **Invertir selección** pasa a todo lo demás.
- **Borrar dentro** y **Rellenar dentro** la vacían o la rellenan.
- Esc, un clic derecho con la herramienta Seleccionar en cualquier lugar que no sea un punto de un contorno, o la
  ✕ de la línea superior del panel la quitan.

## Borrar y generar

### Borrar de la imagen (inpainting)

<img src="images/inpaint.png" alt="La herramienta Retocar en uso: trazos verdes sobre el sol, y la barra de la herramienta con Borrar, Generar y Quitar trazos" width="640">

Todo lo anterior cambia la máscara. Esto cambia la propia imagen: algo que se marca, como una marca de agua, una
firma o una línea de texto, se quita y se rellena de acuerdo con su entorno. Del relleno se encarga un modelo
llamado LaMa. Requiere que Datasetup se inicie a través de su servidor.

- **Configurarlo, una sola vez.** **Configurar** en la barra de Retocar (o la primera pulsación de **Borrar**)
  pregunta y después descarga el modelo (208 MB; LaMa está
  bajo la Apache License 2.0, y el archivo es la versión ONNX publicada por Carve en Hugging Face) en `models`,
  junto al servidor. Se ejecuta con el mismo onnxruntime que el [autoetiquetado](#autoetiquetado): si este aún no
  está configurado, se crea también un entorno de Python para ello. La pequeña cruz junto al estado vuelve a
  eliminar el modelo.
- **Marcar lo que debe desaparecer.** Elegir la herramienta **Retocar** (I) y pintar encima. Los trazos son
  verdes y están en una capa propia: no son la máscara y no se guardan. El clic
  derecho quita pintura; Shift + clic, o el botón **Líneas rectas**, traza una línea recta desde el último punto;
  **Quitar trazos** vacía la capa.
  Los tres primeros botones de la barra eligen cómo marcar: **Pincel**, **Rectángulo** (arrastrar un rectángulo) o
  **Lazo** (arrastrar alrededor de una zona, que se cierra y se rellena al soltar); con el botón derecho, cada uno
  quita su forma. **Desde la selección** convierte la selección actual en trazos, de modo que un contorno, una
  curva o una zona elegida con SAM se pueden usar y después ampliar.
  El tamaño del pincel sigue a 1 / 2 y a Alt+rueda o Ctrl+rueda, igual que el
  del pincel de la máscara. Mientras está elegida la herramienta Retocar, **Deshacer** y **Rehacer** actúan sobre
  los trazos, un trazo, una forma o un vaciado cada vez, y no tocan la máscara.
  Si no hay ningún trazo, lo que se borra es la **selección**, así que también sirve un rectángulo, un
  contorno o una zona elegida con SAM.
- **Borrar** (en la barra de la herramienta Retocar, o Shift+I desde cualquier herramienta) rellena los lugares
  marcados. La primera vez tarda más, mientras se carga el modelo. **Expandir** es cuánto se extiende la zona
  borrada más allá de lo marcado, para abarcar el borde difuso de una marca de agua.
- **Aún no se escribe nada.** Una barra sobre la imagen ofrece **Mantener para ver el original**, **Descartar** y
  **Conservar**. Mientras está ahí, se puede marcar y borrar más encima. No se puede abrir otra imagen hasta
  conservar o descartar.
- **Conservar** escribe la imagen como `name.png` en el lugar de la imagen, fuera cual fuera su formato, tras
  preguntar. La imagen tal como estaba se guarda con las [copias de seguridad](#copias-de-seguridad); con las
  copias de seguridad desactivadas, se sustituye. La máscara, las etiquetas y la descripción siguen con la
  imagen. Solo los lugares marcados y unos pocos píxeles a su alrededor difieren del original.
- **Qué cabe esperar.** LaMa funciona bien con entornos lisos o regulares: cielo, paredes, tela, color plano. No
  puede inventar detalle, así que algo grande sobre una cara o sobre un motivo complicado queda como un borrón.
  Cada grupo de marcas se procesa a 512 por 512 píxeles, así que una zona marcada muy grande se rellena con menos
  nitidez que una pequeña.

### Generar en la zona marcada (mediante ComfyUI)

Para lo que Borrar no puede reconstruir, como una marca de agua sobre una cara o un motivo detallado, la zona
marcada puede rellenarla en su lugar un modelo de difusión. Datasetup no ejecuta ningún modelo así. Entrega el
trabajo al **ComfyUI propio**, con un flujo de trabajo creado allí, de modo que el modelo, el sampler
(LanPaint, por ejemplo) y todos los ajustes son los del usuario.

**Datasetup incluye cinco flujos de trabajo**, para empezar rápido. Basta elegir uno bajo **ComfyUI y el flujo
de trabajo** en el panel, y no hace falta ningún archivo propio; los archivos de modelo que nombran pueden
cambiarse por los propios bajo **Sampler y modelos**. Todos escalan lo que reciben a aproximadamente un megapíxel
antes de rellenar. Están en la carpeta `workflows`, junto a Datasetup: soltar uno sobre la ventana de ComfyUI lo
abre, para crear a partir de él uno propio.

- **SDXL** y **MOSS-Image** usan solo nodos que ComfyUI trae de serie. Añaden ruido a la zona marcada y dejan que
  el modelo la resuelva de nuevo, de modo que **Denoise** decide cuánto de lo que había se conserva.
- **SDXL con LanPaint**, **MOSS-Image con LanPaint** y **Anima con LanPaint** usan
  [LanPaint](https://github.com/scraed/LanPaint), un sampler hecho para rellenar una zona marcada con un modelo
  corriente: en cada paso repasa la zona varias veces para que concuerde con lo que la rodea, y la crea
  enteramente de nuevo, así que no hay denoise que equilibrar. Tarda unas cinco veces más. LanPaint no forma
  parte de Datasetup ni de ComfyUI: hay que instalarlo en el ComfyUI propio (ComfyUI-Manager, buscar LanPaint;
  está bajo la GNU General Public License v3.0) y reiniciar ComfyUI. Datasetup lo indica si un flujo de trabajo
  lo necesita y no está. La lista de modelos del propio LanPaint incluye SDXL y Anima, pero no MOSS-Image, así
  que ese es un experimento.
- Los dos flujos de trabajo de MOSS-Image fijan el flow shift en 5 (un nodo ModelSamplingAuraFlow) y usan
  skip-layer guidance en la capa 22 durante la primera mitad de los pasos (un nodo SkipLayerGuidanceDiTSimple),
  los valores de la plantilla de MOSS-Image del propio ComfyUI.

**Para un flujo de trabajo propio: prepararlo en ComfyUI, una sola vez.**

1. Crear un flujo de trabajo de inpainting y asegurarse de que funciona al ejecutarlo en ComfyUI. Necesita un nodo
   Load Image para la imagen, con su salida de máscara conectada (o un nodo Load Image (as Mask) aparte), y un
   nodo Save Image o Preview Image al final.
2. Exportarlo con **Export (API)** en el menú File (o Workflow) de ComfyUI. Un flujo de trabajo guardado de la
   forma normal no sirve, y Datasetup lo indica si se le da uno. Volver a exportar cada vez que se cambie el flujo
   de trabajo.

No hace falta renombrar nada en el flujo de trabajo. Datasetup deduce, por cómo están conectados los nodos, cuál
recibe qué:

- **Imagen:** el nodo Load Image. Si hay varios, aquel cuya propia salida de máscara se usa.
- **Máscara:** el lugar donde el flujo de trabajo lee su máscara. Cuando es la salida de máscara del propio nodo
  Load Image de la imagen, Datasetup añade a la copia que envía un nodo Load Image (as Mask) para su máscara y lo
  conecta en el lugar de esa salida. La máscara que envía es blanca, y transparente, donde hay que rellenar, así
  que cualquiera de los dos tipos de nodo la lee.
- **Prompt** y **Prompt negativo:** los nodos de texto que se encuentran siguiendo hacia atrás las entradas
  positiva y negativa del sampler. Un flujo de trabajo sin texto negativo simplemente no recibe ninguno.
- **Semilla:** todas las semillas del flujo de trabajo reciben el mismo número nuevo cada vez.
- **Resultado:** la última imagen que genera el flujo de trabajo.

**En Datasetup.** Marcar la zona como para Borrar y pulsar **Generar** en la barra de la herramienta Retocar.

- Bajo **ComfyUI y el flujo de trabajo**, indicar su dirección (normalmente `http://127.0.0.1:8188`; la
  aplicación de escritorio puede usar otro puerto, como el 8000), elegir un flujo de trabajo de los que incluye
  Datasetup, o **Un archivo propio** con el archivo exportado, y pulsar **Comprobar flujo de trabajo**. Indica
  si ComfyUI responde, o qué falta. La sección se cierra cuando todo está listo.
- **Sampler y modelos** muestra los pasos, el CFG, el denoise, el sampler y el scheduler del sampler tal como
  los tiene el flujo de trabajo, y cada archivo de modelo que este carga. Lo que se ajuste allí se envía en
  lugar del valor del flujo de trabajo; si se deja vacío, se usa el valor del flujo de trabajo. Las listas de
  samplers, schedulers y archivos de modelo son las del ComfyUI propio, y un archivo de modelo que ese ComfyUI
  no tiene se señala antes de enviar nada. **Denoise** es lo primero que conviene probar: 1 sustituye por
  completo la zona marcada, y los valores más bajos conservan más de lo que había.
- **Enviar solo la zona alrededor de las marcas**, en la misma sección, está marcada de entrada. ComfyUI recibe
  entonces la parte de la imagen que rodea las marcas, ampliada por el **margen** (160 píxeles de entrada), y el
  resultado se vuelve a colocar en su sitio. La parte se hace lo bastante grande para contener un cuadrado de
  **Enviar al menos un cuadrado de** píxeles de lado (1024 de entrada, el tamaño con el que trabajan SDXL y
  MOSS-Image) cuando la imagen lo permite, y nunca es más del doble de larga que de alta, de modo que el flujo de
  trabajo no tiene nada que ampliar ni recibe una tira estrecha. Tras cada imagen, una línea indica cuántos
  píxeles se enviaron y a qué tamaño trabajó ComfyUI con ellos. Importa porque un flujo de trabajo suele escalar su imagen al tamaño
  con el que trabaja su modelo: enviada entera, una zona marcada pequeña en una imagen grande se rellena a una
  fracción de su tamaño y luego se vuelve a ampliar. Sin marcar, se envía la imagen entera, lo que conviene a un
  relleno que tiene que concordar con cosas alejadas de él. Necesita **Cambiar solo la zona marcada** y el
  proceso auxiliar que usan el borrado y el etiquetado; sin ellos, va la imagen entera.
- **Semilla** es la semilla de la imagen, junto con lo que ocurre con ella antes de cada una: **Aleatoria**,
  **Fija**, **Incrementar** o **Decrementar**. La casilla muestra la semilla de la última imagen, de modo que
  pasar a **Fija** la repite. Con la misma semilla, el mismo prompt, los mismos trazos y los mismos ajustes,
  vuelve a salir la misma imagen.
- **Qué nodo recibe qué** enumera el nodo encontrado para cada una de las seis cosas anteriores. Donde haya
  elegido mal, o si un flujo de trabajo carga varias imágenes y no puede saber cuál es la del usuario, elegir allí
  el nodo; los prompts y la semilla también pueden dejarse como los tiene el flujo de trabajo. Las elecciones se
  guardan con el nombre del archivo del flujo de trabajo. Un nodo titulado **Datasetup image**, **Datasetup mask**,
  **Datasetup prompt**, **Datasetup negative**, **Datasetup seed** o **Datasetup result** en ComfyUI se toma
  también para eso, igual que los títulos antiguos que empezaban por «MS».
- Escribir el **prompt**: qué debe haber en la zona marcada. Pulsar **Generar**.
- Una barra indica qué está haciendo ComfyUI y desde hace cuánto; **Detener** lo interrumpe. ComfyUI debe estar
  en ejecución.
- El resultado espera bajo la misma barra que una imagen borrada: comparar, descartar o conservar.
- **Los trazos se quedan** después de generar, pero no se dibujan mientras el resultado espera, para que pueda
  verse entero. Vuelven a mostrarse al cambiarlos, mientras se mantiene pulsado el botón que muestra la imagen
  tal como estaba, y después de **Descartar**, exactamente como estaban. **Conservar** los quita.
- **Cada Generar parte de la imagen tal como estaba**, no de un resultado que no se ha conservado, sean o no los
  mismos trazos. Así pueden compararse dos prompts, dos semillas o dos conjuntos de trazos, y un intento fallido
  nunca pasa al siguiente. Para seguir trabajando sobre un resultado, conservarlo antes. Borrar, en cambio,
  consume sus trazos y sigue trabajando sobre lo que espera.
- **Cambiar solo la zona marcada** está marcado por defecto: de la imagen de ComfyUI solo se toma la zona
  marcada, y unos pocos píxeles a su alrededor, llevada al tamaño de la imagen si el flujo de trabajo lo cambió,
  y el resto de la imagen queda exactamente como estaba. Esto requiere que el borrado o el etiquetado estén
  configurados, porque su proceso auxiliar hace ese trabajo. Desmarcado, o sin ese auxiliar, toda la imagen es la
  de ComfyUI, y debe volver como un PNG del mismo tamaño.
- Una dirección que no sea este equipo ni la red local se admite, se señala en el panel y se pregunta por ella
  antes de la primera ejecución: la imagen, la máscara y el prompt se envían allí.

Si ComfyUI rechaza el flujo de trabajo, se muestra su motivo (por ejemplo, un archivo de modelo que no tiene).
Corregirlo en ComfyUI, volver a exportar y reintentar.

## Rueda de acciones

<img src="images/wheel.png" alt="La rueda de acciones abierta sobre una imagen, con Expandir resaltado y su cantidad en el centro" width="460">

Al mantener **Q** con el puntero sobre la imagen, se abre a su alrededor un anillo de ocho acciones. Mover hacia
una y soltar la tecla para ejecutarla. Las demás teclas no hacen nada mientras está abierta.

- **Cancelar:** soltar en el centro, o pulsar Esc.
- **Toque rápido:** un toque de Q, en lugar de mantenerla, deja la rueda abierta, para hacer clic en una acción
  con el ratón. Un clic fuera de ella, o pulsar Q o Esc, la cierra.
- **Cantidades:** mientras está resaltado Expandir, Contraer, Suavizar, Rellenar huecos, Quitar motas o
  Desenfocar, la rueda del ratón cambia su cantidad en píxeles, que se muestra en el centro.

### Capas

La rueda tiene dos capas al principio, y puede tener hasta cuatro. Mientras está abierta:

- **D** y **F** pasan a la capa anterior y a la siguiente. Quedan bajo los dedos que descansan ahí mientras el
  meñique mantiene Q.
- Un **clic derecho** pasa a la capa siguiente.
- La **rueda del ratón** cambia de capa cuando no hay nada resaltado.
- **1 a 4** saltan directamente a una capa.

### Personalización

<img src="images/wheel-editor.png" alt="El editor de la rueda: cada capa como una cuadrícula de opciones dispuestas como la rueda" width="420">

**Teclas → Personalizar la rueda de acciones** muestra cada capa como una cuadrícula dispuesta como la rueda.

- Elegir cualquier acción para cualquier lugar, o dejar un lugar vacío.
- Añadir o quitar capas.
- Cambiar las dos teclas de capa: un clic en una, y después pulsar la nueva tecla. Solo valen mientras la rueda
  está abierta, así que pueden ser teclas que hagan otra cosa el resto del tiempo.
- La propia Q se cambia en la lista principal de Teclas («Rueda de acciones (mantener)»).

La rueda se guarda con los demás ajustes.

## Gestión del dataset

### Resumen del dataset

<img src="images/overview.png" alt="El panel de resumen: recuentos de lo que tiene cada imagen, tamaños de imagen frente al tamaño de entrenamiento, proporciones de los buckets, las etiquetas más usadas y las longitudes en tokens" width="560">

El botón del gráfico que hay sobre la lista de imágenes abre un panel de recuentos de la carpeta. No cambia nada.

- **Qué tiene cada imagen:** cuántas imágenes hay, y cuántas carecen de archivo de etiquetas, de archivo de
  descripción o de máscara, tienen texto casi vacío o están sin guardar. Un recuento que lista algo es un enlace:
  cierra el panel y activa ese filtro.
- **Texto casi vacío** cuenta un archivo de etiquetas con menos de 3 etiquetas y una descripción con menos de 5
  palabras, incluido un archivo vaciado. Ambos números pueden cambiarse en la parte superior del panel; 1 y 1 cuentan solo los archivos vacíos. Así es como aparece un archivo que se vació por accidente fuera de Datasetup; dentro de
  Datasetup, guardar un texto vaciado elimina su archivo, así que la imagen cuenta entonces como «sin archivo de
  etiquetas».
- **Tamaño de imagen:** fijar el tamaño de entrenamiento en la parte superior, como el lado de un cuadrado en
  píxeles o en megapíxeles (1 MP es el área de 1024 × 1024). Las imágenes con menos píxeles que eso son «algo
  pequeñas», y con menos de la mitad, «muy pequeñas».
- **Proporciones:** los buckets a los que un entrenador redimensionaría las imágenes con ese tamaño, con lados en
  pasos de 64. Los entrenadores difieren en los detalles, así que los recuentos son orientativos. Una proporción
  que solo tienen una o dos imágenes se muestra en naranja.
- **Etiquetas:** las más usadas, cuántas distintas hay, y cuántas usa una sola imagen, que es donde se ve una
  etiqueta mal escrita.
- **Longitud en tokens:** cuántos textos de imágenes caen en cada escalón, para el tokenizador elegido en
  Ajustes.

Cuatro filtros existen solo para estos enlaces: muy pequeñas, proporción inusual, texto casi vacío, una etiqueta
usada una vez. Cada uno aparece en la fila de interruptores, en naranja, mientras está activado; un clic en él lo
desactiva.

### Detección de duplicados

![Tres copias de una misma imagen una junto a otra, cada una con su tamaño y lo que le pertenece, y los botones para apartar las demás](images/duplicates.png)

Activar **Duplicados**, el último de los interruptores que hay bajo «Filtrar por nombre». Datasetup examina cada imagen una vez, mostrando su
progreso, y después lista solo las imágenes que tienen un duplicado, en grupos bajo encabezados.

| Nivel | Qué lista |
|---|---|
| Mismo archivo | copias que son iguales byte por byte |
| Misma imagen | también la misma imagen redimensionada o guardada de nuevo: más pequeña, como JPEG, PNG o WebP, un poco más clara o más oscura, en gris, o con una pequeña marca añadida |
| Similares | también imágenes que son casi iguales, como una a la que se le ha recortado un pequeño porcentaje de los bordes, o fotogramas de vídeo contiguos. Algunos de estos grupos no serán duplicados |

- **También copias reflejadas** cuenta además una copia reflejada de izquierda a derecha.
- **Un clic en el encabezado de un grupo** selecciona sus imágenes y las muestra una junto a otra, cada una con
  su tamaño, su tamaño de archivo y si tiene etiquetas, descripción o máscara.
- **Conservar** señala la imagen que se propone que se quede: la mayor, después la que tiene más de entre
  etiquetas, descripción y máscara, y después el archivo mayor. **Conservar esta**, en otra imagen, elige esa en
  su lugar.
- **Apartar las otras** mueve el resto del grupo, cada una con su máscara, sus etiquetas y su descripción, a una
  carpeta llamada `duplicates` dentro de la propia carpeta de la imagen (el nombre puede cambiarse en Ajustes).
  **Apartar todas las sobrantes** lo hace para todos los grupos listados. Es todo o nada: si un movimiento falla,
  los ya hechos se revierten.
- **No son duplicados** excluye un grupo de ahora en adelante. Ajustes puede hacer que esos grupos vuelvan.
- La flecha circular examina de nuevo todas las imágenes, para cuando los archivos se han cambiado fuera de
  Datasetup.

No se elimina nada. Datasetup no lista lo que hay en `duplicates`; para que una imagen vuelva a listarse, hay que
devolver sus archivos a mano. Un entrenador que lea subcarpetas leería esa carpeta: si es el caso, moverla a otro
sitio antes de entrenar.

Lo que no puede encontrar: una copia a la que se ha recortado una décima parte o más, una copia girada, y las
copias de imágenes que son casi de un solo color plano, donde hay demasiado poco que comparar.

### Recortar

<img src="images/crop.png" alt="Recorte: un rectángulo con tiradores sobre la imagen, y una barra con su posición, tamaño y proporción como números exactos" width="520">

**Recortar**, en la barra superior de cualquiera de los dos espacios de trabajo, abre una barra de números sobre
la imagen y un rectángulo en ella.

- **X, Y, W, H** están en píxeles de la imagen y pueden teclearse con exactitud. Un número tecleado se respeta:
  un nuevo X o Y acorta el rectángulo antes que moverlo.
- **Forma:** libre, como la imagen, una lista de proporciones comunes, o dos números propios cualesquiera. El
  rectángulo conserva entonces esa forma mientras se arrastra o se teclea.
- Arrastrar un tirador para redimensionar, arrastrar dentro para mover, arrastrar fuera para dibujar uno nuevo.
  Las teclas de flecha lo mueven un píxel, o diez con Shift. Enter recorta; Esc sale.

**Qué escribe un recorte.** Primero se muestra el tamaño de cada imagen antes y después. Luego, para cada imagen:

- el recorte se guarda como `name-crop.png`, con `name-crop-masklabel.png` cortada de forma equivalente y las
  etiquetas y la descripción copiadas a `name-crop.txt` y `name-crop.caption`;
- la imagen de la que procede, con su máscara, sus etiquetas y su descripción, se mueve sin cambios a una carpeta
  llamada `originals` dentro de la propia carpeta de la imagen (el nombre es un ajuste).

No se elimina nada. Datasetup no lista lo que hay en `originals`. Un entrenador que lea subcarpetas entrenaría
con ello: si es el caso, mover antes esa carpeta a otro sitio.

**Varias imágenes a la vez.** En Etiquetas & descripciones, seleccionar varias imágenes y recortar: el mismo
rectángulo las recorta todas. Para una imagen de otro tamaño, el rectángulo se coloca en la misma posición
relativa, y su tamaño resultante figura en la lista que se muestra antes.

**Todo o nada.** Se comprueban todas las imágenes antes de tocar ningún archivo. Si algo lo impide, se muestra
qué imágenes y por qué, y no se ha cambiado nada. Entonces se pueden recortar las demás sin ellas, cancelar para
cambiar el rectángulo o la selección o, donde sea posible, recortar **igualmente**:

| Impedimento | Qué hace «igualmente» |
|---|---|
| Ya existe un recorte con el mismo nombre | El recorte anterior se mueve también a `originals` |
| No es un PNG, en un navegador que añade ruido de privacidad | Se recorta con ese ligero ruido en sus píxeles |
| La imagen no se puede leer, el rectángulo la cubre entera, o dos imágenes recibirían el mismo nombre | No es posible: dejarla fuera |

Después, cada recorte se hace primero en memoria y solo entonces se escribe. Si falla un paso de la escritura,
los pasos ya dados se revierten, y se avisa de que no se recortó ninguna imagen.

**Recortar de nuevo y volver atrás.** Un recorte de `name-crop` conserva ese nombre, y el recorte anterior se une
a los originales. **Restaurar original**, en la barra de recorte de una imagen recortada, recupera el primer
original y su máscara, y aparta el recorte en `originals`, con los archivos `.bak` que tuviera. Las etiquetas y
la descripción quedan como estén en ese momento, bajo el nombre del original. Con varios recortes seleccionados,
el botón los restaura todos y, como el recorte, es todo o nada: si un original no se puede recuperar, los pasos
ya dados se revierten y se avisa.

**Tamaño de archivo.** Un recorte se comprime como los editores de imagen comprimen un PNG, así que no es mayor
que la imagen de la que se cortó. Las máscaras se comprimen igual. **Compresión PNG**, en Ajustes, va de 1 (la más rápida, la mayor) a 9 (la más lenta, la menor); la imagen es
idéntica en todos los niveles. El nivel se aplica cuando Datasetup se ejecuta a través de su servidor (el
lanzador). Un navegador que abrió la carpeta por sí mismo solo tiene su propio nivel fijo, en torno a 6.

**Exactitud.** Un PNG se recorta cortando sus propias filas, así que el resultado es exacto y conserva su perfil
de color. Cualquier otro formato tiene que redibujarlo el navegador y se guarda como PNG; el perfil de color no
se conserva. Brave, y Firefox con su ajuste de privacidad más estricto, añaden un ligero ruido a las imágenes que
una página redibuja: ahí, todo lo que no sea un PNG se señala antes del recorte, como se indica arriba.

### Renombrar y numerar

La flecha de **Guardar todo** tiene también **Renombrar y numerar**. Da a las imágenes un mismo nombre y un
número correlativo, en el orden de la lista: `meadow_001.jpg`, `meadow_002.png`, etcétera. Cada imagen conserva
su tipo de archivo.

- **Nombre** va antes del número. Si se deja vacío, las imágenes se llaman solo por sus números.
- **Empezar en** es el primer número; **Dígitos** es cuántos dígitos tiene un número como mínimo (se usan más
  cuando las imágenes los necesitan).
- **Renombrar:** todas las imágenes que muestra la lista (así que un filtro la acota) o, cuando hay varias
  elegidas, solo esas.
- **Qué acompaña a una imagen:** sus etiquetas, su descripción y su máscara, y sus archivos en las carpetas de
  copias de seguridad y de originales recortados. La lista que hay bajo las casillas muestra los primeros y los
  últimos nombres nuevos antes de que ocurra nada.
- **Subcarpetas:** cada una se numera por separado. **Ajustes → Archivos y carpetas → Al renombrar, numerar las subcarpetas de corrido** hace
  que los números continúen de una carpeta a la siguiente. Una imagen nunca sale de su carpeta.
- **Se detiene antes de empezar** cuando un nombre nuevo lo tiene ya un archivo que no se va a renombrar, cuando
  un archivo suelto pasaría por las etiquetas, la descripción o la máscara de una imagen renombrada, o cuando dos
  imágenes con el mismo nombre comparten sus archivos. Los cambios sin guardar tienen que guardarse antes. Si un
  archivo no llega a moverse a mitad de camino, los movimientos ya hechos se revierten.
- **Deshacer el último renombrado**, en el mismo menú, devuelve los nombres anteriores. Los nombres anteriores se
  guardan en el almacenamiento del navegador para la página, así que esto funciona también tras un reinicio, en
  el mismo navegador, hasta el siguiente renombrado.

### Exportar para entrenar

<img src="images/export.png" alt="El diálogo de exportación: la carpeta de destino, el entrenador al que se destina la copia con lo que hay que decirle, y un recuento de lo que se copiará" width="420">

La pequeña flecha del borde derecho de **Guardar todo** abre un menú con **Exportar para entrenar**. Copia el
dataset a otra carpeta tal como lo quiere un entrenador, y no cambia nada en la carpeta abierta.

- **Qué se copia:** todas las imágenes listadas, sus etiquetas y su descripción, y su máscara. Las subcarpetas se
  copian cuando están incluidas en la lista. Las carpetas `originals`, `backups` y `duplicates` se dejan fuera, lo
  que importa para entrenadores como ai-toolkit, que leen todas las carpetas que hay dentro de la de imágenes.
- **A la carpeta:** escribir una ruta o pulsar **Elegir**. No puede ser la carpeta abierta ni una carpeta que
  esté dentro de ella.
- **Para el entrenador:** elegir el entrenador, y Datasetup pone las máscaras donde este las busca e indica qué
  hay que decirle al entrenador:

  | Entrenador | Máscaras | Además |
  |---|---|---|
  | OneTrainer o Fizgig | Junto a cada imagen, como `name-masklabel.png` | |
  | ai-toolkit | Una sola carpeta `.masks` en el nivel superior de la copia, también para las imágenes de subcarpetas | Indicarla como `mask_path` |
  | los scripts de kohya | Una carpeta `masks` junto a cada carpeta de imágenes | Las imágenes sin máscara reciben una blanca; indicar la carpeta como `conditioning_data_dir` |

- **Otro: configurarlo a mano** muestra cada opción: las máscaras junto a cada imagen con una terminación, en una
  carpeta dentro de la copia, o en una carpeta junto a la copia.
- **Una sola carpeta para todas las máscaras**, que se ofrece cuando se listan subcarpetas: todas las máscaras
  van a la única carpeta de máscaras del nivel superior, donde las busca ai-toolkit. Desmarcada, cada carpeta de
  imágenes recibe la suya, como las toman los scripts de kohya. Dos imágenes con el mismo nombre en subcarpetas
  distintas no pueden compartir una sola carpeta; la exportación lo indica y no copia nada.
- **Dar una máscara blanca a las imágenes sin máscara:** para los scripts de kohya, que se detienen cuando falta
  una máscara.
- **Repeticiones** y **Nombre del concepto**, que se ofrecen para los scripts de kohya y para «configurarlo a
  mano»: los scripts, y la GUI kohya_ss, leen en el nombre de una carpeta cuántas veces se muestran sus imágenes
  en cada época. Con 10 repeticiones y el nombre `meadow`, la copia va a una carpeta `10_meadow` dentro del
  destino, y el propio destino es lo que hay que indicar como `train_data_dir`. El nombre es también la
  descripción que los scripts dan a una imagen que no tiene archivo de texto; si se deja vacío, es `images`. Con
  0 repeticiones no se crea esa carpeta. Las máscaras no se leen de esta forma: para la pérdida con máscara, los
  scripts necesitan un archivo de configuración del dataset, con las rutas que indica el diálogo.
- **Tamaño de imagen:** *Tal como están* copia cada imagen sin tocarla. *No mayores que el tamaño de
  entrenamiento* reduce una imagen con más píxeles que el tamaño de entrenamiento de [el resumen](#resumen-del-dataset) a
  esa cantidad, con su propia proporción; *Lado mayor como máximo* reduce el lado más largo a un número de
  píxeles que se indica. Ninguna imagen se agranda nunca. Donde el entrenador reduciría las imágenes de todos
  modos, esto ahorra espacio en disco y tiempo de carga.
- **Formato de imagen:** *Tal como están*, o todas las imágenes como PNG, JPEG o WebP, con una calidad para los
  dos últimos (95 al principio). PNG conserva cada píxel exactamente; JPEG no tiene transparencia, así que las
  partes transparentes se vuelven blancas. Una imagen que ya es del tipo elegido, y que no se reduce, se copia
  sin tocarla.
- **Qué cambia con ellas:** una máscara se reduce junto con su imagen, y también una máscara blanca creada para
  una imagen que no tiene. Una imagen escrita de nuevo contiene solo la imagen: los datos de la cámara y los
  ajustes de generación del archivo no se trasladan, los colores se escriben como sRGB a 8 bits por canal, y un
  PNG siempre tiene un canal alfa, opaco donde lo era la imagen. La línea que hay bajo las opciones indica
  cuántas imágenes se escribirán de nuevo. Dos imágenes con el mismo nombre y de tipos distintos, como `a.png` y
  `a.jpg`, no pueden convertirse ambas en `a.jpg`; la exportación lo indica y no copia nada. Este trabajo lo
  hace el navegador, así que unos cientos de imágenes grandes tardan un rato.
- **Un destino que ya contiene archivos** no se escribe de inmediato. Se avisa, y se puede elegir **Exportar
  igualmente**, que sustituye los archivos con los mismos nombres y deja todo lo demás como está, o cancelar.
- **Los cambios sin guardar** se guardan antes si se acepta, para que la copia los contenga.

Abierta como archivo, sin el servidor, la página pide al navegador la carpeta de destino; la carpeta junto a la
copia no se ofrece entonces, ya que el navegador solo da acceso a la carpeta elegida.

## Archivos y seguridad

Lo que Datasetup escribe en la carpeta que se abre:

- La máscara: `name-masklabel.png` junto a `name.jpg` (o el tipo que sea la imagen), salvo que se elija otra cosa
  en [Dónde se guardan las máscaras](#dónde-se-guardan-las-máscaras).
- `name.txt` y `name.caption` (o las terminaciones fijadas), solo cuando se guarda texto en el espacio de trabajo
  Etiquetas & descripciones.
- `name.png` en el lugar de la imagen cuando se conserva una imagen [borrada](#borrar-de-la-imagen-inpainting).
- Una imagen recortada como `name-crop.png` con su máscara y sus archivos de texto, y una carpeta `originals`
  para aquello de lo que se recortó (véase [Recortar](#recortar)).
- Una carpeta `duplicates` que contiene las imágenes apartadas como duplicados, con sus archivos (véase
  [Detección de duplicados](#detección-de-duplicados)).
- Las copias de seguridad, que se describen a continuación.

No se escribe nada más en la carpeta que se abre, ni nada fuera de ella. Junto al propio servidor, Datasetup
guarda los ajustes (`local_settings.json`), las elecciones de SAM, del etiquetador y del descriptor (`local_sam.json`,
`local_tagger.json`, `local_caption.json`, `local_comfy.json`)
y, solo si se piden, las carpetas `sam_env`, `tag_env`, `cap_env`, `models`, `tag_lists` y `tokenizers`.

### Dónde se guardan las máscaras

Ajustes → Máscaras → **Guardar las máscaras** tiene tres formas. En todas, las máscaras son archivos PNG, y lo
blanco se entrena.

| Forma | La máscara de `cat.jpg` en la carpeta `set` | La leen |
|---|---|---|
| Junto a la imagen, con una terminación | `set/cat-masklabel.png` | OneTrainer, Fizgig |
| En una carpeta dentro de la de imágenes | `set/masks/cat.png` | ai-toolkit (`mask_path`), los scripts de kohya (`conditioning_data_dir`) |
| En una carpeta junto a la de imágenes | `set_masks/cat.png` | los mismos dos |

- **Terminación de las máscaras** cambia `-masklabel`, para un entrenador que quiera otra terminación, como
  `_mask`. Elegir una con la que no termine el nombre de ninguna imagen, ya que un archivo que la tenga se toma
  por una máscara.
- **Carpeta de las máscaras** nombra la carpeta dentro de la carpeta de imágenes. Con las subcarpetas incluidas,
  cada carpeta de imágenes tiene la suya. El nombre puede empezar por un punto: `.masks`.
- **Su nombre añade** es lo que la carpeta situada junto a la de imágenes añade al nombre de esa carpeta:
  `_masks` da `set_masks` para `set`. Las subcarpetas se repiten dentro de ella (`set_masks/sub/dog.png` para
  `set/sub/dog.jpg`). Esta forma requiere el servidor de Datasetup: abierta como archivo, la página no puede
  salir de la carpeta que se le da, y guarda las máscaras junto a las imágenes en su lugar.
- **Cambiar cualquiera de estos con una carpeta abierta** ofrece mover las máscaras de esa carpeta al nuevo lugar
  y nombre. Si un movimiento falla, los ya hechos se revierten. Si se dejan donde están, las máscaras antiguas
  ya no cuentan como máscaras.
- **En una carpeta, una máscara comparte el nombre con su imagen**, así que adondequiera que vaya una imagen, su
  máscara va al lugar correspondiente: `originals/masks`, `duplicates/masks` y `backups/masks` dentro de la
  carpeta de imágenes, u `originals`, `duplicates` y `backups` dentro de la carpeta situada junto a ella.

**Qué hacen los entrenadores con una carpeta**, averiguado ejecutando el código de carga propio de cada uno sobre carpetas creadas aquí:

| | ai-toolkit | los scripts de kohya |
|---|---|---|
| Subcarpetas de la carpeta de imágenes | Se leen como imágenes, todas, salvo las carpetas cuyos nombres empiezan por un punto | No se leen |
| Encuentra una máscara | En `mask_path`, por el nombre de la imagen con `.jpg`, `.jpeg`, `.png` o `.webp`; solo en el nivel superior de esa carpeta, también para las imágenes de subcarpetas | En `conditioning_data_dir`, por el nombre de la imagen con cualquier terminación de imagen, así que se encuentra una máscara `.png` para una imagen `.jpg` |
| Una imagen sin máscara | Se entrena entera | La ejecución se detiene con un error |

Así que, para ai-toolkit, guardar las máscaras junto a la carpeta de imágenes o en `.masks`, nunca en una carpeta
`masks` normal dentro de ella, y mantener `originals`, `backups` y `duplicates` fuera de lo que lee. Para los
scripts de kohya, todas las imágenes necesitan una máscara. [Exportar](#exportar-para-entrenar) se ocupa de cada
una de estas cosas. No se hizo un entrenamiento completo con ninguno de los dos; lo que se ejecutó es la parte de
cada entrenador que lee la carpeta.

### Subcarpetas

**Incluir subcarpetas**, en Ajustes, lista también las imágenes de las carpetas que hay dentro de la que se abre;
al cambiarlo, la carpeta se lista de nuevo de inmediato. En todas partes valen las mismas reglas:

- **Nunca se listan:** las carpetas que crea Datasetup (`originals`, `backups`, `duplicates`, una carpeta de
  máscaras) ni las carpetas cuyos nombres empiezan por un punto, a cualquier profundidad.
- **Cada carpeta de imágenes tiene sus propias** `originals`, `backups`, `duplicates` y carpeta de máscaras,
  junto a sus imágenes. Con las máscaras guardadas junto a la carpeta de imágenes, las subcarpetas se repiten
  dentro de esa única carpeta.
- **Todo lo que actúa sobre «la carpeta» actúa sobre lo listado:** los filtros, los duplicados (que se buscan
  también entre subcarpetas), las ediciones en lote, los recuentos de tokens y la exportación.
- **Una excepción:** cambiar cómo se guardan las máscaras mueve también las máscaras de las subcarpetas, estén
  listadas o no, para que no quede ninguna máscara en el lugar antiguo. La pregunta que se hace indica cuántas
  son.

### Copias de seguridad

Antes de que Datasetup cambie por primera vez un archivo de máscara, de etiquetas o de descripción que ya
existía, guarda el archivo tal como estaba. Esto ocurre una vez por archivo: una copia que existe nunca se
sustituye, así que sigue siendo el original por muchas veces que se guarde después. Un archivo que creó el propio
Datasetup no recibe copia. Eliminar un archivo de máscara lo mueve al mismo lugar. Todo esto está en Ajustes:

- **En una carpeta, con su propio nombre** (la forma habitual): las copias van a una carpeta llamada `backups`
  dentro de la propia carpeta de la imagen, cada una con el nombre de su archivo, de modo que `backups/name.txt`
  es `name.txt` tal como era al principio. La carpeta de imágenes en sí contiene entonces solo imágenes, máscaras
  y archivos de texto. El nombre de la carpeta puede cambiarse. Datasetup no lista las imágenes que hay en ella.
- **Junto a cada archivo, como name.bak:** como lo hacían las versiones anteriores. Los entrenadores ignoran los
  archivos `.bak`, así que esto conviene a un entrenador que lea subcarpetas, si se prefiere no mover la carpeta
  de copias de seguridad a otro sitio antes de entrenar.
- **Mover los archivos .bak de esta carpeta a la de copias de seguridad** ordena una carpeta que aún tiene
  archivos `.bak` de antes. Cada uno va a la carpeta con el nombre propio de su archivo; uno cuyo lugar allí ya
  está ocupado se queda donde está, y los archivos de otros tipos no se tocan.
- La casilla de verificación desactiva las copias de seguridad por completo.

Para recuperar un archivo, copiarlo de la carpeta de copias de seguridad sobre el actual (con Datasetup cerrado,
o abriendo de nuevo la carpeta después).

### Recuperación tras un cierre inesperado

Las etiquetas, descripciones y máscaras sin guardar están en la memoria de la página hasta que se guardan. Para
que una pestaña cerrada, un fallo del navegador o un corte de corriente no las pierda, se aparta una copia de
cada una unos segundos después de que cambie, y se retira de nuevo en cuanto se guarda.

Cuando se abre una carpeta para la que existen copias así, Datasetup lista las imágenes y pregunta:

- **Recuperar** las carga como cambios sin guardar, con sus distintivos naranjas, para revisarlas. No se
  escribe nada en el dataset hasta guardar.
- **Descartar** elimina las copias.
- **Ahora no** las deja para la próxima vez que se abra la carpeta.

Elegir salir sin guardar (**Salir** → descartar, o abrir otra carpeta y confirmar) elimina también las copias,
ya que es una decisión de abandonar el trabajo. Las copias nunca van a la carpeta de imágenes: con el servidor
están en una carpeta llamada `recovery`, junto a los archivos propios del servidor; sin él están en el
almacenamiento del navegador para la página. El historial de deshacer, las selecciones y un recorte que no se
aplicó no se conservan. Puede desactivarse en **Ajustes → General**; un cambio hecho en los últimos tres segundos
más o menos antes de un fallo puede no haberse apartado todavía.

### Memoria y datos de la sesión

- Cada imagen que se visita conserva sus ediciones y su historial de deshacer y rehacer mientras la página está
  abierta, guardada o no.
- Cerrar o recargar la página descarta las ediciones sin guardar. El navegador pregunta antes.
- Si las máscaras y su historial superan el límite de memoria fijado en Ajustes, se descarta primero el historial
  más antiguo de las imágenes que no están en pantalla. Las máscaras sin guardar en sí nunca se descartan.
- La cifra de **memoria** de abajo a la derecha cuenta lo que la página tiene cargado: las máscaras y su
  historial, las miniaturas, la imagen en pantalla y los textos y listas leídos hasta ahora. Un clic muestra el
  desglose.

## Referencia

### Atajos de teclado

Estas son las teclas por defecto, elegidas para quedar bajo la mano izquierda mientras la derecha sostiene el
ratón. **Teclas**, en la barra superior, las lista todas y permite cambiar cualquiera.

| Tecla | Acción |
|---|---|
| B / E / X | Pincel, borrador, alternar entre los dos |
| G / W / V / S / T | Rellenar, lazo, seleccionar, clic SAM, desplazar |
| I / Shift+I | Pincel de retoque / borrar de la imagen lo marcado |
| 1 / 2, o Alt+rueda o Ctrl+rueda | Pincel más pequeño / más grande (el pincel de retoque mientras esa herramienta está elegida) |
| Rueda sobre un campo numérico que tiene el foco | Subir o bajar el número (Shift: de diez en diez) |
| 3 / 4, o Shift+rueda | Pincel más duro / más suave |
| A / D | Imagen anterior / siguiente |
| Tab | Modo de vista siguiente |
| Q (mantener) | La [rueda de acciones](#rueda-de-acciones) |
| C, o el botón del ojo | Mostrar u ocultar la máscara |
| F | Encajar en la ventana |
| Shift+D / Shift+A / Shift+S | Expandir, contraer, suavizar bordes |
| Shift+F / Shift+R | Rellenar huecos, quitar motas |
| Shift+V / Ctrl+X | Invertir la selección, borrar dentro de ella |
| Shift+W | Detectar por palabras |
| Esc | Quitar la selección |
| Ctrl+Z, Ctrl+Y | Deshacer, rehacer (los trazos de retoque mientras esa herramienta está elegida) |
| Ctrl+S, Ctrl+Shift+S | Guardar esta máscara, guardar todo |
| Ctrl+C / Ctrl+V / Ctrl+Shift+V | Copiar máscara, pegar, pegar la máscara de la imagen anterior |
| Rueda, Espacio + arrastrar, arrastrar con el botón central | Zoom, desplazar |
| Clic derecho | Lo contrario de la herramienta: borrar con el pincel, rellenar de negro, quitar con el clic SAM |
| Shift + clic | Línea recta desde el último punto del pincel |
| Enter / Retroceso / Esc, mientras se colocan puntos de contorno | Cerrar la forma, quitar el último punto, cancelar |

Cada cosa que hace una tecla mantenida tiene también un control en la barra de la herramienta; se describen junto
con las herramientas, en [Herramientas de máscara](#herramientas-de-máscara) y [Selecciones](#selecciones), y en
[la página de SAM](sam.es.md).

Las teclas de la mano derecha de versiones anteriores siguen funcionando, salvo que se asignen a otra cosa: `[`
`]` `{` `}`, L, H, M, R, `=`, `-`, las teclas de flecha, PageUp / PageDown y Ctrl+Enter.

### Ajustes

**Ajustes** tiene sus secciones a lo largo del lado izquierdo; un clic en una muestra sus ajustes:

| Sección | Qué contiene |
|---|---|
| General | Los valores por defecto propios, las funciones opcionales y las sugerencias, el idioma, qué ocurre al cerrar, los tamaños del texto, el selector de color |
| Visualización | Cómo se dibujan las máscaras y las selecciones |
| Archivos y carpetas | Subcarpetas, copias de seguridad, las carpetas de los originales recortados y de los duplicados, la numeración al renombrar |
| Máscaras | Dónde se guardan las máscaras y cómo se nombran, su tamaño y compresión, deshacer y memoria |
| Etiquetas y descripciones | Terminaciones de archivo, la revisión ortográfica, qué ocurre al guardar, recuentos de tokens |
| Ayuda con etiquetas | Sugerencias al escribir, las etiquetas que nunca se sugieren, y el subrayado de las etiquetas que pueden ser redundantes |
| Herramientas de IA | Autoetiquetado, autodescripción, SAM 3.1 |

La casilla que hay sobre ellas encuentra un ajuste esté donde esté: escribir parte de su nombre o de su
explicación (el texto que se muestra cuando el puntero se detiene sobre él), y se listan todos los ajustes que lo
contienen, bajo el nombre de su sección. Vaciar la casilla, o hacer clic en una sección, para volver. La sección
abierta por última vez es la que se muestra la próxima vez.

**Idioma.** Ajustes → General → **Idioma** pone los textos propios de Datasetup en inglés, español (Español),
japonés (日本語) o chino simplificado (简体中文). Si se deja en Automático, sigue el idioma del navegador. Se
traducen los botones, los rótulos, las opciones, las explicaciones que se muestran cuando el puntero se detiene
sobre un control, y los avisos, preguntas y recuentos que el programa escribe sobre la marcha. Siguen en inglés
en todos los idiomas: lo que comunica el propio servidor (la mayoría de los mensajes de error, y el progreso de
la instalación de SAM, del etiquetador y del descriptor), y lo que responde un modelo de lenguaje u otro
programa. Esta guía, la guía de SAM y el README también están en los tres idiomas. Las traducciones se hicieron
con ayuda de IA y no han sido revisadas por hablantes nativos: las correcciones son bienvenidas. Las etiquetas,
las descripciones y los nombres de archivo nunca cambian por la elección del idioma. Cada idioma es un archivo de
la carpeta `lang`, junto a `datasetup.html`; conservar esa carpeta con la página.

**Ajustes → General → Tamaño del texto** fija el tamaño del texto principal de cada parte de la página, en
píxeles (15 en los cuadros de etiquetas y de descripción de Esta imagen y Seleccionadas, 13 en lo demás, de origen); el
resto de esa parte se escala con él. **Restablecer tamaños de texto**, debajo, los devuelve todos a su valor de origen. Las partes son cada pestaña del panel derecho, la sección de resaltado y etiquetas del conjunto, la lista de archivos y
el panel de máscaras.

Todos los ajustes, y todas las teclas cambiadas, se recuerdan entre sesiones. En **Ajustes → General** se pueden guardar los
valores actuales como valores por defecto propios y restablecerlo todo a ellos, o a los valores originales. Para
restablecer menos: doble clic en el nombre de un ajuste para ese solo, **↺ Restablecer** en la barra de opciones
para la herramienta en uso, o **↺** en un grupo del panel.

Cuando la página la sirve `datasetup_server.py`, los ajustes se guardan también en `local_settings.json`, junto a
él, así que sobreviven a un navegador que borra su almacenamiento. Abierta directamente desde el disco, solo
están en el navegador.

### Funciones opcionales y sugerencias

**Funciones opcionales** es una sola lista de todo lo que Datasetup puede obtener pero no trae consigo: las listas de
etiquetas de Danbooru y e621, las etiquetas implícitas, los nombres en japonés, el vocabulario de T5, el etiquetador,
el modelo que borra, SAM y el programa que ejecuta un modelo de descripción.

- Se abre sola cuando Datasetup se inicia a través de su servidor y falta algo, y desde **Ajustes → General →
  Funciones opcionales** en cualquier momento. **No mostrar esto al iniciar Datasetup** la mantiene cerrada.
  La ✕ de su esquina, o **Ahora no**, la cierra.
- Cada fila indica para qué sirve la función, cuánto hay que descargar, su licencia, y si está **Instalado**,
  **Instalado en parte** o **No instalado**, según lo que se encuentra en el equipo cada vez que se abre la lista.
- Marcar lo que se quiera y pulsar **Configurar lo seleccionado**. Una sola pregunta nombra todas las licencias implicadas;
  después los elementos se obtienen uno tras otro, con los mismos pasos que en el panel propio de cada función. Las
  listas de etiquetas y las etiquetas implícitas están marcadas de entrada. La casilla **Seleccionar todas**, encima de la lista, marca o desmarca todos los elementos que aún no están instalados.
- **Autoetiquetado** tiene una lista de los modelos entre los que elegir, con `wd-eva02-large-tagger-v3` elegido.
- Tres filas llevan en cambio a sus propios paneles: SAM puede usar un programa que ya se tenga, el descriptor puede
  usar LM Studio u otro servidor (y siempre necesita un modelo propio), y ComfyUI lo ejecuta el usuario.

**Las sugerencias** son líneas sueltas que aparecen donde se usa una función antes de su descarga, con un botón para
esa descarga: bajo la casilla Etiquetas cuando se escribe una etiqueta sin lista de etiquetas o se eligen los
recuentos de T5 sin su vocabulario, y en la pestaña Autoetiquetar cuando no hay etiquetador. **Ahora no** oculta una
sugerencia hasta el siguiente inicio, **No volver a mostrar** para siempre, y **Volver a mostrar las sugerencias**, en
Ajustes → General, las recupera todas.

Una pregunta que surge de un clic, como la de quitar un grupo de resaltado, se abre junto al clic y no en el centro de
la ventana.

### Elegir un color

Todos los colores de Datasetup (un grupo de resaltado, la máscara, la selección) se eligen en el mismo pequeño
selector, que se abre junto a la muestra de color en la que se hizo clic. (Ajustes tiene una opción para usar en
su lugar el selector del sistema operativo, y este se usa por sí solo si el de Datasetup no puede mostrarse.) Arrastrar en el cuadrado y a lo largo de la barra de tono, teclear un valor hexadecimal o R, G y
B, elegir uno de los colores ya preparados, o copiar y pegar un color. Se aplica sobre la marcha; Esc o **Hecho** lo cierra.

### Modo servidor, salir y privacidad

**Modo servidor**

En el modo servidor, **Abrir** muestra la ventana de carpetas propia de este equipo (la abre el servidor, ya que
el navegador no puede). Si no se puede mostrar una ventana así, la página pide la ruta como texto en su lugar;
Shift + clic en **Abrir** para escribir o pegar una ruta directamente.

**Salir**

- **Salir** ofrece guardar los cambios sin guardar y después detiene el servidor; su ventana se cierra sola.
- Cerrar la pestaña o el navegador también detiene el servidor, unos segundos después de que desaparezca la
  última pestaña de Datasetup. Una recarga no lo hace. Si hay trabajo sin guardar, el navegador pregunta antes de
  que se cierre la pestaña; solo puede ofrecer «salir» o «quedarse», así que conviene usar **Salir** cuando se
  quiere que se ofrezca guardar.
- Si la página desaparece sin guardar (un fallo, un navegador cerrado), el trabajo sin guardar se ofrece de nuevo
  la próxima vez que se abre la carpeta; véase
  [Recuperación tras un cierre inesperado](#recuperación-tras-un-cierre-inesperado).
- Tanto la pregunta sobre los cambios sin guardar como la detención automática pueden desactivarse en
  **Ajustes → General**. `--keep-running` en la línea de comandos del servidor también desactiva la detención
  automática.

**Privacidad y referencia técnica**

Brave y Firefox pueden añadir un ligero ruido a las imágenes que una página lee de un canvas. Datasetup lee y
escribe las máscaras PNG con su propio código, así que los valores de máscara siguen siendo exactos. Una máscara
almacenada en un formato que no sea PNG (WebP, JPEG) se lee a través del canvas y puede desviarse uno o dos
niveles en esos navegadores; guardarla aquí una vez la reescribe como PNG.
