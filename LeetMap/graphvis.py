# visualiser.py
from __future__ import annotations

from typing import Any, Dict, Optional, Tuple, List
import math
import matplotlib.pyplot as plt
import matplotlib.colors as mcolors
import matplotlib.cm as cm

try:
    import networkx as nx
except ImportError as e:
    raise ImportError("visualiser.py requires networkx. Install with: pip install networkx") from e


def build_nx_graph(data: Dict[str, Any]) -> nx.Graph:
    G = nx.Graph()
    nodes = data["nodes"]
    edges = data["edges"]

    for nid, meta in nodes.items():
        G.add_node(
            nid,
            kind=meta.get("kind", "region"),
            colors=tuple(meta.get("colors", [])),  # category list
        )

    for a, neis in edges.items():
        for b in neis:
            if a != b:
                G.add_edge(a, b)

    return G


def _category_palette(categories: List[str]) -> Dict[str, Tuple[float, float, float]]:
    """
    Deterministic mapping from category -> RGB.
    Uses a colormap; stable given sorted categories.
    """
    cats = sorted(set(categories))
    n = len(cats)
    # tab20 works nicely up to 20; otherwise fall back to hsv for more distinct hues
    cmap = cm.get_cmap("tab20" if n <= 20 else "hsv", n)
    return {c: tuple(map(float, cmap(i)[:3])) for i, c in enumerate(cats)}


def _blend(colors: List[Tuple[float, float, float]]) -> Tuple[float, float, float]:
    if not colors:
        return (0.7, 0.7, 0.7)  # untagged
    r = sum(c[0] for c in colors) / len(colors)
    g = sum(c[1] for c in colors) / len(colors)
    b = sum(c[2] for c in colors) / len(colors)
    return (r, g, b)


def _layout_positions(
    G: nx.Graph,
    seed: Optional[int],
    layout: str,
    spacing: float,
    iterations: int,
) -> Dict[str, Tuple[float, float]]:
    """
    Returns positions with extra spacing (scaled).
    """
    n = max(1, G.number_of_nodes())

    if layout == "kamada_kawai":
        pos = nx.kamada_kawai_layout(G)
    else:
        # spring_layout: k sets ideal distance; default is ~1/sqrt(n)
        k = spacing / math.sqrt(n)
        try:
            pos = nx.spring_layout(G, seed=seed, k=k, iterations=iterations)
        except TypeError:
            pos = nx.spring_layout(G, random_state=seed, k=k, iterations=iterations)

    # Scale positions outward to reduce overlap further
    for node in pos:
        x, y = pos[node]
        pos[node] = (x * spacing, y * spacing)
    return pos


def plot_graph(
    data: Dict[str, Any],
    *,
    title: Optional[str] = None,
    seed: Optional[int] = None,
    show_color_sets: bool = False,
    figsize: Tuple[int, int] = (16, 10),
    layout: str = "spring",      # "spring" or "kamada_kawai"
    spacing: float = 3.0,        # bigger => more spread out
    iterations: int = 600,       # more => less clumpy
    label_fontsize: int = 8,
     pos=None,
) -> None:
    """
    Draw a spaced, colored plot of the adjacency graph.
    - Nucleus nodes are squares colored by their category
    - Region nodes are circles colored by blended category colors
    """
    G = build_nx_graph(data)
    if pos is None:
        pos = _layout_positions(G, seed=seed, layout=layout, spacing=spacing, iterations=iterations)
    if seed is None:
        seed = data.get("seed", None)

    # Collect all categories present for palette
    all_cats: List[str] = []
    for _, d in G.nodes(data=True):
        all_cats.extend(list(d.get("colors", ())))
    pal = _category_palette(all_cats)

    pos = _layout_positions(G, seed=seed, layout=layout, spacing=spacing, iterations=iterations)

    nuclei = [n for n, d in G.nodes(data=True) if d.get("kind") == "nucleus"]
    regions = [n for n, d in G.nodes(data=True) if d.get("kind") != "nucleus"]

    deg = dict(G.degree())
    region_sizes = [260 + 90 * deg[n] for n in regions]
    nucleus_sizes = [650 + 70 * deg[n] for n in nuclei]

    # Node facecolors
    region_facecolors = []
    for n in regions:
        cats = list(G.nodes[n].get("colors", ()))
        region_facecolors.append(_blend([pal[c] for c in cats if c in pal]))

    nucleus_facecolors = []
    for n in nuclei:
        cats = list(G.nodes[n].get("colors", ()))
        c = cats[0] if cats else None
        nucleus_facecolors.append(pal.get(c, (0.2, 0.2, 0.2)))

    plt.figure(figsize=figsize)

    # Edges
    nx.draw_networkx_edges(G, pos, alpha=0.25, width=1.0)

    # Regions
    nx.draw_networkx_nodes(
        G, pos,
        nodelist=regions,
        node_shape="o",
        node_size=region_sizes,
        node_color=region_facecolors,
        edgecolors="black",
        linewidths=0.8,
        alpha=0.95,
    )

    # Nuclei
    nx.draw_networkx_nodes(
        G, pos,
        nodelist=nuclei,
        node_shape="s",
        node_size=nucleus_sizes,
        node_color=nucleus_facecolors,
        edgecolors="black",
        linewidths=1.4,
        alpha=0.98,
    )

    # Labels
    if show_color_sets:
        labels = {}
        for n, d in G.nodes(data=True):
            cats = d.get("colors", ())
            if d.get("kind") == "nucleus":
                labels[n] = cats[0] if cats else n
            else:
                labels[n] = f"{n}\n{set(cats) if cats else '∅'}"
    else:
        labels = {}
        for n, d in G.nodes(data=True):
            if d.get("kind") == "nucleus":
                cats = d.get("colors", ())
                labels[n] = cats[0] if cats else n
            else:
                labels[n] = n

    nx.draw_networkx_labels(
        G, pos,
        labels=labels,
        font_size=label_fontsize,
        bbox=dict(boxstyle="round,pad=0.15", fc="white", ec="none", alpha=0.65),
    )

    if title is None:
        title = f"Adjacency graph (seed={seed}, layout={layout}, spacing={spacing})"
    plt.title(title)
    plt.axis("off")
    plt.tight_layout()
    plt.show()


