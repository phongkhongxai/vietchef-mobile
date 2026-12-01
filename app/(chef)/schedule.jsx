import React, { useState } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { TabBar, TabView } from 'react-native-tab-view';
import { useTranslation } from 'react-i18next';
import Header from '../../components/header';
import SessionCard from '../../components/SessionCard';
import { StatePanel } from '../../components/VietChefUI';
import useBookingSessions from '../../hooks/useBookingSessions';
import { colors, fonts, space, uiStyles } from '../../theme';

const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const statuses = ['SCHEDULED_COMPLETE', 'IN_PROGRESS', 'WAITING_FOR_CONFIRMATION'];

export default function ChefSchedule() {
  const { t } = useTranslation();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const list = useBookingSessions({ path: '/bookings/booking-details/chefs', statuses });
  const routes = weekdays.map((day, dayIndex) => ({ key: String(dayIndex), title: t(day) }));

  function renderScene({ route }) {
    const sessions = list.rows.filter(item => {
      if (!item.sessionDate) return false;
      const day = new Date(item.sessionDate + 'T00:00:00').getDay();
      return String((day + 6) % 7) === route.key;
    }).sort((left, right) => {
      const leftTime = left.sessionDate + (left.startTime ?? '');
      const rightTime = right.sessionDate + (right.startTime ?? '');
      return leftTime.localeCompare(rightTime);
    });

    return (
      <FlatList
        data={sessions}
        keyExtractor={item => String(item.id)}
        renderItem={({ item }) => <SessionCard role="chef" session={item}
          onPress={() => router.push({ pathname: '/screen/detailsScheduleBooking', params: { bookingId: item.id } })} />}
        contentContainerStyle={styles.list}
        onEndReached={list.loadMore}
        onEndReachedThreshold={0.3}
        refreshing={list.loading && list.rows.length > 0}
        onRefresh={() => list.refresh()}
        ListHeaderComponent={list.error && sessions.length ? <StatePanel state="error" description={list.error} onRetry={() => list.refresh()} /> : null}
        ListEmptyComponent={<StatePanel state={list.loading ? 'loading' : list.error ? 'error' : 'empty'}
          title={list.loading || list.error ? undefined : t('ui.noSessions')}
          description={list.error} onRetry={list.error ? () => list.refresh() : undefined} />}
      />
    );
  }

  return (
    <SafeAreaView style={uiStyles.screen} edges={['top', 'left', 'right']}>
      <View style={styles.heading}>
        <Header title={t('ui.tabs.chef.schedule')} rightIcon="checkmark-done-circle-outline"
          rightLabel={t('ui.completedSessions')} onRightPress={() => router.push('/screen/completeBooking')} />
      </View>
      <TabView initialLayout={{ width }} navigationState={{ index, routes }} onIndexChange={setIndex}
        renderScene={renderScene} renderTabBar={props => (
          <TabBar {...props} scrollEnabled activeColor={colors.brand} inactiveColor={colors.muted}
            indicatorStyle={styles.indicator} style={styles.tab} labelStyle={{ fontFamily: fonts.bold }} />
        )} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  heading: { paddingHorizontal: space.lg },
  list: { padding: space.lg, gap: space.md },
  indicator: { backgroundColor: colors.brand, height: 3 },
  tab: { backgroundColor: colors.canvas, elevation: 0, shadowOpacity: 0 },
});
