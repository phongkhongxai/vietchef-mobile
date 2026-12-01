import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { ActionButton, StatusBadge, formatPrice } from './VietChefUI';
import { colors, fonts, space, uiStyles } from '../theme';

export default function SessionCard({ session, role, onPress, onRebook }) {
  const { t } = useTranslation();
  const isChef = role === 'chef';
  const person = isChef ? session.booking?.customer?.fullName : session.booking?.chef?.user?.fullName;
  const dishNames = (session.dishes ?? []).map(item => item.dish?.name ?? item.dishName).filter(Boolean);
  return (
    <View style={styles.card}>
      <Pressable style={styles.primary} accessibilityRole="button" onPress={onPress}>
        <View style={styles.row}>
          <Text style={styles.time}>{session.sessionDate} · {session.startTime?.slice(0, 5)}</Text>
          <StatusBadge status={session.status} kind="session" />
        </View>
        {!!session.location && <Text style={uiStyles.heading}>{session.location}</Text>}
        {!!person && <Text style={uiStyles.caption}>{t(isChef ? 'customer' : 'chef')} · {person}</Text>}
        {isChef && !!session.timeBeginTravel && <Text style={uiStyles.caption}>{t('travelTime')} · {session.timeBeginTravel}</Text>}
        {isChef && dishNames.length > 0 && <Text style={uiStyles.caption} numberOfLines={2}>{dishNames.join(', ')}</Text>}
        <View style={styles.row}>
          <Text style={styles.price}>{formatPrice(session.totalPrice)}</Text>
          <View style={styles.link}><Text style={styles.linkText}>{t('ui.viewDetails')}</Text><Ionicons name="chevron-forward" color={colors.brand} size={16} /></View>
        </View>
      </Pressable>
      {onRebook && <ActionButton secondary label={t('rebook')} onPress={onRebook} />}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { ...uiStyles.surface, padding: space.lg, gap: space.md },
  primary: { gap: space.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  time: { ...uiStyles.body, color: colors.brand, fontFamily: fonts.bold, flexShrink: 1 },
  price: { ...uiStyles.heading, fontSize: 17 },
  link: { minHeight: 32, flexDirection: 'row', gap: space.xs, alignItems: 'center' },
  linkText: { fontFamily: fonts.bold, color: colors.brand },
});
