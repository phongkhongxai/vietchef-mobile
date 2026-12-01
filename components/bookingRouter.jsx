import { ActionButton, StatePanel, StatusBadge, formatPrice } from "./VietChefUI";
import { colors } from "../theme";
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { router } from "expo-router";
import Toast from "react-native-toast-message";
import { Ionicons } from "@expo/vector-icons";
import useAxios from "../config/AXIOS_API";
import { t } from "i18next";
import { useConfirmModal } from "../context/commonConfirm";
import { useCommonNoification } from "../context/commonNoti";
import { useSelectedItems } from "../context/itemContext";

// Custom hook for cancellation logic
const useBookingCancellation = () => {
  const axiosInstance = useAxios();
  const { showConfirm } = useConfirmModal();
  const { showModal } = useCommonNoification();
  const handleCancel = async (bookingId, onRefresh) => {
    try {
      const response = await axiosInstance.put(
        `/bookings/single/cancel/${bookingId}`
      );
      if (response.status === 200) {
        showModal(t("modal.success"),
          t("singleCancelSuccess"),

        );
        onRefresh();
      }
    } catch (error) {
      const errorMessage = error.response?.data?.message || t("cancelFailed");
      console.error("Error cancelling single booking:", error?.response?.data);
      throw new Error(errorMessage);
    }
  };

  const handleCancelBookingLongterm = async (bookingId, onRefresh) => {
    try {
      const response = await axiosInstance.put(
        `/bookings/long-term/cancel/${bookingId}`
      );
      if (response.status === 200) {
        console.log("Long-term cancel success:", response.data);
        showModal(t("modal.success"), t("longTermCancelSuccess"));
        onRefresh();
      }
    } catch (error) {
      const errorMessage =
        error.response?.data?.message || error.message || t("cancelFailed");
      console.error(
        "Error cancelling long-term booking:",
        error?.response?.data
      );
      throw new Error(errorMessage);
    }
  };

  const handleCancelBooking = async (bookingId, bookingType, onRefresh) => {
    if (
      !bookingType ||
      !["SINGLE", "LONG_TERM"].includes(bookingType.toUpperCase())
    ) {
      console.error(
        "Invalid bookingType:",
        bookingType,
        "for bookingId:",
        bookingId
      );
      showModal(t("modal.error"), t("invalidBookingType"), "Failed");
      return false;
    }
    showConfirm(t("cancelBooking"), t("confirmCancel"),
      async () => {
        try {
          if (bookingType === "SINGLE") {
            await handleCancel(bookingId, onRefresh);
          } else if (bookingType === "LONG_TERM") {
            await handleCancelBookingLongterm(bookingId, onRefresh);
          }
          return true;
        } catch (error) {
          Toast.show({
            type: t("modal.error"),
            text1: t("modal.error"),
            text2: error.message,
            visibilityTime: 4000,
          });
          return false;
        }
      },
    )
  };

  return { handleCancelBooking };
};

