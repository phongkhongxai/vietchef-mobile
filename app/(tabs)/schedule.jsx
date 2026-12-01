import { useCommonNoification } from "../../context/commonNoti";
import React, {
  useContext,
  useMemo,
  useState,
  useCallback,
} from "react";
import {
  FlatList,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { commonStyles } from "../../style";
import Header from "../../components/header";
import SessionCard from "../../components/SessionCard";
import { StatePanel } from "../../components/VietChefUI";
import useBookingSessions from "../../hooks/useBookingSessions";
import { colors, space } from "../../theme";
import useAxios from "../../config/AXIOS_API";
import { TabView, TabBar } from "react-native-tab-view";
import { useRouter, useSegments } from "expo-router";
import { t } from "i18next";
import { AuthContext } from "../../config/AuthContext";
import { useSelectedItems } from "../../context/itemContext";

const statuses = ["SCHEDULED", "COMPLETED", "SCHEDULED_COMPLETE", "IN_PROGRESS", "WAITING_FOR_CONFIRMATION"];

const CustomerSchedule = () => {
  const { showModal } = useCommonNoification();
  const axiosInstance = useAxios();
  const { user, isGuest } = useContext(AuthContext);
  const router = useRouter();
  const segment = useSegments();
  const list = useBookingSessions({ path: "/bookings/booking-details/user", statuses, enabled: !isGuest });
  const bookingDetails = list.rows;
  const today = new Date();
  const todayKey = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, "0"), String(today.getDate()).padStart(2, "0")].join("-");
  const todayDetails = bookingDetails.filter(item => item.sessionDate === todayKey);
  const upcomingDetails = bookingDetails.filter(item => item.sessionDate && item.sessionDate > todayKey);
  const pastDetails = bookingDetails.filter(item => item.sessionDate && item.sessionDate < todayKey);
  const [index, setIndex] = useState(0);
  const { setChefId, setSelectedMenu, setSelectedDishes, setExtraDishIds, setDishNotes, setRouteBefore } = useSelectedItems();
  const routes = useMemo(() => [
    { key: "today", title: t('today') },
    { key: "upcoming", title: t('Upcoming') },
    { key: "past", title: t('past') },
  ], []);

  const handlePressDetail = useCallback((id) => {
    router.push({
      pathname: "/screen/viewDetailBookingDetails",
      params: { bookingDetailsId: id },
    });
  }, []);

  const fetchMenu = async (id, dishesFromBooking) => {
    try {
      const response = await axiosInstance.get(`/menus/${id}`);
      const menu = response.data;

      setSelectedMenu(menu);
      const menuDishIds = new Set(menu.menuItems.map(item => item.dishId));

      console.log("mmnenuas dosh id", menuDishIds);

      const notInMenuDishes = dishesFromBooking
        .filter(item => !menuDishIds.has(item.dish.id))
        .map(item => {
          const { id, name, description, imageUrl } = item.dish;
          return { id, name, description, imageUrl };
        });

      console.log("khonfcos trong meu", notInMenuDishes);
      setExtraDishIds(notInMenuDishes);
    } catch (error) {
      showModal(t("modal.error", "Không thể tải dữ liệu của menu", "Failed"));
    }
  };


  const handleRebook = async (bookingDetail) => {
    if (bookingDetail.status !== "COMPLETED") {
      showModal(
        t("modal.error"),
        "Rebook is only allowed when status is COMPLETED",
        "Failed"
      );
      return;
    }
    if (bookingDetail.menuId) {
      console.log(bookingDetail.dishes);
      await fetchMenu(bookingDetail.menuId, bookingDetail.dishes);


      // const menuDishIds = new Set(menu.menuItems.map((item) => item.dishId));

      // const nonMenuDishes = bookingDetail.dishes.filter(
      //   (d) => !menuDishIds.has(d.dish.id)
      // );

      // setExtraDishIds(nonMenuDishes);
    } else {
      setSelectedDishes(
        bookingDetail.dishes.reduce((acc, item) => {
          const { id, name, description, imageUrl } = item.dish;
          acc[id] = { id, name, description, imageUrl };
          return acc;
        }, {})
      );
    }
    // setSelectedDishes(bookingDetail.dishes);
    const dishNotes = {};
    bookingDetail.dishes.forEach(({ dish, notes }) => {
      dishNotes[dish.id] = notes || "";
    });
    console.log(dishNotes);
    setDishNotes(dishNotes);
    setChefId(bookingDetail.booking?.chef?.id);
    setRouteBefore(segment);
    router.push("/screen/booking");
  };

  const renderBookingItem = ({ item }) => (
    <SessionCard session={item} role="customer" onPress={() => handlePressDetail(item.id)}
      onRebook={item.status === "COMPLETED" ? () => handleRebook(item) : undefined} />
  );

  const renderBookingList = (details) => (
    <FlatList
      data={details}
      keyExtractor={item => String(item.id)}
      renderItem={renderBookingItem}
      onRefresh={() => list.refresh()}
      refreshing={list.loading && list.rows.length > 0}
      onEndReached={list.loadMore}
      onEndReachedThreshold={0.25}
      initialNumToRender={5}
      ListHeaderComponent={list.error && details.length ? <StatePanel state="error" description={list.error} onRetry={() => list.refresh()} /> : null}
      ListEmptyComponent={<StatePanel state={list.loading ? "loading" : list.error ? "error" : "empty"}
        title={list.loading || list.error ? undefined : t(isGuest ? "ui.loginToContinue" : "ui.noBookings")}
        description={list.error} onRetry={list.error ? () => list.refresh() : undefined} />}
      contentContainerStyle={{ padding: space.sm, gap: space.md }}
    />
  );

  const renderScene = ({ route }) => {
    switch (route.key) {
      case "today":
        return renderBookingList(todayDetails);
      case "upcoming":
        return renderBookingList(upcomingDetails);
      case "past":
        return renderBookingList(pastDetails);
      default:
        return null;
    }
  };

  return (
    <SafeAreaView style={commonStyles.containerContent}>
      <Header
        title={t("activity")}
        onRightPress={() => router.push("/screen/history")}
        rightText={t("history")}
      />
      <TabView
        navigationState={{ index, routes }}
        renderScene={renderScene}
        onIndexChange={setIndex}
        renderTabBar={(props) => (
          <TabBar
            {...props}
            scrollEnabled
            indicatorStyle={{ backgroundColor: colors.brand, height: 3 }}
            style={{ backgroundColor: colors.canvas }}
            activeColor={colors.brand}
            inactiveColor="gray"
            labelStyle={{ fontFamily: "nunito-bold" }}
          />
        )}
      />
    </SafeAreaView>
  );
};

export default CustomerSchedule;
