// Instant Frame page: menu toggle, the plan upload form (Netlify form; the portal frames the
// plan in Framer and sends the 3D model + price back on WhatsApp), and the optional ballpark
// price (via the instant-price Netlify function, which asks the ILO portal).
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
                    (data.priceListDate ? '<li>Price list dated ' + esc(data.priceListDate) + '. Prices hold for 14 days.</li>' : '') +
                    '<li>For the price of your actual frame, send your plan above.</li>';
                result.hidden = false;

                // Carry the numbers into the design request, so the team sees exactly what the client saw.
                const set = (name, v) => { const el = request.querySelector('[name="' + name + '"]'); if (el) el.value = v; };
                set('floor_m2', input.floorM2); set('storeys', input.storeys); set('roof', input.roof); set('gauge', input.gauge);
                set('scope', input.scope); set('region', input.region); set('estimate_lo', data.total.lo); set('estimate_hi', data.total.hi);
                set('design_deposit', data.designDeposit); set('price_list_date', data.priceListDate || '');
                if (window.iloTrack) window.iloTrack('instant_price', { floor_m2: input.floorM2, storeys: input.storeys, scope: input.scope });
                result.scrollIntoView({ behavior: 'smooth', block: 'start' });
            })
            .catch(() => showError('Sorry, we could not reach our pricing. Please try again, or WhatsApp us on +62 857-3988-8885.'))
            .finally(() => { btn.disabled = false; btn.textContent = original; });
    });

    // A short reference ties the uploaded plan to the client's WhatsApp chat: it goes in the form
    // and in the pre-filled WhatsApp message, so the reply lands in the right conversation.
    const WA = '6285739888885';
    const newRef = () => 'IF-' + (Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 4)).toUpperCase();
    const setRef = () => { const el = request.querySelector('[name="ref"]'); if (el) el.value = newRef(); };
    setRef();

    const status = $('request-status');
    const show = (html, isError) => { status.innerHTML = html; status.classList.toggle('error', !!isError); status.hidden = false; status.focus(); };

    // The plan is checked the moment it is chosen (plan-check.js): a CAD file, an iPhone HEIC photo or a thumbnail-sized
    // image is refused here with what to send instead, rather than failing later on WhatsApp.
    const planInput = request.querySelector('input[type="file"][name="plan"]');
    const planNote = $('rq-plan-check');
    const PC = window.iloPlanCheck;
    let planVerdict = null;
    const showPlan = (v) => {
        if (!planNote) return;
        if (!v || v.ok) { planNote.hidden = true; planNote.textContent = ''; planInput.removeAttribute('aria-invalid'); return; }
        planNote.innerHTML = '<strong>' + esc(v.title) + '</strong> ' + esc(v.help);
        planNote.hidden = false;
        planInput.setAttribute('aria-invalid', 'true');
    };
    const checkPlan = () => {
        const f = planInput && planInput.files && planInput.files[0];
        if (!f || !PC) { planVerdict = null; showPlan(null); return Promise.resolve(null); }
        return PC.checkFile(f).then((v) => { planVerdict = v; showPlan(v); if (!v.ok && window.iloTrack) window.iloTrack('plan_refused', { reason: v.title }); return v; });
    };
    if (planInput) planInput.addEventListener('change', checkPlan);

    request.addEventListener('submit', (event) => {
        event.preventDefault();
        if (!request.reportValidity()) return;
        checkPlan().then((v) => {
            if (v && !v.ok) {
                show('<strong>Your plan file can’t be used.</strong><p>' + esc(v.title) + ' See the note under the file box for what to send instead.</p>', true);
                planInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
                return;
            }
            sendRequest();
        });
    });

    function sendRequest() {
        const btn = request.querySelector('button[type="submit"]');
        const original = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Sending…';
        // The region picked on the upload form wins over the ballpark's (the portal prices delivery and install by region).
        const pick = request.querySelector('[name="region_pick"]:checked');
        const regionField = request.querySelector('[name="region"]');
        if (pick && regionField) regionField.value = pick.value;
        const ref = request.querySelector('[name="ref"]').value;
        fetch(request.getAttribute('action') || '/', { method: 'POST', body: new FormData(request) })
            .then((res) => {
                if (!res.ok) throw new Error('HTTP ' + res.status);
                request.reset();
                setRef();
                const wa = 'https://wa.me/' + WA + '?text=' + encodeURIComponent('Hi ILO, my plan reference is ' + ref);
                showPlan(null);
                show('<strong>Thanks, your plan is in. Reference ' + esc(ref) + '.</strong><p>Your 3D frame and price will come to ' +
                    'your WhatsApp, usually within 15 minutes during Bali business hours. Send us a quick hello so our reply ' +
                    'reaches you straight away:</p><a class="wa-go" href="' + esc(wa) + '" target="_blank" rel="noopener">💬 Message us on WhatsApp</a>', false);
                if (window.iloTrack) window.iloTrack('generate_lead', { form_name: 'instant-frame' });
            })
            .catch(() => show('<strong>Sorry, that did not send.</strong><p>Please try again, or WhatsApp your plan to ' +
                '<a href="https://wa.me/6285739888885" target="_blank" rel="noopener">+62 857-3988-8885</a>.</p>', true))
            .finally(() => { btn.disabled = false; btn.textContent = original; });
    }
})();
