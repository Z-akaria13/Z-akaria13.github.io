# hex_map.py
from __future__ import annotations

from typing import Dict, Any, Tuple, List, Optional, Set
import math
import random
import heapq
import collections

import matplotlib.pyplot as plt
import matplotlib.cm as cm
import networkx as nx
import numpy as np


Axial = Tuple[int, int]  # (q, r)

HEX_DIRS: List[Axial] = [(1, 0), (1, -1), (0, -1), (-1, 0), (-1, 1), (0, 1)]


def axial_neighbors(a: Axial) -> List[Axial]:
    q, r = a
    return [(q + dq, r + dr) for dq, dr in HEX_DIRS]


# --- axial <-> world (pointy-top hex) ---
def axial_to_world(a: Axial, size: float) -> Tuple[float, float]:
    q, r = a
    x = size * (math.sqrt(3) * q + math.sqrt(3) / 2 * r)
    y = size * (3 / 2 * r)
    return x, y


def world_to_axial(x: float, y: float, size: float) -> Axial:
    # fractional axial
    q = (math.sqrt(3) / 3 * x - 1 / 3 * y) / size
    r = (2 / 3 * y) / size
    return cube_round(q, r)


def cube_round(qf: float, rf: float) -> Axial:
    # axial -> cube
    xf = qf
    zf = rf
    yf = -xf - zf

    rx, ry, rz = round(xf), round(yf), round(zf)

    x_diff = abs(rx - xf)
    y_diff = abs(ry - yf)
    z_diff = abs(rz - zf)

    if x_diff > y_diff and x_diff > z_diff:
        rx = -ry - rz
    elif y_diff > z_diff:
        ry = -rx - rz
    else:
        rz = -rx - ry

    return int(rx), int(rz)


def build_nx(data: Dict[str, Any]) -> nx.Graph:
    G = nx.Graph()
    for nid, meta in data["nodes"].items():
        G.add_node(nid, kind=meta.get("kind", "region"), colors=tuple(meta.get("colors", [])))
    for a, neis in data["edges"].items():
        for b in neis:
            if a != b:
                G.add_edge(a, b)
    return G


def category_palette(categories: List[str]) -> Dict[str, Tuple[float, float, float]]:
    cats = sorted(set(categories))
    n = len(cats)
    cmap = cm.get_cmap("tab20" if n <= 20 else "hsv", n)
    return {c: tuple(map(float, cmap(i)[:3])) for i, c in enumerate(cats)}


def blend(cols: List[Tuple[float, float, float]]) -> Tuple[float, float, float]:
    if not cols:
        return (0.65, 0.65, 0.65)  # untagged
    return (sum(c[0] for c in cols) / len(cols),
            sum(c[1] for c in cols) / len(cols),
            sum(c[2] for c in cols) / len(cols))


