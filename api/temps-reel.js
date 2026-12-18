// GET /api/temps-reel?role=ecran|telephone → jeton Ably (WebSocket) aux droits limités
import { tempsReelActif, demandeDeJeton } from '../lib/temps-reel.js';

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!tempsReelActif) {
    return res.status(503).json({ erreur: 'Temps réel non configuré (variable ABLY_API_KEY absente).' });
  }
  const role = req.query.role === 'telephone' ? 'telephone' : 'ecran';
  return res.status(200).json(demandeDeJeton(role));
}
