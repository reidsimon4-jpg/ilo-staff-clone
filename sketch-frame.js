// A sketch of how a building would be framed in C89 light gauge steel, drawn from its walls, floors and roof.
// Pure geometry (no DOM, no network): metres, Z up. It shows WHERE members usually go. It is not a design, has no
// weights or prices, and is never sent anywhere: the real frame comes from Infinity Framer and an engineer.
(function (root) {
    'use strict';
    var STUD = 0.6, TRUSS = 0.6, NOG_MAX = 1.35, FLOOR_DEPTH = 0.4, MAX_MEMBERS = 20000;
    // Studs, trusses and joists at 600 mm; noggin rows no more than 1.35 m apart; floor trusses 400 mm deep: Framer's usual layout.

    // mesh = {p: [x,y,z,...], i: [a,b,c,...]}
    function heightField(mesh) { // -> (x, y) => [lowest, highest] z of the mesh over that plan point, or null
        var p = mesh.p, t = [], i;
        for (i = 0; i < mesh.i.length; i += 3) {
            var a = mesh.i[i] * 3, b = mesh.i[i + 1] * 3, c = mesh.i[i + 2] * 3;
            var d = (p[b + 1] - p[c + 1]) * (p[a] - p[c]) + (p[c] - p[b]) * (p[a + 1] - p[c + 1]);
            if (Math.abs(d) > 1e-6) t.push([a, b, c, d]);
        }
        return function (x, y) {
            var lo = Infinity, hi = -Infinity;
            for (var k = 0; k < t.length; k++) {
                var a = t[k][0], b = t[k][1], c = t[k][2], d = t[k][3];
                var u = ((p[b + 1] - p[c + 1]) * (x - p[c]) + (p[c] - p[b]) * (y - p[c + 1])) / d;
                var v = ((p[c + 1] - p[a + 1]) * (x - p[c]) + (p[a] - p[c]) * (y - p[c + 1])) / d, w = 1 - u - v;
                if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
                var z = u * p[a + 2] + v * p[b + 2] + w * p[c + 2];
                if (z < lo) lo = z; if (z > hi) hi = z;
            }
            return hi === -Infinity ? null : [lo, hi];
        };
    }

    // Tightest plan rectangle around the mesh, along one of its own edges. u = long side.
    function planBox(mesh) {
        var p = mesh.p, seen = {}, best = null, i, k;
        var tryDir = function (dx, dy) {
            var n = Math.hypot(dx, dy); if (n < 0.02) return;
            var a = Math.atan2(dy, dx); a = ((a % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
            var key = Math.round(a * 2000) % 3142; if (seen[key]) return; seen[key] = 1;
            var ux = Math.cos(a), uy = Math.sin(a), s0 = Infinity, s1 = -Infinity, t0 = Infinity, t1 = -Infinity;
            for (var j = 0; j < p.length; j += 3) {
                var s = p[j] * ux + p[j + 1] * uy, t = -p[j] * uy + p[j + 1] * ux;
                if (s < s0) s0 = s; if (s > s1) s1 = s; if (t < t0) t0 = t; if (t > t1) t1 = t;
            }
            var area = (s1 - s0) * (t1 - t0);
            if (!best || area < best.area - 1e-6) best = { area: area, ux: ux, uy: uy, s0: s0, s1: s1, t0: t0, t1: t1 };
        };
        tryDir(1, 0);
        for (i = 0; i < mesh.i.length && Object.keys(seen).length < 60; i += 3) for (k = 0; k < 3; k++) {
            var a = mesh.i[i + k] * 3, b = mesh.i[i + (k + 1) % 3] * 3;
            tryDir(p[b] - p[a], p[b + 1] - p[a + 1]);
        }
        if (best.t1 - best.t0 > best.s1 - best.s0) best = { ux: -best.uy, uy: best.ux, s0: best.t0, s1: best.t1, t0: -best.s1, t1: -best.s0 };
        var z0 = Infinity, z1 = -Infinity;
        for (i = 2; i < p.length; i += 3) { if (p[i] < z0) z0 = p[i]; if (p[i] > z1) z1 = p[i]; }
        best.z0 = z0; best.z1 = z1;
        best.at = function (s, t, z) { return [s * best.ux - t * best.uy, s * best.uy + t * best.ux, z]; };
        return best;
    }

    function stations(a, b, step) { // both ends, then every `step` from a
        var out = [a]; for (var s = a + step; s < b - 0.1; s += step) out.push(s);
        out.push(b); return out;
    }
    function seg(kind, a, b, n) { return { kind: kind, a: a, b: b, n: n }; } // n = across the frame (the 89 mm web direction)

    function frameWall(wall, openings) {
        var b = planBox(wall), L = b.s1 - b.s0, out = [];
        if (L < 0.3 || b.z1 - b.z0 < 0.5 || b.t1 - b.t0 > 0.8) return out;
        var mid = (b.t0 + b.t1) / 2, n = [-b.uy, b.ux, 0], top = heightField(wall), e = 0.02;
        var topAt = function (s) { var h = top.apply(null, b.at(Math.min(b.s1 - e, Math.max(b.s0 + e, s)), mid, 0)); return h ? h[1] : b.z1; };
        var P = function (s, z) { return b.at(s, mid, z); };
        var holes = (openings || []).map(function (o) {
            var s0 = Infinity, s1 = -Infinity, z0 = Infinity, z1 = -Infinity;
            for (var i = 0; i < o.p.length; i += 3) {
                var s = o.p[i] * b.ux + o.p[i + 1] * b.uy;
                s0 = Math.min(s0, s); s1 = Math.max(s1, s); z0 = Math.min(z0, o.p[i + 2]); z1 = Math.max(z1, o.p[i + 2]);
            }
            return { s0: Math.max(s0, b.s0), s1: Math.min(s1, b.s1), z0: Math.max(z0, b.z0), z1: Math.min(z1, b.z1) };
        }).filter(function (h) { return h.s1 - h.s0 > 0.2 && h.z1 - h.z0 > 0.2; });
        var S = stations(b.s0 + 0.02, b.s1 - 0.02, STUD);
        // The parts of a vertical (at s) or horizontal (at z) line that are not in an opening.
        var clear = function (lo, hi, cuts) {
            var parts = [[lo, hi]];
            cuts.forEach(function (c) { parts = parts.reduce(function (r, q) {
                if (c[1] <= q[0] || c[0] >= q[1]) r.push(q); else { if (c[0] > q[0]) r.push([q[0], c[0]]); if (c[1] < q[1]) r.push([c[1], q[1]]); }
                return r; }, []); });
            return parts.filter(function (q) { return q[1] - q[0] > 0.06; });
        };
        S.forEach(function (s) {
            clear(b.z0, topAt(s), holes.filter(function (h) { return s > h.s0 - 0.03 && s < h.s1 + 0.03; }).map(function (h) { return [h.z0, h.z1]; }))
                .forEach(function (q) { out.push(seg('stud', P(s, q[0]), P(s, q[1]), n)); });
        });
        for (var k = 1; k < S.length; k++) out.push(seg('track', P(S[k - 1], topAt(S[k - 1])), P(S[k], topAt(S[k])), n));
        clear(b.s0, b.s1, holes.filter(function (h) { return h.z0 < b.z0 + 0.1; }).map(function (h) { return [h.s0, h.s1]; }))
            .forEach(function (q) { out.push(seg('track', P(q[0], b.z0), P(q[1], b.z0), n)); });
        holes.forEach(function (h) {
            [h.s0 - 0.03, h.s1 + 0.03].forEach(function (s) { if (s > b.s0 && s < b.s1) out.push(seg('jamb', P(s, b.z0), P(s, topAt(s)), n)); });
            out.push(seg('lintel', P(h.s0, h.z1), P(h.s1, h.z1), n));
            if (h.z0 > b.z0 + 0.1) out.push(seg('sill', P(h.s0, h.z0), P(h.s1, h.z0), n));
        });
        var low = Math.min.apply(null, S.map(topAt)) - b.z0, rows = Math.max(1, Math.ceil(low / NOG_MAX) - 1);
        for (var r = 1; r <= rows; r++) {
            var z = b.z0 + low * r / (rows + 1);
            clear(b.s0, b.s1, holes.filter(function (h) { return z > h.z0 - 0.05 && z < h.z1 + 0.05; }).map(function (h) { return [h.s0, h.s1]; }))
                .forEach(function (q) { out.push(seg('noggin', P(q[0], z), P(q[1], z), n)); });
        }
        return out;
    }

    // Trusses across the short side of a roof or floor. The top chord follows the surface; `depth` = a flat truss of that depth.
    function trusses(mesh, kind, depth) {
        var b = planBox(mesh), top = heightField(mesh), out = [], span = b.t1 - b.t0, e = 0.03;
        if (span < 0.8) return out;
        var cells = Math.max(2, 2 * Math.round(span / 1.2)), n = [b.ux, b.uy, 0];
        stations(b.s0 + e, b.s1 - e, TRUSS).forEach(function (s) {
            var pts = [];
            for (var k = 0; k <= cells; k++) {
                var t = b.t0 + e + (span - 2 * e) * k / cells, q = b.at(s, t, 0), h = top(q[0], q[1]);
                pts.push(h ? { t: t, z: depth ? h[0] : h[1] } : null); // floor trusses hang under the slab
            }
            // Two roof slabs leave a small V gap along the ridge: carry both slopes up to where they meet.
            if (!depth) for (k = 2; k <= cells - 2; k++) if (pts[k] && pts[k - 2] && pts[k - 1] && pts[k + 1] && pts[k + 2]) {
                var meet = Math.min(2 * pts[k - 1].z - pts[k - 2].z, 2 * pts[k + 1].z - pts[k + 2].z);
                if (meet > pts[k].z && meet - pts[k].z < 0.6) pts[k].z = meet;
            }
            var have = pts.filter(Boolean); if (have.length < 2) return;
            var eave = Math.min.apply(null, have.map(function (q) { return q.z; }));
            var flat = depth || (Math.max.apply(null, have.map(function (q) { return q.z; })) - eave < 0.3 ? FLOOR_DEPTH : 0);
            var B = function (q) { return b.at(s, q.t, flat ? q.z - flat : eave); }, T = function (q) { return b.at(s, q.t, q.z); };
            for (k = 1; k <= cells; k++) {
                var a = pts[k - 1], c = pts[k]; if (!a || !c) continue;
                out.push(seg(kind + '-chord', T(a), T(c), n), seg(kind + '-chord', B(a), B(c), n), k % 2 ? seg(kind + '-web', B(a), T(c), n) : seg(kind + '-web', T(a), B(c), n));
            }
            if (flat && pts[0] && pts[cells]) out.push(seg(kind + '-web', B(pts[0]), T(pts[0]), n), seg(kind + '-web', B(pts[cells]), T(pts[cells]), n));
        });
        return out.filter(function (m) { return Math.hypot(m.a[0] - m.b[0], m.a[1] - m.b[1], m.a[2] - m.b[2]) > 0.05; });
    }

    // One roof often arrives as separate slopes: join them so each truss runs from eave to eave.
    function join(meshes) {
        var p = [], i = [];
        meshes.forEach(function (m) { var o = p.length / 3, k; for (k = 0; k < m.p.length; k++) p.push(m.p[k]); for (k = 0; k < m.i.length; k++) i.push(m.i[k] + o); });
        return { p: p, i: i };
    }

    // model = {walls: [{mesh, openings: [mesh]}], floors: [mesh], roofs: [[mesh, ...] per roof]}
    function sketch(model) {
        var out = [], add = function (m) { for (var k = 0; k < m.length && out.length < MAX_MEMBERS; k++) out.push(m[k]); };
        var base = Math.min.apply(null, model.walls.map(function (w) { return planBox(w.mesh).z0; }).concat(Infinity));
        model.walls.forEach(function (w) { add(frameWall(w.mesh, w.openings)); });
        model.floors.forEach(function (f) { if (planBox(f).z1 > base + 1.5) add(trusses(f, 'floor', FLOOR_DEPTH)); }); // not the ground slab
        model.roofs.forEach(function (r) { add(trusses(join(r), 'roof', 0)); });
        return { members: out, full: out.length < MAX_MEMBERS };
    }

    // Members as thin solid bars: 89 mm across the frame, 38 mm in it.
    function solids(members) {
        var P = new Float32Array(members.length * 24), I = new Uint32Array(members.length * 36), F = [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3];
        members.forEach(function (m, k) {
            var d = [m.b[0] - m.a[0], m.b[1] - m.a[1], m.b[2] - m.a[2]], L = Math.hypot(d[0], d[1], d[2]) || 1, n = m.n;
            var w = [(d[1] * n[2] - d[2] * n[1]) / L, (d[2] * n[0] - d[0] * n[2]) / L, (d[0] * n[1] - d[1] * n[0]) / L], o = k * 24;
            [m.a, m.b].forEach(function (e) { [-1, 1].forEach(function (x) { [-1, 1].forEach(function (y) { for (var c = 0; c < 3; c++) P[o++] = e[c] + n[c] * 0.0445 * x + w[c] * 0.019 * y; }); }); });
            for (var f = 0; f < 36; f++) I[k * 36 + f] = k * 8 + F[f];
        });
        return { p: P, i: I };
    }

    var api = { sketch: sketch, frameWall: frameWall, trusses: trusses, planBox: planBox, heightField: heightField, solids: solids, join: join, MAX_MEMBERS: MAX_MEMBERS };
    if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.iloSketchFrame = api;
})(this);
