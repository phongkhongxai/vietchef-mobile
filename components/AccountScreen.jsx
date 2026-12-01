import React, { useContext } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AuthContext } from '../config/AuthContext';
import { MediaTile } from './VietChefUI';
import { colors, fonts, radius, space, uiStyles } from '../theme';

const settings = ['settings-outline', 'settings', '/screen/setting'];
const wallet = ['wallet-outline', 'myWallet', '/screen/wallet'];
const customerMenu = [
  wallet,
  ['briefcase-outline', 'createChefAccount', '/screen/createChef'],
  ['heart-outline', 'favoriteChef', '/screen/favorite'],
  ['lock-closed-outline', 'changePassword', '/screen/changePassword'],
  ['star-outline', 'allReview', '/screen/allReview'],
  ['help-circle-outline', 'helpCentre', '/screen/helpCentre'],
  settings,
];
const chefMenu = [wallet, ['receipt-outline', 'payFineHeader', '/screen/penatyFee'], settings];

export default function AccountScreen({ role }) {
  const { t } = useTranslation();
  const { user, isGuest } = useContext(AuthContext);
  const router = useRouter();
  const menu = isGuest ? [settings] : role === 'chef' ? chefMenu : customerMenu;
  return (
    <SafeAreaView style={uiStyles.screen} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.page}>
        <Text accessibilityRole="header" style={uiStyles.title}>{t('ui.tabs.' + role + '.profile')}</Text>
        <Pressable accessibilityRole="button" onPress={() => isGuest ? router.replace('/') : router.push('/screen/profileDetail')} style={styles.profile}>
          <MediaTile uri={user?.avatarUrl} token={user?.token} fallbackIcon="person-outline" style={styles.avatar} />
          <View style={styles.fill}>
            <Text style={uiStyles.heading}>{user?.fullName || t('guestT')}</Text>
            <Text style={styles.link}>{t(isGuest ? 'loginSignup' : 'viewProfile')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.brand} />
        </Pressable>
        <View style={styles.menu}>
          {menu.map(([icon, label, path], index) => (
            <Pressable key={path} accessibilityRole="button" onPress={() => router.push(path)}
              style={[styles.item, index > 0 && styles.divider]}>
              <Ionicons name={icon} size={22} color={colors.brand} />
              <Text style={[uiStyles.body, styles.fill]}>{t(label)}</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { padding: space.lg, gap: space.lg },
  profile: { ...uiStyles.surface, flexDirection: 'row', alignItems: 'center', padding: space.lg, gap: space.md },
  avatar: { width: 60, height: 60, borderRadius: radius.pill },
  fill: { flex: 1 },
  link: { color: colors.brand, fontFamily: fonts.bold, marginTop: space.xs },
  menu: { ...uiStyles.surface, overflow: 'hidden' },
  item: { flexDirection: 'row', alignItems: 'center', padding: space.lg, minHeight: 56, gap: space.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
});
