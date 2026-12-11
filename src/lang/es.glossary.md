# Glosario español (es) de Datasetup

Términos elegidos para `es.json` y `README.es.md`. Usar los mismos en cualquier mensaje nuevo.

| English | Español |
|---|---|
| tag / tags | etiqueta / etiquetas |
| caption | descripción |
| mask | máscara |
| dataset, set | dataset |
| folder / sub-folder | carpeta / subcarpeta |
| file / file ending | archivo / terminación |
| workspace | espacio de trabajo |
| Tags & captions (workspace) | Etiquetas & descripciones |
| Open / Save / Save all | Abrir / Guardar / Guardar todo |
| Exit | Salir |
| Settings / a setting | Ajustes / un ajuste |
| Keys (shortcuts) | Teclas (atajos de teclado) |
| your defaults | mis valores por defecto |
| Reset | Restablecer |
| Undo / Redo | Deshacer / Rehacer |
| undo history / undo step | historial de deshacer / paso de deshacer |
| unsaved (changes, work) | sin guardar (cambios, trabajo) |
| backup / backups | copia de seguridad / copias de seguridad |
| Export for training | Exportar para entrenar |
| trainer (program) | entrenador |
| training size | tamaño de entrenamiento |
| Rename and number | Renombrar y numerar |
| Brush | Pincel |
| Eraser | Borrador |
| Fill (tool, action) / a fill | Rellenar / relleno |
| Lasso | Lazo |
| Select (tool) / selection | Seleccionar / selección |
| Box (selection) | Rectángulo |
| SAM click | Clic SAM |
| Inpaint (tool) / inpainting workflow | Retocar / flujo de trabajo de inpainting |
| Pan | Desplazar |
| Fit | Encajar |
| Crop / a crop / crop originals | Recortar / recorte / originales recortados |
| View | Vista |
| Size / Softness / Strength | Tamaño / Suavidad / Intensidad |
| Grey level | Nivel de gris |
| Blend | Fusión |
| Threshold | Umbral |
| Feather | Desvanecer |
| Edge fade | Fundido del borde |
| Blur | Desenfocar |
| Anti-alias | Antialias |
| Opacity | Opacidad |
| Grow / Shrink | Expandir / Contraer |
| Smooth (edges) | Suavizar (bordes) |
| Clean up | Limpiar |
| Fill holes / Remove specks | Rellenar huecos / Quitar motas |
| Invert / Clear / Fill all | Invertir / Vaciar / Rellenar todo |
| Erase (inpaint) / erasing | Borrar / borrado |
| Remove / Delete | Quitar / Eliminar |
| Discard / Keep | Descartar / Conservar |
| Add / Replace / Move / To front | Añadir / Sustituir / Mover / Al frente |
| Copy / Paste | Copiar / Pegar |
| outline | contorno |
| handle (of a selection) | tirador |
| stroke | trazo |
| area (of mask, image) | zona |
| Freehand / Straight lines / Smooth curve | A mano alzada / Líneas rectas / Curva suave |
| marching ants | «hormigas en marcha» (contorno en movimiento) |
| This image / Selected / Filtered / All | Esta imagen / Seleccionadas / Filtradas / Todo |
| One / All selected | Una / Las seleccionadas |
| Bulk | En lote |
| Auto-tag / auto-tagging | Autoetiquetar / autoetiquetado |
| Auto-caption / auto-captioning | Autodescribir / autodescripción |
| tagger / captioner | etiquetador / descriptor |
| Set up… / set-up | Configurar… / instalación (o configuración) |
| helper (process) | (proceso) auxiliar |
| filter / to filter | filtro / filtrar |
| term (of a filter) | término |
| switch (filter toggle) | interruptor |
| overview | resumen |
| duplicate / set of duplicates | duplicado / grupo |
| thumbnail / grid / list | miniatura / cuadrícula / lista |
| token / token count | token / recuento de tokens |
| run (of 75 tokens) | tramo |
| autocomplete / suggestion | autocompletado / sugerencia |
| implied tag / implication | etiqueta implícita / implicación |
| redundant tag | etiqueta redundante |
| to underline / to mark | subrayar / señalar |
| tick / untick | marcar / desmarcar |
| Tidy (tags) / tidy the spacing | Depurar / normalizar el espaciado |
| highlight (group) | resaltado (grupo de resaltado) |
| Convert tag names | Convertir nombres de etiquetas |
| Translate / translation | Traducir / traducción |
| language model | modelo de lenguaje |
| vision-language model | modelo de visión y lenguaje |
| Instructions (system prompt) / Request | Instrucciones (prompt de sistema) / Petición |
| prompt / negative prompt | prompt / prompt negativo |
| Thinking | Razonamiento |
| seed | semilla |
| Repeat / Presence / Frequency penalty | Penalización por repetición / presencia / frecuencia |
| workflow / node | flujo de trabajo / nodo |
| server / address / launcher | servidor / dirección / lanzador |
| graphics card / processor | tarjeta gráfica / procesador |
| computer | equipo |
| action wheel / layer | rueda de acciones / capa |
| mouse wheel | rueda (del ratón) |
| pointer / right-click / drag | puntero / clic derecho / arrastrar |
| box (text field) | casilla |
| description (of a setting), tooltip | explicación |
| label (interface text) | rótulo |
| On / Off | Activado / Desactivado |
| Default / Automatic | Por defecto / Automático |
| bucket / shape (aspect) | bucket / proporción |
| Repeats / Concept name | Repeticiones / Nombre del concepto |
| Rating / Characters | Clasificación / Personajes |
| Check / Checking… / Not checked | Comprobar / Comprobando… / Sin comprobar |
| Browse… / Choose… | Examinar… / Elegir… |

