// Free model viewer (ilo.net.au/model-viewer): a visitor opens their own IFC model and sees it sketched as a C89 steel
// frame. Everything runs in their browser: the file is never uploaded. The IFC is read by web-ifc (vendor/web-ifc, MPL-2.0),
// loaded only when a file is opened; the frame sketch is sketch-frame.js.
(function () {
    'use strict';
    const $ = (id) => document.getElementById(id);
    const menuButton = document.querySelector('.menu-toggle'), navigation = $('navigation');
    if (menuButton && navigation) menuButton.addEventListener('click', () => {
        const open = menuButton.getAttribute('aria-expanded') !== 'true';
        menuButton.setAttribute('aria-expanded', String(open)); navigation.classList.toggle('open', open);
    });
    const canvas = $('mv-canvas'), status = $('mv-status');
    if (!canvas) return;
    const MAX_MB = 60;
    const say = (text, bad) => { status.textContent = text; status.classList.toggle('bad', !!bad); };

    // ---- drawing: two meshes, one light, orbit / pan / zoom
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: true });
    if (!gl) { say('This browser cannot show 3D. Please try a recent Chrome, Edge, Firefox or Safari.', true); return; }
    const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, '#version 300 es\nin vec3 a;uniform mat4 m;out vec3 v;void main(){v=a;gl_Position=m*vec4(a,1.);}'));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float;in vec3 v;uniform vec4 c;uniform vec3 e;out vec4 o;void main(){vec3 n=normalize(cross(dFdx(v),dFdy(v)));float d=abs(dot(n,normalize(e)))*.45+abs(n.z)*.2+.35;o=vec4(c.rgb*d*c.a,c.a);}'));
    gl.linkProgram(prog); gl.useProgram(prog);
    const U = (n) => gl.getUniformLocation(prog, n), uM = U('m'), uC = U('c'), uE = U('e');
    gl.enable(gl.DEPTH_TEST); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const upload = (old, mesh) => {
        if (old) { gl.deleteVertexArray(old.vao); old.buf.forEach((b) => gl.deleteBuffer(b)); }
        if (!mesh || !mesh.i.length) return null;
        const vao = gl.createVertexArray(), buf = [gl.createBuffer(), gl.createBuffer()]; gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, buf[0]); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.p), gl.STATIC_DRAW);
        const at = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf[1]); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(mesh.i), gl.STATIC_DRAW);
        return { vao, buf, n: mesh.i.length };
    };
    let building = null, frame = null, show = 'both', radius = 10, home = [0, 0, 0];
    const cam = { az: -0.9, el: 0.45, dist: 30, at: [0, 0, 0] };
    const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
    const basis = () => {
        const f = [Math.cos(cam.el) * Math.cos(cam.az), Math.cos(cam.el) * Math.sin(cam.az), Math.sin(cam.el)], r = [-Math.sin(cam.az), Math.cos(cam.az), 0];
        return { f, r, u: [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]] };
    };
    let queued = false;
    const draw = () => { if (!queued) { queued = true; requestAnimationFrame(paint); } };
    function paint() {
        queued = false;
        const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        const { f, r, u } = basis(), eye = cam.at.map((c, k) => c + f[k] * cam.dist), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
        const near = Math.max(cam.dist / 200, 0.05), far = cam.dist + radius * 4, t = 1 / Math.tan(0.35);
        const P = new Float32Array([t * h / w, 0, 0, 0, 0, t, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
        const V = new Float32Array([r[0], u[0], f[0], 0, r[1], u[1], f[1], 0, r[2], u[2], f[2], 0, -dot(r, eye), -dot(u, eye), -dot(f, eye), 1]);
        gl.uniformMatrix4fv(uM, false, mul(P, V)); gl.uniform3f(uE, f[0] + u[0] * 0.6, f[1] + u[1] * 0.6, f[2] + u[2] * 0.6);
        const put = (m, c) => { gl.uniform4f(uC, ...c); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); };
        if (frame && show !== 'building') put(frame, [0.32, 0.76, 1, 1]);
        if (building && show === 'building') put(building, [0.92, 0.92, 0.9, 1]);
        if (building && show === 'both') { gl.enable(gl.BLEND); gl.depthMask(false); put(building, [0.8, 0.86, 0.95, 0.16]); gl.depthMask(true); gl.disable(gl.BLEND); }
    }
    const fit = () => { cam.az = -0.9; cam.el = 0.45; cam.at = home.slice(); cam.dist = radius * 3.1 * Math.max(1, canvas.clientHeight / Math.max(1, canvas.clientWidth)); draw(); };
    const zoom = (k) => { cam.dist = Math.min(radius * 12, Math.max(radius * 0.05, cam.dist * k)); draw(); };
    const orbit = (dx, dy) => { cam.az -= dx * 0.008; cam.el = Math.min(1.55, Math.max(-1.2, cam.el + dy * 0.008)); draw(); };
    const pan = (dx, dy) => { const { r, u } = basis(), k = cam.dist * 0.73 / Math.max(1, canvas.clientHeight); cam.at = cam.at.map((c, j) => c - r[j] * dx * k + u[j] * dy * k); draw(); };
    const touch = new Map();
    canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); touch.set(e.pointerId, [e.clientX, e.clientY]); });
    ['pointerup', 'pointercancel'].forEach((n) => canvas.addEventListener(n, (e) => touch.delete(e.pointerId)));
    canvas.addEventListener('pointermove', (e) => {
        const was = touch.get(e.pointerId); if (!was) return;
        const dx = e.clientX - was[0], dy = e.clientY - was[1];
        if (touch.size === 2) {
            const other = [...touch].find(([id]) => id !== e.pointerId)[1], d = (p) => Math.hypot(p[0] - other[0], p[1] - other[1]) || 1;
            zoom(d(was) / d([e.clientX, e.clientY])); pan(dx / 2, dy / 2);
        } else if (e.shiftKey || e.buttons & 6) pan(dx, dy); else orbit(dx, dy);
        touch.set(e.pointerId, [e.clientX, e.clientY]);
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });
    canvas.addEventListener('keydown', (e) => {
        const k = { ArrowLeft: () => orbit(-20, 0), ArrowRight: () => orbit(20, 0), ArrowUp: () => orbit(0, -20), ArrowDown: () => orbit(0, 20), '+': () => zoom(0.85), '=': () => zoom(0.85), '-': () => zoom(1.18), 0: fit }[e.key];
        if (k) { e.preventDefault(); k(); }
    });
    new ResizeObserver(draw).observe(canvas);
    $('mv-fit').addEventListener('click', fit);
    document.querySelectorAll('[name="mv-show"]').forEach((i) => i.addEventListener('change', () => { show = i.value; draw(); }));

    // ---- reading the IFC
    let loading = null;
    const reader = () => loading || (loading = new Promise((ok, no) => {
        const s = document.createElement('script'); s.src = '/vendor/web-ifc/web-ifc-api-iife.js'; s.onload = ok; s.onerror = () => no(new Error('reader')); document.head.appendChild(s);
    }).then(async () => { const a = new window.WebIFC.IfcAPI(); a.SetWasmPath('/vendor/web-ifc/', true); await a.Init(undefined, true); return a; }).catch((e) => { loading = null; throw e; }));

    function read(api, bytes) {
        const W = window.WebIFC, id = api.OpenModel(bytes, { COORDINATE_TO_ORIGIN: true });
        if (id < 0) throw new Error('open');
        try {
            const meshOf = (flat) => { // web-ifc gives metres, Y up; the viewer and the sketch use Z up
                const p = [], i = [];
                for (let g = 0; g < flat.geometries.size(); g++) {
                    const pl = flat.geometries.get(g), geo = api.GetGeometry(id, pl.geometryExpressID), t = pl.flatTransformation, base = p.length / 3;
                    const v = api.GetVertexArray(geo.GetVertexData(), geo.GetVertexDataSize()), n = api.GetIndexArray(geo.GetIndexData(), geo.GetIndexDataSize());
                    for (let k = 0; k < v.length; k += 6) p.push(t[0] * v[k] + t[4] * v[k + 1] + t[8] * v[k + 2] + t[12], -(t[2] * v[k] + t[6] * v[k + 1] + t[10] * v[k + 2] + t[14]), t[1] * v[k] + t[5] * v[k + 1] + t[9] * v[k + 2] + t[13]);
                    for (let k = 0; k < n.length; k++) i.push(n[k] + base);
                    geo.delete();
                }
                return { p, i };
            };
            const ids = (...types) => types.flatMap((t) => { const v = api.GetLineIDsWithType(id, t); return Array.from({ length: v.size() }, (_, k) => v.get(k)); });
            const val = (x) => (x && typeof x === 'object' ? x.value : x);
            const meshes = new Map();
            api.StreamAllMeshes(id, (flat) => { meshes.set(flat.expressID, meshOf(flat)); });
            const holes = new Map();
            ids(W.IFCRELVOIDSELEMENT).forEach((r) => {
                const l = api.GetLine(id, r), host = val(l.RelatingBuildingElement), o = val(l.RelatedOpeningElement);
                try { holes.set(host, (holes.get(host) || []).concat(meshOf(api.GetFlatMesh(id, o)))); } catch (e) { /* an opening with no shape */ }
            });
            const partsOf = new Map();
            ids(W.IFCRELAGGREGATES).forEach((r) => { const l = api.GetLine(id, r); partsOf.set(val(l.RelatingObject), (partsOf.get(val(l.RelatingObject)) || []).concat((l.RelatedObjects || []).map(val))); });
            const shapes = (e) => [e, ...(partsOf.get(e) || [])].map((x) => meshes.get(x)).filter((m) => m && m.i.length);
            const walls = [...new Set(ids(W.IFCWALL, W.IFCWALLSTANDARDCASE))].flatMap((e) => shapes(e).map((mesh) => ({ mesh, openings: holes.get(e) || [] })));
            const roofIds = ids(W.IFCROOF), used = new Set(roofIds.flatMap((e) => partsOf.get(e) || [])), roofs = roofIds.map(shapes).filter((r) => r.length), floors = [], loose = [];
            [...new Set(ids(W.IFCSLAB, W.IFCSLABSTANDARDCASE))].filter((e) => !used.has(e)).forEach((e) => (String(val(api.GetLine(id, e).PredefinedType)) === 'ROOF' ? loose : floors).push(...shapes(e)));
            if (loose.length) roofs.push(loose);
            return { all: window.iloSketchFrame.join([...meshes.values()]), walls, floors, roofs };
        } finally { api.CloseModel(id); }
    }

    let turn = 0;
    async function open(name, getBytes) {
        const mine = ++turn;
        say('Opening ' + name + '…');
        document.body.classList.add('mv-busy');
        try {
            const [api, bytes] = await Promise.all([reader(), getBytes()]);
            await new Promise((r) => setTimeout(r, 30)); // let the message paint before the heavy work
            if (mine !== turn) return;
            const model = read(api, bytes);
            if (!model.all.i.length) { say('That IFC has no 3D shapes in it. Please export it again with geometry.', true); return; }
            const S = window.iloSketchFrame, drawn = S.sketch(model), lo = [Infinity, Infinity, Infinity], hi = lo.map((x) => -x);
            model.all.p.forEach((x, k) => { if (x < lo[k % 3]) lo[k % 3] = x; if (x > hi[k % 3]) hi[k % 3] = x; });
            home = lo.map((x, k) => (x + hi[k]) / 2); radius = Math.max(1, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2);
            const shift = (m) => ({ p: m.p.map((x, k) => x - home[k % 3]), i: m.i }); // draw near zero: site coordinates can be huge
            building = upload(building, shift(model.all)); frame = upload(frame, drawn.members.length ? shift(S.solids(drawn.members)) : null); home = [0, 0, 0];
            $('mv-stage').hidden = false; fit();
            say(drawn.members.length
                ? name + ': ' + model.walls.length + ' walls sketched in C89 steel' + (drawn.full ? '.' : '. This is a big model, so only part of the frame is drawn.')
                : name + ' is open. It has no walls we can recognise, so no frame is drawn. Export walls as IfcWall to see the frame.', !drawn.members.length);
            if (window.iloTrack) window.iloTrack('model_viewer_open', { walls: model.walls.length });
        } catch (err) {
            console.error('model viewer', err);
            if (mine === turn) say(err && err.message === 'reader' ? 'The model reader did not load. Check your connection and try again.' : 'We could not open that file. Please check it is an IFC model, or send us the plan instead.', true);
        } finally { if (mine === turn) document.body.classList.remove('mv-busy'); }
    }
    const take = async (file) => {
        if (!file) return;
        if (file.size > MAX_MB * 1048576) { say('That file is over ' + MAX_MB + ' MB, too big for a browser. Export only the building, or send us the plan.', true); return; }
        const head = await file.slice(0, 64).text();
        if (!/^\uFEFF?\s*ISO-10303-21;/.test(head)) { say('That is not an IFC file. In Revit, ArchiCAD or SketchUp, use Export → IFC.', true); return; }
        open(file.name, () => file.arrayBuffer().then((b) => new Uint8Array(b)));
    };
    $('mv-file').addEventListener('change', (e) => take(e.target.files[0]));
    $('mv-sample').addEventListener('click', () => open('Sample house', () => fetch('/models/sample-house.ifc').then((r) => { if (!r.ok) throw new Error('sample'); return r.arrayBuffer(); }).then((b) => new Uint8Array(b))));
    const drop = $('mv-drop');
    ['dragover', 'dragleave', 'drop'].forEach((n) => drop.addEventListener(n, (e) => { e.preventDefault(); drop.classList.toggle('over', n === 'dragover'); if (n === 'drop') take(e.dataTransfer.files[0]); }));
})();
