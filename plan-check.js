// Instant Frame: is this file a plan we can frame? Checked on the file's real bytes before upload, so the client hears
// at once what is wrong and what to send instead. The same rule runs again in the Framer worker (ilo-hub
// tools/frame-worker/plan_check.py) and the portal (PLAN_FORMATS); keep the three in step.
// A plan we can use: a PDF, an IFC model, or a JPG / PNG / WebP image at least 1,000 × 600 pixels, up to 8 MB.
(function (root) {
    'use strict';
    var MIN_LONG = 1000, MIN_SHORT = 600, MAX_BYTES = 8 * 1024 * 1024, MIN_BYTES = 1000;
    var FORMATS = 'a PDF, an IFC model, or a clear photo or screenshot (JPG or PNG) with the room sizes readable';

    function sniff(b) { // b: Uint8Array of the first bytes
        var s = function (i, str) { for (var k = 0; k < str.length; k++) if (b[i + k] !== str.charCodeAt(k)) return false; return true; };
        if (s(0, '%PDF')) return 'pdf';
        if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
        if (b[0] === 0x89 && s(1, 'PNG')) return 'png';
        if (s(0, 'RIFF') && s(8, 'WEBP')) return 'webp';
        if (s(0, 'GIF8')) return 'gif';
        if (s(4, 'ftyp') && (s(8, 'heic') || s(8, 'heix') || s(8, 'hevc') || s(8, 'mif1') || s(8, 'msf1'))) return 'heic';
        if (s(4, 'ftyp') && (s(8, 'avif') || s(8, 'avis'))) return 'avif';
        if (s(0, 'AC10')) return 'dwg';
        var head = ''; for (var i = 0; i < Math.min(b.length, 64); i++) head += String.fromCharCode(b[i]);
        if (/^(\u00ef\u00bb\u00bf)?\s*ISO-10303-21;/.test(head)) return 'step'; // IFC and other STEP files; the schema line tells which
        if (/^\s*0\s/.test(head) && head.indexOf('SECTION') >= 0) return 'dxf';
        if (s(0, 'PK')) return 'zip';
        if (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) return 'office';
        if (/^\s*</.test(head)) return 'html';
        return 'unknown';
    }

    // A STEP file is a model we can frame only when its schema is IFC and it has walls.
    function stepKind(text) {
        if (!/FILE_SCHEMA\s*\(\s*\(\s*'IFC/i.test(text)) return 'step';
        return /=\s*IFCWALL(STANDARDCASE|ELEMENTEDCASE)?\s*\(/i.test(text) ? 'ifc' : 'nowalls';
    }

    var NOT_READABLE = {
        dwg: ['That is a CAD file (DWG).', 'Our software can’t open CAD files. Please export the plan from your CAD program as a PDF or an IFC model and upload that.'],
        dxf: ['That is a CAD file (DXF).', 'Our software can’t open CAD files. Please export the plan from your CAD program as a PDF and upload that.'],
        step: ['That is a STEP file, not a building model.', 'Please export an IFC model from your building software, or upload the plan as a PDF.'],
        nowalls: ['That IFC has no walls in it.', 'Please export the architectural model with its walls, or upload the plan as a PDF.'],
        heic: ['That is an iPhone HEIC photo.', 'Please send it as a JPG: take a screenshot of the photo, or set iPhone Camera → Formats → Most Compatible.'],
        avif: ['That image type (AVIF) can’t be opened.', 'Please upload the plan as a PDF, JPG or PNG.'],
        gif: ['That is a GIF image.', 'Please upload the plan as a PDF, JPG or PNG.'],
        zip: ['That is a zip or Office file, not the drawing itself.', 'Please upload the plan as a PDF or an image.'],
        office: ['That is a Word or Excel file, not a drawing.', 'Please upload the plan as a PDF or an image.'],
        html: ['That is a web page, not a drawing.', 'Please download the plan itself (PDF or image) and upload that file.'],
        unknown: ['We can’t recognise that file type.', 'Please upload the plan as a PDF, JPG or PNG.']
    };

    // Pure verdict, so it can be tested without a browser. {ok} or {ok:false, title, help}
    function judge(kind, size, width, height) {
        if (size < MIN_BYTES) return { ok: false, title: 'That file is empty or damaged.', help: 'Please upload ' + FORMATS + '.' };
        if (size > MAX_BYTES) return { ok: false, title: 'That file is over 8 MB.', help: 'Please upload a smaller copy, or send it to us on WhatsApp.' };
        if (kind === 'pdf' || kind === 'ifc') return { ok: true, kind: kind };
        if (kind !== 'jpeg' && kind !== 'png' && kind !== 'webp') { var m = NOT_READABLE[kind] || NOT_READABLE.unknown; return { ok: false, title: m[0], help: m[1] }; }
        if (!width || !height) return { ok: false, title: 'That image won’t open.', help: 'It may be damaged. Please upload ' + FORMATS + '.' };
        if (Math.max(width, height) < MIN_LONG || Math.min(width, height) < MIN_SHORT) {
            return { ok: false, title: 'That image is too small to read (' + width + ' × ' + height + ' pixels).',
                help: 'It looks like a thumbnail or a preview. Please upload the full-size plan: a PDF, or a photo or screenshot at least 1,000 pixels across where the room sizes can be read.' };
        }
        return { ok: true, kind: kind, width: width, height: height };
    }

    // Browser: read the first bytes and (for images) the pixel size, then judge. Never rejects: a check that cannot
    // run lets the file through (the worker checks it again).
    function checkFile(file) {
        if (!file) return Promise.resolve({ ok: false, title: 'Please choose your plan file.', help: '' });
        var read = file.slice(0, 64).arrayBuffer ? file.slice(0, 64).arrayBuffer() : Promise.reject(new Error('old browser'));
        return read.then(function (buf) {
            var kind = sniff(new Uint8Array(buf));
            if (kind === 'step' && file.size <= MAX_BYTES) return file.text().then(function (t) { return judge(stepKind(t), file.size); });
            if (kind !== 'jpeg' && kind !== 'png' && kind !== 'webp') return judge(kind, file.size);
            return new Promise(function (resolve) {
                var url = URL.createObjectURL(file), img = new Image();
                img.onload = function () { URL.revokeObjectURL(url); resolve(judge(kind, file.size, img.naturalWidth, img.naturalHeight)); };
                img.onerror = function () { URL.revokeObjectURL(url); resolve(judge(kind, file.size, 0, 0)); };
                img.src = url;
            });
        }).catch(function () { return { ok: true, kind: 'unchecked' }; });
    }

    var api = { sniff: sniff, stepKind: stepKind, judge: judge, checkFile: checkFile, FORMATS: FORMATS, MIN_LONG: MIN_LONG, MIN_SHORT: MIN_SHORT, MAX_BYTES: MAX_BYTES };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.iloPlanCheck = api;
})(this);