def make_hex_world(
    data: Dict[str, Any],
    pos: Dict[str, Tuple[float, float]],
    *,
    seed: Optional[int] = None,
    hex_size: float = 1.0,
    margin: int = 18,
    # region sizes (how many hexes each region wants)
    base_region_area: int = 18,
    nucleus_area: int = 6,
    area_jitter: int = 6,
    enforce_edges: bool = True,
) -> Dict[str, Any]:
    """
    Returns:
      {
        "owner": { (q,r): node_id },  # only land cells claimed; missing => ocean
        "seed_hex": { node_id: (q,r) },
        "hex_size": float
      }
    """
    if seed is None:
        seed = int(data.get("seed", 0) or 0)
    rng = random.Random(seed)

    G = build_nx(data)

    # collect categories for palette
    all_cats = []
    colorset: Dict[str, Set[str]] = {}
    for nid, d in G.nodes(data=True):
        cs = set(d.get("colors", ()))
        colorset[nid] = cs
        all_cats.extend(list(cs))

    # snap each node to a seed hex
    seed_hex: Dict[str, Axial] = {}
    used: Set[Axial] = set()
    for nid, (x, y) in pos.items():
        a = world_to_axial(x, y, hex_size)
        # avoid collisions by spiraling outward
        if a in used:
            q, r = a
            for rad in range(1, 25):
                ring = []
                cur = (q + HEX_DIRS[4][0] * rad, r + HEX_DIRS[4][1] * rad)
                for dir_i in range(6):
                    for _ in range(rad):
                        ring.append(cur)
                        dq, dr = HEX_DIRS[dir_i]
                        cur = (cur[0] + dq, cur[1] + dr)
                rng.shuffle(ring)
                found = next((h for h in ring if h not in used), None)
                if found is not None:
                    a = found
                    break
        used.add(a)
        seed_hex[nid] = a

    # bounding box (axial) for a finite world to fill into
    qs = [q for q, _ in seed_hex.values()]
    rs = [r for _, r in seed_hex.values()]
    qmin, qmax = min(qs) - margin, max(qs) + margin
    rmin, rmax = min(rs) - margin, max(rs) + margin

    def in_bounds(a: Axial) -> bool:
        q, r = a
        return (qmin <= q <= qmax) and (rmin <= r <= rmax)

    # target areas per node
    target_area: Dict[str, int] = {}
    for nid, d in G.nodes(data=True):
        if d.get("kind") == "nucleus":
            target_area[nid] = nucleus_area
        else:
            target_area[nid] = max(6, base_region_area + rng.randint(-area_jitter, area_jitter))

    # ownership map: axial -> node_id
    owner: Dict[Axial, str] = {}

    # helper: is it legal for nid to claim hex a, given current neighbors?
    def legal_claim(nid: str, a: Axial) -> bool:
        myc = colorset[nid]
        for nb in axial_neighbors(a):
            if nb in owner:
                other = owner[nb]
                if colorset[other].isdisjoint(myc):
                    return False
        return True

    # multi-source growth using priority queue:
    # priority = distance-from-seed + small noise (more organic)
    pq: List[Tuple[float, str, Axial]] = []
    for nid, a0 in seed_hex.items():
        if in_bounds(a0) and legal_claim(nid, a0):
            owner[a0] = nid
        heapq.heappush(pq, (0.0, nid, a0))

    area_count = collections.Counter(owner.values())

    while pq:
        pr, nid, a = heapq.heappop(pq)

        if area_count[nid] >= target_area[nid]:
            continue

        for nb in axial_neighbors(a):
            if not in_bounds(nb):
                continue
            if nb in owner:
                continue

            # do not allow illegal adjacency (disjoint colors touch)
            if not legal_claim(nid, nb):
                continue

            # claim
            owner[nb] = nid
            area_count[nid] += 1

            # priority: radial growth from seed
            sx, sy = seed_hex[nid]
            dq = nb[0] - sx
            dr = nb[1] - sy
            dist = (abs(dq) + abs(dr) + abs(dq + dr)) / 2.0  # hex distance
            noise = rng.random() * 0.25
            heapq.heappush(pq, (dist + noise, nid, nb))

    # --- optional: enforce required adjacencies by carving a small corridor ---
    if enforce_edges:
        # quick touch check
        def touches(a_id: str, b_id: str) -> bool:
            cells_a = [h for h, o in owner.items() if o == a_id]
            bs = set(h for h, o in owner.items() if o == b_id)
            for h in cells_a:
                for nb in axial_neighbors(h):
                    if nb in bs:
                        return True
            return False

        # A* through unowned cells to connect two regions (cheap)
        def astar_connect(a_id: str, b_id: str, max_steps: int = 240) -> None:
            if touches(a_id, b_id):
                return

            # frontier starts from all cells of a_id
            start_cells = [h for h, o in owner.items() if o == a_id]
            goal_cells = set(h for h, o in owner.items() if o == b_id)
            if not start_cells or not goal_cells:
                return

            # heuristic: hex distance to nearest goal seed
            bseed = seed_hex[b_id]

            def h_cost(x: Axial) -> float:
                dq = x[0] - bseed[0]
                dr = x[1] - bseed[1]
                return (abs(dq) + abs(dr) + abs(dq + dr)) / 2.0

            openh = []
            came: Dict[Axial, Optional[Axial]] = {}
            gscore: Dict[Axial, float] = {}

            for s in start_cells:
                came[s] = None
                gscore[s] = 0.0
                heapq.heappush(openh, (h_cost(s), s))

            visited = 0
            best_goal: Optional[Axial] = None

            while openh and visited < max_steps:
                _, cur = heapq.heappop(openh)
                visited += 1

                # reached adjacency to b_id
                if cur in goal_cells:
                    best_goal = cur
                    break
                for nb in axial_neighbors(cur):
                    if not in_bounds(nb):
                        continue
                    # allow travel through unowned cells or own cells
                    if nb in owner and owner[nb] not in (a_id, b_id):
                        continue

                    # if we would claim nb for a_id, ensure legality
                    if nb not in owner and not legal_claim(a_id, nb):
                        continue

                    tentative = gscore[cur] + (0.8 if nb not in owner else 0.0)
                    if tentative < gscore.get(nb, 1e9):
                        came[nb] = cur
                        gscore[nb] = tentative
                        heapq.heappush(openh, (tentative + h_cost(nb), nb))

            if best_goal is None:
                return

            # reconstruct path from best_goal back to any start
            path = []
            cur = best_goal
            while cur is not None:
                path.append(cur)
                cur = came.get(cur)
            path.reverse()

            # claim unowned path cells for a_id
            for h in path:
                if h not in owner:
                    if legal_claim(a_id, h):
                        owner[h] = a_id

        # Enforce edges only between nodes that share colors (should already be true)
        for a_id, b_id in G.edges():
            if colorset[a_id].isdisjoint(colorset[b_id]):
                continue
            if not touches(a_id, b_id):
                astar_connect(a_id, b_id)

    return {"owner": owner, "seed_hex": seed_hex, "hex_size": hex_size}


