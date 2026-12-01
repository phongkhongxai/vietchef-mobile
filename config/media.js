import { API_ORIGIN } from './origin.js';

const DOWNLOAD_PATH = '/api/v1/media/download/';
export const CHAT_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
export const CHAT_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];

export async function uploadChatImage(api, recipient, file) {
  const form = new FormData();
  form.append('file', file);
  const { data: result } = await api.post('/media/upload', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    params: { folder: 'chat', recipient },
  });
  const objectName = result?.data?.objectName;
  if (!result?.success || typeof objectName !== 'string' || !objectName.startsWith('chat/users/')) {
    throw new Error('Không thể tải ảnh chat lên.');
  }
  return mediaUrl(DOWNLOAD_PATH + objectName.split('/').map(encodeURIComponent).join('/'));
}

export function mediaUrl(value) {
  if (typeof value !== 'string') return value;
  if (value.startsWith(DOWNLOAD_PATH)) return API_ORIGIN + value;
  const match = value.match(/^https?:\/\/[^/?#:]+:9000\/vietchefs-media\/([^?#]+)$/i);
  return match ? API_ORIGIN + DOWNLOAD_PATH + match[1] : value;
}

export function privateMediaPath(value) {
  const url = mediaUrl(value);
  const prefix = API_ORIGIN + DOWNLOAD_PATH;
  if (typeof url !== 'string' || !url.startsWith(prefix)) return null;
  const key = url.slice(prefix.length);
  return /^(chat|media|images\/booking_detail)\//.test(key) ? '/media/download/' + key : null;
}

export function normalizeMedia(data, key) {
  if (Array.isArray(data)) return data.map(value => normalizeMedia(value, key));
  if (data && Object.getPrototypeOf(data) === Object.prototype) {
    return Object.fromEntries(Object.entries(data).map(([name, value]) => [name, normalizeMedia(value, name)]));
  }
  return /url$|urls$|^content$/i.test(key || '') ? mediaUrl(data) : data;
}

export function mediaSource(value, token) {
  const uri = mediaUrl(value);
  if (!uri) return undefined;
  return token && privateMediaPath(uri) ? { uri, headers: { Authorization: 'Bearer ' + token } } : { uri };
}
