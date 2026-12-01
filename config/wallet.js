const paypalCheckout = /^https:\/\/www\.(?:sandbox\.)?paypal\.com\/checkoutnow\?token=[A-Za-z0-9_-]+$/;

export function parseWalletAmount(input) {
  const value = input.trim().replace(',', '.');
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return null;
  const amount = Number(value);
  return Number.isSafeInteger(Math.round(amount * 100)) && amount > 0 ? amount : null;
}

export function supportsWalletDeposit(apiOrigin, callbackOrigin) {
  const origin = callbackOrigin.trim().replace(/\/+$/, '').toLowerCase();
  return /^https:\/\/[a-z0-9.-]+(?::\d+)?$/.test(origin) && origin === apiOrigin.replace(/\/+$/, '').toLowerCase();
}

export async function createDepositCheckout(client, walletId, amount) {
  const { data } = await client.post('/payment/deposit', null, { params: { walletId, amount, returnToApp: true } });
  const url = typeof data === 'string' ? data.trim() : '';
  if (!paypalCheckout.test(url)) throw new Error('Invalid PayPal checkout link');
  return url;
}

export async function createWithdrawalRequest(client, userId, amount, note) {
  const { data, status } = await client.post('/wallet-requests', {
    userId,
    requestType: 'WITHDRAWAL',
    amount,
    note,
  });
  if (status !== 201 || data?.status !== 'PENDING' || !data?.id) {
    throw new Error('Withdrawal request was not confirmed');
  }
  return data;
}
