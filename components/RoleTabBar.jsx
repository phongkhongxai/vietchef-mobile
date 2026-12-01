import React, { useContext, useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AuthContext } from '../config/AuthContext';
import { SocketContext } from '../config/SocketContext';
import useAxios from '../config/AXIOS_API';
import { useModalLogin } from '../context/modalLoginContext';
import { colors, fonts, radius, space } from '../theme';

const icons = { home: 'home-outline', schedule: 'calendar-outline', chat: 'chatbubble-outline', history: 'receipt-outline', profile: 'person-outline' };
const customerProtectedTabs = ['chat', 'schedule'];

export default function RoleTabBar({ state, navigation, role }) {
  const { t } = useTranslation();
  const { bottom } = useSafeAreaInsets();
  const { isGuest } = useContext(AuthContext);
  const { notificationCounts, refreshNotificationCounts } = useContext(SocketContext);
  const { showModalLogin } = useModalLogin();
  const client = useAxios();

  const currentRoute = state.routes[state.index].name;
  useEffect(() => {
    if (role === 'customer' && isGuest && customerProtectedTabs.includes(currentRoute)) {
      showModalLogin(t('ui.loginRequired'), t('ui.loginToContinue'), true);
    }
  }, [currentRoute, isGuest, role]);

  async function readChat() {
    if (isGuest) return;
    try {
      await client.put('/notifications/my-chat');
      await refreshNotificationCounts();
    } catch {
      // Chat remains accessible when a read receipt fails.
    }
  }

  return (
    <View accessibilityRole="tablist" style={[styles.bar, { paddingBottom: Math.max(bottom, space.xs) }]}>
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const label = t('ui.tabs.' + role + '.' + route.name);
        const count = route.name === 'chat' && !isGuest ? notificationCounts.chatNoti : 0;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={count ? t('ui.unreadTab', { label, count }) : label}
            onPress={() => {
              const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (event.defaultPrevented) return;
              if (!focused) navigation.navigate(route.name);
              if (route.name === 'chat') readChat();
            }}
            onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
            style={styles.tab}
          >
            <View style={[styles.icon, focused && styles.activeIcon]}>
              <Ionicons name={role === 'chef' && route.name === 'home' ? 'grid-outline' : icons[route.name]} size={21} color={focused ? colors.brand : colors.muted} />
              {!!count && <Text style={styles.badge}>{count > 9 ? '9+' : count}</Text>}
            </View>
            <Text style={[styles.label, focused && styles.activeLabel]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'stretch', backgroundColor: colors.surface, paddingTop: space.xs, paddingHorizontal: space.xs, borderTopWidth: 1, borderColor: colors.border },
  tab: { flex: 1, minHeight: 54, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2, paddingVertical: space.xs, gap: 2 },
  icon: { minWidth: 42, minHeight: 28, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  activeIcon: { backgroundColor: colors.brandSoft },
  label: { fontFamily: fonts.bold, fontSize: 11, color: colors.muted, textAlign: 'center' },
  activeLabel: { color: colors.brand },
  badge: { position: 'absolute', top: -2, right: -2, backgroundColor: colors.brand, color: colors.surface, fontFamily: fonts.bold, fontSize: 10, borderRadius: radius.pill, paddingHorizontal: 4 },
});
