import React, { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors, radius, space, uiStyles } from '../theme';

export default function AddressAutocomplete({ api, value = '', onChangeText, onSelect, enabled = true, style }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [lookup, setLookup] = useState(null);
  const canLookup = enabled && query === value && query.trim().length >= 3;
  const suggestions = lookup?.suggestions ?? [];

  useEffect(() => {
    setLookup(null);
    if (!canLookup) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get('/locations/autocomplete', {
          params: { q: query.trim() }, signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setLookup(Array.isArray(data) ? { suggestions: data } : { error: 'manualEntry' });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setLookup({ error: error.response?.status === 503 ? 'unavailable' : 'manualEntry' });
        }
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [api, query, canLookup]);

  let status;
  if (canLookup) {
    if (!lookup) status = 'searching';
    else if (lookup.error) status = lookup.error;
    else if (!suggestions.length) status = 'noSuggestions';
  }

  return (
    <View>
      <TextInput
        style={style}
        value={value}
        placeholder={t('addressLookup.searchPlaceholder')}
        accessibilityLabel={t('address')}
        editable={enabled}
        maxLength={255}
        onChangeText={text => {
          if (text === value) return;
          setLookup(null);
          setQuery(text);
          onChangeText(text);
        }}
      />
      {status && <Text accessibilityLiveRegion="polite" style={uiStyles.caption}>{t(`addressLookup.${status}`)}</Text>}
      {canLookup && suggestions.length > 0 && (
        <View style={styles.results}>
          <ScrollView keyboardShouldPersistTaps="handled" nestedScrollEnabled style={styles.scroll}>
            {suggestions.map((item, index) => (
              <Pressable key={item.id || `${item.address}-${index}`} accessibilityRole="button" style={styles.option}
                onPress={() => {
                  setQuery('');
                  setLookup(null);
                  onSelect(item);
                }}>
                <Text style={uiStyles.body}>{item.address}</Text>
                {item.latitude == null && <Text style={uiStyles.caption}>{t('addressLookup.approximate')}</Text>}
              </Pressable>
            ))}
          </ScrollView>
          <Text style={[uiStyles.caption, styles.attribution]}>
            <Text accessibilityRole="link" onPress={() => Linking.openURL('https://www.geoapify.com/')}>Geoapify</Text>
            {' · '}
            <Text accessibilityRole="link" onPress={() => Linking.openURL('https://www.openstreetmap.org/copyright')}>
              © OpenStreetMap contributors
            </Text>
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  results: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.control, marginBottom: space.sm },
  scroll: { maxHeight: 170 },
  option: { padding: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  attribution: { fontSize: 11, padding: space.xs },
});
