export async function askChatbot(client, message, language, signal) {
  const locale = language?.split('-')[0] === 'en' ? 'en' : 'vi';
  const { data } = await client.post('/chatbot/ask', { message, locale }, { signal });
  if (typeof data?.reply !== 'string' || !data.reply.trim() || typeof data.suggestContactAdmin !== 'boolean') {
    throw new Error('Invalid chatbot response');
  }
  return data;
}
