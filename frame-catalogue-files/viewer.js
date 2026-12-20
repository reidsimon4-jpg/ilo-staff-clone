/* Static Z-up frame viewer. No remote runtime, texture or shader dependencies. */
(() => {
  'use strict';
  const rad = Math.PI / 180;
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

  async function readMesh(url, signal) {
    const response = await fetch(url, {signal});
    if (!response.ok) throw Error('Could not load the 3D model.');
    let bytes = await response.arrayBuffer();
    // Hosts may already decode the gzip stream using Content-Encoding.
    if (new Uint8Array(bytes)[0] === 31 && new Uint8Array(bytes)[1] === 139) {
      const raw = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      bytes = await new Response(raw).arrayBuffer();
    }
    if (signal.aborted) return;
    const header = new DataView(bytes);
    const count = header.getUint32(0, true), faces = header.getUint32(4, true);
    if (count < 3 || !faces || bytes.byteLength !== 8 + 12 * (count + faces)) {
      throw Error('Invalid frame mesh.');
    }
    const points = new Float32Array(bytes, 8, count * 3);
    const indices = new Uint32Array(bytes, 8 + count * 12, faces * 3);
    for (let i = 0; i < indices.length; i++) {
      if (indices[i] >= count) throw Error('Invalid triangle index.');
    }
    // Center before uploading. A common radius keeps depth precise across model sizes.
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < points.length; i += 3) {
      x0 = Math.min(x0, points[i]); x1 = Math.max(x1, points[i]);
      y0 = Math.min(y0, points[i+1]); y1 = Math.max(y1, points[i+1]);
      z0 = Math.min(z0, points[i+2]); z1 = Math.max(z1, points[i+2]);
    }
    const radius = Math.hypot(x1-x0, y1-y0, z1-z0) * 0.5;
    if (!(radius > 0 && Number.isFinite(radius))) throw Error('Missing model dimensions.');
    const cx = (x0+x1)*0.5, cy = (y0+y1)*0.5, cz = (z0+z1)*0.5;
    for (let i = 0; i < points.length; i += 3) {
      points[i] = (points[i] - cx) / radius;
      points[i+1] = (points[i+1] - cy) / radius;
      points[i+2] = (points[i+2] - cz) / radius;
    }
    return {points, indices};
  }

  window.makeFrameViewer = function(canvas, url, azimuthDegrees = -58, elevationDegrees = 22, onError, onReady) {
    const request = new AbortController();
    const pointers = new Map();
    const cleanup = [];
    let gl, program, buffer, elements, points, size, axes, scale, offset;
    let cpu, projected, triangles, depth, image, settle;
    let a = azimuthDegrees * rad, e = elevationDegrees * rad, magnification = 1;
    let panX = 0, panY = 0, pending = 0, ready = false, stopped = false;
    const originalTouch = canvas.style.touchAction, originalCursor = canvas.style.cursor;
    const originalTab = canvas.getAttribute('tabindex'), originalLabel = canvas.getAttribute('aria-label');

    function destroy() {
      if (stopped) return;
      stopped = true;
      request.abort();
      cancelAnimationFrame(pending);
      cleanup.forEach(fn => fn());
      pointers.clear();
      if (gl) {
        gl.useProgram(null);
        if (program) gl.deleteProgram(program);
        if (buffer) gl.deleteBuffer(buffer);
        if (elements) gl.deleteBuffer(elements);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      }
      clearTimeout(settle);
      if (cpu) cpu.clearRect(0,0,canvas.width,canvas.height);
      points = projected = triangles = depth = image = null;
      canvas.style.touchAction = originalTouch;
      canvas.style.cursor = originalCursor;
      if (originalTab === null) canvas.removeAttribute('tabindex');
      else canvas.setAttribute('tabindex', originalTab);
      if (originalLabel === null) canvas.removeAttribute('aria-label');
    }

    function fail(error) {
      if (stopped) return;
      destroy();
      onError?.(error);
    }

    function listen(type, callback, options) {
      canvas.addEventListener(type, callback, options);
      cleanup.push(() => canvas.removeEventListener(type, callback, options));
    }

    function setup() {
      const options = {alpha: true, antialias: true, depth: true, stencil: false};
      gl = canvas.getContext('webgl2', options);
      const modern = !!gl;
      if (!gl) {
        gl = canvas.getContext('webgl', options);
        if (!gl) {
          cpu = canvas.getContext('2d', {alpha:true});
          if (!cpu) throw Error('No compatible canvas renderer.');
          return;
        }
        if (!gl.getExtension('OES_element_index_uint') || !gl.getExtension('OES_standard_derivatives')) {
          throw Error('WebGL is unavailable on this device.');
        }
      }
      listen('webglcontextlost', event => {
        event.preventDefault();
        fail(Error('3D graphics interrupted.'));
      });
      program = gl.createProgram();
      function attach(type, source) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        const ok = gl.getShaderParameter(shader, gl.COMPILE_STATUS);
        if (ok) gl.attachShader(program, shader);
        const reason = ok ? '' : gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        if (!ok) throw Error(reason || 'Could not initialise the model shader.');
      }
      attach(gl.VERTEX_SHADER, (modern ? '#version 300 es\nin vec3 position; out vec3 eye;' :
        'attribute vec3 position; varying vec3 eye;') + `
        uniform mat3 axes;
        uniform vec2 scale;
        uniform vec2 offset;
        void main() {
          eye = axes * position;
          gl_Position = vec4(eye.xy * scale + offset, -eye.z * 0.999, 1.);
        }`);
      attach(gl.FRAGMENT_SHADER, (modern ? '#version 300 es\nprecision highp float; in vec3 eye; out vec4 pixel;' :
        '#extension GL_OES_standard_derivatives : enable\nprecision highp float; varying vec3 eye;\n#define pixel gl_FragColor\n') + `
        void main() {
          // Derivatives orient both sides toward the eye, including sheets with reversed winding.
          vec3 n = normalize(cross(dFdx(eye), dFdy(eye)));
          vec3 key = normalize(vec3(-0.65, 0.86, 0.54));
          vec3 halfDir = normalize(key + vec3(0.,0.,1.));
          float sky = smoothstep(-0.85, 0.85, n.y);
          float diffuse = max(dot(n, key), 0.);
          float specular = pow(max(dot(n, halfDir), 0.), 20.);
          float rim = pow(1. - clamp(n.z, 0., 1.), 4.);
          vec3 steel = mix(vec3(0.075,0.13,0.19), vec3(0.74,0.81,0.87),
            0.33 * sky + 0.66 * diffuse);
          steel += 0.21 * specular + 0.11 * rim;
          steel = mix(steel, vec3(0.74,0.81,0.89), 0.17 * (0.95 - eye.z));
          pixel = vec4(steel,1.);
        }`);
      gl.bindAttribLocation(program, 0, 'position');
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('Could not link the 3D shader.');
      axes = gl.getUniformLocation(program,'axes');
      scale = gl.getUniformLocation(program,'scale');
      offset = gl.getUniformLocation(program,'offset');
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.clearColor(0,0,0,0);
    }

    // Orthographic scanline renderer for browsers without GPU access.
    // Project once per vertex and draw only the visible spans of each triangle.
    function rasterize(width, height, fit, cx, cy) {
      if (!image || image.width !== width || image.height !== height) {
        image = cpu.createImageData(width,height);
        depth = new Float32Array(width*height);
      }
      const pixels = image.data, v = projected;
      pixels.fill(0);
      depth.fill(-Infinity);
      for (let i=0; i<v.length; i+=3) {
        v[i] = cx + fit*v[i];
        v[i+1] = cy - fit*v[i+1];
        v[i+2] *= fit;
      }
      for (let f=0; f<triangles.length; f+=3) {
        let ia = 3*triangles[f], ib = 3*triangles[f+1], ic = 3*triangles[f+2], tmp;
        if (v[ia+1]>v[ib+1]) {tmp=ia;ia=ib;ib=tmp;}
        if (v[ib+1]>v[ic+1]) {tmp=ib;ib=ic;ic=tmp;}
        if (v[ia+1]>v[ib+1]) {tmp=ia;ia=ib;ib=tmp;}
        const ay=v[ia+1], by=v[ib+1], cy=v[ic+1];
        const start=Math.max(0,Math.ceil(ay)), end=Math.min(height-1,Math.floor(cy));
        if (end<start) continue;
        const ax=v[ia], bx=v[ib], cx=v[ic];
        if (Math.max(ax,bx,cx)<0 || Math.min(ax,bx,cx)>=width) continue;
        const az=v[ia+2], bz=v[ib+2], cz=v[ic+2];
        const dx=bx-ax, dy=by-ay, dz=bz-az, ex=cx-ax, ey=cy-ay, ez=cz-az;
        const det=dx*ey-dy*ex;
        if (Math.abs(det)<1e-7) continue;
        const zx=(dz*ey-ez*dy)/det, zy=(dx*ez-ex*dz)/det;
        // Screen Y points down, so the two-sided eye normal is (-zx,zy,1).
        const nz=1/Math.sqrt(1+zx*zx+zy*zy), nx=-zx*nz, ny=zy*nz;
        const key=Math.max(0,-0.54*nx+0.71*ny+0.45*nz);
        const light=0.17*(1+ny)+0.66*key;
        const base=19+166*light+25*(1-nz)**4;
        const slope=ex/ey, first=dy ? dx/dy : 0, last=cy>by ? (cx-bx)/(cy-by) : 0;
        for (let y=start; y<=end; y++) {
          const x1=ax+slope*(y-ay), x2=y<by ? ax+first*(y-ay) : bx+last*(y-by);
          const lo=Math.max(0,Math.ceil(Math.min(x1,x2)));
          const hi=Math.min(width-1,Math.floor(Math.max(x1,x2)));
          let z=az+zx*(lo-ax)+zy*(y-ay);
          for (let i=y*width+lo, stop=y*width+hi; i<=stop; i++,z+=zx) {
            if (z<=depth[i]) continue;
            depth[i]=z;
            const l=base+(190-base)*0.17*(0.95-z/fit);
            const idx=i*4;
            pixels[idx]=l;
            pixels[idx+1]=l+15;
            pixels[idx+2]=l+31;
            pixels[idx+3]=255;
          }
        }
      }
      cpu.putImageData(image,0,0);
    }

    function paint(settled=false) {
      pending = 0;
      if (stopped || !points) return;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      const quick = cpu && ready && !settled;
      const dpr = cpu ? Math.min(quick ? 1 : 2, Math.sqrt((quick ? 720000 : 3000000)/(w*h))) : Math.min(2.5, Math.max(1.75, window.devicePixelRatio || 1), Math.sqrt(3200000 / (w*h)));
      const width = Math.max(1, Math.round(w*dpr)), height = Math.max(1, Math.round(h*dpr));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      const ca = Math.cos(a), sa = Math.sin(a), ce = Math.cos(e), se = Math.sin(e);
      const ux = -ca*se, uy = -sa*se;
      // Fit the visible geometry instead of an oversized bounding box around pitched roofs.
      let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
      for (let i = 0; i < points.length; i += 3) {
        const x = -sa*points[i] + ca*points[i+1];
        const y = ux*points[i] + uy*points[i+1] + ce*points[i+2];
        if (cpu) {
          projected[i]=x;
          projected[i+1]=y;
          projected[i+2]=ca*ce*points[i]+sa*ce*points[i+1]+se*points[i+2];
        }
        left = Math.min(left,x); right = Math.max(right,x);
        bottom = Math.min(bottom,y); top = Math.max(top,y);
      }
      const fit = 0.89 * Math.min(w/(right-left), h/(top-bottom)) * magnification;
      if (cpu) {
        rasterize(width,height,fit*dpr,
          (width-1)/2 + (panX - (left+right)*fit/2)*dpr,
          (height-1)/2 + (panY + (top+bottom)*fit/2)*dpr);
        clearTimeout(settle);
        if (quick) settle = setTimeout(() => {
          if (!stopped && !pending) {
            try { paint(true); } catch (error) { fail(error); }
          }
        },150);
      } else {
        gl.viewport(0,0,width,height);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
        gl.uniformMatrix3fv(axes, false, [-sa,ux,ca*ce, ca,uy,sa*ce, 0,ce,se]);
        gl.uniform2f(scale, 2*fit/w, 2*fit/h);
        gl.uniform2f(offset, (2*panX - (left+right)*fit)/w, (-2*panY - (top+bottom)*fit)/h);
        gl.drawElements(gl.TRIANGLES, size, gl.UNSIGNED_INT, 0);
      }
      if (!ready) {
        if (gl && (gl.isContextLost() || gl.getError() !== gl.NO_ERROR)) throw Error('Unable to render this frame.');
        ready = true;
        onReady?.();
      }
    }

    function draw() {
      if (!pending && !stopped && points) pending = requestAnimationFrame(() => {
        try { paint(); } catch (error) { fail(error); }
      });
    }

    function reset() {
      a = azimuthDegrees * rad;
      e = elevationDegrees * rad;
      panX = panY = 0;
      magnification = 1;
      draw();
    }

    function zoom(multiplier, x = 0, y = 0) {
      if (!Number.isFinite(multiplier) || multiplier <= 0) return;
      const next = clamp(magnification*multiplier, 0.55, 8);
      panX = x + (panX-x) * next/magnification;
      panY = y + (panY-y) * next/magnification;
      magnification = next;
      if (next <= 1) panX = panY = 0;
      draw();
    }

    function orbit(dx, dy) {
      a -= dx;
      e = clamp(e + dy, -88*rad, 88*rad);
      draw();
    }

    function controls() {
      canvas.style.touchAction = 'none';
      canvas.style.cursor = 'grab';
      canvas.tabIndex = 0;
      if (originalLabel === null) canvas.setAttribute('aria-label', '3D steel frame. Drag or use the arrow keys to rotate. Pinch or use plus and minus to zoom. Home resets the view.');
      listen('keydown', ev => {
        if (ev.metaKey || ev.altKey || ev.ctrlKey) return;
        switch(ev.key) {
          case 'ArrowLeft': orbit(-8*rad,0); break;
          case 'ArrowRight': orbit(8*rad,0); break;
          case 'ArrowUp': orbit(0,6*rad); break;
          case 'ArrowDown': orbit(0,-6*rad); break;
          case '+': case '=': zoom(1.25); break;
          case '-': zoom(0.8); break;
          case 'Home': case '0': reset(); break;
          default: return;
        }
        ev.preventDefault();
      });
      listen('pointerdown', ev => {
        if (ev.button !== 0 || pointers.size >= 2) return;
        canvas.focus({preventScroll:true});
        canvas.setPointerCapture(ev.pointerId);
        pointers.set(ev.pointerId, [ev.clientX,ev.clientY]);
        canvas.style.cursor = 'grabbing';
      });
      listen('pointermove', ev => {
        const last = pointers.get(ev.pointerId);
        if (!last) return;
        const x = ev.clientX, y = ev.clientY, dx = x-last[0], dy = y-last[1];
        if (pointers.size === 2) {
          const [ox,oy] = Array.from(pointers.values()).find(p => p !== last);
          const before = Math.hypot(ox-last[0],oy-last[1]);
          const rect = canvas.getBoundingClientRect();
          if (before > 3) zoom(Math.hypot(ox-x,oy-y)/before,
            (ox+last[0]-rect.width)*0.5-rect.left, (oy+last[1]-rect.height)*0.5-rect.top);
          panX += dx*0.5; panY += dy*0.5;
          draw();
        } else if (ev.shiftKey) {
          panX += dx; panY += dy; draw();
        } else orbit(dx*0.009,dy*0.009);
        last[0] = x; last[1] = y;
      });
      function release(ev) {
        pointers.delete(ev.pointerId);
        if (!pointers.size) canvas.style.cursor = 'grab';
      }
      ['pointerup','pointercancel','lostpointercapture'].forEach(type => listen(type,release));
      listen('wheel', ev => {
        if (document.activeElement !== canvas && !ev.ctrlKey) return;
        ev.preventDefault();
        const rect = canvas.getBoundingClientRect();
        zoom(Math.exp(-clamp(ev.deltaY * (ev.deltaMode ? 16 : 1),-200,200)*0.002),
          ev.clientX-rect.left-rect.width/2,ev.clientY-rect.top-rect.height/2);
      }, {passive:false});
      const sizeWatcher = new ResizeObserver(draw);
      sizeWatcher.observe(canvas);
      cleanup.push(() => sizeWatcher.disconnect());
    }

    Promise.resolve().then(async () => {
      if (stopped) return;
      setup();
      const mesh = await readMesh(url, request.signal);
      if (stopped) return;
      points = mesh.points;
      size = mesh.indices.length;
      if (cpu) {
        triangles = mesh.indices;
        projected = new Float32Array(points.length);
      } else {
        buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
        elements = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
      }
      controls();
      draw();
    }).catch(fail);
    return {destroy, reset, zoom};
  };
})();
