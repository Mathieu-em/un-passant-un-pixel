// GET /api/temps-reel?role=ecran|telephone → jeton Ably (WebSocket) aux droits limités
import { tempsReelActif, creerJeton } from '../lib/temps-reel.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!tempsReelActif) {
    return res.status(503).json({ erreur: 'Temps réel non configuré (variable ABLY_API_KEY absente).' });
  }
  const role = req.query.role === 'telephone' ? 'telephone' : 'ecran';
  try {
    const jeton = await creerJeton(role);
    return res.status(200).json(jeton);
  } catch (e) {
    return res.status(502).json({ erreur: e.message });
  }
}