## Notas de estilo

- Tratamiento: impersonal, sin «tú» ni «usted». Botones, rótulos e instrucciones van en infinitivo («Guardar», «Elegir la carpeta…», «Pulsar **Abrir**»); se evita el posesivo «tu/su» del usuario («la carpeta del dataset», «el ComfyUI propio», «mis valores por defecto»).
- Las ayudas que describen lo que hace un botón van en tercera persona del presente («Copia las etiquetas de esta imagen.»); las que dan una instrucción, en infinitivo («Elegir el archivo en una ventana.»). Las preguntas de confirmación se describen con «Antes se pregunta».
- Comillas: siempre «…» para nombres de botones, ejemplos y citas; nunca “…”.
- Solo la primera palabra de un rótulo lleva mayúscula («Guardar todo», «Nivel de gris»).
- No se traducen: Datasetup, nombres de programas y modelos (OneTrainer, ComfyUI, SAM 3.1, CLIP, T5…), nombres y terminaciones de archivo (`name.txt`, `.caption`, `-masklabel`, `originals`, `backups`, `duplicates`), etiquetas de ejemplo (`cat ears`, `red dress`), los operadores OR, AND y NOT, las teclas (Ctrl, Shift, Alt, Tab, Enter, Esc), los marcadores `{tags}`, `{caption}`, `{name}`, los títulos de nodos de ComfyUI (`MS image`, `Export (API)`) ni los nombres de licencias (MIT License, SAM License).
- Otras teclas sí se traducen: Espacio, Retroceso, Flecha derecha. Las combinaciones se escriben «Ctrl+S», «Shift + clic», «Espacio + arrastrar».
- Textos que aún no están en `keys.json` y se muestran en inglés se citan en este glosario así: B & W (botón, se deja igual), «Not for this image» → «No para esta imagen», «Not duplicates» → «No son duplicados», «Exit without saving» → «Salir sin guardar», sección «AI tools» (se deja igual hasta que sea traducible).
- Decimales con coma en texto corrido («0,8 MB», «1,75 GB»); los valores que se teclean en la interfaz (0.25) se dejan con punto.
- Los rótulos deben ser cortos (paneles de 230 px): se prefiere «Terminación de las máscaras» a una frase completa, y se omiten artículos cuando el rótulo sigue siendo natural.

## Términos añadidos con los mensajes («msgs»)

| English | Español |
|---|---|
| put away (duplicates) / extras | apartar / sobrantes |
| the one that stays (of a set) | la que se queda; distintivo «conservar» |
| Datasetup’s own set-up | la instalación propia de Datasetup |
| ready-made build | compilación ya preparada |
| archive (DraconicDragon’s, on GitHub) | repositorio |
| a stand-in model | un modelo de prueba |
| the tagger is {sure} sure of | el etiquetador da un {sure} de confianza a |
| left out (of suggestions) | excluida |
| Ctrl-click / Shift-click / Alt-click | Ctrl + clic / Shift + clic / Alt + clic |
| bring back (unsaved work, originals) | recuperar |
| put the old names back | devolver los nombres anteriores |
| take back (steps, moves) | revertir |
| written anew (export) | escribir de nuevo |
| (a guess) / (your list) | (suposición) / (lista propia) |
| dictionary (Japanese names) | diccionario |
| set (tooltip count of advanced settings) | definidos |
| “Anyway” (Crop it anyway) | «Igualmente» |
| erased picture (Inpaint) | imagen borrada |
| List them. (tooltip) | Las muestra en la lista. |
| tag kinds: artist, copyright, character, meta, species, lore | artista, copyright, personaje, meta, especie, lore |

- Las cuentas que pueden ser 1 sin tener pareja singular se redactan sin concordancia («No leídas: {n}.», «Fallos: {n} ({last}).», «Versiones con compilación para este equipo: {n}»).
- Las frases que se insertan en otras van en minúscula y sin punto: «en la carpeta «{sub}»» / «como {name}.bak» en «Se conserva una copia {where}, salvo que ya haya una.»; las causas de recorte en «{name}: {why}.»; el dispositivo en «Se ejecutará en {device}.».
