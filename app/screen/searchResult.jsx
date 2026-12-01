import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Keyboard,
  ActivityIndicator,
} from "react-native";
import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useContext,
} from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { commonStyles } from "../../style";
import { backendCapabilities } from "../../config/capabilities";
import { MediaTile, StatePanel, formatPrice } from "../../components/VietChefUI";
import { colors, radius, uiStyles } from "../../theme";
import { Ionicons as Icon } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import useAxios from "../../config/AXIOS_API";
import * as Location from "expo-location";
import { Modalize } from "react-native-modalize";
import axios from "axios";
import { AuthContext } from "../../config/AuthContext";
import { t } from "i18next";
const SearchResultScreen = () => {
  const {
    query,
    selectedAddress: selectedAddressParam,
    type,
  } = useLocalSearchParams();
  const router = useRouter();
  const axiosInstance = useAxios();
  const [searchQuery, setSearchQuery] = useState(query || "");
  const [isSelected, setIsSelected] = useState(type === "chef" ? 1 : type === "menu" ? 2 : 0);
  const [searchError, setSearchError] = useState("");
  const [chefs, setChefs] = useState([]);
  const [dishes, setDishes] = useState([]);
  const [menus, setMenus] = useState([]);
  const [loading, setLoading] = useState(false);
  const [location, setLocation] = useState(null);
  const [distance, setDistance] = useState(30);
  const [tempDistance, setTempDistance] = useState(null);
  const [dishPriceRange, setDishPriceRange] = useState(null);
  const [chefPriceRange, setChefPriceRange] = useState(null);
  const [tempDishPriceRange, setTempDishPriceRange] = useState(null);
  const [tempChefPriceRange, setTempChefPriceRange] = useState(null);

  const [rateRange, setRateRange] = useState(null);
  const [tempRateRange, setTempRateRange] = useState(null);
  const modalizeRef = useRef(null);
  const addressModalizeRef = useRef(null);
  const [addresses, setAddresses] = useState([]);
  const { isGuest } = useContext(AuthContext);
  const [selectedAddress, setSelectedAddress] = useState(() => {
    try {
      return selectedAddressParam ? JSON.parse(selectedAddressParam) : null;
    } catch (error) {
      console.error("Error parsing selectedAddress:", error);
      return null;
    }
  });
  const searchRequest = useRef(null);

  const distanceOptions = useMemo(
    () => t("filterOptions.distance", { returnObjects: true }),
    []
  );
  const dishPriceRangeOptions = useMemo(
    () => t("filterOptions.dishPriceRange", { returnObjects: true }),
    []
  );
  const chefPriceRangeOptions = useMemo(
    () => t("filterOptions.chefPriceRange", { returnObjects: true }),
    []
  );
  const rateRangeOptions = useMemo(
    () => t("filterOptions.rateRange", { returnObjects: true }),
    []
  );

  const filterFields = useMemo(
    () => [
      {
        index: 0,
        name: t("distance"),
        value: distance ? `${distance} km` : t("all"),
      },
      {
        index: 1,
        name: t("dishPrice"),
        value: dishPriceRange
          ? dishPriceRange.label
          : t("all"),
      },
      {
        index: 2,
        name: t("chefPrice"),
        value: chefPriceRange
          ? chefPriceRange.label
          : t("all"),
      },
      {
        index: 3,
        name: t("chefRating"),
        value: rateRange ? rateRange.label : t("all"),
      },
    ].filter(field => backendCapabilities.distanceValidation || field.index !== 0),
    [distance, dishPriceRange, chefPriceRange, rateRange]
  );

  useEffect(() => () => searchRequest.current?.abort(), []);

  const fetchAddresses = async () => {
    try {
      if (isGuest) return;
      const response = await axiosInstance.get("/address/my-addresses");
      setAddresses(response.data);
    } catch (error) {
      console.error("Error fetching addresses:", error);
    }
  };

  const fetchData = async (params) => {
    const {
      keyword = searchQuery || "",
      lat = location?.latitude,
      lng = location?.longitude,
      distance: dist = distance,
      dishPriceRange: dpr = dishPriceRange,
      chefPriceRange: cpr = chefPriceRange,
      rateRange: ra = rateRange,
      isSearch = false,
    } = params;

    // Params for dish API call
    const dishApiParams = {
      keyword,
      customerLat: lat,
      customerLng: lng,
      distance: dist,
      ...(dpr && { minPrice: dpr.value.min, maxPrice: dpr.value.max }), // Chỉ áp dụng dpr cho món ăn
    };

    // Params for chef API call
    const chefApiParams = {
      keyword,
      customerLat: lat,
      customerLng: lng,
      distance: dist,
      // Nếu API của bạn hỗ trợ lọc giá đầu bếp, bạn có thể thêm vào đây
      ...(ra && { minRate: ra.value.min, maxRate: ra.value.max }),
    };

    //Params for menu API call
    const menuApiParams = {
      keyword,
      customerLat: lat,
      customerLng: lng,
      distance: dist,
    };

    searchRequest.current?.abort();
    const request = new AbortController();
    searchRequest.current = request;
    try {
      setLoading(true);
      setSearchError("");
      const hasLocation = backendCapabilities.distanceValidation && Number.isFinite(lat) && Number.isFinite(lng);
      const [dishesResponse, chefsResponse, menusResponse] = await Promise.all([
        axiosInstance.get(hasLocation ? "/dishes/nearby/search" : "/dishes/search", {
          params: hasLocation ? dishApiParams : { keyword },
          signal: request.signal,
        }),
        axiosInstance.get(hasLocation ? "/chefs/nearby/search" : "/chefs", {
          params: hasLocation ? chefApiParams : { pageSize: 30 },
          signal: request.signal,
        }),
        axiosInstance.get(hasLocation ? "/menus/nearby/search" : "/menus", {
          params: hasLocation ? menuApiParams : { pageSize: 30 },
          signal: request.signal,
        }),
      ]);
      const includesTerm = name => String(name ?? "").toLocaleLowerCase().includes(keyword.toLocaleLowerCase());
      let dishesData = dishesResponse.data.content ?? [];
      let chefsData = chefsResponse.data.content ?? [];
      let menusData = Array.isArray(menusResponse.data) ? menusResponse.data : menusResponse.data.content ?? [];
      if (!hasLocation) {
        chefsData = chefsData.filter(item => includesTerm(item.user?.fullName) || includesTerm(item.specialization));
        menusData = menusData.filter(item => includesTerm(item.name));
      }

      // Áp dụng lọc giá đầu bếp phía client
      if (cpr) {
        chefsData = chefsData.filter(
          (chef) => chef.price >= cpr.value.min && chef.price <= cpr.value.max
        );
      }

      // Áp dụng lọc giá món ăn phía client nếu cần
      if (dpr) {
        dishesData = dishesData.filter(
          (dish) =>
            dish.basePrice >= dpr.value.min && dish.basePrice <= dpr.value.max
        );
      }

      if (ra) {
        chefsData = chefsData.filter(
          (chef) =>
            chef.averageRating >= ra.value.min &&
            chef.averageRating <= ra.value.max
        );
      }

      chefsData = chefsData.sort((a, b) => b.averageRating - a.averageRating);

      setDishes(dishesData);
      setChefs(chefsData);
      setMenus(menusData);

      if (isSearch) {
        const isChefPriority =
          type === "chef" || keyword.toLowerCase().includes("chef");
        setIsSelected(isChefPriority && chefsData.length > 0 ? 1 : 0);
      } else if (type === "chef") {
        setIsSelected(1);
      } else if (type === "menu") {
        setIsSelected(2);
      }
    } catch (error) {
      if (axios.isCancel(error)) return;
      setSearchError(error.response?.data?.message || t("errors.fetchDataFailed"));
    } finally {
      if (searchRequest.current === request && !request.signal.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    const getLocationAndFetchData = async () => {
      if (Number.isFinite(selectedAddress?.latitude) && Number.isFinite(selectedAddress?.longitude)) {
        setLocation({
          latitude: selectedAddress.latitude,
          longitude: selectedAddress.longitude,
        });
        await fetchData({
          keyword: query || "",
          lat: selectedAddress.latitude,
          lng: selectedAddress.longitude,
          isSearch: !!query,
        });
      } else {
        let coords;
        try {
          if (backendCapabilities.distanceValidation) {
            const permission = await Location.getForegroundPermissionsAsync();
            if (permission.status === "granted") coords = (await Location.getLastKnownPositionAsync())?.coords;
          }
        } catch {
          coords = undefined;
        }
        setLocation(coords ?? null);
        await fetchData({ keyword: query || "", lat: coords?.latitude, lng: coords?.longitude, isSearch: !!query });
      }

      await fetchAddresses();

    };

    getLocationAndFetchData();
  }, [selectedAddress]);

  const handleSearch = async () => {
    const trimmedQuery = searchQuery.trim();
    await fetchData({
      keyword: trimmedQuery,
      lat: location?.latitude,
      lng: location?.longitude,
      isSearch: true,
    });
  };

  const selectAddress = (address) => {
    setSelectedAddress(address);
    addressModalizeRef.current?.close();
  };

  const openFilterModal = () => {
    Keyboard.dismiss();
    setTempDistance(distance);
    setTempDishPriceRange(dishPriceRange);
    setTempChefPriceRange(chefPriceRange);
    setTempRateRange(rateRange);
    modalizeRef.current?.open();
  };

  const applyFilter = async () => {
    setDistance(tempDistance);
    setDishPriceRange(tempDishPriceRange);
    setChefPriceRange(tempChefPriceRange);
    setRateRange(tempRateRange);

    {
      await fetchData({
        lat: location?.latitude,
        lng: location?.longitude,
        distance: tempDistance,
        dishPriceRange: tempDishPriceRange,
        chefPriceRange: tempChefPriceRange,
        rateRange: tempRateRange,
      });
    }
    modalizeRef.current?.close();
  };

  const openAddressModal = () => {
    Keyboard.dismiss();
    addressModalizeRef.current?.open();
  };

  const renderHeader = () => (
    <View style={styles.headerContainer}>
      <View style={styles.searchContainer}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t("ui.back")}
          onPress={() => router.canGoBack() ? router.back() : router.replace("/(tabs)/home")}
          style={styles.backButton}
        >
          <Icon name="arrow-back" size={24} color={colors.brand} />
        </TouchableOpacity>
        <View style={styles.searchInputWrapper}>
          <TouchableOpacity
            onPress={() =>
              router.push({
                pathname: "/screen/search",
                params: {
                  query: searchQuery,
                  selectedAddress: selectedAddress
                    ? JSON.stringify(selectedAddress)
                    : null,
                },
              })
            }
          >
            <Icon
              name="search"
              size={24}
              color={colors.brand}
              style={styles.searchIcon}
            />
          </TouchableOpacity>
          <TextInput
            placeholder={t("searchPlaceholder")}
            placeholderTextColor="#4EA0B7"
            style={styles.searchInput}
            value={searchQuery}
            onChangeText={setSearchQuery}
            onSubmitEditing={handleSearch}
            onPressIn={() =>
              router.push({
                pathname: "/screen/search",
                params: {
                  query: searchQuery,
                  selectedAddress: selectedAddress
                    ? JSON.stringify(selectedAddress)
                    : null,
                },
              })
            }
            returnKeyType="search"
            editable={true}
          />
        </View>
      </View>

      <TouchableOpacity
        onPress={openAddressModal}
        style={styles.locationContainer}
      >
        <Icon
          name="location-outline"
          size={20}
          color={colors.brand}
          style={styles.locationIcon}
        />
        <Text style={styles.locationText}>
          {selectedAddress?.address || t("ui.addressPrompt")}
        </Text>
      </TouchableOpacity>

      <View style={styles.filterContainer}>
        <TouchableOpacity onPress={openFilterModal} style={{ marginRight: 10 }}>
          <Icon name="filter" size={24} color={colors.brand} />
        </TouchableOpacity>
        <FlatList
          data={filterFields}
          keyExtractor={(item) => item.index.toString()}
          horizontal
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.filterItem}
              onPress={openFilterModal}
            >
              <Text style={styles.filterText}>
                {item.name}: {item.value}
              </Text>
              <Icon
                name="chevron-down"
                size={16}
                color={colors.brand}
                style={styles.filterIcon}
              />
            </TouchableOpacity>
          )}
          showsHorizontalScrollIndicator={false}
          style={styles.filterList}
        />
      </View>

      <View style={styles.rowNgayGui}>
        <FlatList
          data={[
            { index: 0, name: t("recommendedDishes") },
            { index: 1, name: t("chefs") },
            { index: 2, name: t("menus") },
          ]}
          keyExtractor={(item) => item.index.toString()}
          horizontal
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[
                styles.dayContainer,
                isSelected === item.index && styles.selectedDay,
              ]}
              onPress={() => setIsSelected(item.index)}
            >
              <Text
                style={
                  isSelected === item.index
                    ? styles.selectedText
                    : styles.normalText
                }
              >
                {item.name}
              </Text>
            </TouchableOpacity>
          )}
          showsHorizontalScrollIndicator={false}
        />
      </View>
    </View>
  );

  const RenderItem = ({ item }) => {
    const chef = isSelected === 1;
    const dish = isSelected === 0;
    const name = chef ? item.user?.fullName : item.name;
    const description = chef ? item.specialization || item.description : item.description;
    const price = chef ? item.price : dish ? item.basePrice : item.afterPrice ?? item.beforePrice;
    const body = (
      <>
        <MediaTile uri={chef ? item.user?.avatarUrl : item.imageUrl} fallbackIcon={chef ? "person-outline" : "restaurant-outline"}
          style={styles.resultImage} />
        <View style={styles.resultText}>
          <Text style={uiStyles.heading} numberOfLines={2}>{name}</Text>
          {!!description && <Text style={uiStyles.caption} numberOfLines={2}>{description}</Text>}
          {chef && !!item.address && <Text style={uiStyles.caption} numberOfLines={1}>{item.address}</Text>}
          {!chef && item.chef?.user?.fullName && <Text style={uiStyles.caption}>{item.chef.user.fullName}</Text>}
          <View style={styles.resultMeta}>
            {price != null && <Text style={styles.resultPrice}>{formatPrice(price)}{chef ? " / " + t("hour") : ""}</Text>}
            {chef && Number(item.averageRating) > 0 && <Text style={uiStyles.caption}>★ {Number(item.averageRating).toFixed(1)}</Text>}
          </View>
        </View>
      </>
    );
    if (!chef && !dish) return <View style={styles.resultCard}>{body}</View>;
    const route = chef ? { pathname: "/screen/chefDetail", params: { chefId: item.id } }
      : { pathname: "/screen/dishDetails", params: { dishId: item.id, chefId: item.chef?.id } };
    return (
      <TouchableOpacity accessibilityRole="button" style={styles.resultCard} onPress={() => router.push(route)}>
        {body}
        <Icon name="chevron-forward" color={colors.brand} size={17} />
      </TouchableOpacity>
    );
  };

  const getData = () => {
    switch (isSelected) {
      case 1:
        return chefs;
      case 2:
        return menus;
      case 0:
      default:
        return dishes;
    }
  };

  const renderEmptyMessage = () => {
    if (loading) return <StatePanel state="loading" />;
    if (searchError) return <StatePanel state="error" description={searchError} onRetry={handleSearch} />;
    if (isSelected === 1 && chefs.length === 0) {
      return (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>{t("noChefsFound")}</Text>
        </View>
      );
    }
    if (isSelected === 0 && dishes.length === 0) {
      return (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>{t("noDishesFound")}</Text>
        </View>
      );
    }
    if (isSelected === 2 && menus?.length === 0) {
      return (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>{t("noMenusFound")}</Text>
        </View>
      );
    }
    return null;
  };

  const handleDistanceChange = (value) => {
    setTempDistance((prev) => (prev === value ? null : value));
  };

  const handleRateChange = (value) => {
    setTempRateRange((prev) =>
      prev?.value.min === value.value.min && prev?.value.max === value.value.max ? null : value
    );
  };

  const renderFilterModal = () => {

    return (
      <Modalize
        ref={modalizeRef}
        handlePosition="outside"
        modalStyle={styles.modal}
        handleStyle={styles.handle}
        adjustToContentHeight={true}
        useNativeDriver={true}
        animationConfig={{ timing: { duration: 150 } }}
      >
        <View style={styles.modalContent}>
          <Text style={styles.modalTitle}>{t("filterOption")}</Text>

          {backendCapabilities.distanceValidation && <View style={styles.dropdownContainer}>
            <Text style={styles.dropdownLabel}>{t("distance")}</Text>
            <View style={styles.buttonGroup}>
              {distanceOptions.map((option) => (
                <TouchableOpacity
                  key={option.label}
                  style={[
                    styles.optionButton,
                    tempDistance === option.value &&
                      styles.optionButtonSelected,
                  ]}
                  onPress={() => handleDistanceChange(option.value)}
                >
                  <Text
                    style={[
                      styles.optionButtonText,
                      tempDistance === option.value &&
                        styles.optionButtonTextSelected,
                    ]}
                  >
                    {option.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>}

          {/* Dish Price Filter */}
          <View style={styles.dropdownContainer}>
            <Text style={styles.dropdownLabel}>{t("dishPrice")}</Text>
            <View style={styles.buttonGroup}>
              {dishPriceRangeOptions.map((option) => (
                <TouchableOpacity
                  key={option.label}
                  style={[
                    styles.optionButton,
                    tempDishPriceRange?.value.min === option.value.min &&
                      tempDishPriceRange?.value.max === option.value.max &&
                      styles.optionButtonSelected,
                  ]}
                  onPress={() => {
                    setTempDishPriceRange((prev) =>
                      prev?.value.min === option.value.min &&
                      prev?.value.max === option.value.max
                        ? null
                        : option
                    );
                  }}
                >
                  <Text
                    style={[
                      styles.optionButtonText,
                      tempDishPriceRange?.value.min === option.value.min &&
                        tempDishPriceRange?.value.max === option.value.max &&
                        styles.optionButtonTextSelected,
                    ]}
                  >
                    {option.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Chef Price Filter */}
          <View style={styles.dropdownContainer}>
            <Text style={styles.dropdownLabel}>
              {t("chefPrice")}/h
            </Text>
            <View style={styles.buttonGroup}>
              {chefPriceRangeOptions.map((option) => (
                <TouchableOpacity
                  key={option.label}
                  style={[
                    styles.optionButton,
                    tempChefPriceRange?.value.min === option.value.min &&
                      tempChefPriceRange?.value.max === option.value.max &&
                      styles.optionButtonSelected,
                  ]}
                  onPress={() => {
                    setTempChefPriceRange((prev) =>
                      prev?.value.min === option.value.min &&
                      prev?.value.max === option.value.max
                        ? null
                        : option
                    );
                  }}
                >
                  <Text
                    style={[
                      styles.optionButtonText,
                      tempChefPriceRange?.value.min === option.value.min &&
                        tempChefPriceRange?.value.max === option.value.max &&
                        styles.optionButtonTextSelected,
                    ]}
                  >
                    {option.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Rating Filter */}
          <View style={styles.dropdownContainer}>
            <Text style={styles.dropdownLabel}>{t("chefRating")}</Text>
            <View style={styles.buttonGroup}>
              {rateRangeOptions.map((option) => (
                <TouchableOpacity
                  key={option.label}
                  style={[
                    styles.optionButton,
                    tempRateRange?.value.min === option.value.min &&
                      tempRateRange?.value.max === option.value.max &&
                      styles.optionButtonSelected,
                  ]}
                  onPress={() => handleRateChange(option)}
                >
                  <Text
                    style={[
                      styles.optionButtonText,
                      tempRateRange?.value.min === option.value.min &&
                        tempRateRange?.value.max === option.value.max &&
                        styles.optionButtonTextSelected,
                    ]}
                  >
                    {option.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.modalButtons}>
            <TouchableOpacity
              onPress={() => modalizeRef.current?.close()}
              style={styles.cancelButton}
            >
              <Text style={styles.cancelButtonText}>{t("cancel")}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={applyFilter} style={styles.applyButton}>
              <Text style={styles.applyButtonText}>{t("applyFilter")}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modalize>
    );
  };

  const renderAddressModal = () => (
    <Modalize
      ref={addressModalizeRef}
      handlePosition="outside"
      modalStyle={styles.modal}
      handleStyle={styles.handle}
      adjustToContentHeight={true}
    >
      <View style={styles.modalContent}>
        <Text style={styles.modalTitle}>{t("selectAddress")}</Text>
        {addresses.length === 0 ? (
          <Text style={styles.emptyText}>
            {t("noAddresses")}
          </Text>
        ) : (
          addresses.map((item) => (
            <TouchableOpacity
              key={item.id.toString()}
              onPress={() => selectAddress(item)}
              style={styles.addressItem}
            >
              <View style={styles.addressInfo}>
                <Text style={styles.addressTitle}>{item.title}</Text>
                <Text style={styles.addressText}>{item.address}</Text>
              </View>
            </TouchableOpacity>
          ))
        )}
        <TouchableOpacity
          onPress={() => {
            setLoading(true);
            Location.getCurrentPositionAsync({})
              .then((location) => {
                const newAddress = {
                  id: Date.now().toString(),
                  title: t("currentLocation"),
                  address: `${location.coords.latitude}, ${location.coords.longitude}`,
                  latitude: location.coords.latitude,
                  longitude: location.coords.longitude,
                };
                setAddresses((prev) => [...prev, newAddress]);
                selectAddress(newAddress);
              })
              .catch((error) => {
                console.error("Error getting current location:", error);
              })
              .finally(() => setLoading(false));
          }}
          style={{
            backgroundColor: "#A64B2A",
            padding: 15,
            borderRadius: 10,
            alignItems: "center",
            marginVertical: 10,
          }}
        >
          {loading ? (
            <ActivityIndicator size="small" color="white" />
          ) : (
            <Text style={{ color: "white", fontFamily: "nunito-bold", fontSize: 16 }}>
              {t("useCurrentLocation")}
            </Text>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => addressModalizeRef.current?.close()}
          style={styles.cancelButton}
        >
          <Text style={styles.cancelButtonText}>{t("cancel")}</Text>
        </TouchableOpacity>
      </View>
    </Modalize>
  );

  return (
    <GestureHandlerRootView style={commonStyles.container}>
      <SafeAreaView style={commonStyles.containerContent}>
        {renderHeader()}
        <FlatList data={getData()} renderItem={RenderItem} keyExtractor={item => String(item.id)}
          ListEmptyComponent={renderEmptyMessage}
          ListHeaderComponent={searchError && getData().length > 0 ? <StatePanel state="error" description={searchError} onRetry={handleSearch} /> : null}
          keyboardShouldPersistTaps="handled" contentContainerStyle={styles.flatListContainer} />
      </SafeAreaView>
      {renderFilterModal()}
      {renderAddressModal()}
    </GestureHandlerRootView>
  );
};

const styles = StyleSheet.create({
  resultCard: { ...uiStyles.surface, flexDirection: "row", alignItems: "center", padding: 12, gap: 12 },
  resultImage: { width: 76, height: 76, borderRadius: radius.control },
  resultText: { flex: 1, gap: 4 },
  resultMeta: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  resultPrice: { color: colors.brand, fontFamily: "nunito-bold" },
  headerContainer: {
    backgroundColor: colors.canvas,
    paddingTop: 10,
    zIndex: 1,
  },
  flatListContainer: { paddingVertical: 16, gap: 12 },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 10,
    marginBottom: 10,
    paddingHorizontal: 10,
  },
  backButton: {
    marginRight: 10,
  },
  searchInputWrapper: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.canvas,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: "#4EA0B7",
  },
  searchInput: {
    flex: 1,
    height: 50,
    paddingHorizontal: 10,
    fontSize: 16,
    color: "#4EA0B7",
    fontFamily: "nunito-regular"
  },
  searchIcon: {
    marginLeft: 15,
  },
  locationContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    marginBottom: 10,
  },
  locationIcon: {
    marginRight: 8,
  },
  locationText: {
    fontSize: 14,
    color: "#333",
    flex: 1,
    flexWrap: "wrap",
    fontFamily: "nunito-regular"
  },
  filterContainer: {
    marginBottom: 10,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
  },
  filterList: {
    flexGrow: 0,
  },

  ilterItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 15,
    paddingVertical: 8,
    marginRight: 10,
    backgroundColor: "#FFF8EF",
    borderRadius: 20,
  },
  filterText: {
    fontSize: 14,
    color: "#333",
    marginRight: 5,
    fontFamily: "nunito-regular"
  },
  filterItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 15,
    paddingVertical: 8,
    marginRight: 10,
    backgroundColor: "#FFF8EF",
    borderRadius: 20,
  },
  filterIcon: {
    marginLeft: 5,
  },
  card: {
    backgroundColor: "#A9411D",
    borderRadius: 16,
    padding: 10,
    // paddingTop: 50,
    // alignItems: "center",
    // ,

    width: 200,
    marginTop: 20,
  },
  container: {
    // flexDirection: "column",
    // alignItems: "flex-start",
  },
  info: {
    alignItems: "flex-start",
  },
  image: {
    width: "100%",
    height: 120,
    borderRadius: 10,
    marginBottom: 8,
  },
  title: {
    fontSize: 16,
    fontFamily: "nunito-bold",
    color: "#FFF",
    marginBottom: 4,
    alignSelf: "center",
  },
  subtitle: {
    fontSize: 14,
    color: "#EBE5DD",
    marginBottom: 4,
  },
  description: {
    fontSize: 12,
    color: "#EBE5DD",
    marginBottom: 4,
    fontFamily: "nunito-regular"
  },
  rating: {
    fontSize: 14,
    color: "#FFF",
    marginBottom: 4,
    fontFamily: "nunito-regular"
  },
  address: {
    fontSize: 10,
    color: "#EBE5DD",
    marginBottom: 4,
    fontFamily: "nunito-regular"
  },
  cuisine: {
    fontSize: 12,
    color: "#EBE5DD",
    marginBottom: 4,
    fontFamily: "nunito-regular"
  },
  label: {
    fontSize: 12,
    color: "#EBE5DD",
    fontFamily: "nunito-regular"
  },
  rowNgayGui: {
    marginTop: 10,
    marginBottom: 20,
    paddingHorizontal: 10,
  },
  dayContainer: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    marginRight: 10,
    alignItems: "center",
    backgroundColor: "#FFF8EF",
    borderRadius: 20,
  },
  selectedDay: {
    backgroundColor: "#4EA0B7",
  },
  normalText: {
    color: "#333",
  },
  selectedText: {
    color: "#FFF",
  },
  row: {
    justifyContent: "space-between",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 20,
  },
  emptyText: {
    fontSize: 16,
    color: "#333",
    textAlign: "center",
    fontFamily: "nunito-regular"
  },
  modal: {
    backgroundColor: "#FFF",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  handle: {
    backgroundColor: "#4EA0B7",
  },
  modalContent: {
    padding: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontFamily: "nunito-bold",
    marginBottom: 20,
    textAlign: "center",
  },
  dropdownContainer: {
    marginBottom: 20,
  },
  dropdownLabel: {
    fontSize: 16,
    color: "#333",
    marginBottom: 10,
    fontFamily: "nunito-regular"
  },
  buttonGroup: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 10,
    gap: 8,
  },
  optionButton: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: "#f0f0f0",
  },
  optionButtonSelected: {
    backgroundColor: "#00C2FF",
  },
  optionButtonText: {
    color: "#555",
    fontFamily: "nunito-bold",
  },
  optionButtonTextSelected: {
    color: "white",
    fontFamily: "nunito-bold",
  },
  modalButtons: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  cancelButton: {
    backgroundColor: colors.canvas,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: "center",
    flex: 1,
    marginRight: 10,
  },
  cancelButtonText: {
    color: "#333",
    fontSize: 16,
    fontFamily: "nunito-bold",
  },
  applyButton: {
    backgroundColor: "#4EA0B7",
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: "center",
    flex: 1,
  },
  applyButtonText: {
    color: "#FFF",
    fontSize: 16,
    fontFamily: "nunito-bold",
  },
  addressItem: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#ddd",
  },
  addressInfo: {
    flex: 1,
  },
  addressTitle: {
    fontSize: 16,
    fontFamily: "nunito-bold",
    color: "#333",
    marginBottom: 5,
  },
  addressText: {
    fontSize: 14,
    color: "#666",
    marginBottom: 5,
    fontFamily: "nunito-regular"
  },
});

export default SearchResultScreen;
