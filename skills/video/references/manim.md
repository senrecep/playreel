# Manim Community 0.22.1

```
uv venv --python 3.13 .venv
uv pip install manim==0.22.1
uv run --no-project manim -ql -s scene.py Intro    # one still, fast: look at it first
uv run --no-project manim -ql scene.py Intro       # draft, 480p
uv run --no-project manim -qh scene.py Intro       # final, 1080p60
```

```python
from manim import *

class Intro(Scene):
    def construct(self):
        axes = Axes(x_range=[0, 6], y_range=[0, 4], x_length=9, y_length=5)
        curve = axes.plot(lambda x: 0.1 * x**2, color=YELLOW)
        label = Text("Slow, then fast", font_size=40).to_edge(UP)
        self.play(Create(axes), Write(label))
        self.play(Create(curve), run_time=2)
        self.wait(1.5)
```

- Files land in `media/videos/<file>/<quality>/`.
- `Text` needs nothing extra. `MathTex` and `Tex` need a LaTeX installation of several gigabytes: ask before you install one.
- Warnings from `pydub` are harmless.
- Examples for `manimgl`, the version from 3Blue1Brown, do not run here. Check that they start with `from manim import *`.
- Place things relative to each other with `next_to`, `arrange` and `to_edge`. Fixed coordinates overlap as soon as the text changes.
- On Linux install the Cairo and Pango development packages first.
- To combine it with other scenes, render it and add the MP4 to a HyperFrames project as a `<video>` clip.
