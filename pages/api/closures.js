import { loadOverrides, saveOverrides } from '../../lib/store';
import { verifyEditPin } from '../../lib/auth';

export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method === 'GET') {
    const data = loadOverrides();
    return res.status(200).json(data.closures);
  }

  if (req.method === 'POST') {
    const auth = verifyEditPin(req.body && req.body.pin);
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });
    const { date, note, by } = req.body || {};
    if (!date) return res.status(400).json({ error: 'Date required' });
    const data = loadOverrides();
    data.closures[date] = {
      note: note || 'Daycare Closed',
      by: by || 'Parent',
      at: new Date().toISOString(),
    };
    const saved = saveOverrides(data);
    return res.status(200).json({ success: true, closures: saved.closures });
  }

  if (req.method === 'DELETE') {
    const auth = verifyEditPin(req.body && req.body.pin);
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });
    const { date } = req.body || {};
    if (!date) return res.status(400).json({ error: 'Date required' });
    const data = loadOverrides();
    delete data.closures[date];
    const saved = saveOverrides(data);
    return res.status(200).json({ success: true, closures: saved.closures });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
