import React, { useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { ActionButton, StatePanel } from '../../components/VietChefUI';
import Header from '../../components/header';
import { useAuth } from '../../config/AuthContext';
import useAxios from '../../config/AXIOS_API';
import { chatTime } from '../../config/chat';
import { mergeNotifications, notificationRoute } from '../../config/notifications';
import { errorMessage } from '../../config/session';
import { useSocket } from '../../config/SocketContext';
import { colors, fonts, radius, space, uiStyles } from '../../theme';

export default function NotificationScreen() {
  const { user } = useAuth();
  const api = useAxios();
  const router = useRouter();
  const { t } = useTranslation();
  const { notificationCounts, notificationRevision, refreshNotificationCounts } = useSocket();
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(-1);
  const [lastPage, setLastPage] = useState(false);
  const [pendingPage, setPendingPage] = useState(0);
  const [loadError, setLoadError] = useState(null);
  const [writeError, setWriteError] = useState('');
  const [writing, setWriting] = useState(false);
  const currentRequest = useRef(null);
  const writeInFlight = useRef(false);

  const load = useCallback(async (requestedPage = 0) => {
    if (!user?.userId || (requestedPage > 0 && currentRequest.current)) return;
    currentRequest.current?.abort();
    const request = new AbortController();
    currentRequest.current = request;
    setPendingPage(requestedPage);
    setLoadError(null);
    try {
      const { data } = await api.get('/notifications/my', {
        params: { pageNo: requestedPage, pageSize: 20, sortBy: 'createdAt', sortDir: 'desc' },
        signal: request.signal,
      });
      if (!request.signal.aborted) {
        setItems(previous => mergeNotifications(requestedPage === 0 ? [] : previous, data.content));
        setPage(data.pageNo);
        setLastPage(data.last);
      }
    } catch (error) {
      if (!request.signal.aborted) {
        setLoadError({ page: requestedPage, message: errorMessage(error, t('notificationInbox.loadFailed')) });
      }
    } finally {
      if (currentRequest.current === request) {
        currentRequest.current = null;
        if (!request.signal.aborted) setPendingPage(null);
      }
    }
  }, [api, t, user?.userId]);

  useFocusEffect(useCallback(() => {
    void load();
    return () => currentRequest.current?.abort();
  }, [load, notificationRevision]));

  async function markRead(item) {
    if (writeInFlight.current) return;
    const destination = item && notificationRoute(item, user.roleName);
    if (item?.read) {
      if (destination) router.push(destination);
      return;
    }

    writeInFlight.current = true;
    const visibleIds = new Set(item ? [item.id] : items.map(row => row.id));
    setWriting(true);
    setWriteError('');
    try {
      if (item) await api.put('/notifications/my', null, { params: { ids: item.id } });
      else await api.put('/notifications/my/all');

      setItems(previous => previous.map(row => visibleIds.has(row.id) ? { ...row, read: true } : row));
      void refreshNotificationCounts();
      if (destination) router.push(destination);
    } catch (error) {
      setWriteError(errorMessage(error, t('notificationInbox.markFailed')));
    } finally {
      writeInFlight.current = false;
      setWriting(false);
    }
  }

  if (!user) return <Redirect href="/screen/login" />;

  function renderItem({ item }) {
    const date = new Date(chatTime(item.createdAt));
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: writing }}
        accessibilityLabel={item.read ? item.title : t('notificationInbox.unread', { title: item.title })}
        disabled={writing}
        onPress={() => void markRead(item)}
        style={[styles.item, !item.read && styles.unread]}
      >
        <View style={styles.content}>
          <Text style={uiStyles.heading}>{item.title}</Text>
          <Text style={uiStyles.body}>{item.message}</Text>
          {!Number.isNaN(date.getTime()) && <Text style={uiStyles.caption}>{date.toLocaleString()}</Text>}
        </View>
        <Ionicons
          name={item.read ? 'checkmark-done' : 'ellipse'}
          size={item.read ? 20 : 10}
          color={item.read ? colors.muted : colors.brand}
        />
      </Pressable>
    );
  }

  const hasUnread = notificationCounts.notiNotChat > 0 || items.some(item => !item.read);
  const renderEmpty = pendingPage !== null
    ? <StatePanel state="loading" />
    : loadError
      ? <StatePanel state="error" description={loadError.message} onRetry={() => load()} />
      : <StatePanel title={t('noNotifications')} />;

  return (
    <SafeAreaView style={uiStyles.screen}>
      <Header title={t('notifications')} />
      <View style={styles.actions}>
        <ActionButton secondary label={t('markAllAsRead')} disabled={!hasUnread} busy={writing} onPress={() => markRead()} />
        {!!writeError && <Text accessibilityLiveRegion="polite" style={styles.error}>{writeError}</Text>}
      </View>
      <FlatList
        data={items}
        renderItem={renderItem}
        keyExtractor={item => String(item.id)}
        contentContainerStyle={styles.list}
        refreshing={pendingPage === 0 && items.length > 0}
        onRefresh={() => load()}
        ListEmptyComponent={renderEmpty}
        ListFooterComponent={items.length > 0 && (
          loadError ? <StatePanel state="error" description={loadError.message} onRetry={() => load(loadError.page)} /> :
            !lastPage && <ActionButton secondary label={t('notificationInbox.loadMore')} busy={pendingPage > 0}
              disabled={pendingPage === 0 || writing} onPress={() => load(page + 1)} />
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  actions: { alignItems: 'flex-end', paddingHorizontal: space.md, paddingBottom: space.sm, gap: space.xs },
  list: { flexGrow: 1, paddingHorizontal: space.md, paddingBottom: space.lg, gap: space.sm },
  item: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md,
    backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.control,
  },
  unread: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  content: { flex: 1, gap: space.xs },
  error: { color: colors.error, fontFamily: fonts.regular },
});
