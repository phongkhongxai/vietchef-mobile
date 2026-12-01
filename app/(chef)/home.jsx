import React, { useCallback, useContext, useRef, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AuthContext } from '../../config/AuthContext';
import { ChefContext } from '../../context/ChefContext';
import { SocketContext } from '../../config/SocketContext';
import { backendCapabilities } from '../../config/capabilities';
import useAxios from '../../config/AXIOS_API';
import { IconButton, MediaTile, SectionHeading, StatePanel, StatusBadge } from '../../components/VietChefUI';
import { colors, fonts, radius, space, uiStyles } from '../../theme';

const tools = [
  { label: 'schedule', icon: 'calendar-outline', path: '/screen/chefSchedule' },
  { label: 'dishes', icon: 'restaurant-outline', path: '/screen/chefDishes' },
  { label: 'menu', icon: 'book-outline', path: '/screen/menu' },
  { label: 'packages', icon: 'cube-outline', path: '/screen/packages' },
  { label: 'review', icon: 'star-outline', path: '/screen/chefReviews' },
  { label: 'statistic', icon: 'bar-chart-outline', path: '/screen/dashboard', capability: 'chefSelfService' },
];

export default function Home() {
  const { t } = useTranslation();
  const router = useRouter();
  const client = useAxios();
  const { user } = useContext(AuthContext);
  const { chefInfo } = useContext(ChefContext);
  const { notificationCounts } = useContext(SocketContext);
  const activeRequest = useRef(null);
  const [work, setWork] = useState({ orders: {}, sessions: {} });
  const [refreshing, setRefreshing] = useState(false);

  const loadWork = useCallback(async () => {
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    const { signal } = controller;
    setRefreshing(true);

    async function load(key, path, params) {
      try {
        const { data } = await client.get(path, { params, signal });
        if (signal.aborted) return;
        const rows = Array.isArray(data) ? data : data.content ?? [];
        setWork(previous => ({ ...previous, [key]: { count: data.totalElements ?? (Array.isArray(data) ? rows.length : null), first: rows[0], error: false } }));
      } catch {
        if (signal.aborted) return;
        setWork(previous => ({ ...previous, [key]: { ...previous[key], error: true } }));
      }
    }

    await Promise.all([
      load('orders', '/bookings/chefs/my-bookings', { status: 'PAID', pageSize: 1 }),
      load('sessions', '/bookings/booking-details/chefs', { status: 'SCHEDULED_COMPLETE', pageSize: 1, sortBy: 'sessionDate', sortDir: 'asc' }),
    ]);
    if (!signal.aborted) setRefreshing(false);
  }, [client]);

  useFocusEffect(useCallback(() => {
    loadWork();
    return () => activeRequest.current?.abort();
  }, [loadWork]));

  function renderWork(key, title, icon, route, label) {
    const { count, first, error } = work[key];
    const nextSession = key === 'sessions' && first?.sessionDate;
    return (
      <View style={styles.workGroup} key={key}>
        <Pressable accessibilityRole="button" onPress={() => router.push(route)} style={styles.workCard}>
          <View style={styles.workIcon}><Ionicons name={icon} size={23} color={colors.brand} /></View>
          <View style={styles.flex}>
            <Text style={uiStyles.heading}>{t(title)}</Text>
            {nextSession && <Text style={uiStyles.caption}>{first.sessionDate} · {first.startTime?.slice(0, 5)}</Text>}
            <Text style={styles.link}>{t(label)}</Text>
          </View>
          <Text style={styles.count}>{count ?? '—'}</Text>
        </Pressable>
        {error && <StatePanel state="error" onRetry={loadWork} />}
      </View>
    );
  }

  function openReputation() {
    Alert.alert(t('reputationPoint'), [t('repuNoti'), t('below80') + ' ' + t('below802'), t('below60') + ' ' + t('below602')].join('\n\n'));
  }

  return (
    <SafeAreaView style={uiStyles.screen} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadWork} colors={[colors.brand]} />}>
        <View style={styles.toolbar}>
          <MediaTile uri={user?.avatarUrl} token={user?.token} fallbackIcon="person-outline" style={styles.avatar} />
          <View style={styles.flex}>
            <Text style={uiStyles.caption}>{t('welcomeBack')}</Text>
            <Text accessibilityRole="header" style={uiStyles.title}>{user?.fullName || t('ui.chefAccount')}</Text>
          </View>
          <IconButton icon="notifications-outline" label={t('notifications')} count={notificationCounts.notiNotChat}
            onPress={() => router.push('/screen/notificationChef')} />
        </View>
        {chefInfo?.status === 'LOCKED' && <StatePanel state="error" title={t('ui.chefLocked')} />}

        <View style={styles.section}>
          <SectionHeading title={t('ui.chefActions')} />
          {renderWork('orders', 'ui.pendingOrders', 'receipt-outline', '/(chef)/history', 'ui.openOrders')}
          {renderWork('sessions', 'ui.upcomingSessions', 'calendar-outline', '/(chef)/schedule', 'ui.openSchedule')}
        </View>

        <View style={styles.account}>
          <View style={styles.flex}>
            <Text style={uiStyles.caption}>{t('status')}</Text>
            <StatusBadge status={chefInfo?.status} kind="chef" />
          </View>
          <Pressable accessibilityRole="button" onPress={openReputation} style={styles.reputation}>
            <Text style={uiStyles.caption}>{t('reputationPoint')}</Text>
            <View style={styles.reputationValue}>
              <Text style={uiStyles.heading}>{chefInfo?.reputationPoints ?? '—'}</Text>
              <Ionicons name="information-circle-outline" size={18} color={colors.brand} />
            </View>
          </Pressable>
        </View>

        <View style={styles.section}>
          <SectionHeading title={t('ui.chefTools')} />
          <View style={styles.tools}>
            {tools.map(item => (
              <Pressable key={item.path} accessibilityRole="button" style={styles.tool}
                onPress={() => item.capability && !backendCapabilities[item.capability]
                  ? Alert.alert(t(item.label), t('ui.disabledFeature')) : router.push(item.path)}>
                <Ionicons name={item.icon} size={22} color={colors.brand} />
                <Text style={styles.toolLabel}>{t(item.label)}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { padding: space.lg, gap: space.xl },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: { width: 48, height: 48, borderRadius: radius.pill },
  flex: { flex: 1, gap: space.xs },
  section: { gap: space.md },
  workGroup: { gap: space.sm },
  workCard: { ...uiStyles.surface, flexDirection: 'row', alignItems: 'center', padding: space.lg, gap: space.md, minHeight: 76 },
  workIcon: { width: 46, height: 46, borderRadius: radius.control, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  count: { fontFamily: fonts.bold, fontSize: 26, color: colors.brand },
  link: { fontFamily: fonts.bold, fontSize: 13, color: colors.brand },
  account: { ...uiStyles.surface, flexDirection: 'row', alignItems: 'center', padding: space.lg, gap: space.md },
  reputation: { minHeight: 48, justifyContent: 'center', alignItems: 'flex-end', gap: space.xs },
  reputationValue: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  tool: { ...uiStyles.surface, flexGrow: 1, flexBasis: '42%', minHeight: 66, padding: space.md, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  toolLabel: { ...uiStyles.body, fontFamily: fonts.bold, flex: 1 },
});
