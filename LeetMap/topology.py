from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, Set, FrozenSet, List, Optional
import collections
import datetime
import random


@dataclass(frozen=True)
class Node:
    id: str
    colors: FrozenSet[str]   # category set (commutative)
    kind: str                # "region" or "nucleus"


class AdjacencyBuilder:
    """
    Builds an abstract adjacency graph for region-nodes (primary notes) and
    nucleus-nodes (one per category) with degree cap, conciseness, and valence.

    Persist AFTER building:
      - nodes[id] -> (colors, kind)
      - adj[id] -> set(neighbor_ids)
    Discard the rest.
    """

    def __init__(
        self,
        categories: List[str],
        # how many edges a node can have, max degree
        cap: int = 5,
        # strength/valence params:
        gamma: float = 0.9,   # strength decay per step away from nucleus (0<gamma<1)
        delta: float = 0.5,   # dilution penalty for multi-color nodes (0..1)
        # selection params:
        lam: float = 1.0,     # edge "price": higher -> fewer edges (more concise)
        rho: float = 0.5,     # hub-avoidance (penalize saturated nodes)
        p: float = 2.0,       # hub penalty exponent
        seed: Optional[int] = None,
    ):
        self.cap = cap
        self.gamma = gamma
        self.delta = delta
        self.lam = lam
        self.rho = rho
        self.p = p

        if seed is None:
            seed = int(datetime.datetime.utcnow().date().strftime("%Y%m%d"))
        self.seed = seed
        self.rng = random.Random(seed)

        self.nodes: Dict[str, Node] = {}
        self.adj: Dict[str, Set[str]] = collections.defaultdict(set)

        self.categories = list(categories)
        for c in self.categories:
            self._add_node(Node(self._nucleus_id(c), frozenset([c]), "nucleus"))

    @staticmethod
    def _nucleus_id(color: str) -> str:
        return f"NUC:{color}"

    def _add_node(self, node: Node) -> None:
        if node.id in self.nodes:
            raise ValueError(f"duplicate node id: {node.id}")
        self.nodes[node.id] = node
        self.adj[node.id]  # ensure exists

    def degree(self, node_id: str) -> int:
        return len(self.adj[node_id])

    def _can_add_edge(self, a: str, b: str) -> bool:
        if a == b:
            return False
        if b in self.adj[a]:
            return False
        return (self.degree(a) < self.cap) and (self.degree(b) < self.cap)

    def _add_edge(self, a: str, b: str) -> bool:
        if not self._can_add_edge(a, b):
            return False
        self.adj[a].add(b)
        self.adj[b].add(a)
        return True

    # ---------- strength model ----------

    def _color_distances(self, color: str) -> Dict[str, int]:
        """
        BFS distances from nucleus(color) within the induced subgraph of nodes that contain color.
        """
        start = self._nucleus_id(color)
        if start not in self.nodes:
            return {}

        allowed = {nid for nid, n in self.nodes.items() if color in n.colors}
        if start not in allowed:
            allowed.add(start)

        dist: Dict[str, int] = {start: 0}
        q = collections.deque([start])

        while q:
            u = q.popleft()
            for v in self.adj[u]:
                if v not in allowed:
                    continue
                if v not in dist:
                    dist[v] = dist[u] + 1
                    q.append(v)
        return dist

    def _strength(
        self,
        node_id: str,
        color: str,
        dist_cache: Dict[str, Dict[str, int]],
    ) -> float:
        n = self.nodes[node_id]
        if color not in n.colors:
            return 0.0

        if color not in dist_cache:
            dist_cache[color] = self._color_distances(color)

        d = dist_cache[color].get(node_id)
        if d is None:
            # disconnected from nucleus in this color-subgraph => extremely weak
            d = 999

        base = self.gamma ** d
        dilution = (len(n.colors) ** self.delta) if len(n.colors) > 0 else 1.0
        return base / dilution

    # ---------- building ----------

    def add_region(self, region_id: str, colors: Set[str]) -> None:
        colors_fs = frozenset(colors)
        if len(colors_fs) > self.cap:
            raise ValueError(
                f"{region_id} has {len(colors_fs)} colors > degree cap {self.cap}; "
                f"cannot guarantee direct cover."
            )

        self._add_node(Node(region_id, colors_fs, "region"))

        # 0-color: keep as its own archipelago component (simple prototype behavior)
        if not colors_fs:
            zeros = [
                nid for nid, n in self.nodes.items()
                if (not n.colors) and nid != region_id and self.degree(nid) < self.cap
            ]
            self.rng.shuffle(zeros)
            for u in zeros:
                if self._add_edge(region_id, u):
                    return
            return

        uncovered = set(colors_fs)
        dist_cache: Dict[str, Dict[str, int]] = {}

        # Greedy "cover uncovered colors" by picking neighbors that maximize:
        # gain (strength sum over newly covered colors) / cost (edge price + hub penalty)
        while uncovered and self.degree(region_id) < self.cap:
            candidates = [
                u for u, n in self.nodes.items()
                if u != region_id
                and self.degree(u) < self.cap
                and (n.colors & uncovered)
            ]
            if not candidates:
                break

            best_u = None
            best_score = -1.0

            for u in candidates:
                gain = sum(self._strength(u, c, dist_cache) for c in (uncovered & set(self.nodes[u].colors)))
                cost = self.lam + self.rho * ((self.degree(u) / self.cap) ** self.p)
                score = gain / cost if cost > 0 else gain

                if score > best_score:
                    best_score = score
                    best_u = u

            if best_u is None:
                break

            if not self._add_edge(region_id, best_u):
                break

            uncovered -= set(self.nodes[best_u].colors)

        # Fallback: for any remaining uncovered color, connect to the strongest available node that has it
        for c in list(uncovered):
            options = [
                u for u, n in self.nodes.items()
                if u != region_id and c in n.colors and self.degree(u) < self.cap
            ]
            if not options:
                raise RuntimeError(f"Cannot connect {region_id} to color '{c}' without breaking degree cap.")

            best = max(options, key=lambda u: self._strength(u, c, dist_cache))
            if not self._add_edge(region_id, best):
                raise RuntimeError(f"Fallback edge failed: {region_id} - {best}")

    def densify(self, max_hops: int = 3) -> None:
        """
        Optional: add extra edges until nodes hit cap or no valid "local" edges exist.
        Only connects nodes that share at least one color and are within max_hops in current graph.
        """
        def bfs_within(start: str, depth: int) -> Dict[str, int]:
            dist = {start: 0}
            q = collections.deque([start])
            while q:
                u = q.popleft()
                if dist[u] >= depth:
                    continue
                for v in self.adj[u]:
                    if v not in dist:
                        dist[v] = dist[u] + 1
                        q.append(v)
            return dist

        changed = True
        while changed:
            changed = False
            node_ids = list(self.nodes.keys())
            self.rng.shuffle(node_ids)

            for a in node_ids:
                if self.degree(a) >= self.cap:
                    continue

                da = bfs_within(a, max_hops)
                best_b = None
                best_score = -1.0
                dist_cache: Dict[str, Dict[str, int]] = {}

                for b, d in da.items():
                    if b == a or d == 0:
                        continue
                    if b in self.adj[a]:
                        continue
                    if self.degree(b) >= self.cap:
                        continue

                    common = self.nodes[a].colors & self.nodes[b].colors
                    if not common:
                        continue

                    # Score: more common colors + stronger valence + prefer closer in graph
                    s = 0.0
                    for c in common:
                        s += min(self._strength(a, c, dist_cache), self._strength(b, c, dist_cache))
                    s += 0.2 * len(common)
                    s += 0.1 * (max_hops - d)

                    if s > best_score:
                        best_score = s
                        best_b = b

                if best_b is not None and self._add_edge(a, best_b):
                    changed = True

    def export(self) -> Dict[str, object]:
        return {
            "seed": self.seed,
            "cap": self.cap,
            "nodes": {nid: {"colors": sorted(list(n.colors)), "kind": n.kind} for nid, n in self.nodes.items()},
            "edges": {nid: sorted(list(neis)) for nid, neis in self.adj.items()},
        }


