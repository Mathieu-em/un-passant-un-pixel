// Temps réel avec Ably (WebSocket).
// Le serveur publie chaque nouveau pixel sur le canal « ecran » ;
// l'écran et les téléphones y sont abonnés en WebSocket.
// Variable à créer dans Vercel : ABLY_API_KEY (« nomDeCle:secret »).
// Sans elle, tout fonctionne quand même : l'écran interroge le serveur régulièrement.
import crypto from 'node:crypto';

const CLE = (process.env.ABLY_API_KEY || '').trim().replace(/^["']|["']$/g, '');
const REST = process.env.ABLY_REST_URL || 'https://rest.ably.io';
export const CANAL = 'ecran';
export const tempsReelActif = CLE.includes(':');

// Publie un message sur le canal. N'échoue jamais : au pire, l'écran
// rattrape le pixel à sa prochaine vérification.
export async function publier(nom, donnees) {
  if (!tempsReelActif) return;
  try {
    const rep = await fetch(`${REST}/channels/${CANAL}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(CLE).toString('base64')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: nom, data: JSON.stringify(donnees) }),
      signal: AbortSignal.timeout(3000),
    });
    if (!rep.ok) console.error('Ably :', rep.status, await rep.text());
  } catch (e) {
    console.error('Ably injoignable :', e.message);
  }
}

// Demande de jeton signée (TokenRequest) : le navigateur l'échange auprès
// d'Ably contre un jeton temporaire aux droits limités.
// La clé secrète ne quitte jamais le serveur.
// Deux canaux :
//  « ecran »  : les pixels posés (publiés par le serveur seulement)
//  « apercu » : la couleur qu'un passant regarde avant de valider
//               (publiée par les téléphones, rien n'est enregistré)
export function demandeDeJeton(role = 'ecran') {
  const [keyName, secret] = CLE.split(':');
  const droits = role === 'telephone'
    ? { [CANAL]: ['subscribe'], apercu: ['publish'] }
    : { [CANAL]: ['subscribe'], apercu: ['subscribe'] };
  const capability = JSON.stringify(droits);
  const ttl = String(60 * 60 * 1000); // 1 heure, renouvelé automatiquement
  const timestamp = String(Date.now());
  const nonce = crypto.randomBytes(12).toString('hex');
  const clientId = `${role}-${crypto.randomBytes(6).toString('hex')}`;
  const texte = [keyName, ttl, capability, clientId, timestamp, nonce, ''].join('\n');
  const mac = crypto.createHmac('sha256', secret).update(texte).digest('base64');
  return { keyName, ttl: Number(ttl), capability, clientId, timestamp: Number(timestamp), nonce, mac };
}

export async function creerJeton(role = 'ecran') {
  const req = demandeDeJeton(role);
  const rep = await fetch(`${REST}/keys/${encodeURIComponent(req.keyName)}/requestToken`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
    signal: AbortSignal.timeout(4000),
  });
  const data = await rep.json().catch(() => ({}));
  if (!rep.ok) {
    const msg = data?.error?.message || `HTTP ${rep.status}`;
    const code = data?.error?.code ? `${data.error.code} : ` : '';
    throw new Error(`Ably (${code}${msg})`);
  }
  return data;
}
