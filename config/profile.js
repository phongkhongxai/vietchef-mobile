const profileFields = ['fullName', 'phone', 'dob', 'gender'];
const avatarTypes = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };

export function profileChanges(saved, draft) {
  const changes = {};
  for (const field of profileFields) {
    if (draft[field] !== saved[field]) changes[field] = draft[field]?.trim() ?? '';
  }
  return changes;
}

export function dateForProfile(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export async function savePersonalProfile(client, changes, avatar) {
  if (!avatar && Object.keys(changes).length === 0) return null;

  const form = new FormData();
  for (const [field, value] of Object.entries(changes)) form.append(field, value);
  if (avatar) {
    const filename = avatar.uri.split('/').pop();
    const extension = filename.match(/\.(\w+)$/)?.[1]?.toLowerCase();
    const type = avatarTypes[extension] ?? avatar.mimeType ?? 'image/jpeg';
    form.append('file', { uri: avatar.uri, name: filename || 'avatar.jpg', type });
  }
  const response = await client.put('/users/profile', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data;
}
