import React, { useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { mediaSource } from '../config/media';
import { colors, fonts, radius, space, uiStyles } from '../theme';

export function ActionButton({ label, onPress, disabled = false, busy = false, secondary = false, icon, style }) {
  const blocked = disabled || busy;
  const foreground = secondary ? colors.brand : colors.surface;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: blocked, busy }}
      onPress={onPress}
      disabled={blocked}
      style={({ pressed }) => [styles.button, secondary && styles.secondary, (blocked || pressed) && styles.dimmed, style]}
    >
      {busy ? <ActivityIndicator color={foreground} /> : icon ? <Ionicons name={icon} size={19} color={foreground} /> : null}
      <Text style={[styles.buttonLabel, { color: foreground }]}>{label}</Text>
    </Pressable>
  );
}

export function ActionBar({ children, style }) {
  return <View style={[styles.actionBar, style]}>{children}</View>;
}

export function IconButton({ icon, label, onPress, count = 0 }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.iconButton}>
      <Ionicons name={icon} size={22} color={colors.ink} />
      {count > 0 && <Text style={styles.counter}>{count > 9 ? '9+' : count}</Text>}
    </Pressable>
  );
}

export function SectionHeading({ title, actionLabel, onPress }) {
  return (
    <View style={styles.sectionHeading}>
      <Text accessibilityRole="header" style={[uiStyles.heading, styles.grow]}>{title}</Text>
      {onPress && actionLabel && (
        <Pressable accessibilityRole="button" accessibilityLabel={actionLabel} onPress={onPress} style={styles.textAction}>
          <Text style={styles.link}>{actionLabel}</Text>
          <Ionicons name="chevron-forward" size={15} color={colors.brand} />
        </Pressable>
      )}
    </View>
  );
}

export function StatePanel({ state = 'empty', title, description, onRetry }) {
  const { t } = useTranslation();
  const icon = state === 'error' ? 'alert-circle-outline' : 'file-tray-outline';
  return (
    <View style={styles.state} accessibilityLiveRegion="polite">
      {state === 'loading'
        ? <ActivityIndicator color={colors.brand} />
        : <Ionicons name={icon} color={state === 'error' ? colors.error : colors.brand} size={23} />}
      <View style={styles.grow}>
        <Text style={styles.stateTitle}>{title || t(state === 'loading' ? 'loading' : `ui.${state}`)}</Text>
        {!!description && <Text style={uiStyles.caption}>{description}</Text>}
        {!!onRetry && (
          <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retry}>
            <Text style={styles.link}>{t('tryAgain')}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

export function MediaTile({ uri, token, fallbackIcon = 'restaurant-outline', style }) {
  const [failed, setFailed] = useState(null);
  return (
    <View style={[styles.media, style]} accessible={false}>
      {uri && failed !== uri ? (
        <Image source={mediaSource(uri, token)} onError={() => setFailed(uri)} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : <Ionicons name={fallbackIcon} size={30} color={colors.brand} />}
    </View>
  );
}

export function StatusBadge({ status, kind = 'booking' }) {
  const { t } = useTranslation();
  if (!status) return null;
  const success = ['ACTIVE', 'COMPLETED', 'CONFIRMED', 'CONFIRMED_PAID', 'SCHEDULED_COMPLETE'].includes(status);
  const error = ['LOCKED', 'CANCELED', 'CANCELLED', 'REJECTED', 'OVERDUE'].includes(status);
  const tint = error ? colors.errorSoft : success ? colors.successSoft : colors.warningSoft;
  const color = error ? colors.error : success ? colors.success : colors.warning;
  return (
    <View style={[styles.badge, { backgroundColor: tint }]}>
      <Text style={[styles.badgeLabel, { color }]}>{t(`ui.status.${kind}.${status}`, { defaultValue: status })}</Text>
    </View>
  );
}

const stepsByType = {
  single: ['dishes', 'dateAddress', 'quote'],
  long: ['packageAddress', 'sessions', 'quote'],
};

export function BookingSteps({ type = 'single', active }) {
  const { t } = useTranslation();
  return (
    <View style={styles.steps}>
      {stepsByType[type].map((step, index) => (
        <View key={step} style={styles.step} accessible accessibilityState={{ selected: index === active }}>
          <View style={[styles.stepIndex, index <= active && styles.activeIndex]}>
            {index < active
              ? <Ionicons name="checkmark" size={15} color={colors.surface} />
              : <Text style={[styles.stepNumber, index === active && styles.activeNumber]}>{index + 1}</Text>}
          </View>
          <Text style={[styles.stepLabel, index === active && styles.activeLabel]}>{t(`ui.steps.${step}`)}</Text>
        </View>
      ))}
    </View>
  );
}

const dollar = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export function formatPrice(value) {
  return value != null && value !== '' && Number.isFinite(Number(value)) ? dollar.format(Number(value)) : '—';
}

const styles = StyleSheet.create({
  button: { minHeight: 50, paddingVertical: space.md, paddingHorizontal: space.lg, backgroundColor: colors.brand, borderRadius: radius.control, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  secondary: { backgroundColor: colors.brandSoft },
  dimmed: { opacity: 0.64 },
  buttonLabel: { fontFamily: fonts.bold, fontSize: 16, textAlign: 'center', flexShrink: 1 },
  actionBar: { padding: space.lg, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, gap: space.md },
  iconButton: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.control },
  counter: { position: 'absolute', right: 1, top: 0, backgroundColor: colors.brand, color: colors.surface, fontFamily: fonts.bold, fontSize: 11, borderRadius: radius.pill, paddingHorizontal: 4 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  grow: { flex: 1 },
  textAction: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.xs },
  link: { color: colors.brand, fontSize: 14, fontFamily: fonts.bold },
  state: { ...uiStyles.surface, padding: space.lg, flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  stateTitle: { fontFamily: fonts.bold, color: colors.ink, fontSize: 15 },
  retry: { minHeight: 48, alignSelf: 'flex-start', justifyContent: 'center' },
  media: { overflow: 'hidden', backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  badge: { borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: space.xs, alignSelf: 'flex-start', flexShrink: 1 },
  badgeLabel: { fontFamily: fonts.bold, fontSize: 13 },
  steps: { flexDirection: 'row', backgroundColor: colors.surface, padding: space.md, borderBottomWidth: 1, borderColor: colors.border, gap: space.sm },
  step: { flex: 1, alignItems: 'center', gap: space.xs },
  stepIndex: { width: 26, height: 26, borderRadius: radius.pill, backgroundColor: colors.canvas, alignItems: 'center', justifyContent: 'center' },
  activeIndex: { backgroundColor: colors.brand },
  stepNumber: { fontFamily: fonts.bold, color: colors.muted, fontSize: 13 },
  activeNumber: { color: colors.surface },
  stepLabel: { ...uiStyles.caption, textAlign: 'center' },
  activeLabel: { color: colors.brand, fontFamily: fonts.bold },
});
