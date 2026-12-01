import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession, sessionUser, errorMessage } from '../config/session.js';
import * as webSession from '../../viet-chef-web-main/src/config/session.js';
import { depositBooking, quotedBookingFields } from '../config/booking.js';
import { chatTime, reconcileMessages } from '../config/chat.js';
import { createDepositCheckout, createWithdrawalRequest, parseWalletAmount, supportsWalletDeposit } from '../config/wallet.js';
import axios from 'axios';
import { dateForProfile, profileChanges, savePersonalProfile } from '../config/profile.js';
import * as appMedia from '../config/media.js';
import * as webMedia from '../../viet-chef-web-main/src/config/media.js';
import { mergeNotifications, notificationRoute } from '../config/notifications.js';
import { askChatbot } from '../config/chatbot.js';

const claim = scope => ({ sub: 'test-user', userId: 42, scope });
const jwt = scope => 'e30.' + Buffer.from(JSON.stringify(claim(scope))).toString('base64url') + '.stub';
const pair = (role, refresh) => ({ access_token: jwt(role), refresh_token: refresh, fullName: 'Test User' });

test('notification pages deduplicate IDs and link to the correct role-specific screen', () => {
  assert.deepEqual(mergeNotifications([{ id: 2, read: false }], [{ id: 2, read: true }, { id: 1, read: false }]),
    [{ id: 2, read: true }, { id: 1, read: false }]);
  assert.deepEqual(notificationRoute({ title: 'Booking Confirmed' }, 'ROLE_CUSTOMER'),
    { pathname: '/screen/history', params: { tab: 'confirm' } });
  assert.deepEqual(notificationRoute({ screen: 'BookingDetail', bookingDetailId: 17 }, 'ROLE_CHEF'),
    { pathname: '/screen/detailsScheduleBooking', params: { bookingId: 17 } });
  assert.equal(notificationRoute({ screen: 'CustomerWalletScreen' }, 'ROLE_CUSTOMER'), '/screen/wallet');
  assert.equal(notificationRoute({ screen: 'ChefDashboard' }, 'ROLE_CUSTOMER'), null);
});

for (const [client, media] of [['Android', appMedia], ['admin web', webMedia]]) {
  test(`${client} uploads chat images as multipart for the selected recipient`, async () => {
    const file = new File(['image bytes'], 'photo.png', { type: 'image/png' });
    const calls = [];
    const objectName = 'chat/users/42/51/2026/12/01/photo.png';
    const api = axios.create({
      adapter: async request => {
        calls.push(request);
        return { data: { success: true, data: { objectName, url: 'http://localhost:9000/vietchefs-media/other.png' } } };
      },
    });
    const url = await media.uploadChatImage(api, 'chef-test', file);
    const [request] = calls;
    assert.equal(calls.length, 1);
    assert.equal(request.method, 'post');
    assert.equal(request.url, '/media/upload');
    assert.equal(request.headers.getContentType(), 'multipart/form-data');
    assert.deepEqual(request.params, { folder: 'chat', recipient: 'chef-test' });
    assert.equal(request.data.get('file'), file);
    assert.equal(media.privateMediaPath(url), '/media/download/' + objectName);
    assert.equal(url, media.mediaUrl('/api/v1/media/download/' + objectName));
    await assert.rejects(() => media.uploadChatImage({
      post: async () => ({ data: { success: true, data: { objectName: 'media/users/42/photo.png' } } }),
    }, 'chef-test', file), /Không thể tải ảnh chat/);
  });
}