def save_graph_png(
    data: Dict[str, Any],
    path: str,
    *,
    title: Optional[str] = None,
    seed: Optional[int] = None,
    show_color_sets: bool = False,
    figsize: Tuple[int, int] = (16, 10),
    layout: str = "spring",
    spacing: float = 3.0,
    iterations: int = 600,
    label_fontsize: int = 8,
    dpi: int = 180,
) -> None:
    # Reuse plot logic but save instead of show
    G = build_nx_graph(data)
    if seed is None:
        seed = data.get("seed", None)

    all_cats: List[str] = []
    for _, d in G.nodes(data=True):
        all_cats.extend(list(d.get("colors", ())))
    pal = _category_palette(all_cats)

    pos = _layout_positions(G, seed=seed, layout=layout, spacing=spacing, iterations=iterations)

    nuclei = [n for n, d in G.nodes(data=True) if d.get("kind") == "nucleus"]
    regions = [n for n, d in G.nodes(data=True) if d.get("kind") != "nucleus"]

    deg = dict(G.degree())
    region_sizes = [260 + 90 * deg[n] for n in regions]
    nucleus_sizes = [650 + 70 * deg[n] for n in nuclei]

    region_facecolors = []
    for n in regions:
        cats = list(G.nodes[n].get("colors", ()))
        region_facecolors.append(_blend([pal[c] for c in cats if c in pal]))

    nucleus_facecolors = []
    for n in nuclei:
        cats = list(G.nodes[n].get("colors", ()))
        c = cats[0] if cats else None
        nucleus_facecolors.append(pal.get(c, (0.2, 0.2, 0.2)))

    plt.figure(figsize=figsize)
    nx.draw_networkx_edges(G, pos, alpha=0.25, width=1.0)

    nx.draw_networkx_nodes(
        G, pos, nodelist=regions, node_shape="o",
        node_size=region_sizes, node_color=region_facecolors,
        edgecolors="black", linewidths=0.8, alpha=0.95
    )
    nx.draw_networkx_nodes(
        G, pos, nodelist=nuclei, node_shape="s",
        node_size=nucleus_sizes, node_color=nucleus_facecolors,
        edgecolors="black", linewidths=1.4, alpha=0.98
    )

    if show_color_sets:
        labels = {}
        for n, d in G.nodes(data=True):
            cats = d.get("colors", ())
            if d.get("kind") == "nucleus":
                labels[n] = cats[0] if cats else n
            else:
                labels[n] = f"{n}\n{set(cats) if cats else '∅'}"
    else:
        labels = {n: (G.nodes[n].get("colors", ("",))[0] if G.nodes[n].get("kind") == "nucleus" else n)
                  for n in G.nodes()}

    nx.draw_networkx_labels(
        G, pos,
        labels=labels,
        font_size=label_fontsize,
        bbox=dict(boxstyle="round,pad=0.15", fc="white", ec="none", alpha=0.65),
    )

    if title is None:
        title = f"Adjacency graph (seed={seed}, layout={layout}, spacing={spacing})"
    plt.title(title)
    plt.axis("off")
    plt.tight_layout()
    plt.savefig(path, dpi=dpi)
    plt.close()