const BookingCard = ({
  booking,
  onCancel,
  onReview,
  onViewReview,
  refreshing,
  hasReview,
}) => {
  const status = booking.status;
  const [cancellingId, setCancellingId] = useState(null);
  const [timeRemaining, setTimeRemaining] = useState(null);
  const { setChefId, setBookingId } = useSelectedItems();

  useEffect(() => {
    if (status !== "PENDING" || !booking.createdAt) {
      return;
    }

    const calculateTimeRemaining = () => {
      const updatedAt = new Date(booking.updatedAt).getTime();
      const expirationTime = updatedAt + 60 * 60 * 1000; // 1 hour from updatedAt
      const currentTime = new Date().getTime();
      const timeDiff = expirationTime - currentTime;

      if (timeDiff <= 0) {
        setTimeRemaining("Expired");
      } else {
        const minutes = Math.floor((timeDiff % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((timeDiff % (1000 * 60)) / 1000);
        setTimeRemaining(`${minutes}m ${seconds}s`);
      }
    };

    calculateTimeRemaining();

    const timer = setInterval(() => {
      calculateTimeRemaining();
    }, 1000);

    return () => clearInterval(timer);
  }, [booking.updatedAt, status]);

  const handlePress = () => {
    setBookingId(booking.id);
    setChefId(booking.chef.id);
    router.push({
      pathname:
        status === "PENDING"
          ? "/screen/viewBookingDetails"
          : status === "DEPOSITED" || booking.bookingType === "LONG_TERM"
            ? "/screen/longTermDetails"
            : "/screen/viewBookingDetails",
      params: {
        bookingId: booking.id,
        chefId: booking.chef.id,
        bookingType: booking.bookingType,
        refreshing: refreshing.toString(),
      },
    });
  };

  const renderButtons = () => {
    const buttons = [];
    if (status === "PENDING" || (booking.bookingType === "LONG_TERM" && ["PENDING_FIRST_CYCLE", "CONFIRMED", "CONFIRMED_PARTIALLY_PAID"].includes(status))) {
      const label = status === "PENDING"
        ? t(booking.bookingType === "LONG_TERM" ? "depositPayment" : "payment")
        : t(booking.bookingType === "LONG_TERM" ? "ui.viewCycles" : "ui.viewDetails");
      buttons.push(<ActionButton key="next" label={label} onPress={handlePress} />);
    }

    if (
      [
        "PENDING",
        "PENDING_FIRST_CYCLE",
        "CONFIRMED",
        "CONFIRMED_PARTIALLY_PAID",
        "CONFIRMED_PAID",
        "PAID",
        "DEPOSITED",
        "PAID_FIRST_CYCLE",
      ].includes(status) &&
      onCancel
    ) {
      buttons.push(
        <TouchableOpacity
          key="cancel"
          style={[styles.button, styles.cancelButton]}
          onPress={async () => {
            setCancellingId(booking.id);
            try {
              await onCancel(booking.id);
            } finally {
              setCancellingId(null);
            }
          }}
          disabled={cancellingId === booking.id}
        >
          {cancellingId === booking.id ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <Text style={styles.buttonText}>{t("cancel")}</Text>
          )}
        </TouchableOpacity>
      );
    }

    if (status === "COMPLETED") {
      if (hasReview && onViewReview) {
        buttons.push(
          <TouchableOpacity
            key="viewReview"
            style={[styles.button, styles.secondaryButton]}
            onPress={() => onViewReview(booking.id, booking.chef.id)}
          >
            <Text style={styles.buttonText}>{t("viewReview")}</Text>
          </TouchableOpacity>
        );
      } else if (onReview) {
        buttons.push(
          <TouchableOpacity
            key="review"
            style={[styles.button, styles.secondaryButton]}
            onPress={() => onReview(booking.id, booking.chef.id)}
          >
            <Text style={styles.buttonText}>{t("review")}</Text>
          </TouchableOpacity>
        );
      }
    }

    return buttons.length > 0 ? (
      <View style={styles.buttonContainer}>
        {status === "PENDING" && timeRemaining ? (
          <View style={styles.buttonContent}>
            <Text
              style={[
                styles.timerText,
                timeRemaining === "Expired" && styles.expiredText,
              ]}
            >
              <Ionicons
                name="time-outline"
                size={14}
                color={timeRemaining === "Expired" ? "#991b1b" : "#64748b"}
              />{" "}
              {timeRemaining === 'Expired'
                ? t('paymentDeadlineExpired')
                : t('timeToPay', { time: timeRemaining })}
            </Text>
            <View style={styles.buttonRow}>{buttons}</View>
          </View>
        ) : (
          <View style={styles.buttonRow}>{buttons}</View>
        )}
      </View>
    ) : null;
  };

  return (
    <View style={styles.cardContainer}>
      <Pressable accessibilityRole="button" style={styles.card} onPress={handlePress}>
        <View style={styles.cardContent}>
          <View style={styles.cardHeader}>
            <Text style={styles.packageName} numberOfLines={1}>
              {booking.bookingPackage?.name || t("regularBooking")}
            </Text>
            <StatusBadge status={status} />
          </View>
          <Text style={styles.detailText}>
            <Ionicons name="person-outline" size={14} color="#64748b" /> {t("chef")}:{" "}
            {booking.chef?.user?.fullName}
          </Text>
          <Text style={styles.detailText}>
            <Ionicons name="people-outline" size={14} color="#64748b" />{" "}
            {booking.guestCount} {t("guests")}
          </Text>
          <Text style={styles.detailText} numberOfLines={1}>
            <Ionicons name="location-outline" size={14} color="#64748b" />{" "}
            {booking.bookingDetails?.[0]?.location || "N/A"}
          </Text>
          {booking.bookingDetails?.[0] && (
            <Text style={styles.detailText}>
              <Ionicons name="calendar-outline" size={14} color="#64748b" />{" "}
              {booking.bookingDetails[0].sessionDate} ·{" "}
              {booking.bookingDetails[0].startTime}
            </Text>
          )}
          <Text style={styles.price}>{formatPrice(booking.totalPrice)}</Text>
        </View>
      </Pressable>
      {renderButtons()}
    </View>
  );
};

const BookingList = ({ bookings, onLoadMore, refreshing, onRefresh }) => {
  const { showModal } = useCommonNoification();
  const { handleCancelBooking } = useBookingCancellation();
  const axiosInstance = useAxios();
  const [reviewStatus, setReviewStatus] = useState({});

  useEffect(() => {
    const fetchReviewStatus = async () => {
      const statusMap = {};
      for (const booking of bookings) {
        if (booking.status !== "COMPLETED") {
          statusMap[booking.id] = false; // Only COMPLETED bookings can have reviews
          continue;
        }
        try {
          const response = await axiosInstance.get(
            `/reviews/booking/${booking.id}`
          );
          statusMap[booking.id] = response.data.hasReview === true;
        } catch (error) {
          statusMap[booking.id] = false;
        }
      }
      setReviewStatus(statusMap);
    };

    fetchReviewStatus();
  }, []);

  const handleRebook = async (booking) => {
    try {
      const bookingDetailId = booking.bookingDetails?.[0]?.id;
      if (!bookingDetailId) {
        throw new Error("Booking detail ID not found");
      }
      const response = await axiosInstance.get(
        `/bookings/booking-details/${bookingDetailId}`
      );
      const bookingDetails = response.data;

      let selectedMenu = null;
      if (bookingDetails.menuId) {
        const allowedDishIds = bookingDetails.dishes.map(({ dish }) => dish.id);

        const menuValidationResponse = await axiosInstance.post(
          `/menus/${bookingDetails.menuId}/validate`,
          allowedDishIds
        );
        const isMenuValid = menuValidationResponse.data.success;
        if (!isMenuValid) {
          throw new Error(
            menuValidationResponse.data.message ||
            "Selected menu has changed or is no longer valid"
          );
        }

        selectedMenu = {
          id: bookingDetails.menuId,
          name: `Menu ${bookingDetails.menuId}`,
          menuItems: [],
        };
      }

      const selectedDishes = bookingDetails.dishes.map(({ dish }) => ({
        id: dish.id,
        name: dish.name,
        imageUrl: dish.imageUrl || null,
      }));

      const dishNotes = {};
      bookingDetails.dishes.forEach(({ dish, notes }) => {
        dishNotes[dish.id] = notes || "";
      });

      router.push({
        pathname: "/screen/booking",
        params: {
          chefId: booking.chef.id,
          selectedMenu: selectedMenu ? JSON.stringify(selectedMenu) : null,
          selectedDishes:
            selectedDishes.length > 0 ? JSON.stringify(selectedDishes) : null,
          dishNotes: JSON.stringify(dishNotes),
          numPeople: booking.guestCount.toString(),
          address: bookingDetails.location || null,
        },
      });
    } catch (error) {
      showModal(
        t('modal.error'),
        error.message || t('rebookFailed'),
        t('modal.failed')
      );
    } finally {
    }
  };

  const handleReview = (bookingId, chefId) => {
    router.push({
      pathname: "/screen/review",
      params: { bookingId, chefId },
    });
  };

  const handleViewReview = (bookingId, chefId) => {
    router.push({
      pathname: "/screen/viewReview",
      params: { bookingId, chefId },
    });
  };

  return (
    <FlatList
      data={bookings}
      renderItem={({ item }) => {
        return (
          <BookingCard
            booking={{ ...item, status: item.status || "UNKNOWN" }}
            onCancel={(bookingId) =>
              handleCancelBooking(bookingId, item.bookingType, onRefresh)
            }
            onReview={handleReview}
            onViewReview={handleViewReview}
            hasReview={reviewStatus[item.id] || false}
            refreshing={refreshing}
          />

        );
      }}
      keyExtractor={(item) => item.id.toString()}
      contentContainerStyle={styles.listContent}
      onEndReached={onLoadMore}
      onEndReachedThreshold={0.2}
      refreshing={refreshing}
      initialNumToRender={10}
      maxToRenderPerBatch={10}
      windowSize={5}
      removeClippedSubviews={true}
      onRefresh={onRefresh}
      ListEmptyComponent={<StatePanel title={t("noBookingsAvai")} />}
    />
  );
};

const styles = StyleSheet.create({
  listContainer: {
    flex: 1,
  },
  listContent: {
    padding: 16,
  },
  cardContainer: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 12,
  },
  cardPressed: {
    transform: [{ scale: 0.98 }],
  },
  card: {
    flexDirection: "row",
    padding: 12,
    alignItems: "center",
  },
  cardContent: {
    flex: 1,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  packageName: {
    fontSize: 16,
    fontFamily: "nunito-bold",
    color: "#1e293b",
    flex: 1,
  },
  statusBadge: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 12,
    fontFamily: "nunito-bold",
  },
  detailText: {
    fontSize: 13,
    color: "#64748b",
    marginBottom: 4,
    fontFamily: "nunito-regular"
  },
  price: {
    fontSize: 14,
    fontFamily: "nunito-bold",
    color: "#1e293b",
    marginTop: 4,
  },
  buttonContainer: {
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: "#e5e7eb",
  },
  buttonContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  buttonRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "flex-end",
  },
  button: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    minWidth: 80,
    alignItems: "center",
  },
  buttonText: {
    fontSize: 13,
    fontFamily: "nunito-bold",
    color: "#ffffff",
  },
  primaryButton: {
    backgroundColor: "orange",
  },
  secondaryButton: {
    backgroundColor: "#666",
  },
  cancelButton: {
    backgroundColor: "red",
  },
  emptyContainer: {
    alignItems: "center",
    paddingVertical: 48,
  },
  emptyText: {
    fontSize: 16,
    color: "#64748b",
    marginTop: 12,
    fontFamily: "nunito-regular"
  },
  expiredText: {
    color: "#991b1b",
    fontFamily: "nunito-bold",
  },
  timerText: {
    fontSize: 12,
    color: "#64748b",
    textAlign: "left",
    fontFamily: "nunito-regular"
  },
});

export default BookingList;