test('sends only changed profile fields as multipart even when Google profile has no phone', async () => {
  const original = { fullName: 'Test User', phone: null, gender: 'default', avatarUrl: 'https://example.test/avatar.jpg' };
  const edited = { ...original, fullName: '  Nguyễn O’Neil  ', dob: dateForProfile(new Date(1995, 0, 2)) };
  const calls = [];
  const client = axios.create({
    adapter: async request => {
      calls.push(request);
      return { data: { ...original, fullName: request.data.get('fullName') } };
    },
  });

  assert.equal(await savePersonalProfile(client, profileChanges(original, original)), null);
  const updated = await savePersonalProfile(client, profileChanges(original, edited));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'put');
  assert.equal(calls[0].url, '/users/profile');
  assert.equal(calls[0].headers.getContentType(), 'multipart/form-data');
  assert.deepEqual([...calls[0].data.entries()], [['fullName', 'Nguyễn O’Neil'], ['dob', '1995-01-02']]);
  assert.equal(updated.fullName, 'Nguyễn O’Neil');
});

test('accepts backend scope and validates the client role', () => {
  assert.equal(sessionUser(pair('ROLE_CHEF', 'a'), ['ROLE_CHEF']).roleName, 'ROLE_CHEF');
  assert.equal(webSession.sessionUser(pair('ROLE_ADMIN', 'a'), ['ROLE_ADMIN']).userId, 42);
  assert.throws(() => webSession.sessionUser(pair('ROLE_CUSTOMER', 'a'), ['ROLE_ADMIN']));
  assert.throws(() => sessionUser({ access_token: 'broken' }, ['ROLE_CUSTOMER']));
});

for (const [client, create, role] of [
  ['Android', createSession, 'ROLE_CUSTOMER'],
  ['admin', webSession.createSession, 'ROLE_ADMIN'],
]) {
  test(client + ' coalesces refresh and persists the rotated token', async () => {
    const calls = [];
    let stored = 'old';
    const session = create({
      base: { post: async (path, body) => { calls.push([path, body]); return { data: pair(role, 'new') }; } },
      allowedRoles: [role], load: async () => stored,
      save: async data => { stored = data?.refresh_token; },
      profile: async () => ({ fullName: 'Profile' }), onUser: () => {},
    });
    const results = await Promise.all([session.refresh(), session.refresh()]);
    assert.deepEqual(calls, [['/refresh-token', { refreshToken: 'old' }]]);
    assert.equal(stored, 'new');
    assert.equal(results[0].fullName, 'Profile');
    assert.equal(results[1], results[0]);
  });
}

test('logout invalidates a pending refresh and revokes the arriving pair', async () => {
  let resolveRefresh;
  const calls = [];
  const refresh = new Promise(resolve => { resolveRefresh = resolve; });
  let stored = 'old';
  let current;
  const session = createSession({
    base: { post: async (path, body) => {
      calls.push([path, body]);
      if (path === '/refresh-token') return refresh;
      return {};
    } },
    allowedRoles: ['ROLE_CUSTOMER'], load: async () => stored,
    save: async data => { stored = data?.refresh_token; },
    profile: async () => ({}), onUser: user => { current = user; },
  });
  const inFlight = session.refresh();
  await Promise.resolve();
  await session.clear({ remote: true });
  resolveRefresh({ data: pair('ROLE_CUSTOMER', 'new') });
  assert.equal(await inFlight, null);
  assert.equal(current, null);
  assert.equal(stored, undefined);
  assert.equal(calls[1][0], '/logout');
  assert.equal(calls[1][1].refreshToken, 'new');
});

test('keeps backend quote in minutes and rejects missing amounts', () => {
  assert.equal(quotedBookingFields({ totalPrice: 12, discountAmout: 1 }, 90).totalCookTime, 90);
  assert.equal(quotedBookingFields({ totalPrice: 17, totalCookTime: 60, discountAmout: 3 }).discountAmout, 3);
  assert.throws(() => quotedBookingFields({}), /báo giá/);
});

