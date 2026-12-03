// Ready-priced frames (ilo.net.au/frames): the catalogue, priced live by the ILO portal from each frame's real
// Framer weight (via the instant-price Netlify function), and the "send it to my WhatsApp" form (Netlify form
// frame-catalogue → the portal makes the client's 3D link from the catalogue model).
(function () {
    const menuButton = document.querySelector('.menu-toggle');
    const navigation = document.getElementById('navigation');
    if (menuButton && navigation) {
        menuButton.addEventListener('click', () => {
            const expanded = menuButton.getAttribute('aria-expanded') !== 'true';
            menuButton.setAttribute('aria-expanded', String(expanded));
            navigation.classList.toggle('open', expanded);
        });
    }
    const $ = (id) => document.getElementById(id);
    const grid = $('grid'), pick = $('pick'), status = $('pick-status');
    if (!grid || !pick) return;
    const n0 = (n) => Math.round(n).toLocaleString('en-US');
    const millions = (lo, hi) => 'Rp ' + n0(lo / 1e6) + '–' + n0(hi / 1e6) + ' million';
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const newRef = () => 'IF-' + (Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 4)).toUpperCase();
    const region = () => (document.querySelector('[name="fr-region"]:checked') || {}).value || 'Bali';
    const set = (name, v) => { const f = pick.querySelector('[name="' + name + '"]'); if (f) f.value = v; };

    const choose = (f) => {
        set('catalogue', f.id); set('region', region()); set('ref', newRef());
        $('pick-name').textContent = f.name;
        pick.hidden = false; status.hidden = true;
        pick.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setTimeout(() => $('pk-name').focus(), 400);
        if (window.iloTrack) window.iloTrack('frame_pick', { frame: f.id, region: region() });
    };

    const render = (data) => {
        grid.textContent = '';
        if (!data || !data.ok || !Array.isArray(data.frames) || !data.frames.length) {
            const p = el('p', 'fr-empty', (data && data.error) || 'Prices are not loading right now. Message us on WhatsApp and we will send them to you.');
            grid.appendChild(p); return;
        }
        data.frames.forEach((f) => {
            const card = el('article', 'fr-card');
            const img = el('img'); img.src = f.imageUrl; img.width = 1400; img.height = 860; img.loading = 'lazy'; img.alt = f.name + ' steel frame';
            const body = el('div', 'fr-body');
            body.append(el('h3', null, f.name));
            body.append(el('p', 'fr-meta', [f.beds ? f.beds + ' bedrooms' : null, f.storeys === 1 ? 'single storey' : f.storeys + ' storeys', n0(f.floorM2) + ' m²', n0(f.kg) + ' kg of steel'].filter(Boolean).join(' · ')));
            body.append(el('p', 'fr-sub', f.summary));
            body.append(el('p', 'fr-price', millions(f.ranges.installed.lo, f.ranges.installed.hi)));
            body.append(el('p', 'fr-sub', 'Delivered and installed in ' + data.region + '. Kit only from ' + millions(f.ranges.kit.lo, f.ranges.kit.hi) + '.'));
            const btn = el('button', 'button', 'Send me this frame in 3D ↗'); btn.type = 'button';
            btn.addEventListener('click', () => choose(f));
            body.append(btn);
            card.append(img, body);
            grid.appendChild(card);
        });
        $('pl').textContent = (data.priceListDate ? 'Prices from our price list dated ' + data.priceListDate + '. ' : '') + 'A range until your frame is engineered for your site; the design deposit is fixed.';
    };

    const load = () => {
        fetch('/.netlify/functions/instant-price', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ catalogue: true, region: region() }) })
            .then((r) => r.json()).then(render).catch(() => render(null));
    };
    document.querySelectorAll('[name="fr-region"]').forEach((r) => r.addEventListener('change', () => { set('region', region()); load(); }));
    load();

    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    pick.addEventListener('submit', (event) => {
        event.preventDefault();
        if (!pick.reportValidity()) return;
        const btn = pick.querySelector('button[type="submit"]');
        const original = btn.textContent;
        btn.disabled = true; btn.textContent = 'Sending…';
        const ref = pick.querySelector('[name="ref"]').value;
        fetch(pick.getAttribute('action') || '/', { method: 'POST', body: new URLSearchParams(new FormData(pick)) })
            .then((res) => {
                if (!res.ok) throw new Error('HTTP ' + res.status);
                const wa = 'https://wa.me/6285739888885?text=' + encodeURIComponent('Hi ILO, my frame reference is ' + ref);
                status.innerHTML = '<strong>Got it. Reference ' + esc(ref) + '.</strong><p>Your 3D frame and its price for your site will come to your WhatsApp shortly. Send us a quick hello so our reply reaches you straight away:</p><a class="wa-go" href="' + esc(wa) + '" target="_blank" rel="noopener">💬 Message us on WhatsApp</a>';
                status.classList.remove('error'); status.hidden = false; status.focus();
                pick.reset(); set('ref', newRef());
                if (window.iloTrack) window.iloTrack('generate_lead', { form_name: 'frame-catalogue' });
            })
            .catch(() => {
                status.innerHTML = '<strong>Sorry, that did not send.</strong><p>Please try again, or WhatsApp us on <a href="https://wa.me/6285739888885" target="_blank" rel="noopener">+62 857-3988-8885</a>.</p>';
                status.classList.add('error'); status.hidden = false; status.focus();
            })
            .finally(() => { btn.disabled = false; btn.textContent = original; });
    });
})();
