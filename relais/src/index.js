// Relais Marco : l'iPhone (Traccar Client) envoie sa position, l'iPad la recoit aussitot.
// Rien n'est enregistre. La cle, tiree au hasard par l'iPad, isole chaque voiture.
import { DurableObject } from 'cloudflare:workers';

const KEY = /^[0-9a-f]{32}$/;

export default {
  async fetch(req, env) {
    const room = (key) => env.VOITURE.get(env.VOITURE.idFromName(key));
    if (req.headers.get('Upgrade') === 'websocket') {
      // la cle passe en sous-protocole, pour ne pas trainer dans une adresse
      const key = (req.headers.get('Sec-WebSocket-Protocol') || '').split(',').map((s) => s.trim())[1] || '';
      return KEY.test(key) ? room(key).fetch(req) : new Response('cle', { status: 403 });
    }
    if (req.method === 'POST') {
      if (Number(req.headers.get('Content-Length')) > 4096) return new Response('trop long', { status: 413 });
      const p = new URLSearchParams(await req.text());
      const key = p.get('id') || '';
      if (!KEY.test(key)) return new Response('cle', { status: 403 });
      const n = (k) => { const v = p.get(k); return v === null || v === '' || !Number.isFinite(+v) ? null : +v; };
      const lat = n('lat'), lon = n('lon');
      // sans position (simple signe de vie) : on accepte, sans rien transmettre
      if (lat === null || lon === null || Math.abs(lat) > 90 || Math.abs(lon) > 180) return new Response('ok');
      const kn = n('speed'), cap = n('bearing');
      await room(key).envoie(JSON.stringify({
        lat, lon, acc: n('accuracy') ?? 10, alt: n('altitude'), t: n('timestamp'),
        v: kn !== null && kn >= 0 ? kn / 1.94384 : null, cap: cap !== null && cap >= 0 ? cap : null,
      }));
      return new Response('ok');
    }
    return new Response('Relais Marco en service.', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  },
};

export class Voiture extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  fetch() {
    const [client, serveur] = Object.values(new WebSocketPair());
    const l = this.ctx.getWebSockets();
    if (l.length > 3) l[0].close(1000, 'remplace');
    this.ctx.acceptWebSocket(serveur);
    return new Response(null, { status: 101, webSocket: client, headers: { 'Sec-WebSocket-Protocol': 'marco' } });
  }
  envoie(m) { for (const w of this.ctx.getWebSockets()) { try { w.send(m); } catch {} } }
  webSocketMessage() {}
  webSocketClose(w, code) { try { w.close(code === 1005 || code === 1006 ? 1000 : code); } catch {} }
}
