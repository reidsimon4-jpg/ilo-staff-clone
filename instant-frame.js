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
            wallHeight: fd.get('wallHeight') || '',
            clearSpan: fd.get('clearSpan') || '',
            layout: fd.get('layout') || '',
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
                const why = (data.split || []).map((p) => p.label + ': about ' + p.kg.toLocaleString('en-US') + ' kg, ' + p.pct + '% of the steel (typical)')
                    .concat((data.drivers || []).map((d) => d.text));
                $('r-why').innerHTML = why.map((t) => '<li>' + esc(t) + '</li>').join('');
                $('r-why').hidden = !why.length;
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
                set('scope', input.scope); set('region', input.region); set('estimate_lo', data.total.lo);
                set('building_answers', [input.wallHeight && 'walls up to ' + input.wallHeight + ' m', input.clearSpan && 'clear span up to ' + input.clearSpan + ' m', input.layout && input.layout + ' layout'].filter(Boolean).join(', '));
                set('estimate_hi', data.total.hi);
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

    // WhatsApp number (phone-check.js): a country and a number with that country's mobile shape, or no upload. The
    // portal then waits for the client's own WhatsApp message (the confirm button below) before Framer runs.
    const PH = window.iloPhoneCheck;
    const cc = $('rq-cc');
    const local = $('rq-phone-local');
    const phoneNote = $('rq-phone-check');
    if (cc && PH) cc.innerHTML = PH.COUNTRIES.map((c) => '<option value="' + esc(c.code) + '">' + esc(c.label) + '</option>').join('');
    const checkPhone = (final) => {
        if (!PH || !local) return { ok: true, e164: '' };
        const v = PH.check(cc ? cc.value : '62', local.value);
        const typed = local.value.trim().length > 0;
        if (v.ok) { phoneNote.textContent = 'We will send it to ' + v.pretty + '. Check this is right.'; phoneNote.className = 'field-hint good'; local.setCustomValidity(''); }
        else if (final || typed) { phoneNote.textContent = v.error; phoneNote.className = 'field-hint bad'; local.setCustomValidity(final ? v.error : ''); }
        else { phoneNote.textContent = ''; phoneNote.className = 'field-hint'; }
        return v;
    };
    if (local) { local.addEventListener('blur', () => checkPhone(false)); local.addEventListener('input', () => { local.setCustomValidity(''); if (phoneNote.classList.contains('bad') || phoneNote.classList.contains('good')) checkPhone(false); }); }
    if (cc) cc.addEventListener('change', () => { if (local.value.trim()) checkPhone(false); local.placeholder = (PH.COUNTRIES.find((c) => c.code === cc.value) || {}).example || ''; });

    // Two framed plans per WhatsApp number (Simon, 5 Dec 2026): after that a person prices it. Asked before the upload;
    // the portal checks again at intake. If the check can't answer, the upload goes ahead.
    const allowed = (e164) => fetch('/.netlify/functions/plan-allowance', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone: e164 }) })
        .then((r) => r.json()).then((d) => !(d && d.ok && d.allowed === false)).catch(() => true);

    request.addEventListener('submit', (event) => {
        event.preventDefault();
        const ph = checkPhone(true);
        if (!request.reportValidity()) return;
        if (!ph.ok) { local.focus(); return; }
        request.querySelector('[name="phone"]').value = ph.e164;
        request.querySelector('[name="confirm"]').value = 'whatsapp';
        checkPlan().then((v) => {
            if (v && !v.ok) {
                show('<strong>Your plan file can’t be used.</strong><p>' + esc(v.title) + ' See the note under the file box for what to send instead.</p>', true);
                planInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
                return;
            }
            return allowed(ph.e164).then((ok) => {
                if (ok) { sendRequest(); return; }
                show('<strong>You have already had two frames modelled online.</strong><p>That is the most we do automatically. For more quotes, ' +
                    'our team prices it with you directly: call or WhatsApp <a href="https://wa.me/' + WA + '" target="_blank" rel="noopener">+62 857-3988-8885</a>.</p>', true);
                if (window.iloTrack) window.iloTrack('plan_limit', {});
            });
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
                // The same words the portal's confirm link uses (frame-offer-core confirmLink): the message carries the ref.
                const wa = 'https://wa.me/' + WA + '?text=' + encodeURIComponent('Hi ILO, please frame my plan ' + ref);
                showPlan(null);
                if (phoneNote) { phoneNote.textContent = ''; phoneNote.className = 'field-hint'; }
                show('<strong>One last step: confirm on WhatsApp. Reference ' + esc(ref) + '.</strong><p>We start framing your plan the moment ' +
                    'your message reaches us. Your 3D frame and price then come back in that chat, usually within 15 minutes in Bali business hours.</p>' +
                    '<a class="wa-go" href="' + esc(wa) + '" target="_blank" rel="noopener">✅ Confirm on WhatsApp</a>' +
                    '<ol class="if-confirm-steps"><li>Tap the button. WhatsApp opens with your reference typed in.</li><li>Press send.</li></ol>', false);
                if (window.iloTrack) window.iloTrack('generate_lead', { form_name: 'instant-frame' });
            })
            .catch(() => show('<strong>Sorry, that did not send.</strong><p>Please try again, or WhatsApp your plan to ' +
                '<a href="https://wa.me/6285739888885" target="_blank" rel="noopener">+62 857-3988-8885</a>.</p>', true))
            .finally(() => { btn.disabled = false; btn.textContent = original; });
    }
})();
