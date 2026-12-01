import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import useAxios from '../config/AXIOS_API';
import { AuthContext } from '../config/AuthContext';
import { backendCapabilities } from '../config/capabilities';
import { colors, fonts, radius, space, uiStyles } from '../theme';
import Header from './header';
import { IconButton, MediaTile, StatePanel, formatPrice } from './VietChefUI';

const empty = { rows: [], page: -1, totalPages: 0, loading: true, error: '' };

export default function DiscoveryCatalog({ kind }) {
  const isChef = kind === 'chef';
  const resource = isChef ? '/chefs' : '/dishes';
  const resultPath = isChef ? '/screen/chefDetail' : '/screen/dishDetails';
  const { t } = useTranslation();
  const router = useRouter();
  const { user, isGuest } = useContext(AuthContext);
  const client = useAxios();
  const request = useRef(null);
  const [pageData, setPageData] = useState(empty);
  const [address, setAddress] = useState(undefined);
  const [favorites, setFavorites] = useState([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [keyword, setKeyword] = useState('');

  useFocusEffect(useCallback(() => {
    let active = true;
    AsyncStorage.getItem('selectedAddress').then(value => {
      if (active) setAddress(value ? JSON.parse(value) : null);
    }).catch(() => { if (active) setAddress(null); });
    return () => { active = false; };
  }, []));

  useEffect(() => {
    if (!isChef || isGuest || !user?.userId) {
      setFavorites([]);
      return;
    }
    const controller = new AbortController();
    client.get('/favorite-chefs/' + user.userId, { signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setFavorites((data?.content ?? []).map(item => item.chefId)); })
      .catch(() => {});
    return () => controller.abort();
  }, [client, isChef, isGuest, user?.userId]);

  useEffect(() => {
    const timeout = setTimeout(() => setKeyword(query.trim()), 250);
    return () => clearTimeout(timeout);
  }, [query]);

  const latitude = address?.latitude;
  const longitude = address?.longitude;
  const nearby = backendCapabilities.distanceValidation && Number.isFinite(latitude) && Number.isFinite(longitude);

  const loadPage = useCallback(async (page = 0) => {
    if (page > 0 && request.current) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setPageData(previous => ({ ...previous, loading: true, error: '' }));
    const path = resource + (nearby ? '/nearby' : '') + (keyword ? '/search' : '');
    try {
      const { data } = await client.get(path, {
        signal: controller.signal,
        params: {
          pageNo: page, pageSize: 12,
          ...(nearby ? { customerLat: latitude, customerLng: longitude, distance: 30 } : {}),
          ...(keyword ? { keyword } : {}),
        },
      });
      if (controller.signal.aborted) return;
      const rows = Array.isArray(data) ? data : data?.content ?? [];
      setPageData(previous => ({
        rows: page === 0 ? rows : [...new Map([...previous.rows, ...rows].map(item => [item.id, item])).values()],
        page, totalPages: data?.totalPages ?? 1, error: '', loading: false,
      }));
    } catch (error) {
      if (!controller.signal.aborted) setPageData(previous => ({ ...previous, loading: false, error: error.message }));
    } finally {
      if (request.current === controller) request.current = null;
    }
  }, [client, resource, nearby, latitude, longitude, keyword]);

  const ready = address !== undefined;
  useEffect(() => {
    if (!ready) return;
    loadPage();
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, [ready, loadPage]);

  const { rows, page, totalPages, loading, error } = pageData;
  const favoriteIds = new Set(favorites);
  const title = t(isChef ? (nearby ? 'nearbyChefs' : 'ui.exploreChefs') : (nearby ? 'nearbyDishes' : 'ui.exploreDishes'));

  function renderItem({ item }) {
    const name = isChef ? item.user?.fullName : item.name;
    const subtitle = isChef ? item.specialization : item.description;
    const price = isChef ? item.price : item.basePrice;
    const distance = isChef ? item.distance : item.chef?.distance;
    return (
      <Pressable accessibilityRole="button" style={styles.item}
        onPress={() => router.push({ pathname: resultPath, params: isChef ? { chefId: item.id } : { dishId: item.id } })}>
        <MediaTile uri={isChef ? item.user?.avatarUrl : item.imageUrl} token={user?.token}
          fallbackIcon={isChef ? 'person-outline' : 'restaurant-outline'} style={styles.image} />
        <View style={styles.copy}>
          <Text style={uiStyles.heading}>{name}</Text>
          {!!subtitle && <Text numberOfLines={2} style={uiStyles.caption}>{subtitle}</Text>}
          {isChef && !!item.address && <Text numberOfLines={1} style={uiStyles.caption}>{item.address}</Text>}
          {nearby && Number.isFinite(distance) && <Text style={uiStyles.caption}>{distance.toFixed(1)} km</Text>}
          <View style={styles.meta}>
            {price != null && <Text style={styles.price}>{formatPrice(price)}{isChef ? ' / ' + t('hour') : ''}</Text>}
            {isChef && Number(item.averageRating) > 0 && (
              <>
                <Ionicons name="star" size={13} color={colors.warning} />
                <Text style={uiStyles.caption}>{Number(item.averageRating).toFixed(1)}</Text>
              </>
            )}
          </View>
        </View>
        <Ionicons name={isChef && favoriteIds.has(item.id) ? 'heart' : 'chevron-forward'} size={19} color={colors.brand} />
      </Pressable>
    );
  }

  return (
    <SafeAreaView style={uiStyles.screen}>
      <View style={styles.heading}>
        <Header title={title} rightIcon={isChef ? undefined : searchOpen ? 'close' : 'search'}
          rightLabel={t(searchOpen ? 'close' : 'search')}
          onRightPress={isChef ? undefined : () => {
            if (searchOpen) setQuery('');
            setSearchOpen(!searchOpen);
          }} />
        {searchOpen && (
          <View style={styles.search}>
            <Ionicons name="search" color={colors.brand} size={20} />
            <TextInput accessibilityLabel={t('search')} placeholder={t('search')} placeholderTextColor={colors.muted}
              style={styles.input} value={query} onChangeText={setQuery} autoFocus returnKeyType="search" />
            {!!query && <IconButton icon="close" label={t('close')} onPress={() => setQuery('')} />}
          </View>
        )}
      </View>
      <FlatList
        data={rows}
        keyExtractor={item => String(item.id)}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        onEndReachedThreshold={0.3}
        onEndReached={() => {
          if (!error && !loading && page >= 0 && page + 1 < totalPages) loadPage(page + 1);
        }}
        onRefresh={() => loadPage()}
        refreshing={loading && rows.length > 0 && page === 0}
        ListHeaderComponent={error && rows.length ? <StatePanel state="error" description={error} onRetry={() => loadPage()} /> : null}
        ListEmptyComponent={<StatePanel state={loading ? 'loading' : error ? 'error' : 'empty'}
          title={loading || error ? undefined : t(isChef ? 'noChefFound' : 'ui.noDishes')}
          description={error} onRetry={error ? () => loadPage() : undefined} />}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  heading: { paddingHorizontal: space.lg },
  list: { padding: space.lg, gap: space.md },
  item: { ...uiStyles.surface, flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
  image: { width: 76, height: 76, borderRadius: radius.control },
  copy: { flex: 1, gap: space.xs },
  meta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.xs },
  price: { color: colors.brand, fontFamily: fonts.bold },
  search: { ...uiStyles.surface, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.md, marginTop: space.md, gap: space.sm },
  input: { ...uiStyles.body, flex: 1, minHeight: 50 },
});
