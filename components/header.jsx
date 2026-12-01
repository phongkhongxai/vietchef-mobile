import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { colors, fonts, space, uiStyles } from '../theme';
import { IconButton } from './VietChefUI';

export default function Header({ title, subtitle, onRightPress, rightIcon, rightText, rightLabel, onLeftPress }) {
  const router = useRouter();
  const { t } = useTranslation();
  return (
    <View style={styles.container}>
      <IconButton icon="arrow-back" label={t('ui.back')} onPress={onLeftPress ?? (() => router.back())} />
      <View style={styles.copy}>
        <Text accessibilityRole="header" style={uiStyles.heading}>{title}</Text>
        {!!subtitle && <Text style={uiStyles.caption}>{subtitle}</Text>}
      </View>
      {!!onRightPress && (
        <Pressable accessibilityRole="button" accessibilityLabel={rightLabel || rightText || t('ui.moreActions')} onPress={onRightPress} style={styles.right}>
          {!!rightIcon && <Ionicons name={rightIcon} size={22} color={colors.brand} />}
          {!!rightText && <Text style={styles.rightText}>{rightText}</Text>}
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  copy: { flex: 1 },
  right: { minWidth: 48, minHeight: 48, maxWidth: '43%', flexDirection: 'row', gap: space.xs, alignItems: 'center', justifyContent: 'center' },
  rightText: { fontFamily: fonts.bold, color: colors.brand, fontSize: 14, flexShrink: 1 },
});
