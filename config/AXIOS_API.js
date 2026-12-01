import axios from 'axios';
import { useContext, useMemo } from 'react';
import { AuthContext } from './AuthContext';
import { API_ORIGIN } from './origin';
import { normalizeMedia } from './media';
import { errorMessage } from './session';

export default function useAxios() {
  const { user, session } = useContext(AuthContext);
  const token = user?.token;
  return useMemo(() => {
    const client = axios.create({
      baseURL: API_ORIGIN + '/api/v1',
      timeout: 20000,
      paramsSerializer: { indexes: null },
      headers: token ? { Authorization: 'Bearer ' + token } : {},
    });
    const epoch = session.epoch();
    client.interceptors.response.use(response => {
      response.data = normalizeMedia(response.data);
      return response;
    }, async error => {
      const request = error.config;
      if (error.response?.status === 401 && token && request && !request._refreshed && !request.signal?.aborted) {
        request._refreshed = true;
        try {
          const user = await session.refresh(token, epoch);
          if (user && request.method === 'get' && !request.signal?.aborted) {
            request.headers.Authorization = 'Bearer ' + user.token;
            return client(request);
          }
        } catch (refreshError) {
          if ([400, 401, 403].includes(refreshError.response?.status)) await session.clear({ epoch });
        }
      }
      if (!axios.isCancel(error)) error.message = errorMessage(error);
      throw error;
    });
    return client;
  }, [session, token]);
}
