import { quotedBookingFields } from '../../config/booking';
import React, { useContext, useRef, useState, useEffect } from "react";
import {
  ScrollView,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Header from "../../components/header";
import { ActionBar, ActionButton, BookingSteps, StatePanel, formatPrice } from "../../components/VietChefUI";
import { colors, uiStyles } from "../../theme";
import { useRouter } from "expo-router";
import useAxios from "../../config/AXIOS_API";
import { AuthContext } from "../../config/AuthContext";
import { Ionicons } from "@expo/vector-icons";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Modalize } from "react-native-modalize";
import { t } from "i18next";
import axios from "axios";
import { useCommonNoification } from "../../context/commonNoti";
import { useSelectedItems } from "../../context/itemContext";
import { commonStyles } from "../../style";

const ReviewBookingScreen = () => {
  const router = useRouter();
  const axiosInstance = useAxios();
  const { showModal } = useCommonNoification();
  const { user } = useContext(AuthContext);
  const platformFeeModalRef = useRef(null);
  const submitting = useRef(false);
  const {
    numPeople,
    address,
    chefId,
    selectedPackage,
    startTime,
    ingredientPrep,
    dishNotes,
    selectedMenuLong,
    selectedDishes,
    extraDishIds,
    selectedDates,
    isSelected,
    setTotalPrice,
    setLocation,
  } = useSelectedItems();

  const [loading, setLoading] = useState(true);
  const [calcuResult, setCalcuResult] = useState(null);
  const [error, setError] = useState("");
  // Fetch menu details
  useEffect(() => {
    calculatorLong();
  }, []);

  const calculatorLong = async () => {
    setError("");
    setCalcuResult(null);
    setLoading(true);
    try {
      const bookingDetails = selectedDates.map((date) => {
        const menuItems = Array.isArray(selectedMenuLong[date]?.menuItems)
          ? selectedMenuLong[date].menuItems
          : [];

        const extra = extraDishIds[date]
          ? Object.values(extraDishIds[date])
          : [];

        const selected = selectedDishes[date]
          ? Object.values(selectedDishes[date])
          : [];

        const allDishIds = selectedMenuLong[date]
          ? [...menuItems, ...extra].map((dish) => dish.id || dish.dishId)
          : [...selected].map((dish) => dish.id || dish.dishId);
        console.log("menu", selectedMenuLong[date]);
        console.log("extra", extraDishIds[date]);
        console.log("dishes", selectedDishes[date]);

        return {
          sessionDate: date,
          startTime: `${startTime[date]}:00`,
          menuId: selectedMenuLong[date]?.id || null,
          extraDishIds: allDishIds || null,
          isDishSelected: isSelected[date] ? true : false,
          dishes: allDishIds?.map((id) => ({
            dishId: id,
            notes: dishNotes[date]?.[id] || "",
          })),
          chefBringIngredients: ingredientPrep[date],
        };
      });
      console.log("vo calcu 2");

      const payload = {
        chefId: chefId,
        packageId: selectedPackage.id,
        guestCount: numPeople,
        location: address.address,
        bookingDetails,
      };

      console.log("payload lpad", payload);

      const response = await axiosInstance.post(
        "/bookings/calculate-long-term-booking",
        payload
      );
      if (response.data?.totalPrice == null || !Number.isFinite(Number(response.data.totalPrice))) {
        throw new Error(t("ui.error"));
      }
      setCalcuResult(response.data);
    } catch (error) {
      if (error.response?.status === 401 || axios.isCancel(error)) {
        return;
      }
      if (error.response?.status === 403 && (error.response?.data?.message || error.message) === "Chef không đủ uy tín để nhận booking.") {
        showModal(
          t("modal.error"),
          t("errors.chefNotEligible"),
          "Failed",
          null,
          [
            {
              label: t("backToHome"),
              onPress: () => router.replace("/(tabs)/home"),
              style: { backgroundColor: "#ccc", borderColor: "#ccc" },
            },
            {
              label: t("viewOtherChefs"),
              onPress: () => router.replace("/screen/allChef"),
              style: { backgroundColor: "#383737", borderColor: "#383737" },
            },
          ]
        );
      }
      showModal(t("modal.error"), (error.response?.data?.message || error.message), "Failed");

      setError((error.response?.data?.message || error.message));
    } finally {
      setLoading(false);
    }
  };
  console.log("cauaciiacs", calcuResult);

  const openPlatformFeeModal = () => {
    platformFeeModalRef.current?.open();
  };

  const closePlatformFeeModal = () => {
    platformFeeModalRef.current?.close();
  };

  const handleConfirmBooking = async () => {
    if (submitting.current || calcuResult?.totalPrice == null) return;
    submitting.current = true;
    setLoading(true);
    try {
      const payload = {
        customerId: user?.userId,
        chefId: chefId,
        requestDetails: "",
        guestCount: numPeople || 0,
        packageId: selectedPackage.id,
        bookingDetails: calcuResult.bookingDetails?.map((detail, index) => {
          const dateKey = detail.sessionDate;
          return {
            sessionDate: detail.sessionDate,
            startTime: detail.startTime,
            location: detail.location,
            ...quotedBookingFields(detail),
            isUpdated: detail.isUpdated || false,
            menuId: selectedDates[dateKey]?.menuId || null,
            dishes: detail.dishes?.map((dish) => ({
              dishId: dish.dishId,
              notes: dish.notes || "",
            })),
            chefBringIngredients:
              selectedDates[dateKey]?.chefBringIngredients ?? false,
          };
        }),
      };

      console.log(payload);
      const response = await axiosInstance.post("/bookings/long-term", payload);
      if (response.status === 200 || response.status === 201) {
        showModal(t("modal.success"),
          t("ui.bookingCreated"),
        );
        setTotalPrice(calcuResult.totalPrice);
        setLocation(calcuResult.bookingDetails?.[0]?.location);
        router.replace({
          pathname: "/screen/paymentLongterm",
          params: {
            bookingId: response.data.id,
          },
        });
      }
    } catch (error) {
      if (error.response?.status === 401 || axios.isCancel(error)) {
        return;
      }
      const errorMessage = (error.response?.data?.message || error.message);

      const matches = errorMessage.match(/The chef already has a booking during this time on/g);

      if (matches) {
        showModal(t("modal.error"), t("errors.theChefAlreadyHasABooking"), "Failed");
        return;
      }

      showModal(
        t("modal.error"),
        error.response?.data?.message || t("errors.confirmBookingFailed"),
        "Failed"
      );
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  const handleBack = () => {
    router.replace("/screen/longTermSelect");
  };

  return (
    <GestureHandlerRootView style={commonStyles.container}>
      <SafeAreaView style={commonStyles.containerContent}>
        <Header title={t("ui.quoteTitle")} onLeftPress={handleBack} />
        <BookingSteps type="long" active={2} />
        {loading ? (
          <StatePanel state="loading" />
        ) : (
          <>
            {!calcuResult ? (
              <StatePanel state="error" description={error} onRetry={calculatorLong} />
            ) : (
              <>
                <ScrollView
                  style={styles.container}
                  showsVerticalScrollIndicator={false}
                >
                  <Text style={styles.title}>
                    {t("longTermBookingDetails")}
                  </Text>
                  <View style={styles.infoContainer}>
                    <Text style={styles.infoLabel}>{t("location")}:</Text>
                    <Text style={styles.infoValue}>
                      {calcuResult.bookingDetails?.[0]?.location || "N/A"}
                    </Text>
                  </View>
                  {calcuResult.bookingDetails?.map((detail, index) => (
                    <View key={index} style={styles.dateContainer}>
                      <Text style={styles.dateTitle}>{detail.sessionDate}</Text>
                      <View style={styles.detailCard}>
                        <View style={styles.detailRow}>
                          <Text style={styles.detailLabel}>{t("time")}:</Text>
                          <Text style={styles.detailValue}>
                            {detail.startTime.slice(0, 5)}
                          </Text>
                        </View>
                        <View style={styles.detailRow}>
                          <Text style={styles.detailLabel}>
                            {t("travelFee")}:
                          </Text>
                          <Text style={styles.detailValue}>
                            ${(detail.arrivalFee || 0).toFixed(2)}
                          </Text>
                        </View>
                        <View style={styles.detailRow}>
                          <Text style={styles.detailLabel}>
                            {t("cookingFee")}:
                          </Text>
                          <Text style={styles.detailValue}>
                            ${(detail.chefCookingFee || 0).toFixed(2)}
                          </Text>
                        </View>
                        <View style={styles.detailRow}>
                          <Text style={styles.detailLabel}>
                            {t("dishFee")}:
                          </Text>
                          <Text style={styles.detailValue}>
                            ${(detail.priceOfDishes || 0).toFixed(2)}
                          </Text>
                        </View>
                        <View style={styles.detailRow}>
                          <Text style={styles.detailLabel}>
                            {t("discount")}:
                          </Text>
                          <Text style={styles.detailValue}>
                            -${(detail.discountAmout || 0).toFixed(2)}
                          </Text>
                        </View>
                        <View style={styles.detailRow}>
                          <Text style={styles.detailLabel}>
                            {t("totalCookTime")}:
                          </Text>
                          <Text style={styles.detailValue}>
                            {detail.totalCookTime} {t("minutes")}
                          </Text>
                        </View>
                        <View style={styles.detailRow}>
                          <Text style={styles.detailLabel}>
                            {t("ingredients")}:
                          </Text>
                          <Text style={styles.detailValue}>
                            {ingredientPrep[detail.sessionDate]
                              ? t("chefBringIngredients")
                              : t("customerBringIngredients")}
                          </Text>
                        </View>
                        <View style={styles.detailRow}>
                          <View style={styles.labelWithIcon}>
                            <Text style={styles.detailLabel}>
                              {t("platformFee")}:
                            </Text>
                            <TouchableOpacity onPress={openPlatformFeeModal}>
                              <Ionicons
                                name="information-circle-outline"
                                size={16}
                                color="#666"
                                style={styles.labelIcon}
                              />
                            </TouchableOpacity>
                          </View>
                          <View style={styles.valueWithIcon}>
                            <Text style={styles.detailValue}>
                              ${(detail.platformFee || 0).toFixed(2)}
                            </Text>
                          </View>
                        </View>
                        <View style={styles.dishSection}>
                          {selectedMenuLong[detail.sessionDate] && (
                            <View>
                              <View style={styles.detailRow}>
                                <Text style={styles.detailLabel}>
                                  {t("menu")}:
                                </Text>
                                <Text style={styles.detailValue}>
                                  {selectedMenuLong[detail.sessionDate].name}
                                </Text>
                              </View>
                              {selectedMenuLong[
                                detail.sessionDate
                              ].menuItems.map((dish, idx) => (
                                <View
                                  key={idx}
                                  style={{
                                    alignItems: "flex-end",
                                    marginBottom: 10,
                                  }}
                                >
                                  <Text style={styles.dishName}>
                                    {dish.dishName}
                                  </Text>
                                </View>
                              ))}
                            </View>
                          )}

                          {extraDishIds[detail.sessionDate] && (
                            <View
                              style={{
                                flexDirection: "row",
                                justifyContent: "space-between",
                                marginBottom: 10,
                              }}
                            >
                              <Text style={styles.detailLabel}>
                                {t("extraDishes")}:
                              </Text>
                              <View>
                                {Object.values(
                                  extraDishIds[detail.sessionDate]
                                ).map((dish, idx) => (
                                  <View
                                    key={idx}
                                    style={{
                                      alignItems: "flex-end",
                                      marginBottom: 10,
                                    }}
                                  >
                                    <Text style={styles.dishName}>
                                      {dish.name}
                                    </Text>
                                  </View>
                                ))}
                              </View>
                            </View>
                          )}
                          {selectedDishes[detail.sessionDate] && (
                            <View
                              style={{
                                flexDirection: "row",
                                justifyContent: "space-between",
                                marginBottom: 10,
                              }}
                            >
                              <Text style={styles.detailLabel}>
                                {t("dishes")}:
                              </Text>
                              <View>
                                {Object.values(
                                  selectedDishes[detail.sessionDate]
                                ).map((dish, idx) => (
                                  <View
                                    key={idx}
                                    style={{
                                      alignItems: "flex-end",
                                      marginBottom: 10,
                                    }}
                                  >
                                    <Text style={styles.dishName}>
                                      {dish.name}
                                    </Text>
                                  </View>
                                ))}
                              </View>
                            </View>
                          )}
                        </View>

                        <View style={styles.detailRow}>
                          <Text style={[styles.detailLabel, styles.totalLabel]}>
                            {t("totalPerDay")}:
                          </Text>
                          <Text style={[styles.detailValue, styles.totalValue]}>
                            ${(detail.totalPrice || 0).toFixed(2)}
                          </Text>
                        </View>
                      </View>
                    </View>
                  ))}
                  <View style={styles.summaryContainer}>
                    <View style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>{t("discount")}:</Text>
                      <Text style={[styles.summaryValue, styles.discount]}>
                        -${(calcuResult.discountAmount || 0).toFixed(2)}
                      </Text>
                    </View>
                    {calcuResult.distanceKm != null && <View style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>{t("distance")}:</Text>
                      <Text style={styles.summaryValue}>
                        {calcuResult.distanceKm} km
                      </Text>
                    </View>}
                    <View style={styles.summaryRow}>
                      <Text style={[styles.summaryLabel, styles.totalLabel]}>
                        {t("total")}:
                      </Text>
                      <Text style={[styles.summaryValue, styles.totalValue]}>
                        ${(calcuResult.totalPrice || 0).toFixed(2)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.spacer} />
                </ScrollView>
                <ActionBar>
                  <View style={styles.summaryRow}>
                    <Text style={uiStyles.heading}>{t("ui.quoteTotal")}</Text>
                    <Text style={uiStyles.title}>{formatPrice(calcuResult.totalPrice)}</Text>
                  </View>
                  <ActionButton label={t("ui.placeOrder")} onPress={handleConfirmBooking} />
                </ActionBar>
              </>
            )}
          </>
        )}

        <Modalize
          ref={platformFeeModalRef}
          adjustToContentHeight={true}
          handlePosition="outside"
          modalStyle={styles.modalStyle}
        // onClose={closePlatformFeeModal}
        >
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>{t("applicationFeeTitle")}</Text>
            <Text style={styles.modalText}>
              {t("applicationFeeDescription")}
            </Text>
            <TouchableOpacity
              style={styles.modalButton}
              onPress={closePlatformFeeModal}
            >
              <Text style={styles.modalButtonText}>{t("close")}</Text>
            </TouchableOpacity>
          </View>
        </Modalize>
      </SafeAreaView>
    </GestureHandlerRootView>
  );
};
const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  container: {
    // padding: 20,
  },
  title: {
    fontSize: 20,
    fontFamily: "nunito-bold",
    marginBottom: 20,
  },
  dateContainer: {
    marginBottom: 20,
  },
  dateTitle: {
    fontSize: 18,
    fontFamily: "nunito-bold",
    color: "#A64B2A",
    marginBottom: 10,
  },
  detailCard: {
    backgroundColor: "#fff",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#CCCCCC",
    padding: 15,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
    alignItems: "center",
  },
  labelWithIcon: {
    flexDirection: "row",
    alignItems: "center",
  },
  valueWithIcon: {
    flexDirection: "row",
    alignItems: "center",
  },
  detailLabel: {
    fontSize: 14,
    color: "#666",
    fontFamily: "nunito-regular"
  },
  detailValue: {
    fontSize: 14,
    fontFamily: "nunito-bold",
  },
  dishSection: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#E5E5E5",
  },
  dishRow: {
    marginLeft: 10,
    marginBottom: 5,
  },
  dishName: {
    fontSize: 14,
    color: "#333",
  },
  dishNote: {
    fontSize: 12,
    color: "#777",
    marginLeft: 10,
  },
  separator: {
    fontSize: 14,
    color: "#333",
    textAlign: "center",
    marginVertical: 5,
  },
  summaryContainer: {
    backgroundColor: "#fff",
    padding: 15,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#CCCCCC",
    marginBottom: 20,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  summaryLabel: {
    fontSize: 16,
  },
  summaryValue: {
    fontSize: 16,
    fontFamily: "nunito-bold",
  },
  discount: {
    color: "#FF5733",
  },
  totalLabel: {
    fontSize: 18,
    fontFamily: "nunito-bold",
  },
  totalValue: {
    fontSize: 18,
    color: "#A64B2A",
    fontFamily: "nunito-bold",
  },
  infoContainer: {
    backgroundColor: "#fff",
    padding: 15,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#CCCCCC",
    marginBottom: 20,
  },
  infoLabel: {
    fontSize: 16,
    fontFamily: "nunito-bold",
    marginBottom: 5,
  },
  infoValue: {
    fontSize: 16,
    marginBottom: 10,
    fontFamily: "nunito-regular"
  },
  confirmButton: {
    backgroundColor: "#A64B2A",
    paddingVertical: 15,
    borderRadius: 8,
    alignItems: "center",
  },
  confirmButtonText: {
    color: "#fff",
    fontSize: 18,
    fontFamily: "nunito-bold",
  },
  buttonArea: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#EBE5DD",
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderTopWidth: 1,
    borderTopColor: "#CCCCCC",
  },
  spacer: {
    height: 100,
  },
  infoIcon: {
    marginLeft: 5,
  },
  labelIcon: {
    marginLeft: 5,
  },
  modalStyle: {
    backgroundColor: "#FFF",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  modalContent: {
    padding: 20,
    paddingBottom: 30,
  },
  modalTitle: {
    fontSize: 18,
    fontFamily: "nunito-bold",
    color: "#333",
    marginBottom: 15,
    textAlign: "center",
  },
  modalText: {
    fontSize: 14,
    color: "#666",
    lineHeight: 20,
    marginBottom: 20,
    textAlign: "center",
  },
  modalButton: {
    backgroundColor: "#A64B2A",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
  },
  modalButtonText: {
    color: "#FFF",
    fontSize: 16,
    fontFamily: "nunito-bold",
  },
});

export default ReviewBookingScreen;
