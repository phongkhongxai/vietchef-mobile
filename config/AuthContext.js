import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import axios from 'axios';
import { API_ORIGIN } from './origin';
import { mediaUrl } from './media';
import { createSession, errorMessage } from './session';

const base = axios.create({ baseURL: API_ORIGIN + '/no-auth', timeout: 10000 });
const googleFlowStorageKey = 'pendingGoogleWebLogin';
const profile = async token => {
  const { data } = await axios.get(API_ORIGIN + '/api/v1/users/profile', {
    headers: { Authorization: 'Bearer ' + token }, timeout: 6000,
  });
  return { ...data, avatarUrl: mediaUrl(data.avatarUrl) };
};
const load = () => SecureStore.getItemAsync('refreshToken');
const save = pair => pair ? SecureStore.setItemAsync('refreshToken', pair.refresh_token) : SecureStore.deleteItemAsync('refreshToken');

export const AuthContext = createContext();
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const googleCompletion = useRef(null);
  const router = useRouter();
  const session = useMemo(() => createSession({
    base, load, save, profile, onUser: setUser,
    allowedRoles: ['ROLE_CHEF', 'ROLE_CUSTOMER'],
    onLogout: token => axios.put(API_ORIGIN + '/api/v1/users/save-device-token/logout', null, {
      headers: { Authorization: 'Bearer ' + token }, timeout: 3000,
    }).catch(() => {}),
  }), []);

  useEffect(() => {
    const epoch = session.epoch();
    session.refresh(undefined, epoch).catch(error => {
      if (!error.request || [400, 401, 403].includes(error.response?.status)) return session.clear({ epoch });
    }).finally(() => setLoading(false));
  }, [session]);

  const login = async (usernameOrEmail, password, expoToken) => {
    try {
      return await session.login('/login', { usernameOrEmail, password, expoToken });

    } catch (error) {
      return { error: errorMessage(error, 'Đăng nhập thất bại.') };
    }
  };
  const startGoogleLogin = async () => {
    const { data } = await base.post('/google/web/start');
    await SecureStore.setItemAsync(googleFlowStorageKey, JSON.stringify({ state: data.state, flowKey: data.flowKey }));
    return data.authorizationUrl;
  };
  const completeGoogleLogin = useCallback(state => {
    if (typeof state !== 'string') return Promise.resolve(null);
    if (googleCompletion.current) {
      return googleCompletion.current.state === state ? googleCompletion.current.promise : Promise.resolve(null);
    }

    const task = { state };
    task.promise = (async () => {
      const stored = await SecureStore.getItemAsync(googleFlowStorageKey);
      const flow = stored ? JSON.parse(stored) : null;
      if (flow?.state !== state) return null;
      await SecureStore.deleteItemAsync(googleFlowStorageKey);
      const expoToken = await SecureStore.getItemAsync('expoPushToken').catch(() => null);
      return session.login('/google/web/complete', { flowKey: flow.flowKey, expoToken });
    })().finally(() => {
      if (googleCompletion.current === task) googleCompletion.current = null;
    });
    googleCompletion.current = task;
    return task.promise;
  }, [session]);
  const logout = () => {
    void session.clear({ remote: true }).catch(() => {});
    router.replace('/');
  };
  return (
    <AuthContext.Provider value={{ user, setUser, isGuest: !user, loading, login, startGoogleLogin, completeGoogleLogin, logout, logoutNoDirect: () => session.clear({ remote: true }), session }}>
      {loading ? null : children}
    </AuthContext.Provider>
  );
}
