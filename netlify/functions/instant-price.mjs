// Instant Frame price (ilo.net.au/instant-frame and /frames). The browser posts the building
// facts (or { catalogue: true, region }) here; this function asks the ILO portal, which prices them from the
// master price book (approved rates only, 40% floor) and sends back the range.
// The portal token stays on Netlify and never reaches the browser.
//
// Site env vars (already set for submission-created):
//   PORTAL_URL     e.g. https://infinityliving.netlify.app   (no trailing slash)
//   CONNECT_TOKEN  the same value as the portal's CONNECT_TOKEN

const json = (body, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

const OFFLINE = 'Instant pricing is offline right now. Send your plan below and we will price it by hand within one working day.'

export default async (req) => {
    if (req.method !== 'POST') return json({ ok: false, error: 'POST only.' }, 405)
    let b
    try {
        b = await req.json()
    } catch {
        return json({ ok: false, error: 'Something went wrong reading the form. Please try again.' }, 400)
    }
    // The ready-priced frames page asks for the catalogue (each frame priced from its real Framer weight).
    const catalogue = b && b.catalogue === true
    const input = catalogue ? { catalogue: true, region: String((b && b.region) || 'Bali') } : {
        floorM2: Number(b && b.floorM2),
        storeys: Number(b && b.storeys),
        roof: String((b && b.roof) || ''),
        gauge: String((b && b.gauge) || '0.95'),
        scope: String((b && b.scope) || ''),
        region: String((b && b.region) || ''),
        // Optional questions; empty = not answered. The portal refuses any value it has no measured weight for.
        wallHeight: String((b && b.wallHeight) || ''),
        clearSpan: String((b && b.clearSpan) || ''),
        layout: String((b && b.layout) || ''),
    }
    if (!catalogue && !(input.floorM2 >= 20 && input.floorM2 <= 5000)) return json({ ok: false, error: 'Floor area must be between 20 and 5,000 m².' }, 400)

    const portalUrl = process.env.PORTAL_URL
    const token = process.env.CONNECT_TOKEN
    if (!portalUrl || !token) {
        console.error('instant-price: PORTAL_URL or CONNECT_TOKEN not configured')
        return json({ ok: false, error: OFFLINE }, 503)
    }
    try {
        const res = await fetch(`${portalUrl.replace(/\/$/, '')}/api/connect/frame/estimate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify(input),
            signal: AbortSignal.timeout(8000),
        })
        if (!res.ok) {
            console.error(`instant-price: portal ${res.status} ${(await res.text()).slice(0, 200)}`)
            return json({ ok: false, error: OFFLINE }, 502)
        }
        return json(await res.json())
    } catch (err) {
        console.error('instant-price: portal call failed', err)
        return json({ ok: false, error: OFFLINE }, 502)
    }
}
