import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { HttpError } from '../utils/http-error.js';

function ensureCloudinary() {
  if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) throw new HttpError(503, 'Chưa cấu hình Cloudinary trong backend/.env', 'CLOUDINARY_NOT_CONFIGURED');
}
function signature(params: Record<string, string>) {
  const canonical = Object.keys(params).sort().map(key => `${key}=${params[key]}`).join('&');
  return crypto.createHash('sha1').update(canonical + env.CLOUDINARY_API_SECRET).digest('hex');
}
export function createCloudinaryUploadSignature() {
  ensureCloudinary();
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = 'technest/products';
  const params = { folder, timestamp: String(timestamp) };
  return { cloudName: env.CLOUDINARY_CLOUD_NAME, apiKey: env.CLOUDINARY_API_KEY, timestamp, folder, signature: signature(params), uploadUrl: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload` };
}
export async function deleteCloudinaryImage(publicId: string) {
  ensureCloudinary();
  const timestamp = Math.floor(Date.now() / 1000);
  const params = { public_id: publicId, timestamp: String(timestamp) };
  const form = new URLSearchParams({ ...params, api_key: env.CLOUDINARY_API_KEY, signature: signature(params) });
  const response = await fetch(`https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/destroy`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form });
  const result: any = await response.json().catch(() => ({}));
  if (!response.ok || result.result !== 'ok' && result.result !== 'not found') throw new HttpError(502, 'Không thể xóa ảnh trên Cloudinary', 'CLOUDINARY_DELETE_FAILED');
  return result;
}