test('rejects an HTTP 200 deposit failure and propagates a timeout without retry', async () => {
  await assert.rejects(depositBooking({ post: async () => ({ status: 200, data: { success: false, message: 'Insufficient balance' } }) }, 3), /Insufficient balance/);
  await assert.rejects(depositBooking({ post: async () => ({ data: { success: false, data: { status: 'PENDING_FIRST_CYCLE' } } }) }, 3), error => error.booking.status === 'PENDING_FIRST_CYCLE');
  assert.deepEqual(await depositBooking({ post: async () => ({ data: { success: true, data: { id: 3 } } }) }, 3), { id: 3 });
  let attempts = 0;
  const timeout = Object.assign(new Error('timeout'), { code: 'ECONNABORTED' });
  await assert.rejects(depositBooking({ post: async () => { attempts++; throw timeout; } }, 3), timeout);
  assert.equal(attempts, 1);
  assert.match(errorMessage(timeout), /kiểm tra kết quả/);
});

test('reconciles a saved message without duplicating the optimistic entry', () => {
  const pending = { senderId: 'a', recipientId: 'b', contentType: 'text', content: 'hello', timestamp: '2026-11-25T10:10:15', pending: true };
  const saved = { ...pending, id: 'stored-id', timestamp: [2026, 11, 25, 10, 10, 16], pending: false };
  assert.equal(chatTime(saved.timestamp), '2026-11-25T10:10:16');
  assert.equal(reconcileMessages([saved], [pending]).length, 1);
  assert.equal(reconcileMessages([saved], [pending, pending]).length, 2);
});

test('creates a PayPal top-up for the wallet and accepts only its checkout URL', async () => {
  const url = 'https://www.sandbox.paypal.com/checkoutnow?token=ORDER123';
  const calls = [];
  const client = { post: async (...args) => { calls.push(args); return { data: url }; } };
  assert.equal(await createDepositCheckout(client, 7, 5.25), url);
  assert.deepEqual(calls, [['/payment/deposit', null, { params: { walletId: 7, amount: 5.25, returnToApp: true } }]]);
  await assert.rejects(createDepositCheckout({ post: async () => ({ data: 'https://example.test/checkoutnow?token=ORDER123' }) }, 7, 5));
  assert.equal(supportsWalletDeposit('http://127.0.0.1:8080', 'https://api.example.test'), false);
  assert.equal(supportsWalletDeposit('https://api.example.test/', 'https://api.example.test'), true);
});

test('submits a withdrawal once and accepts only a created pending request', async () => {
  assert.equal(parseWalletAmount('2,50'), 2.5);
  for (const input of ['2.001', '3abc', '1e3', '0', '-3', '']) assert.equal(parseWalletAmount(input), null);
  const calls = [];
  const pending = { id: 31, status: 'PENDING' };
  const accepted = await createWithdrawalRequest({ post: async (...args) => {
    calls.push(args);
    return { status: 201, data: pending };
  } }, 42, 2.5, 'Wallet withdrawal');
  assert.deepEqual(calls, [['/wallet-requests', { userId: 42, requestType: 'WITHDRAWAL', amount: 2.5, note: 'Wallet withdrawal' }]]);
  assert.equal(accepted, pending);
  await assert.rejects(createWithdrawalRequest({ post: async () => ({ status: 200, data: { success: false } }) }, 42, 2, 'test'));
  let attempts = 0;
  const timeout = new Error('timeout');
  await assert.rejects(createWithdrawalRequest({ post: async () => { attempts++; throw timeout; } }, 42, 2, 'test'), timeout);
  assert.equal(attempts, 1);
});

test('chatbot sends only the current question in a JSON body and exposes the support flag', async () => {
  const calls = [];
  const signal = new AbortController().signal;
  const response = { reply: 'Contact support.', suggestContactAdmin: true };
  const client = { post: async (...args) => {
    calls.push(args);
    return { data: response };
  } };
  assert.equal(await askChatbot(client, 'How do refunds work?', 'en-US', signal), response);
  assert.deepEqual(calls, [['/chatbot/ask', { message: 'How do refunds work?', locale: 'en' }, { signal }]]);
  await assert.rejects(askChatbot({ post: async () => ({ data: { reply: 'FAQ' } }) }, 'FAQ', 'vi', signal));
});