def render_hex_world(world: Dict[str, Any], data: Dict[str, Any], *, figsize=(14, 10)) -> None:
    owner: Dict[Axial, str] = world["owner"]
    seed_hex: Dict[str, Axial] = world["seed_hex"]
    size: float = world["hex_size"]

    # palette
    cats = set()
    for meta in data["nodes"].values():
        for c in meta.get("colors", []):
            cats.add(c)
    pal = category_palette(list(cats))

    # node -> blended color
    node_color: Dict[str, Tuple[float, float, float]] = {}
    for nid, meta in data["nodes"].items():
        cols = meta.get("colors", [])
        node_color[nid] = blend([pal[c] for c in cols if c in pal])

    def hex_poly(cx: float, cy: float) -> np.ndarray:
        pts = []
        for i in range(6):
            ang = math.radians(60 * i - 30)
            pts.append((cx + size * math.cos(ang), cy + size * math.sin(ang)))
        return np.array(pts)

    plt.figure(figsize=figsize)

    # draw land hexes
    for (q, r), nid in owner.items():
        cx, cy = axial_to_world((q, r), size)
        poly = hex_poly(cx, cy)
        plt.fill(poly[:, 0], poly[:, 1], color=node_color.get(nid, (0.5, 0.5, 0.5)), alpha=0.95)
        plt.plot(poly[:, 0], poly[:, 1], color=(0, 0, 0), alpha=0.15, linewidth=0.5)

    # draw nuclei markers + region seed markers
    for nid, (q, r) in seed_hex.items():
        cx, cy = axial_to_world((q, r), size)
        kind = data["nodes"][nid].get("kind", "region")
        if kind == "nucleus":
            plt.scatter([cx], [cy], marker="s", s=140, edgecolors="black", linewidths=1.5, color=node_color[nid], zorder=5)
        else:
            plt.scatter([cx], [cy], marker="o", s=55, edgecolors="black", linewidths=0.8, color="white", zorder=5)
            plt.text(cx, cy, nid, fontsize=7, ha="center", va="center", zorder=6)

    plt.axis("equal")
    plt.axis("off")
    plt.tight_layout()
    plt.show()
