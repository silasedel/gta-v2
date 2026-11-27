"""Patch a published build's district grid: the airport's name only covers the airport.

The district raster (tools/osm/districts.py) let unnamed cells (the glades marsh counts as water there) take their label by
flood fill from the neighbors, so 'Miami International Airport' spread ~1.5 km west over the Everglades and the HUD named
the swamp around (-2600, 1200) after the airport. districts.py is fixed for the next map build; this applies the same
rule to an existing build without a full rebuild: airport cells outside the airport circle (layout r + 64 m) take the
nearest non-airport land place (distance / radius), names.json centroids are recomputed for the names that changed,
and public/assets/miami/world.json (the manifest the game loads) gets the new grid offsets.

Usage: python3 tools/v2/map3/fix_airport_district.py public/assets/miami/<build>
"""

import json
import pathlib
import sys
import zlib

import numpy as np

KEEP_KINDS = ("district", "town", "region")


def read_rows(blob, h, w):
    counts = np.frombuffer(blob[: h * 4], np.uint32)
    out = np.zeros((h, w), np.uint8)
    p = h * 4
    for j in range(h):
        c = 0
        for _ in range(int(counts[j])):
            v = blob[p]
            n = blob[p + 1] | (blob[p + 2] << 8)
            p += 3
            out[j, c : c + n] = v
            c += n
    return out


def write_rows(a):
    h, w = a.shape
    counts = []
    runs = bytearray()
    total = 0
    for j in range(h):
        row = a[j]
        edges = np.flatnonzero(np.diff(row.astype(np.int16))) + 1
        starts = np.concatenate(([0], edges))
        ends = np.concatenate((edges, [w]))
        counts.append(len(starts))
        total += len(starts)
        for s, e in zip(starts, ends):
            n = int(e - s)
            runs += bytes((int(row[s]), n & 255, n >> 8))
    raw = np.array(counts, np.uint32).tobytes() + bytes(runs)
    return raw, total


def main(build):
    b = pathlib.Path(build)
    man = json.loads((b / "manifest.json").read_text())
    grid = bytearray((b / "grid.bin").read_bytes())
    names = man["districts"]
    layout = json.loads(pathlib.Path("public/assets/world/layout.json").read_text())
    places = layout["places"]
    g = next(x for x in man["grids"] if x["name"] == "district")
    old = bytes(grid[g["offset"] : g["offset"] + g["length"]])
    lab = read_rows(zlib.decompress(old), g["h"], g["w"]).copy()
    xs = g["x0"] + (np.arange(g["w"]) + 0.5) * g["res"]
    zs = g["z0"] + (np.arange(g["h"]) + 0.5) * g["res"]
    XX, ZZ = np.meshgrid(xs, zs)
    changed = set()
    for ap in [p for p in places if p["kind"] == "airport" and p["name"] in names]:
        aid = names.index(ap["name"])
        r = ap["r"] + 64
        stray = (lab == aid) & ((XX - ap["x"]) ** 2 + (ZZ - ap["z"]) ** 2 > r * r)
        if not stray.any():
            continue
        best = np.full(lab.shape, 1e18, np.float32)
        new = np.full(lab.shape, aid, np.uint8)
        for p in places:
            if p["kind"] not in KEEP_KINDS or p["name"] not in names:
                continue
            d2 = ((XX - p["x"]) ** 2 + (ZZ - p["z"]) ** 2) / max(1.0, float(p["r"])) ** 2
            m = stray & (d2 < best)
            new[m] = names.index(p["name"])
            best[m] = d2[m]
        moved = {names[int(v)]: int((new[stray] == v).sum()) for v in np.unique(new[stray])}
        print(ap["name"], "cells moved:", moved)
        lab[stray] = new[stray]
        changed |= {ap["name"], *moved}
    if not changed:
        print("nothing to fix")
        return
    raw, runs = write_rows(lab)
    comp = zlib.compress(raw, 9)
    delta = len(comp) - g["length"]
    grid[g["offset"] : g["offset"] + g["length"]] = comp
    for x in man["grids"]:
        if x["offset"] > g["offset"]:
            x["offset"] += delta
    g["length"] = len(comp)
    g["rawLength"] = len(raw)
    g["runs"] = runs
    man["stats"]["bytes"]["grid.bin"] = len(grid)
    (b / "grid.bin").write_bytes(bytes(grid))
    (b / "manifest.json").write_text(json.dumps(man, separators=(",", ":")))
    # the game reads public/assets/miami/world.json (the live build's manifest copy): keep it in step
    world = b.parent / "world.json"
    if world.exists() and json.loads(world.read_text()).get("build") == man.get("build"):
        world.write_text(json.dumps(man, separators=(",", ":")))
        print("world.json updated")
    nj = json.loads((b / "names.json").read_text())
    for n in changed:
        jj, ii = np.nonzero(lab == names.index(n))
        if len(ii):
            nj["districts"][n] = {
                "x": round(g["x0"] + (ii.mean() + 0.5) * 8, 1),
                "z": round(g["z0"] + (jj.mean() + 0.5) * 8, 1),
                "cells": int(len(ii)),
            }
    (b / "names.json").write_text(json.dumps(nj, separators=(",", ":")))
    print("district grid patched,", len(old), "->", len(comp), "bytes")


main(sys.argv[1])
