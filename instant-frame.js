// Instant Frame page: menu toggle, instant price (via the instant-price Netlify
// function, which asks the ILO portal), and the "Start my design" Netlify form.
(function () {
    const menuButton = document.querySelector('.menu-toggle');
    const navigation = document.getElementById('navigation');
    if (menuButton && navigation) {
        menuButton.addEventListener('click', () => {
            const expanded = menuButton.getAttribute('aria-expanded') !== 'true';
            menuButton.setAttribute('aria-expanded', String(expanded));
            navigation.classList.toggle('open', expanded);
        });
        navigation.addEventListener('click', (e) => {
            if (e.target.closest('a')) { navigation.classList.remove('open'); menuButton.setAttribute('aria-expanded', 'false'); }
        });
    }

    const $ = (id) => document.getElementById(id);
    const calc = $('calc');
    const result = $('result');
    const request = $('request');
    const calcError = $('calc-error');
    if (!calc || !result || !request) return;

    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const rp = (n) => 'Rp ' + Math.round(n).toLocaleString('en-US');
    const short = (n) => (n >= 1e9 ? (n / 1e9).toFixed(2) + ' billion' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' million' : Math.round(n).toLocaleString('en-US'));
    const span = (lo, hi) => (Math.round(lo) === Math.round(hi) ? rp(lo) : rp(lo) + ' – ' + rp(hi).replace('Rp ', ''));

    const showError = (msg) => { calcError.textContent = msg; calcError.hidden = false; };

    calc.addEventListener('submit', (event) => {
        event.preventDefault();
        calcError.hidden = true;
        const fd = new FormData(calc);
        const input = {
            floorM2: Number(fd.get('floorM2')),
            storeys: Number(fd.get('storeys')),
            roof: fd.get('roof'),
            gauge: fd.get('gauge') || '0.95',
            scope: fd.get('scope'),
            region: fd.get('region'),
        };
        if (!(input.floorM2 >= 20 && input.floorM2 <= 5000)) { showError('Enter a floor area between 20 and 5,000 m².'); $('floorM2').focus(); return; }

        const btn = calc.querySelector('button[type="submit"]');
        const original = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Pricing…';
        fetch('/.netlify/functions/instant-price', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) })
            .then((res) => res.json())
            .then((data) => {
                if (!data || !data.ok) { showError((data && data.error) || 'Sorry, we could not price that. Please try again.'); result.hidden = true; return; }
                $('r-range').textContent = 'Rp ' + short(data.total.lo) + ' – ' + short(data.total.hi);
                $('r-kg').textContent = 'About ' + data.kg.lo.toLocaleString('en-US') + '–' + data.kg.hi.toLocaleString('en-US') + ' kg of C89 steel frame.';
                $('r-lines').innerHTML = data.lines.map((l) =>
                    '<tr><td>' + esc(l.label) + (l.note ? '<small>' + esc(l.note) + '</small>' : '') + '</td><td class="num">' + esc(span(l.lo, l.hi)) + '</td></tr>').join('');
                $('r-deposit').textContent = rp(data.designDeposit);
                $('r-notes').innerHTML = data.assumptions.map((a) => '<li>' + esc(a) + '</li>').join('') +
                    (data.priceListDate ? '<li>Price list dated ' + esc(data.priceListDate) + '. Prices hold for 14 days.</li>' : '');
                result.hidden = false;

                // Carry the numbers into the design request, so the team sees exactly what the client saw.
                const set = (name, v) => { const el = request.querySelector('[name="' + name + '"]'); if (el) el.value = v; };
                set('floor_m2', input.floorM2); set('storeys', input.storeys); set('roof', input.roof); set('gauge', input.gauge);
                set('scope', input.scope); set('region', input.region); set('estimate_lo', data.total.lo); set('estimate_hi', data.total.hi);
                set('design_deposit', data.designDeposit); set('price_list_date', data.priceListDate || '');
                request.hidden = false;
                if (window.iloTrack) window.iloTrack('instant_price', { floor_m2: input.floorM2, storeys: input.storeys, scope: input.scope });
                result.scrollIntoView({ behavior: 'smooth', block: 'start' });
            })
            .catch(() => showError('Sorry, we could not reach our pricing. Please try again, or WhatsApp us on +62 857-3988-8885.'))
            .finally(() => { btn.disabled = false; btn.textContent = original; });
    });

    const status = $('request-status');
    const MAX_FILE = 8 * 1024 * 1024;
    const show = (html, isError) => { status.innerHTML = html; status.classList.toggle('error', !!isError); status.hidden = false; status.focus(); };

    request.addEventListener('submit', (event) => {
        event.preventDefault();
        if (!request.reportValidity()) return;
        const file = request.querySelector('input[type="file"]');
        if (file && file.files[0] && file.files[0].size > MAX_FILE) {
            show('<strong>That file is too large.</strong><p>Please attach a plan under 8 MB, or send it by WhatsApp.</p>', true);
            return;
        }
        const btn = request.querySelector('button[type="submit"]');
        const original = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Sending…';
        const deposit = request.querySelector('[name="design_deposit"]').value;
        fetch(request.getAttribute('action') || '/', { method: 'POST', body: new FormData(request) })
            .then((res) => {
                if (!res.ok) throw new Error('HTTP ' + res.status);
                request.reset();
                show('<strong>Thanks, your plan is in.</strong><p>Within one working day we will send your design deposit invoice' +
                    (deposit ? ' for <strong>' + esc(rp(Number(deposit))) + '</strong>' : '') +
                    ', payable by bank transfer. Our engineers start on your frame as soon as it is paid.</p>', false);
                if (window.iloTrack) window.iloTrack('generate_lead', { form_name: 'instant-frame' });
            })
            .catch(() => show('<strong>Sorry, that did not send.</strong><p>Please try again, or WhatsApp your plan to ' +
                '<a href="https://wa.me/6285739888885" target="_blank" rel="noopener">+62 857-3988-8885</a>.</p>', true))
            .finally(() => { btn.disabled = false; btn.textContent = original; });
    });
})();
