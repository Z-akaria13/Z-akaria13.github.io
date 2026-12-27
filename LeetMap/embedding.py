# embedding.py
from __future__ import annotations

from typing import Any, Dict, Tuple, Optional, List
import math
import random

import numpy as np
import networkx as nx


def _extract_categories(data: Dict[str, Any]) -> List[str]:
    cats = set()
    for meta in data["nodes"].values():
        for c in meta.get("colors", []):
            cats.add(c)
    return sorted(cats)


def _build_region_graph(data: Dict[str, Any]) -> nx.Graph:
    G = nx.Graph()
    for nid, meta in data["nodes"].items():
        G.add_node(nid, kind=meta.get("kind", "region"), colors=tuple(meta.get("colors", [])))
    for a, neis in data["edges"].items():
        for b in neis:
            if a != b:
                G.add_edge(a, b)
    return G


def _build_category_overlap_graph(G: nx.Graph, categories: List[str]) -> nx.Graph:
    """
    Category graph: nodes = categories
    Edge weight = number of region nodes that contain both categories
    """
    H = nx.Graph()
    H.add_nodes_from(categories)

    # Count overlaps via region nodes
    for n, d in G.nodes(data=True):
        if d.get("kind") == "nucleus":
            continue
        cols = list(d.get("colors", ()))
        for i in range(len(cols)):
            for j in range(i + 1, len(cols)):
                a, b = cols[i], cols[j]
                if H.has_edge(a, b):
                    H[a][b]["w"] += 1
                else:
                    H.add_edge(a, b, w=1)

    # If a category has no overlaps at all, it will be an "island"
    return H


def embed_positions(
    data: Dict[str, Any],
    *,
    seed: Optional[int] = None,
    continent_spacing: float = 10.0,   # bigger => island groups further apart
    local_jitter: float = 1.5,         # initial spread around centroids
    relax_steps: int = 800,
    step_size: float = 0.02,
    edge_target: float = 1.8,          # preferred distance for adjacent nodes
    disjoint_min_sep: float = 2.8,     # minimum separation for disjoint-color non-neighbors
    anchor_strength: float = 0.02,     # pull toward color-centroid(s)
) -> Dict[str, Tuple[float, float]]:
    """
    Returns positions for each node id.

    - Lays out category centroids using category-overlap graph.
    - Places each region at barycenter of its categories (plus jitter).
    - Relaxes with:
        * springs on required adjacency edges (pull together to edge_target)
        * hard-ish repulsion for disjoint-color pairs (so they won't become adjacent)
        * anchor pull to category barycenter for purity
    """
    if seed is None:
        seed = int(data.get("seed", 0) or 0)

    rng = random.Random(seed)
    np_rng = np.random.default_rng(seed)

    G = _build_region_graph(data)
    categories = _extract_categories(data)
    H = _build_category_overlap_graph(G, categories)

    # ---- 1) Place category centroids (continents / islands) ----
    # Use spring layout on category overlap graph; disconnected components drift apart.
    # Then scale up strongly so island groups are far from each other.
    if H.number_of_nodes() > 0:
        try:
            cat_pos = nx.spring_layout(H, seed=seed, weight="w")
        except TypeError:
            cat_pos = nx.spring_layout(H, random_state=seed, weight="w")

        # scale
        for c in cat_pos:
            x, y = cat_pos[c]
            cat_pos[c] = (x * continent_spacing, y * continent_spacing)
    else:
        cat_pos = {}

    # Helper: barycenter of a color-set
    def barycenter(cols: Tuple[str, ...]) -> np.ndarray:
        pts = [np.array(cat_pos[c], dtype=float) for c in cols if c in cat_pos]
        if not pts:
            # untagged / unknown: put near a separate "wilds" cloud far away
            return np.array([continent_spacing * 2.5, -continent_spacing * 2.5], dtype=float)
        return sum(pts) / len(pts)

    # ---- 2) Initialize node positions ----
    node_ids = list(G.nodes())
    idx = {nid: i for i, nid in enumerate(node_ids)}
    P = np.zeros((len(node_ids), 2), dtype=float)

    for nid in node_ids:
        d = G.nodes[nid]
        cols = tuple(d.get("colors", ()))
        base = barycenter(cols)
        if d.get("kind") == "nucleus" and cols:
            # nucleus sits right on its category centroid
            base = np.array(cat_pos.get(cols[0], (0.0, 0.0)), dtype=float)
            jitter = np.array([0.0, 0.0])
        else:
            jitter = np.array([rng.uniform(-local_jitter, local_jitter),
                               rng.uniform(-local_jitter, local_jitter)])
        P[idx[nid]] = base + jitter

    # Precompute color-sets and adjacency
    color_sets = {nid: set(G.nodes[nid].get("colors", ())) for nid in node_ids}
    neighbors = {nid: set(G.neighbors(nid)) for nid in node_ids}

    # ---- 3) Relaxation loop ----
    for _ in range(relax_steps):
        F = np.zeros_like(P)

        # 3a) Springs on required edges: want distance ~ edge_target
        for a, b in G.edges():
            ia, ib = idx[a], idx[b]
            delta = P[ib] - P[ia]
            dist = float(np.linalg.norm(delta)) + 1e-9
            # spring force proportional to (dist - target)
            k = 0.08
            fmag = k * (dist - edge_target)
            f = (delta / dist) * fmag
            F[ia] += f
            F[ib] -= f

        # 3b) Repel disjoint-color pairs that are NOT neighbors (avoid illegal future touching)
        # O(n^2) is fine at your scale (~30–100 nodes).
        n = len(node_ids)
        for i in range(n):
            a = node_ids[i]
            for j in range(i + 1, n):
                b = node_ids[j]
                if b in neighbors[a]:
                    continue
                if color_sets[a].isdisjoint(color_sets[b]):
                    delta = P[j] - P[i]
                    dist = float(np.linalg.norm(delta)) + 1e-9
                    if dist < disjoint_min_sep:
                        # push apart strongly if too close
                        push = (disjoint_min_sep - dist) * 0.25
                        f = (delta / dist) * push
                        F[i] -= f
                        F[j] += f

        # 3c) Anchor each node toward its color barycenter (purity / "closer to nucleus")
        for nid in node_ids:
            i = idx[nid]
            d = G.nodes[nid]
            cols = tuple(d.get("colors", ()))
            target = barycenter(cols)
            # nuclei anchor harder
            strength = anchor_strength * (3.0 if d.get("kind") == "nucleus" else 1.0)
            F[i] += (target - P[i]) * strength

        # Integrate
        P += F * step_size

    return {nid: (float(P[idx[nid], 0]), float(P[idx[nid], 1])) for nid in node_ids}


def check_planarity(data: Dict[str, Any]) -> bool:
    """
    If you ever want a guaranteed exact 'touching regions == edges' map,
    planarity is the necessary checkpoint.
    """
    G = _build_region_graph(data)
    is_planar, _ = nx.check_planarity(G)
    return bool(is_planar)
