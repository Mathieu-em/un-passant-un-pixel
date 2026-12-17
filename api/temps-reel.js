// GET /api/temps-reel → jeton Ably pour écouter le canal « ecran » en WebSocket
import { tempsReelActif, demandeDeJeton } from '../lib/temps-reel.js';

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!tempsReelActif) {
    return res.status(503).json({ erreur: 'Temps réel non configuré (variable ABLY_API_KEY absente).' });
  }
  return res.status(200).json(demandeDeJeton());
}
