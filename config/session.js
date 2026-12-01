import { jwtDecode } from 'jwt-decode';

export function sessionUser(data, allowedRoles, profile = {}) {
  const claims = jwtDecode(data.access_token);
  const role = allowedRoles.find(value => String(claims.scope || '').split(/\s+/).includes(value));
  if (!role || !claims.sub || claims.userId == null || !data.refresh_token) {
    throw new Error('Tài khoản hoặc phiên đăng nhập không hợp lệ.');
  }
  return {
    ...claims,
    token: data.access_token,
    roleName: role,
    fullName: profile.fullName || data.fullName,
    avatarUrl: profile.avatarUrl,
    chefId: profile.chefId ?? claims.chefId,
  };
}

export function errorMessage(error, fallback = 'Không thể hoàn tất yêu cầu.') {
  if (error.response?.status === 429) return 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.';
  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') return 'Yêu cầu quá thời gian chờ. Vui lòng kiểm tra kết quả trước khi thử lại.';
  if (error.request && !error.response) return 'Không thể kết nối tới máy chủ.';
  const data = error.response?.data;
  if (typeof data === 'string' && data.trim() && !data.trim().startsWith('<')) return data;
  if (data?.message) return data.message;
  const fields = data?.errors ?? data;
  if (error.response?.status === 400 && fields && typeof fields === 'object') {
    const messages = Object.values(fields).filter(value => typeof value === 'string');
    if (messages.length) return messages.join(' ');
  }
  return error.response ? fallback : error.message || fallback;
}

export function createSession({ base, load, save, profile, allowedRoles, onUser, onLogout }) {
  let generation = 0;
  let current = null;
  let refreshTask = null;
  let writes = Promise.resolve();
  const persist = value => {
    const next = writes.then(() => save(value));
    writes = next.catch(() => {});
    return next;
  };

  const revoke = pair => {
    if (pair?.access_token && pair?.refresh_token) {
      return base.post('/logout', { accessToken: pair.access_token, refreshToken: pair.refresh_token }).catch(() => {});
    }
  };

  async function establish(pair, epoch) {
    let user;
    try { user = sessionUser(pair, allowedRoles); } catch (error) {
      void revoke(pair);
      throw error;
    }
    if (epoch !== generation) { void revoke(pair); return null; }
    current = { pair, user };
    await persist(pair);
    if (epoch !== generation) return null;
    const details = await profile(user.token).catch(() => ({}));
    if (epoch !== generation) return null;
    user = sessionUser(pair, allowedRoles, details);
    current = { pair, user };
    onUser(user);
    return user;
  }

  const session = {
    epoch: () => generation,
    login: async (endpoint, credentials) => {
      const epoch = ++generation;
      const { data } = await base.post(endpoint, credentials);
      return establish(data, epoch);
    },
    refresh: (sentToken, epoch = generation) => {
      if (epoch !== generation) return Promise.resolve(null);
      if (refreshTask?.epoch === epoch) return refreshTask.promise;
      if (sentToken && current?.user.token && sentToken !== current.user.token) return Promise.resolve(current.user);
      const task = { epoch };
      task.promise = (async () => {
        const refreshToken = current?.pair.refresh_token || await load();
        if (!refreshToken || epoch !== generation) return null;
        const { data } = await base.post('/refresh-token', { refreshToken });
        return establish(data, epoch);
      })().finally(() => { if (refreshTask === task) refreshTask = null; });
      refreshTask = task;
      return task.promise;
    },
    clear: async ({ remote = false, epoch = generation } = {}) => {
      if (epoch !== generation) return;
      ++generation;
      const pair = current?.pair;
      current = null;
      onUser(null);
      await persist(null);
      if (remote && pair) {
        try { await onLogout?.(pair.access_token); } finally { await revoke(pair); }
      }
    },
  };
  return session;
}
