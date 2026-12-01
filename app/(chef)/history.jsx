import React, { useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { TabBar, TabView } from 'react-native-tab-view';
import { useTranslation } from 'react-i18next';
import Header from '../../components/header';
import { ActionButton, StatePanel, StatusBadge, formatPrice } from '../../components/VietChefUI';
import { useCommonNoification } from '../../context/commonNoti';
import { useConfirmModal } from '../../context/commonConfirm';
import useAxios from '../../config/AXIOS_API';
import { colors, fonts, space, uiStyles } from '../../theme';

const categories = [
  { key: 'PAID', label: 'new' },
  { key: 'CONFIRMED', label: 'tabs.confirm' },
  { key: 'CANCELED', label: 'tabs.cancel' },
];
const waitingForChef = ['PAID', 'DEPOSITED', 'PAID_FIRST_CYCLE'];
const confirmed = ['CONFIRMED', 'CONFIRMED_PAID', 'CONFIRMED_PARTIALLY_PAID'];
const empty = { rows: [], page: -1, totalPages: 0, loading: true, error: '' };

export default function ChefOrders() {
  const { t } = useTranslation();
  const router = useRouter();
  const client = useAxios();
  const { showModal } = useCommonNoification();
  const { showConfirm } = useConfirmModal();
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const [groups, setGroups] = useState({ PAID: empty, CONFIRMED: empty, CANCELED: empty });
  const [working, setWorking] = useState({});
  const requests = useRef({});
  const pendingActions = useRef(new Set());

  const load = useCallback(async (status, page = 0) => {
    if (page > 0 && requests.current[status]) return;
    requests.current[status]?.abort();
    const controller = new AbortController();
    requests.current[status] = controller;
    setGroups(prev => ({ ...prev, [status]: { ...prev[status], loading: true, error: '' } }));
    try {
      const { data } = await client.get('/bookings/chefs/my-bookings', {
        signal: controller.signal,
        params: { status, pageNo: page, pageSize: 10, sortBy: 'id', sortDir: 'asc' },
      });
      if (controller.signal.aborted) return;
      const rows = Array.isArray(data) ? data : data.content ?? [];
      setGroups(prev => ({
        ...prev,
        [status]: {
          rows: page === 0 ? rows : [...new Map([...prev[status].rows, ...rows].map(item => [item.id, item])).values()],
          page, totalPages: data.totalPages ?? 1, loading: false, error: '',
        },
      }));
    } catch (error) {
      if (!controller.signal.aborted) {
        setGroups(prev => ({ ...prev, [status]: { ...prev[status], loading: false, error: error.message } }));
      }
    } finally {
      if (requests.current[status] === controller) delete requests.current[status];
    }
  }, [client]);

  useFocusEffect(useCallback(() => {
    categories.forEach(({ key }) => load(key));
    return () => Object.values(requests.current).forEach(controller => controller.abort());
  }, [load]));

  async function applyOrderAction(item, action) {
    if (pendingActions.current.has(item.id)) return;
    pendingActions.current.add(item.id);
    setWorking(prev => ({ ...prev, [item.id]: action }));
    const bookingType = item.bookingType === 'SINGLE' ? 'single' : 'long-term';
    const path = action === 'cancel'
      ? '/bookings/' + bookingType + '/cancel-chef/' + item.id
      : '/bookings/' + item.id + '/' + action;
    try {
      await client.put(path);
      await Promise.all(categories.map(({ key }) => load(key)));
      showModal(t('modal.success'), t(action === 'confirm' ? 'confirmSuccess' : action === 'reject' ? 'rejectSuccess' : 'ui.orderActionDone'));
    } catch (error) {
      showModal(t('modal.error'), error.response?.data?.message || error.message, 'Failed');
    } finally {
      pendingActions.current.delete(item.id);
      setWorking(prev => ({ ...prev, [item.id]: undefined }));
    }
  }

  function renderOrder({ item }) {
    const sessionDates = (item.bookingDetails ?? []).map(session => session.sessionDate).filter(Boolean).sort();
    const first = sessionDates[0];
    const last = sessionDates[sessionDates.length - 1];
    const date = first && first !== last ? first + ' – ' + last : first;
    const action = working[item.id];
    return (
      <View style={styles.card}>
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/screen/detailsBooking', params: { bookingId: item.id } })}>
          <View style={styles.row}>
            <Text style={styles.title}>{item.customer?.fullName || t('customer')}</Text>
            <StatusBadge status={item.status} />
          </View>
          {!!date && <Text style={styles.date}>{date}</Text>}
          {!!item.bookingDetails?.[0]?.location && <Text numberOfLines={2} style={uiStyles.body}>{item.bookingDetails[0].location}</Text>}
          <View style={styles.row}>
            <Text style={[uiStyles.caption, styles.flex]}>
              {item.bookingType === 'SINGLE' ? t('regularBooking') : item.bookingPackage?.name || t('longTermBooking')} · {item.guestCount} {t('guest')}
            </Text>
            <Text style={styles.price}>{formatPrice(item.totalPrice)}</Text>
          </View>
          <View style={styles.detailLink}>
            <Text style={styles.link}>{t('ui.viewDetails')}</Text>
            <Ionicons name="chevron-forward" size={15} color={colors.brand} />
          </View>
        </Pressable>
        {waitingForChef.includes(item.status) && (
          <View style={styles.actions}>
            <ActionButton style={styles.action} secondary label={t('reject')} busy={action === 'reject'}
              disabled={!!action} onPress={() => applyOrderAction(item, 'reject')} />
            <ActionButton style={styles.action} label={t('confirm')} busy={action === 'confirm'}
              disabled={!!action} onPress={() => applyOrderAction(item, 'confirm')} />
          </View>
        )}
        {confirmed.includes(item.status) && (
          <ActionButton secondary label={t('cancel')} busy={action === 'cancel'} disabled={!!action}
            onPress={() => showConfirm(t('modal.warning'), t('cancelHisChef'), () => applyOrderAction(item, 'cancel'))} />
        )}
      </View>
    );
  }

  function renderScene({ route }) {
    const group = groups[route.key];
    return (
      <FlatList
        data={group.rows}
        renderItem={renderOrder}
        keyExtractor={item => String(item.id)}
        contentContainerStyle={styles.list}
        onRefresh={() => load(route.key)}
        refreshing={group.loading && group.rows.length > 0 && group.page === 0}
        onEndReached={() => {
          if (!group.error && !group.loading && group.page >= 0 && group.page + 1 < group.totalPages) load(route.key, group.page + 1);
        }}
        onEndReachedThreshold={0.3}
        ListHeaderComponent={group.error && group.rows.length ? <StatePanel state="error" description={group.error} onRetry={() => load(route.key)} /> : null}
        ListEmptyComponent={<StatePanel state={group.loading ? 'loading' : group.error ? 'error' : 'empty'}
          title={!group.loading && !group.error ? t('ui.noBookings') : undefined}
          description={group.error} onRetry={group.error ? () => load(route.key) : undefined} />}
      />
    );
  }

  return (
    <SafeAreaView style={uiStyles.screen} edges={['top', 'left', 'right']}>
      <View style={styles.heading}><Header title={t('ui.tabs.chef.history')} /></View>
      <TabView
        initialLayout={{ width }}
        navigationState={{ index, routes: categories.map(({ key, label }) => ({ key, title: t(label) })) }}
        renderScene={renderScene}
        onIndexChange={setIndex}
        renderTabBar={props => <TabBar {...props} activeColor={colors.brand} inactiveColor={colors.muted}
          indicatorStyle={styles.indicator} style={styles.tab} labelStyle={{ fontFamily: fonts.bold }} />}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  heading: { paddingHorizontal: space.lg },
  list: { padding: space.lg, gap: space.md },
  card: { ...uiStyles.surface, padding: space.lg, gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  flex: { flex: 1 },
  title: { ...uiStyles.heading, flex: 1 },
  date: { fontFamily: fonts.bold, color: colors.brand, fontSize: 15, marginVertical: space.sm },
  price: { fontFamily: fonts.bold, color: colors.ink, fontSize: 17 },
  detailLink: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.xs },
  link: { fontFamily: fonts.bold, color: colors.brand },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  action: { flexGrow: 1, flexBasis: 120 },
  indicator: { backgroundColor: colors.brand, height: 3 },
  tab: { backgroundColor: colors.canvas, elevation: 0, shadowOpacity: 0 },
});
