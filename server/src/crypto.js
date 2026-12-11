// Chiffrement AES-256-GCM du mot de passe Nextcloud, clé dérivée de CONGELO_SECRET.
import crypto from 'node:crypto';

function key() {
  const secret = process.env.CONGELO_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('CONGELO_SECRET absent ou trop court (fichier .env).');
  }
  return crypto.createHash('sha256').update(secret).digest();
}

export function encrypt(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), data.toString('base64')].join(':');
}

export function decrypt(blob) {
  const [v, iv, tag, data] = String(blob).split(':');
  if (v !== 'v1') throw new Error('Format de secret inconnu.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
}
