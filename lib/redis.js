// Petit client pour Upstash Redis via son API REST (aucune dépendance).
// Vercel injecte KV_REST_API_URL et KV_REST_API_TOKEN quand la base
// est connectée au projet (Storage > Upstash for Redis).

const URL_BASE = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const JETON = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

export const baseConnectee = Boolean(URL_BASE && JETON);

// Exécute plusieurs commandes d'un coup, renvoie leurs résultats dans l'ordre
export async function commandes(liste) {
  const rep = await fetch(`${URL_BASE}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${JETON}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(liste),
  });
  if (!rep.ok) throw new Error(`Redis : HTTP ${rep.status}`);
  const resultats = await rep.json();
  return resultats.map((r) => {
    if (r.error) throw new Error(`Redis : ${r.error}`);
    return r.result;
  });
}

// La journée commence et finit à l'heure de Paris : AAAA-MM-JJ
export function jourParis(date = new Date()) {
  return new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(date);
}

// Les 12 couleurs par défaut (utilisées pour les tests dans admin.js)
export const COULEURS = [
  '#f2efe9', '#e6d5b8', '#d99b26', '#e06d3b', '#b84435', '#6e232a',
  '#8fa98f', '#2d5a47', '#2b7a88', '#7ea4b8', '#2b458f', '#1d2645',
];

export const estCouleurValide = (c) => /^#[0-9a-f]{6}$/.test(c);

// Garde-fou : au-delà, l'écran ne prend plus de pixels pour la journée
export const MAX_PIXELS_PAR_JOUR = 10000;

export function pasDeBase(res) {
  res.status(503).json({
    erreur: 'La base de données n’est pas connectée. Dans Vercel : Storage > Upstash for Redis > Connect, puis redéployer.',
  });
}
