# Datasetup: SAM 3.1

[English](sam.md) · **Español** · [日本語](sam.ja.md) · [简体中文](sam.zh.md)

*Traducción realizada con ayuda de IA y no revisada por un hablante nativo; las correcciones son bienvenidas (como issue o pull request).*

El [README](../README.es.md#integración-con-sam-31-opcional) tiene la versión corta. Esta página tiene el resto.

- [Requisitos](#requisitos)
- [Usar una instalación existente](#usar-una-instalación-existente)
- [Instalación automática](#instalación-automática)
- [Usar SAM](#usar-sam)
- [Limitar SAM a una selección](#limitar-sam-a-una-selección)
- [Limitar el clic SAM a una sola zona](#limitar-el-clic-sam-a-una-sola-zona)
- [Mejorar la detección](#mejorar-la-detección)
- [Otras instalaciones de SAM](#otras-instalaciones-de-sam)

## Requisitos

Una página web no puede ejecutar el modelo, así que lo hace el servidor de Datasetup, en un proceso auxiliar
propio. SAM necesita dos cosas en el equipo: un Python que tenga PyTorch y el archivo de modelo de SAM 3.1
(`sam3.1_multiplex_fp16.safetensors`, el mismo archivo que usan ComfyUI y Fizgig). El servidor en sí sigue sin
necesitar nada instalado.

Iniciar Datasetup a través de su servidor y abrir **Ajustes → Herramientas de IA → Configurar SAM**. El panel
también se abre solo la primera vez que se elige la herramienta Clic SAM. Hay dos formas de dar a SAM lo que
necesita.

<img src="images/sam-setup.png" alt="El panel Configurar SAM: una carpeta de programa, un archivo de modelo y la instalación propia de Datasetup" width="440">

## Usar una instalación existente

Si un programa de este equipo ya ejecuta SAM 3.1, basta con indicárselo a Datasetup y no hay que descargar nada.

Indicar la **carpeta principal de ese programa**: la que contiene tanto su entorno de Python como sus modelos.

| Programa | Carpeta que indicar | Qué encuentra Datasetup en ella |
|---|---|---|
| ComfyUI, versión portable | La carpeta que contiene `python_embeded` y `ComfyUI` | `python_embeded\python.exe`, y el modelo bajo `ComfyUI\models` |
| ComfyUI, instalado a mano o con `comfy-cli` | La carpeta `ComfyUI`, con su `venv` o `.venv` dentro | El Python de ese entorno, y el modelo bajo `models` |
| ComfyUI dentro de Stability Matrix | Normalmente `Data\Packages\ComfyUI` en la carpeta de Stability Matrix | Su `venv`. Los modelos compartidos entre paquetes suelen estar en `Data\Models`: poner la ruta del archivo de modelo en **Archivo de modelo** si no se encuentra |
| ComfyUI Desktop | Su carpeta base (normalmente la que contiene `.venv` y `models`) | `.venv`, y el modelo bajo `models` |
| Fizgig | La carpeta que contiene `fizgig.py` | `venv`, y el modelo bajo `user_data\models` |
| Cualquier otro con PyTorch | La carpeta que contiene su `venv`, `.venv` o `env` | Ese Python; indicar la ruta del archivo de modelo en **Archivo de modelo** |

En macOS y Linux valen las mismas carpetas; el Python se encuentra en `venv/bin/python`, etcétera.

Datasetup inicia SAM con el Python de ese programa y lee su archivo de modelo. Allí no instala nada ni cambia
nada. Después, el panel indica lo que ha encontrado, o lo que falta:

- **No se encontró ningún Python:** (en pantalla aparece en inglés: «No Python was found») la carpeta no es la carpeta principal del programa. Subir un nivel, o elegir
  la carpeta que contiene `venv`, `.venv` o `python_embeded`.
- **No se encontró ningún archivo de modelo:** (en pantalla aparece en inglés: «No model file was found») el modelo se guarda en otro sitio (una carpeta de modelos
  compartida, por ejemplo). Poner la ruta del propio archivo en **Archivo de modelo**.
- **A ese Python le falta lo que SAM necesita:** (en pantalla aparece en inglés: «That Python is missing what SAM needs») el programa no tiene PyTorch, torchvision, transformers,
  safetensors, numpy, Pillow y SciPy (u OpenCV). Elegir otro programa, o usar la instalación propia de Datasetup.

La elección se recuerda en `local_sam.json`, junto al servidor (Git lo ignora). Desde la línea de comandos,
`--sam "C:\ComfyUI"` indica la misma carpeta; se aplica hasta que se haya guardado una elección desde la página.

## Instalación automática

Para un equipo sin ningún programa así. **Instalar dentro de Datasetup** crea un entorno de Python en una
carpeta llamada `sam_env` junto al servidor, instala en él PyTorch y unos pocos paquetes, y descarga el modelo en
`models`. Solo obtiene lo que aún falte.

- **Tamaño:** unos 5 GB con una tarjeta NVIDIA (PyTorch unos 3 GB, el modelo 1,75 GB), y varios minutos.
- **Sin una tarjeta NVIDIA:** se instala un PyTorch más pequeño, solo para procesador. SAM funciona, pero es
  lento: decenas de segundos por clic.
- **Requisitos:** conexión a internet, y que el servidor se ejecute con un Python 3.9 o posterior completo (de
  python.org o similar, no uno incrustado en otro programa).
- **El progreso** se muestra en el panel. Se puede cancelar, y una descarga del modelo interrumpida continúa
  desde donde se detuvo.
- **Para quitarlo,** pulsar **Quitar la instalación propia de Datasetup** en el mismo panel. Aparece siempre que
  haya en disco algo de la instalación, terminada o no, e indica cuánto espacio libera. La carpeta de otro
  programa no se toca nunca.

### La licencia del modelo

El modelo se descarga de Comfy-Org en Hugging Face. Es de Meta y no forma parte de Datasetup. Está sujeto a la
[SAM License](https://github.com/facebookresearch/sam3/blob/main/LICENSE) de Meta, que no es una licencia de
código abierto. Entre otras cosas, prohíbe los usos militares, armamentísticos, nucleares y de espionaje, y exige
que las copias solo se transmitan bajo la misma licencia. Datasetup lo muestra antes de descargar el modelo.
[`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md) tiene un resumen más completo.

### Cambiar entre las dos

- Pulsar **Instalar dentro de Datasetup** pasa SAM a la instalación propia de Datasetup en cuanto esté completa,
  aunque estuviera en uso la carpeta de otro programa. Hasta entonces, y si se cancela, sigue en uso ese programa.
- Con un archivo de modelo indicado en **Archivo de modelo**, solo se crea el entorno de Python y no se descarga
  ningún modelo.
- Una vez que existe la instalación propia, el mismo botón dice **Usar la instalación propia de Datasetup** y
  cambia de inmediato.
- Para volver a otro programa, poner su carpeta en **Carpeta del programa** y pulsar **Aplicar**.

## Usar SAM

- **Clic SAM** (S): hacer clic en un objeto, y este se aplica a la máscara como indique **Resultado**. Con el
  habitual «Añadir a la máscara», lo añade. Un clic derecho hace lo contrario: quita, o añade cuando Resultado es
  «Restar de la máscara».
- **Detectar por palabras:** en la barra de opciones de Clic SAM, escribir qué enmascarar en **Enmascarar** (por
  ejemplo `person, red dress`), opcionalmente qué excluir, y pulsar **Detectar** (Shift+W, «Detectar por palabras» en la lista de teclas).
- **Confianza** fija lo seguro que debe estar SAM para que se conserve algo encontrado por palabras.
- **Resultado** elige qué ocurre con la máscara, tanto con los clics como con las palabras: añadirle, restarle,
  sustituirla o conservar solo la intersección.

El primer uso tras el inicio carga el modelo, lo que tarda unos segundos. Durante la espera, el mensaje de la
parte superior de la imagen indica qué está haciendo SAM y desde hace cuánto.

### Solución de problemas

Abrir **Ajustes → Herramientas de IA → Configurar SAM** y desplegar **Último mensaje del auxiliar de SAM**.
Muestra las últimas líneas que escribió el proceso de SAM: el paso al que llegó, o el error que lo detuvo. Las
mismas líneas aparecen en la ventana del servidor, marcadas con `[SAM]`.

## Limitar SAM a una selección

A veces SAM no sabe dónde termina un detalle pequeño. Hacer una selección alrededor del detalle con la
herramienta **Seleccionar**: Clic SAM y Detectar por palabras actúan entonces solo dentro de ella.

- Nada de lo que queda fuera de la selección puede marcarse.
- A SAM se le envía el rectángulo que rodea la selección, así que un detalle pequeño llega al modelo a mayor
  tamaño.
- Las partes de la imagen que quedan dentro de ese rectángulo pero fuera de la forma siguen siendo visibles para
  SAM, así que pueden influir en lo que encuentra, aunque nunca se marcan.
- «Sustituir la máscara» y «Solo la intersección» cambian el interior de la selección y dejan el resto intacto.
- Los tiradores de la selección pueden arrastrarse mientras Clic SAM es la herramienta activa. Esc la quita.

## Limitar el clic SAM a una sola zona

Estas opciones están en la barra de opciones de Clic SAM.

- **Una sola zona conectada** conserva solo la zona unida al clic, para cuando SAM marca manchas sueltas en
  otros lugares.
- **Unir huecos** fija con cuánto rigor: 0 conserva solo los píxeles que se tocan; un número mayor conserva
  también los fragmentos que estén hasta a esa cantidad de píxeles.
- **Rellenar huecos** cierra los huecos encerrados en lo que SAM encuentra, con los clics y con las palabras.

### Detenerse en un borde pintado a mano

**Detenerse en** fija un muro que el clic SAM no cruza. Cuando SAM no encuentra dónde termina un elemento, pintar
una línea a lo largo de ese borde con el pincel o el lazo, y después hacer clic dentro. La nueva zona se detiene
en la línea, aunque sea de un solo píxel.

- **Máscara pintada por mí:** solo es un muro lo dibujado con el pincel, el lazo o el relleno en esta sesión. Los
  resultados anteriores de SAM no lo son, así que los clics siguientes pueden seguir rellenando el mismo
  elemento.
- **Cualquier máscara existente:** todo lo ya enmascarado es un muro, incluidos los resultados anteriores de SAM
  y las máscaras cargadas del disco.

## Mejorar la detección

### Añadir puntos al mismo clic

**Shift + clic** en otro punto del mismo elemento. La última respuesta se revierte y se vuelve a preguntar a SAM
con todos los puntos dados hasta el momento, lo que suele dar un resultado único y más completo.

- **Ctrl+Shift + clic** marca un punto que excluir.
- Shift + clic derecho hace lo mismo, salvo en Firefox, que siempre abre su propio menú con esa combinación.
- Los puntos se muestran como puntos verdes y rojos, y todo ello es un solo paso de deshacer.
- **Sin tecla:** activar **Reunir puntos** en la barra. Un clic izquierdo coloca entonces un punto «esto» y un clic
  derecho un punto «esto no», y SAM espera. **Ejecutar**, junto al interruptor, pregunta una sola vez con todos ellos,
  y la ✕ quita los puntos.

### Cerrar lo que queda

- **Rellenar huecos** (Limpiar) cierra las manchas que quedan dentro de un resultado. Para limitarlo a un solo
  elemento, hacer clic antes en esa zona con Seleccionar en el modo «Clic en zonas de máscara».
- **Rellenar** con *Muestra: Colores de la imagen* rellena hacia fuera desde un clic a través de colores
  similares. Al cambiar **Umbral** justo después, el mismo relleno se rehace, así que se puede ajustar hasta que
  la zona sea la correcta.

## Otras instalaciones de SAM

Para un modelo distinto de SAM 3.1, o una instalación que Datasetup no pueda usar como se describe arriba, dar al
servidor un adaptador: un archivo de Python que sepa cargar y llamar a la instalación propia.

```bat
python datasetup_server.py --sam-module my_adapter.py --model "C:\models\my_sam_file"
```

Ejecutarlo con el entorno de Python que usa la instalación de SAM. El adaptador define una función:

```python
def load(model_path):
    """Load the model once and return an object with the two methods below."""
    return MySegmenter(model_path)

class MySegmenter:
    def masks(self, image, prompts, threshold=0.5):
        # image: uint8 numpy array (H, W, 3), RGB.  prompts: list of short phrases.
        # Return a list of {"prompt": <the phrase>, "mask": <bool array (H, W)>}, any number per phrase.
        ...

    def point_mask(self, image, points):
        # points: list of (x, y, label) in image pixels; label 1 = this object, 0 = not this.
        # Return one bool array (H, W).
        ...
```

`--mock` inicia el servidor con un modelo falso que devuelve formas fijas, para comprobar que la página y el
servidor se comunican.

No ejecutar SAM mientras un entrenamiento esté usando la misma GPU. **Descargar el modelo de memoria**, en este
panel y en Ajustes → Herramientas de IA, libera la tarjeta gráfica sin cerrar Datasetup.
