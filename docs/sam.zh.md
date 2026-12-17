# Datasetup：SAM 3.1

[English](sam.md) · [Español](sam.es.md) · [日本語](sam.ja.md) · **简体中文**

*本译文借助 AI 完成，尚未经母语者审校；欢迎通过 issue 或 pull request 提出修正。*

[README](../README.zh.md#sam-31-集成可选) 中有简要说明。本页介绍其余内容。

- [要求](#要求)
- [使用已有的安装](#使用已有的安装)
- [自动配置](#自动配置)
- [使用 SAM](#使用-sam)
- [把 SAM 限制在选区内](#把-sam-限制在选区内)
- [让 SAM 点击只作用于一个区域](#让-sam-点击只作用于一个区域)
- [改进检测](#改进检测)
- [其他 SAM 安装](#其他-sam-安装)

## 要求

网页无法运行模型，因此由 Datasetup 的服务器在它自己的一个辅助进程中运行。SAM 需要你的电脑上有两样东西：装有 PyTorch 的 Python，以及 SAM 3.1 模型文件（`sam3.1_multiplex_fp16.safetensors`，与 ComfyUI 和 Fizgig 使用的是同一个文件）。服务器本身仍然不需要安装任何东西。

通过服务器启动 Datasetup，然后打开**设置 → AI 工具 → 配置 SAM**。第一次选择 SAM 点击工具时，该面板也会自行打开。有两种方式为 SAM 提供所需的内容。

<img src="images/sam-setup.png" alt="“配置 SAM”面板：程序文件夹、模型文件，以及 Datasetup 自己的配置" width="440">

## 使用已有的安装

如果本机上已有某个程序能运行 SAM 3.1，让 Datasetup 指向它即可，无需下载任何东西。

填写**该程序的顶层文件夹**：即同时包含其 Python 环境和模型的那个文件夹。

| 程序 | 应填写的文件夹 | Datasetup 在其中找到什么 |
|---|---|---|
| ComfyUI，便携版 | 包含 `python_embeded` 和 `ComfyUI` 的文件夹 | `python_embeded\python.exe`，以及 `ComfyUI\models` 下的模型 |
| ComfyUI，手动安装或用 `comfy-cli` 安装 | `ComfyUI` 文件夹，其中有它的 `venv` 或 `.venv` | 该环境的 Python，以及 `models` 下的模型 |
| Stability Matrix 中的 ComfyUI | 通常是你的 Stability Matrix 文件夹中的 `Data\Packages\ComfyUI` | 它的 `venv`。各软件包共用的模型通常位于 `Data\Models`：如果没有找到，请把模型文件的路径填入**模型文件** |
| ComfyUI Desktop | 它的基础文件夹（通常是包含 `.venv` 和 `models` 的那个） | `.venv`，以及 `models` 下的模型 |
| Fizgig | 包含 `fizgig.py` 的文件夹 | `venv`，以及 `user_data\models` 下的模型 |
| 其他任何带 PyTorch 的程序 | 包含其 `venv`、`.venv` 或 `env` 的文件夹 | 该 Python；请在**模型文件**中填写模型文件的路径 |

在 macOS 和 Linux 上适用同样的文件夹；Python 位于 `venv/bin/python` 等处。

Datasetup 用该程序的 Python 启动 SAM，并读取它的模型文件。它不会在那里安装任何东西，也不会更改那里的任何东西。之后面板会说明它找到了什么，或还缺什么：

- **没有找到 Python：**（界面上显示为英文“No Python was found”） 该文件夹不是程序的顶层文件夹。请往上一级，或选择其中有 `venv`、`.venv` 或 `python_embeded` 的文件夹。
- **没有找到模型文件：**（界面上显示为英文“No model file was found”） 模型保存在别处（例如共用的模型文件夹）。请把该文件自身的路径填入**模型文件**。
- **那个 Python 缺少 SAM 所需的内容：**（界面上显示为英文“That Python is missing what SAM needs”） 该程序没有 PyTorch、torchvision、transformers、safetensors、numpy、Pillow 和 SciPy（或 OpenCV）。请选择另一个程序，或使用 Datasetup 自己的配置。

这一选择会记在服务器旁的 `local_sam.json` 中（Git 会忽略它）。在命令行上，`--sam "C:\ComfyUI"` 指定同一个文件夹；它在页面上保存过选择之前有效。

## 自动配置

适用于没有这类程序的电脑。**在 Datasetup 内配置**会在服务器旁名为 `sam_env` 的文件夹中创建一个 Python 环境，把 PyTorch 和几个软件包安装进去，并把模型下载到 `models` 中。它只获取仍然缺少的内容。

- **大小：** 使用 NVIDIA 显卡时约 5 GB（PyTorch 约 3 GB，模型 1.75 GB），需要几分钟。
- **没有 NVIDIA 显卡时：** 会安装较小的、仅使用处理器的 PyTorch。SAM 可以工作，但很慢，每次点击要几十秒。
- **需要：** 互联网连接，以及用来运行服务器的完整的 Python 3.9 或更新版本（来自 python.org 或类似来源，而不是嵌入在其他程序中的 Python）。
- **进度**显示在面板中。可以取消，被中断的模型下载会从停下的地方继续。
- **要移除它，** 请点击同一面板中的**移除 Datasetup 自己的配置**。只要磁盘上有该配置的任何部分，无论是否已完成，它都会出现，并说明能释放多少空间。其他程序的文件夹绝不会被触碰。

### 模型的许可

模型从 Hugging Face 上的 Comfy-Org 下载。它归 Meta 所有，不是 Datasetup 的一部分。它采用 Meta 的 [SAM License](https://github.com/facebookresearch/sam3/blob/main/LICENSE)，这不是开源许可。它的条款之一是禁止军事、武器、核和间谍用途，并要求副本只能按同一许可转交他人。Datasetup 会在下载模型前显示这些内容。[`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md) 中有更完整的摘要。

### 在两者之间切换

- 点击**在 Datasetup 内配置**后，一旦配置完成，SAM 就会切换到 Datasetup 自己的配置，即使之前使用的是其他程序的文件夹。在此之前，以及在你取消的情况下，仍使用那个程序。
- 在**模型文件**中指定了模型文件时，只创建 Python 环境，不下载模型。
- 自己的配置一旦存在，同一个按钮就显示为**使用 Datasetup 自己的配置**，并立即切换。
- 要换回其他程序，请把它的文件夹填入**程序文件夹**并点击**应用**。

## 使用 SAM

- **SAM 点击**（S）：点击一个对象，它就会按**结果**所示应用到蒙版上。使用通常的“添加到蒙版”时，会把它添加进去。右键点击则相反：它会去除，或者在“结果”为“从蒙版减去”时添加。
- **按文字检测：** 在 SAM 点击的选项栏上，在**蒙版对象**中输入要建立蒙版的内容（例如 `person, red dress`），还可选填要排除的内容，然后点击**检测**（Shift+W，在快捷键列表中为“按文字检测”）。
- **置信度**设置 SAM 必须有多大把握，才会保留按文字找到的内容。
- **结果**选择对蒙版做什么，对点击和文字都适用：添加到蒙版、从蒙版减去、替换蒙版，或仅保留重叠。

启动后第一次使用时会加载模型，需要几秒钟。等待期间，图像顶部的消息会说明 SAM 正在做什么以及已用多长时间。

### 故障排除

打开**设置 → AI 工具 → 配置 SAM** 并展开 **SAM 辅助进程最近的输出**。它显示 SAM 进程最后写出的几行：它到达的步骤，或使它停下的错误。同样的几行也出现在服务器的窗口中，标有 `[SAM]`。

## 把 SAM 限制在选区内

SAM 有时无法判断一个小细节在哪里结束。用**选择**工具围绕该细节建立一个选区：之后“SAM 点击”和“按文字检测”只在选区内起作用。

- 选区之外的任何内容都不会被标记。
- 发送给 SAM 的是你的选区周围的矩形，因此小细节会以更大的尺寸到达模型。
- 图像中位于该矩形之内、但在你的形状之外的部分，SAM 仍然看得到，因此它们会影响它找到的内容，尽管它们绝不会被标记。
- “替换蒙版”和“仅保留重叠”更改选区的内部，其余部分保持不动。
- SAM 点击是当前工具时，可以拖动选区的控制点。Esc 取消选区。

## 让 SAM 点击只作用于一个区域

这些选项位于 SAM 点击的选项栏上。

- **单个连通区域**只保留与你的点击相连的区域，用于 SAM 在别处标记了零散斑块的情况。
- **桥接间隙**设置严格程度：0 只保留相接触的像素；更大的数值还会保留距离不超过那么多像素的碎片。
- **填充孔洞**封闭 SAM 找到的内容中的封闭孔洞，对点击和文字都适用。

### 在你画出的边界处停止

**止于**设置一道 SAM 点击不会越过的墙。当 SAM 找不到某个对象在哪里结束时，用画笔或套索沿那条边缘画一条线，然后在内部点击。新的区域会在你的线处停下，即使线只有一个像素宽。

- **我绘制的蒙版：** 只有你在本次会话中用画笔、套索或填充画出的内容才是墙。之前的 SAM 结果不是，因此后续的点击可以继续填充同一个对象。
- **任何已有蒙版：** 所有已有蒙版的内容都是墙，包括之前的 SAM 结果和从磁盘加载的蒙版。

## 改进检测

### 给同一次点击添加点

**Shift+点击**同一对象上的另一处。上一次的结果会被撤回，并用到目前为止的所有点重新向 SAM 提问，这通常会得到一个更完整的结果。

- **Ctrl+Shift+点击**标记一个要排除的位置。
- Shift+右键点击作用相同，但 Firefox 除外，它对这个组合总是打开自己的菜单。
- 这些点显示为绿色和红色的圆点，整个过程是一步撤销。
- **不按任何键：** 打开选项栏上的**收集点**。之后左键点击放置一个“这个”点，右键点击放置一个“不是这个”点，SAM 先等待。开关旁的**运行**会用所有这些点提问一次，✕ 则去掉这些点。

### 封闭剩下的部分

- **填充孔洞**（清理）封闭结果内部留下的斑块。要把它限制在一个对象上，请先用“选择”在“点击蒙版区域”模式下点击该区域。
- **填充**配合*取样：图像颜色*，从点击处沿相近的颜色向外填充。之后立即更改**阈值**，同一次填充会重做，因此你可以一直调整到区域合适为止。

## 其他 SAM 安装

对于 SAM 3.1 以外的模型，或 Datasetup 无法按上述方式使用的安装，请给服务器一个适配器：一个知道如何加载和调用你的安装的 Python 文件。

```bat
python datasetup_server.py --sam-module my_adapter.py --model "C:\models\my_sam_file"
```

请用你的 SAM 安装所使用的 Python 环境运行它。适配器定义一个函数：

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

`--mock` 用一个返回固定形状的假模型启动服务器，用于检查页面和服务器之间是否能通信。

当训练正在使用同一块 GPU 时，不要运行 SAM。此面板中以及 设置 → AI 工具 下的**卸载模型**，可在不关闭 Datasetup 的情况下释放显卡。
