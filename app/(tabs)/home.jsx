import React, { useCallback, useContext, useRef, useState } from 'react';
import { FlatList, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { AuthContext } from '../../config/AuthContext';
import { SocketContext } from '../../config/SocketContext';
import { backendCapabilities } from '../../config/capabilities';
import useAxios from '../../config/AXIOS_API';
import { askChatbot } from '../../config/chatbot';
import CustomChat from '../../components/CustomChat';
import { IconButton, MediaTile, SectionHeading, StatePanel, formatPrice } from '../../components/VietChefUI';
import { colors, fonts, radius, space, uiStyles } from '../../theme';

const emptySection = { items: [], loading: true, error: false };
const previewSize = 7;

export default function Home() {
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const { user, isGuest } = useContext(AuthContext);
  const { notificationCounts } = useContext(SocketContext);
  const client = useAxios();
  const [address, setAddress] = useState(null);
  const [sections, setSections] = useState({ chefs: emptySection, dishes: emptySection, favorites: emptySection });
  const [refreshing, setRefreshing] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatUnavailable, setChatUnavailable] = useState(false);
  const [messages, setMessages] = useState([]);
  const chatRequest = useRef(null);
  const request = useRef(null);

  const refresh = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    setRefreshing(true);
    let saved = null;
    try {
      const stored = await AsyncStorage.getItem('selectedAddress');
      saved = stored ? JSON.parse(stored) : null;
      if (!saved) {
        const permission = await Location.getForegroundPermissionsAsync();
        if (permission.status === 'granted' && !signal.aborted) {
          const point = await Location.getLastKnownPositionAsync();
          if (point) {
            const [location] = await Location.reverseGeocodeAsync(point.coords);
            if (location?.formattedAddress) {
              saved = {
                id: 'current-location',
                title: location.formattedAddress,
                address: location.formattedAddress,
                latitude: point.coords.latitude,
                longitude: point.coords.longitude,
              };
              if (!signal.aborted) await AsyncStorage.setItem('selectedAddress', JSON.stringify(saved));
            }
          }
        }
      }
    } catch {
      // Catalog browsing is available before the customer selects a booking address.
    }
    if (signal.aborted) return;
    setAddress(saved);

    async function loadSection(key, path, params) {
      setSections(prev => ({ ...prev, [key]: { ...prev[key], loading: true, error: false } }));
      try {
        const { data } = await client.get(path, { params, signal });
        if (signal.aborted) return;
        const items = Array.isArray(data) ? data : data?.content ?? [];
        setSections(prev => ({ ...prev, [key]: { items: items.slice(0, previewSize), loading: false, error: false } }));
      } catch {
        if (!signal.aborted) {
          setSections(prev => ({ ...prev, [key]: { ...prev[key], loading: false, error: true } }));
        }
      }
    }

    const nearby = backendCapabilities.distanceValidation && Number.isFinite(saved?.latitude) && Number.isFinite(saved?.longitude);
    const params = {
      pageSize: previewSize,
      ...(nearby ? { customerLat: saved.latitude, customerLng: saved.longitude, distance: 30 } : {}),
    };
    const loads = [
      loadSection('chefs', nearby ? '/chefs/nearby' : '/chefs', params),
      loadSection('dishes', nearby ? '/dishes/nearby' : '/dishes', params),
    ];
    if (!isGuest && user?.userId) {
      loads.push(loadSection('favorites', '/favorite-chefs/' + user.userId, { pageSize: previewSize, sortBy: 'createdAt', sortDir: 'desc' }));
    }
    await Promise.all(loads);
    if (!signal.aborted) setRefreshing(false);
  }, [client, isGuest, user?.userId]);

  useFocusEffect(useCallback(() => {
    refresh();
    return () => request.current?.abort();
  }, [refresh]));

  function openSearch() {
    router.push({ pathname: '/screen/search', params: address ? { selectedAddress: JSON.stringify(address) } : {} });
  }

  function openNotifications() {
    router.push(isGuest ? '/screen/login' : '/screen/notification');
  }

  function toggleChat() {
    if (isGuest && !chatOpen) {
      router.push('/screen/helpCentre');
      return;
    }
    chatRequest.current?.abort();
    chatRequest.current = null;
    setChatUnavailable(false);
    setMessages(chatOpen ? [] : [
      { role: 'assistant', content: t('botHello'), suggestContactAdmin: false },
      { role: 'assistant', content: t('botHowCanIHelp'), suggestContactAdmin: false },
    ]);
    setChatOpen(!chatOpen);
  }

  async function handleChat(input) {
    if (chatRequest.current) return;
    const controller = new AbortController();
    chatRequest.current = controller;
    try {
      const data = await askChatbot(client, input, i18n.resolvedLanguage || i18n.language, controller.signal);
      if (controller.signal.aborted) return;
      setMessages(previous => [...previous, { role: 'assistant', content: data.reply, suggestContactAdmin: data.suggestContactAdmin }]);
    } catch (error) {
      if (controller.signal.aborted) return;
      const status = error.response?.status;
      if (status === 403 || status === 503) setChatUnavailable(true);
      setMessages(previous => [...previous, {
        role: 'assistant',
        content: t(status === 429 ? 'chatbotRateLimited' : 'chatbotUnavailable'),
        suggestContactAdmin: true,
      }]);
    } finally {
      if (chatRequest.current === controller) chatRequest.current = null;
    }
  }

  function renderPreview({ item }, kind) {
    const dish = kind === 'dishes';
    const favorite = kind === 'favorites';
    const id = favorite ? item.chefId : item.id;
    const label = dish ? item.name : favorite ? item.chefName : item.user?.fullName;
    const description = dish ? item.description : favorite ? item.chefSpecialization : item.specialization;
    const rating = item.averageRating;
    const price = dish ? item.basePrice : item.price;
    const distance = dish ? item.chef?.distance : item.distance;
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push(dish
          ? { pathname: '/screen/dishDetails', params: { dishId: id } }
          : { pathname: '/screen/chefDetail', params: { chefId: id } })}
        style={styles.preview}
      >
        <MediaTile uri={dish ? item.imageUrl : favorite ? item.chefAvatar : item.user?.avatarUrl}
          token={user?.token} fallbackIcon={dish ? 'restaurant-outline' : 'person-outline'} style={styles.previewImage} />
        <View style={styles.previewCopy}>
          <Text style={styles.previewTitle} numberOfLines={2}>{label}</Text>
          {!!description && <Text style={uiStyles.caption} numberOfLines={2}>{description}</Text>}
          <View style={styles.previewDetails}>
            {price != null && <Text style={styles.price}>{formatPrice(price)}</Text>}
            {!dish && Number(rating) > 0 && (
              <View style={styles.rating}>
                <Ionicons name="star" color={colors.warning} size={13} />
                <Text style={uiStyles.caption}>{Number(rating).toFixed(1)}</Text>
              </View>
            )}
          </View>
          {backendCapabilities.distanceValidation && Number.isFinite(distance) && (
            <Text style={uiStyles.caption}>{distance.toFixed(1)} km</Text>
          )}
        </View>
      </Pressable>
    );
  }

  function renderSection(key, title, destination, emptyMessage) {
    const section = sections[key];
    const { items, error, loading } = section;
    if (key === 'favorites' && (isGuest || !user?.userId || (!items.length && !loading && !error))) return null;
    return (
      <View style={styles.section}>
        <SectionHeading title={title} actionLabel={t('seeAll')} onPress={() => router.push(destination)} />
        {error && <StatePanel state="error" onRetry={refresh} />}
        {items.length > 0
          ? <FlatList data={items} horizontal showsHorizontalScrollIndicator={false}
              keyExtractor={item => String(key === 'favorites' ? item.chefId : item.id)}
              renderItem={item => renderPreview(item, key)} contentContainerStyle={styles.previewList} />
          : !error && <StatePanel state={loading ? 'loading' : 'empty'} title={loading ? undefined : emptyMessage} />}
      </View>
    );
  }

  return (
    <SafeAreaView style={uiStyles.screen} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.brand]} />}>
        <View style={styles.toolbar}>
          <Image source={require('../../assets/images/logo.png')} style={styles.logo} resizeMode="contain" accessible={false} />
          <View style={styles.identity}>
            <Text style={styles.greeting} numberOfLines={1}>{t('ui.greeting', { name: user?.fullName || t('ui.customerGuest') })}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={address?.address || t('ui.addressPrompt')}
              onPress={() => router.push('/screen/editAddress')} style={styles.address}>
              <Ionicons name="location-outline" color={colors.brand} size={17} />
              <Text style={styles.addressLabel} numberOfLines={2}>{address?.address || t('ui.addressPrompt')}</Text>
              <Ionicons name="chevron-down" color={colors.brand} size={14} />
            </Pressable>
          </View>
          <IconButton icon="notifications-outline" label={t('notifications')} count={notificationCounts.notiNotChat} onPress={openNotifications} />
        </View>

        <View style={styles.hero}>
          <Image source={require('../../assets/images/dish1.jpg')} style={styles.heroImage} resizeMode="cover" accessible={false} />
          <View style={styles.heroBackdrop} />
          <View style={styles.heroCopy}>
            <Text accessibilityRole="header" style={styles.heroTitle}>{t('ui.homeHeadline')}</Text>
            <Pressable accessibilityRole="button" onPress={openSearch} style={styles.search}>
              <Ionicons name="search" size={19} color={colors.brand} />
              <Text style={styles.searchText}>{t('ui.homeSearch')}</Text>
            </Pressable>
          </View>
        </View>

        {renderSection('chefs', t(backendCapabilities.distanceValidation ? 'nearbyChefs' : 'ui.exploreChefs'), '/screen/allChef', t('noChefFound'))}
        {renderSection('dishes', t(backendCapabilities.distanceValidation ? 'nearbyDishes' : 'ui.exploreDishes'), '/screen/allDish', t('ui.noDishes'))}
        {renderSection('favorites', t('favoriteList'), '/screen/favorite')}
      </ScrollView>

      <Pressable accessibilityRole="button" accessibilityLabel={t('support')} onPress={toggleChat} style={styles.chat}>
        <Ionicons name="chatbubble-ellipses-outline" size={23} color={colors.surface} />
      </Pressable>
      {chatOpen && (
        <View style={styles.chatOverlay}>
          <View style={styles.chatHeader}>
            <Text style={uiStyles.heading}>{t('support')}</Text>
            <IconButton icon="close" label={t('close')} onPress={toggleChat} />
          </View>
          <CustomChat messages={messages} onSendMessage={message => setMessages(previous => [...previous, message])}
            callApi={handleChat} unavailable={chatUnavailable} onContactAdmin={() => {
              toggleChat();
              router.push('/screen/helpCentre');
            }} />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: space.lg, paddingBottom: 86, gap: space.xl },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.sm },
  logo: { width: 43, height: 43, borderRadius: radius.small, backgroundColor: colors.surface },
  identity: { flex: 1 },
  greeting: { ...uiStyles.caption, marginTop: space.sm },
  address: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: space.xs },
  addressLabel: { fontFamily: fonts.bold, color: colors.ink, flexShrink: 1, fontSize: 15 },
  hero: { borderRadius: radius.card, overflow: 'hidden', backgroundColor: '#512C21', minHeight: 194, justifyContent: 'flex-end' },
  heroImage: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  heroBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(40, 20, 14, 0.63)' },
  heroCopy: { padding: space.xl, gap: space.lg },
  heroTitle: { fontFamily: fonts.bold, color: colors.surface, fontSize: 29, maxWidth: 290 },
  search: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: space.sm, backgroundColor: colors.surface, borderRadius: radius.control, paddingHorizontal: space.md, paddingVertical: space.sm },
  searchText: { ...uiStyles.body, flex: 1 },
  section: { gap: space.sm },
  previewList: { gap: space.md, paddingHorizontal: 1 },
  preview: { ...uiStyles.surface, width: 168, overflow: 'hidden' },
  previewImage: { height: 108 },
  previewCopy: { padding: space.md, gap: space.xs, flex: 1 },
  previewTitle: { ...uiStyles.body, fontFamily: fonts.bold },
  previewDetails: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, marginTop: space.xs, flexWrap: 'wrap' },
  rating: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  price: { fontFamily: fonts.bold, color: colors.brand },
  chat: { position: 'absolute', right: space.lg, bottom: space.lg, width: 52, height: 52, borderRadius: radius.pill, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', elevation: 4 },
  chatOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.canvas },
  chatHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: space.lg, backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.border },
});
