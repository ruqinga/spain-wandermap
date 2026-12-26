"""Detailed statues for close views: carves each work in sculpt.py and writes carved/<name>.bin.

python madrid-palace/statues.py [name ...]      needs bpy, numpy, scikit-image, scipy
File: uint32 vertices, uint32 triangles, float32 scale, then int16 xyz + int16 pad, int8 normal + uint8 occlusion, uint16 indices; gzipped.
"""
import gzip, os, struct, sys
from concurrent.futures import ProcessPoolExecutor
from multiprocessing import get_context
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import sculpt
FINE = {'horse':95000, 'conchas':110000, 'lion':60000}
def make(name):
    import bpy
    from mathutils.bvhtree import BVHTree
    from scipy.spatial import cKDTree
    v, f, cut = sculpt.load(name); bpy.ops.wm.read_factory_settings(use_empty=True); parts = []
    for g, count in ((f[:cut], FINE.get(name, 62000)), (f[cut:], 32000)):
        if not len(g): continue
        ids, g = np.unique(g, return_inverse=True); me = bpy.data.meshes.new(name); me.from_pydata(v[ids].tolist(), [], g.reshape(-1, 3).tolist()); ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
        d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, count/len(g)); bpy.ops.object.modifier_apply(modifier='d'); me = ob.data; me.validate(); ob.select_set(False)
        P = np.empty(len(me.vertices)*3, np.float32); me.vertices.foreach_get('co', P); own = np.empty_like(P); me.vertices.foreach_get('normal', own); T = np.empty(len(me.polygons)*3, np.int32); me.loops.foreach_get('vertex_index', T); parts.append((P.reshape(-1, 3), own.reshape(-1, 3), T.reshape(-1, 3)))
    T = np.concatenate([q[2]+sum(len(k[0]) for k in parts[:i]) for i, q in enumerate(parts)]); P = np.concatenate([q[0] for q in parts]); own = np.concatenate([q[1] for q in parts])
    n = np.zeros_like(v); c = np.cross(v[f[:, 1]]-v[f[:, 0]], v[f[:, 2]]-v[f[:, 0]]); [np.add.at(n, f[:, k], c) for k in range(3)]; n /= np.linalg.norm(n, axis=1, keepdims=True)+1e-12
    near = cKDTree(v).query(P, k=4)[1]; own[np.linalg.norm(own, axis=1) < .5] = (0, 0, 1)
    near = n[near]; N = (near*((near*own[:, None]).sum(2, keepdims=True) > .2)).sum(1)+own*.05; N /= np.linalg.norm(N, axis=1, keepdims=True)+1e-12          # normals of the full carving, same side only
    # occlusion: cosine-weighted rays against the full carving, short reach for creases and long reach for hollows
    bvh = BVHTree.FromPolygons(v.tolist(), f.tolist()); H = float(v[:, 2].max()); K = 20; far = .3*H; ao = np.empty(len(P))
    i = np.arange(K)+.5; rr = np.sqrt(i/K); th = i*2.39996; hemi = np.stack([rr*np.cos(th), rr*np.sin(th), np.sqrt(1-i/K)], 1)
    up = np.where(np.abs(N[:, 2:]) < .9, [[0, 0, 1.]], [[1., 0, 0]]); X = np.cross(up, N); X /= np.linalg.norm(X, axis=1, keepdims=True); Y = np.cross(N, X)
    for j in range(len(P)):
        o = P[j]+N[j]*.004*H; s = 0
        for q in (hemi@np.stack([X[j], Y[j], N[j]])).tolist(): h = bvh.ray_cast(o, q, far)[3]; s += 1 if h is None else (h/far)**.6
        ao[j] = s/K
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
    for _ in range(2): s = ao.copy(); c = np.ones(len(ao)); np.add.at(s, e[:, 0], ao[e[:, 1]]); np.add.at(c, e[:, 0], 1); ao = np.maximum(ao, s/c) if _ == 0 else (ao+s/c)/2      # no single dark points
    ao = .16+.84*ao**1.3; order = np.unique(T.ravel(), return_index=True); remap = np.empty(len(P), np.int32); seq = order[0][np.argsort(order[1])]; remap[seq] = np.arange(len(seq)); P, N, ao, T = P[seq], N[seq], ao[seq], remap[T]
    assert len(P) < 65536, (name, len(P)); sc = float(np.abs(P).max())
    pos = np.zeros((len(P), 4), np.int16); pos[:, :3] = np.round(np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1)/sc*32767); nor = np.stack([N[:, 0], N[:, 2], -N[:, 1]], 1)
    out = gzip.compress(struct.pack('<IIf', len(P), len(T), sc)+pos.tobytes()+np.round(nor*127).astype(np.int8).tobytes()+np.zeros(-len(P)*3 % 4, np.int8).tobytes()+np.clip(ao*255, 0, 255).astype(np.uint8).tobytes()+np.zeros(-len(P) % 4, np.uint8).tobytes()+T.astype(np.uint16).tobytes(), 9)
    os.makedirs(HERE+'/carved', exist_ok=True); open(f'{HERE}/carved/{name}.bin', 'wb').write(out); return name, len(P), len(T), len(out)
if __name__ == '__main__':
    with ProcessPoolExecutor(4, get_context('spawn')) as pool:
        for r in pool.map(make, sys.argv[1:] or sculpt.WORKS): print(*r, flush=True)
