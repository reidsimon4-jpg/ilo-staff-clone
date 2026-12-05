// Instant Frame upload limit (Simon, 5 Dec 2026): two framed plans per WhatsApp number, then a person prices it.
// The browser posts { phone } here before uploading; this asks the ILO portal, which answers allowed yes / no only.
// The portal token stays on Netlify. If anything fails the answer is "allowed": the portal checks again at intake.
//
// Site env vars (already set for submission-created): PORTAL_URL, CONNECT_TOKEN.

const json = (body, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

export default async (req) => {
    if (req.method !== 'POST') return json({ ok: false, error: 'POST only.' }, 405)
    let phone = ''
    try {
        const b = await req.json()
        phone = typeof b?.phone === 'string' ? b.phone.slice(0, 40) : ''
    } catch {
        return json({ ok: true, allowed: true })
    }
    const portalUrl = process.env.PORTAL_URL
    const token = process.env.CONNECT_TOKEN
    if (!portalUrl || !token || !phone) return json({ ok: true, allowed: true })
    try {
        const ctl = new AbortController()
        const t = setTimeout(() => ctl.abort(), 5000)
        const res = await fetch(`${portalUrl.replace(/\/$/, '')}/api/connect/frame/allowance`, {
            method: 'POST', signal: ctl.signal,
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ phone }),
        }).finally(() => clearTimeout(t))
        const d = await res.json().catch(() => null)
        return json({ ok: true, allowed: !(d && d.ok && d.allowed === false) })
    } catch (err) {
        console.error('plan-allowance: portal check failed', err)
        return json({ ok: true, allowed: true })
    }
}