# ------------------ example usage ------------------
# --- main section / example usage (assumes AdjacencyBuilder class above is already defined) ---

if __name__ == "__main__":
    # More categories, with some "island groups" that never overlap with the main set
    categories = [
        # main “continent cluster”
        "algorithms", "math", "systems", "security", "finance",
        # island cluster 1 (only overlaps with itself)
        "graphics", "music",
        # island cluster 2 (only overlaps with itself)
        "linguistics", "history",
        # island cluster 3 (standalone)
        "biology",
    ]

    # 30 regions (primary-note regions)
    # - Regions 1–18 overlap heavily among the main categories
    # - Regions 21–26 are an island group (graphics/music only)
    # - Regions 27–29 are an island group (linguistics/history only)
    # - Region 30 is a standalone continent (biology)
    # - Regions 19–20 are 0-color “untagged” islands
    regions = [
        ("R01", {"algorithms"}),
        ("R02", {"algorithms"}),
        ("R03", {"math"}),
        ("R04", {"systems"}),
        ("R05", {"security"}),
        ("R06", {"finance"}),

        ("R07", {"algorithms", "math"}),
        ("R08", {"algorithms", "systems"}),
        ("R09", {"math", "systems"}),
        ("R10", {"systems", "security"}),
        ("R11", {"security", "finance"}),
        ("R12", {"algorithms", "security"}),
        ("R13", {"math", "finance"}),
        ("R14", {"algorithms", "math", "systems"}),
        ("R15", {"algorithms", "systems", "security"}),
        ("R16", {"math", "systems", "finance"}),
        ("R17", {"algorithms", "math", "security"}),
        ("R18", {"algorithms", "finance"}),

        ("R19", set()),  # 0-color
        ("R20", set()),  # 0-color

        # graphics/music island group (no overlap with main)
        ("R21", {"graphics"}),
        ("R22", {"music"}),
        ("R23", {"graphics", "music"}),
        ("R24", {"graphics", "music"}),
        ("R25", {"graphics"}),
        ("R26", {"music"}),

        # linguistics/history island group (no overlap with main)
        ("R27", {"linguistics"}),
        ("R28", {"history"}),
        ("R29", {"linguistics", "history"}),

        # biology standalone
        ("R30", {"biology"}),
    ]

    b = AdjacencyBuilder(categories)  # default seed = UTC YYYYMMDD, cap=5

    # staged add: 0-color, then 1-color, then 2-color, ...
    max_k = max(len(cs) for _, cs in regions)
    for k in range(max_k + 1):
        batch = [(rid, cs) for rid, cs in regions if len(cs) == k]
        b.rng.shuffle(batch)  # daily seed influences order => topology shifts day-to-day
        for rid, cs in batch:
            b.add_region(rid, cs)

    # optional: densify with extra "local" edges up to degree cap
    # b.densify(max_hops=3)

    data = b.export()

    # Print degrees + adjacency
    print(f"seed={data['seed']}  cap={data['cap']}")
    for nid in sorted(data["edges"].keys()):
        neis = data["edges"][nid]
        print(f"{nid:12s} deg={len(neis)} -> {neis}")

    # Quick sanity check: for each category, nodes containing it should be connected to its nucleus
    def check_category_connected(builder: AdjacencyBuilder) -> None:
        for c in categories:
            nuc = builder._nucleus_id(c)
            nodes_with_c = {nid for nid, n in builder.nodes.items() if c in n.colors}
            if nuc not in nodes_with_c:
                continue  # shouldn't happen, but ok
            if len(nodes_with_c) <= 1:
                continue  # trivially connected

            seen = set()
            stack = [nuc]
            while stack:
                u = stack.pop()
                if u in seen:
                    continue
                seen.add(u)
                for v in builder.adj[u]:
                    if v in nodes_with_c and v not in seen:
                        stack.append(v)

            if nodes_with_c - seen:
                missing = sorted(list(nodes_with_c - seen))
                raise RuntimeError(f"Category '{c}' is disconnected; unreachable: {missing}")

        print("OK: each category-subgraph is connected (to its nucleus).")

    check_category_connected(b)
    from graphvis import plot_graph
    from embedding import embed_positions


    pos = embed_positions(data, continent_spacing=12.0, disjoint_min_sep=3.2)

    plot_graph(data, pos=pos, show_color_sets=True)      # clean
    # plot_graph(data, show_color_sets=True)     # shows each node's category set too