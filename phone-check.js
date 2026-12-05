// WhatsApp number check for the Instant Frame form (Simon, 5 Dec 2026). A plan is only framed for a number that can
// get the result: IF-FKCO34 was framed and priced, then WhatsApp refused it because the typed number was one digit
// short. Here the client picks a country and the number must have that country's mobile shape; the portal then waits
// for the client's own WhatsApp message before Framer runs (the real proof the number works).
// Browser: window.iloPhoneCheck. Node (tests): module.exports.
(function (root) {
    // Mobile numbers only: WhatsApp lives on mobiles. `n` = national digits without the leading 0.
    const COUNTRIES = [
        { code: '62', label: 'ID +62', name: 'Indonesia', ok: (n) => /^8\d{8,11}$/.test(n), example: '812 3456 7890' },
        { code: '61', label: 'AU +61', name: 'Australia', ok: (n) => /^4\d{8}$/.test(n), example: '412 345 678' },
        { code: '65', label: 'SG +65', name: 'Singapore', ok: (n) => /^[89]\d{7}$/.test(n), example: '8123 4567' },
        { code: '64', label: 'NZ +64', name: 'New Zealand', ok: (n) => /^2\d{7,9}$/.test(n), example: '21 123 4567' },
        { code: '44', label: 'UK +44', name: 'UK', ok: (n) => /^7\d{9}$/.test(n), example: '7700 900123' },
        { code: '1', label: 'US/CA +1', name: 'USA / Canada', ok: (n) => /^[2-9]\d{9}$/.test(n), example: '415 555 0123' },
        { code: '', label: 'Other +', name: 'Other', ok: null, example: '+31 6 1234 5678' },
    ];
    const byCode = (c) => COUNTRIES.find((x) => x.code === c) || COUNTRIES[COUNTRIES.length - 1];

    // Returns { ok: true, e164: '+61412345678', pretty } or { ok: false, error } — the error says exactly what is wrong.
    function check(countryCode, typed) {
        const raw = String(typed || '').trim();
        if (!raw) return { ok: false, error: 'Enter your WhatsApp number.' };
        if (/[a-z]/i.test(raw)) return { ok: false, error: 'Use digits only.' };
        let digits = raw.replace(/\D+/g, '');
        let cc = countryCode;
        // A full international number typed in (+61…, 0061…): use its own country code.
        if (/^\s*(\+|00)/.test(raw)) {
            digits = raw.replace(/^\s*(\+|00)/, '').replace(/\D+/g, '');
            const known = COUNTRIES.find((x) => x.code && digits.startsWith(x.code) && x.ok(digits.slice(x.code.length)));
            if (known) return done(known.code, digits.slice(known.code.length));
            if (digits.length < 8 || digits.length > 15) return { ok: false, error: 'That international number is too ' + (digits.length < 8 ? 'short' : 'long') + '. Check it, including the country code.' };
            if (cc && byCode(cc).ok && digits.startsWith(cc)) return { ok: false, error: byCode(cc).name + ' mobiles look like ' + byCode(cc).example + '. Check the number.' };
            return done(null, digits);
        }
        const c = byCode(cc);
        if (!c.ok) return { ok: false, error: 'Type the full number starting with + and the country code, e.g. ' + c.example + '.' };
        if (digits.startsWith(c.code) && c.ok(digits.slice(c.code.length))) digits = digits.slice(c.code.length);
        digits = digits.replace(/^0+/, '');
        if (!c.ok(digits)) {
            const name = c.name;
            return { ok: false, error: name + ' mobile numbers look like ' + c.example + ' (' + (digits.length) + ' digits typed). Check for a missing or extra digit.' };
        }
        return done(c.code, digits);

        function done(code, national) {
            const e164 = '+' + (code || '') + national;
            return { ok: true, e164, pretty: code ? '+' + code + ' ' + national.replace(/(\d{3,4})(?=(\d{3,4})+$)/g, '$1 ') : e164 };
        }
    }

    const api = { COUNTRIES, check };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.iloPhoneCheck = api;
})(typeof window !== 'undefined' ? window : globalThis);
