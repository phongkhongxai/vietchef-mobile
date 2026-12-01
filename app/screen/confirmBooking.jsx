import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { AuthContext } from '../../config/AuthContext';
import { quotedBookingFields } from '../../config/booking';
import { useSelectedItems } from '../../context/itemContext';
import { useCommonNoification } from '../../context/commonNoti';
import useRequireAuthAndNetwork from '../../hooks/useRequireAuthAndNetwork';
import useAxios from '../../config/AXIOS_API';
import Header from '../../components/header';
import { ActionBar, ActionButton, BookingSteps, IconButton, StatePanel, formatPrice } from '../../components/VietChefUI';
import { colors, radius, space, uiStyles } from '../../theme';
import { Alert } from 'react-native';

export default function ConfirmBookingScreen() {
  const { t } = useTranslation();
  const {
    selectedMenu, selectedDishes, extraDishIds, selectedDay, specialRequest, numPeople,
    startTime, dishNotes, ingredientPrep, address, chefId, setTotalPrice,
  } = useSelectedItems();
  const { user } = useContext(AuthContext);
  const { showModal } = useCommonNoification();
  const client = useAxios();
  const requireAuthAndNetwork = useRequireAuthAndNetwork();
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState('');
  const [retry, setRetry] = useState(0);
  const date = selectedDay?.format('YYYY-MM-DD');
  const menuId = selectedMenu?.id ?? null;
  const location = address?.address;
  const bringsIngredients = ingredientPrep === 'chef';
  const chosenDishes = Object.values(selectedMenu ? extraDishIds : selectedDishes);
  const allDishes = [...(selectedMenu?.menuItems ?? []), ...chosenDishes];
  const extraKey = JSON.stringify(chosenDishes.map(dish => dish.id));

  const calculate = useCallback(async (signal) => {
    setQuote(null);
    setQuoteError('');
    if (!chefId || !date || !startTime || !location) {
      setQuoteError(t('errors.missingInformation'));
      return;
    }
    try {
      const { data } = await client.post('/bookings/calculate-single-booking', {
        chefId: Number(chefId),
        guestCount: numPeople,
        bookingDetail: {
          sessionDate: date, startTime: startTime + ':00', location, menuId,
          extraDishIds: JSON.parse(extraKey), dishes: null, chefBringIngredients: bringsIngredients,
        },
      }, { signal });
      if (signal.aborted) return;
      quotedBookingFields(data, data?.cookTimeMinutes);
      setQuote(data);
    } catch (error) {
      if (!signal.aborted) setQuoteError(error.response?.data?.message || error.message || t('ui.error'));
    }
  }, [client, chefId, date, startTime, location, numPeople, menuId, extraKey, bringsIngredients, t]);

  useEffect(() => {
    const controller = new AbortController();
    calculate(controller.signal);
    return () => controller.abort();
  }, [calculate, retry]);

  async function createBooking() {
    if (submitting.current || quote?.totalPrice == null) return;
    submitting.current = true;
    setBusy(true);
    try {
      const { data } = await client.post('/bookings', {
        customerId: user?.userId,
        chefId: Number(chefId),
        requestDetails: specialRequest,
        guestCount: numPeople,
        bookingDetails: [{
          sessionDate: date, startTime: startTime + ':00', location,
          ...quotedBookingFields(quote, quote.cookTimeMinutes),
          isUpdated: false, menuId, chefBringIngredients: bringsIngredients,
          dishes: allDishes.map(dish => {
            const dishId = dish.id || dish.dishId;
            return { dishId, notes: dishNotes[dishId] || null };
          }),
        }],
      });
      setTotalPrice(quote.totalPrice);
      showModal(t('modal.success'), t('ui.bookingCreated'));
      router.replace({ pathname: '/screen/paymentBooking', params: { bookingId: data.id } });
    } catch (error) {
      const message = error.response?.data?.message || error.message;
      showModal(t('modal.error'), /The chef already has a booking during this time/.test(message)
        ? t('errors.theChefAlreadyHasABooking') : message, 'Failed');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  const fees = [
    [t('chefCookingFee'), quote?.chefCookingFee],
    [t('priceOfDishes'), quote?.priceOfDishes],
    [t('arrivalFee') + (quote?.distanceKm != null ? ' (' + quote.distanceKm + ' km)' : ''), quote?.arrivalFee],
  ];

  return (
    <SafeAreaView style={uiStyles.screen}>
      <View style={styles.heading}>
        <Header title={t('ui.quoteTitle')} onLeftPress={() => router.replace('/screen/booking')} />
      </View>
      <BookingSteps active={2} />
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {!quote ? (
          <StatePanel state={quoteError ? 'error' : 'loading'} description={quoteError}
            onRetry={quoteError ? () => setRetry(value => value + 1) : undefined} />
        ) : (
          <>
            <View style={styles.summary}>
              <Ionicons name="calendar-outline" size={24} color={colors.brand} />
              <View style={styles.copy}>
                <Text style={uiStyles.heading}>{selectedDay?.format('DD/MM/YYYY')} · {startTime}</Text>
                <Text style={uiStyles.body}>{location}</Text>
                <Text style={uiStyles.caption}>{t('numberOfPeople')} · {numPeople}</Text>
              </View>
            </View>
            <View style={styles.card}>
              <Text accessibilityRole="header" style={uiStyles.heading}>{t('workingTime')}</Text>
              <SummaryRow label={t('timeBeginTravel')} value={quote.timeBeginTravel} />
              <SummaryRow label={t('timeBeginCook')} value={quote.timeBeginCook} />
              <SummaryRow label={t('cookTime')} value={quote.cookTimeMinutes == null ? null : quote.cookTimeMinutes + ' ' + t('minutes')} />
            </View>
            <View style={styles.card}>
              <Text accessibilityRole="header" style={uiStyles.heading}>{selectedMenu?.name || t('dishList')}</Text>
              {allDishes.map((dish, index) => (
                <Text key={(dish.dishId ?? dish.id ?? '') + '-' + index} style={uiStyles.body}>{dish.dishName ?? dish.name}</Text>
              ))}
              <SummaryRow label={t('ingredients')} value={t(bringsIngredients ? 'chefWillPrepareIngredients' : 'IWillPrepareIngredients')} />
              {!!specialRequest && <SummaryRow label={t('specialRequest')} value={specialRequest} />}
            </View>
            <View style={styles.card}>
              <Text accessibilityRole="header" style={uiStyles.heading}>{t('feeDetails')}</Text>
              {fees.map(([label, amount]) => <SummaryRow key={label} label={label} value={formatPrice(amount)} />)}
              <View style={styles.row}>
                <Text style={[uiStyles.caption, styles.fill]}>{t('platformFee')}</Text>
                <Text style={styles.value}>{formatPrice(quote.platformFee)}</Text>
                <IconButton icon="information-circle-outline" label={t('applicationFeeTitle')}
                  onPress={() => Alert.alert(t('applicationFeeTitle'), t('applicationFeeDescription'))} />
              </View>
            </View>
          </>
        )}
      </ScrollView>
      <ActionBar>
        {quote && (
          <View style={styles.row}>
            <Text style={[uiStyles.heading, styles.fill]}>{t('ui.quoteTotal')}</Text>
            <Text style={styles.total}>{formatPrice(quote.totalPrice)}</Text>
          </View>
        )}
        <ActionButton label={t('ui.placeOrder')} icon="arrow-forward" busy={busy} disabled={!quote}
          onPress={() => requireAuthAndNetwork(createBooking)} />
      </ActionBar>
    </SafeAreaView>
  );
}

function SummaryRow({ label, value }) {
  return (
    <View style={styles.row}>
      <Text style={[uiStyles.caption, styles.fill]}>{label}</Text>
      <Text style={styles.value}>{value ?? '—'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { paddingHorizontal: space.lg },
  body: { gap: space.md, padding: space.lg },
  summary: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, backgroundColor: colors.brandSoft, borderRadius: radius.card, padding: space.lg },
  copy: { flex: 1, gap: space.xs },
  card: { ...uiStyles.surface, gap: space.md, padding: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  fill: { flex: 1 },
  value: { ...uiStyles.body, maxWidth: '60%', flexShrink: 1, textAlign: 'right' },
  total: { ...uiStyles.title, color: colors.brand, flexShrink: 1, textAlign: 'right' },
});
