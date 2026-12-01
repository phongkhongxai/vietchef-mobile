import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { Stomp } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { AuthContext } from './AuthContext';
import useAxios from './AXIOS_API';
import { API_ORIGIN } from './origin';

export const SocketContext = createContext();

const emptyCounts = { notiNotChat: 0, chatNoti: 0 };

export function SocketProvider({ children }) {
  const { user } = useContext(AuthContext);
  const api = useAxios();
  const userId = user?.userId;
  const token = user?.token;
  const countRequest = useRef(null);
  const [client, setClient] = useState(null);
  const [lastMessage, setLastMessage] = useState(null);
  const [countState, setCountState] = useState(null);
  const [notificationRevision, setNotificationRevision] = useState(0);

  const refreshNotificationCounts = useCallback(async () => {
    if (!token || userId == null) return;
    countRequest.current?.abort();
    const request = new AbortController();
    countRequest.current = request;
    try {
      const { data } = await api.get('/notifications/my/count', { signal: request.signal });
      if (!request.signal.aborted) setCountState({ userId, counts: data });
    } catch {
      // Keep the last count while the device is offline.
    }
  }, [api, token, userId]);

  useEffect(() => {
    void refreshNotificationCounts();
    const resume = AppState.addEventListener('change', state => {
      if (state === 'active') {
        void refreshNotificationCounts();
        setNotificationRevision(value => value + 1);
      }
    });
    return () => {
      resume.remove();
      countRequest.current?.abort();
    };
  }, [refreshNotificationCounts]);

  useEffect(() => {
    setLastMessage(null);
    if (!token || !user?.sub) return;

    const stomp = Stomp.over(() => new SockJS(API_ORIGIN + '/ws'));
    stomp.reconnectDelay = 5000;
    stomp.debug = () => {};
    const updateNotifications = () => {
      void refreshNotificationCounts();
      setNotificationRevision(value => value + 1);
    };
    stomp.connect({ Authorization: `Bearer ${token}` }, () => {
      stomp.subscribe('/user/queue/notifications', updateNotifications);
      stomp.subscribe('/user/queue/messages', frame => {
        try {
          setLastMessage(JSON.parse(frame.body));
        } catch {
          // Ignore invalid frames.
        }
      });
      updateNotifications();
    });
    setClient(stomp);
    return () => {
      void stomp.deactivate();
      setClient(null);
    };
  }, [token, user?.sub, refreshNotificationCounts]);

  const notificationCounts = token && countState && countState.userId === userId ? countState.counts : emptyCounts;
  return (
    <SocketContext.Provider value={{ client, lastMessage, notificationCounts, notificationRevision, refreshNotificationCounts }}>
      {children}
    </SocketContext.Provider>
  );
}

export const useSocket = () => useContext(SocketContext);
