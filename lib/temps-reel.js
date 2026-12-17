// Temps réel avec Ably (WebSocket).
// Le serveur publie chaque nouveau pixel sur le canal « ecran » ;
// l'écran et les téléphones y sont abonnés en WebSocket.
// Variable à créer dans Vercel : ABLY_API_KEY (« nomDeCle:secret »).
// Sans elle, tout fonctionne quand même : l'écran interroge le serveur régulièrement.
import crypto from 'node:crypto';

const CLE = process.env.ABLY_API_KEY || '';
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
// d'Ably contre un jeton temporaire, limité à « écouter » le canal.
// La clé secrète ne quitte jamais le serveur.
export function demandeDeJeton() {
  const [keyName, secret] = CLE.split(':');
  const capability = JSON.stringify({ [CANAL]: ['subscribe'] });
  const ttl = String(60 * 60 * 1000); // 1 heure, renouvelé automatiquement
  const timestamp = String(Date.now());
  const nonce = crypto.randomBytes(12).toString('hex');
  const clientId = '';
  const texte = [keyName, ttl, capability, clientId, timestamp, nonce, ''].join('\n');
  const mac = crypto.createHmac('sha256', secret).update(texte).digest('base64');
  return { keyName, ttl: Number(ttl), capability, timestamp: Number(timestamp), nonce, mac };
}
