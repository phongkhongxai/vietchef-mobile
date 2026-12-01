import React, { useState, useEffect, useContext, useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  TextInput,
  Modal,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Location from "expo-location";
import { commonStyles } from "../../style";
import Header from "../../components/header";
import AddressAutocomplete from "../../components/AddressAutocomplete";
import AsyncStorage from "@react-native-async-storage/async-storage";
import useAxios from "../../config/AXIOS_API";
import axios from "axios";
import { errorMessage } from "../../config/session";
import { t } from "i18next";
import { AuthContext } from "../../config/AuthContext";
import { useModalLogin } from "../../context/modalLoginContext";
import { useConfirmModal } from "../../context/commonConfirm";
import { useCommonNoification } from "../../context/commonNoti";
import useRequireAuthAndNetwork from "../../hooks/useRequireAuthAndNetwork";

const EditAddress = () => {
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [addresses, setAddresses] = useState([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [newAddress, setNewAddress] = useState({ title: "", address: "" });
  const [editingAddress, setEditingAddress] = useState(null);
  const axiosInstance = useAxios();
  const { isGuest } = useContext(AuthContext);
  const { showModalLogin } = useModalLogin();
  const { showConfirm } = useConfirmModal();
  const { showModal } = useCommonNoification();
  const [isEdit, setIsEdit] = useState(false);
  const saving = useRef(false);

  const requireAuthAndNetWork = useRequireAuthAndNetwork();
  useEffect(() => {
    if (isGuest)
      showModalLogin(
        t("errors.loginRequired"),
        t("errors.loginRequiredMessage"),
        true
      );

    fetchAddresses();
    loadSelectedAddress();
  }, []);

  const loadSelectedAddress = async () => {
    try {
      const savedAddress = await AsyncStorage.getItem("selectedAddress");
      if (savedAddress) {
        const parsedAddress = JSON.parse(savedAddress);
        setSelectedId(parsedAddress.id);
      }
    } catch (error) {
      showModal(
        t("modal.error"),
        t("errors.loadSelectedAddressFailed"),
        "Failed"
      );
    }
  };

  const saveSelectedAddress = async (address) => {
    try {
      await AsyncStorage.setItem("selectedAddress", JSON.stringify(address));
    } catch (error) {
      showModal(
        t("modal.error"),
        t("errors.saveSelectedAddressFailed"),
        "Failed"
      );
    }
  };

  const fetchAddresses = async () => {
    if (isGuest) return;
    try {
      const response = await axiosInstance.get("/address/my-addresses");
      setAddresses(response.data);
    } catch (error) {
      if (axios.isCancel(error)) {
        return;
      }
      showModal(
        t("modal.error"),
        t("errors.fetchAddressesFailed"),
        "Failed"
      );
    }
  };

  const getCurrentLocation = async () => {
    setLoading(true);
    try {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        showModal(
          t("modal.error"),
          t("errors.locationPermissionDenied"),
          "Failed"
        );
        return;
      }

      let location = await Location.getCurrentPositionAsync({});
      let reverseGeocode = await Location.reverseGeocodeAsync({
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
      });

      if (reverseGeocode.length > 0) {
        let addr = reverseGeocode[0];
        const fullAddress = addr.formattedAddress || [addr.name, addr.street, addr.district, addr.city, addr.region]
          .filter(Boolean).join(", ");
        if (!fullAddress) throw new Error(t("errors.fetchLocationFailed"));

        const existingCurrentLocation = addresses.find(
          (addr) => addr.title === t("currentLocation")
        );
        const newLocation = {
          title: t("currentLocation"),
          address: fullAddress,
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
        };
        if (existingCurrentLocation) {
          await handleUpdateCurrentAddress({
            id: existingCurrentLocation.id,
            ...newLocation,
          });
        } else {
          await handleCreateAddress(newLocation);
        }
      } else {
        showModal(t("modal.error"), t("errors.fetchLocationFailed"), "Failed");
      }
    } catch (error) {
      showModal(
        t("modal.error"),
        t("errors.fetchLocationFailed"),
        "Failed"
      );
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateCurrentAddress = async (addresData) => {
    try {
      const response = await axiosInstance.put("/address", addresData);
      if (response.status === 200) {
        setAddresses((prev) =>
          prev.map((addr) =>
            addr.id === addresData.id ? response.data : addr
          )
        );
        if (selectedId === addresData.id) await saveSelectedAddress(response.data);
        showModal(t("modal.success"),
          t("updateCurrentLocationSuccess"),
        );
      }
    } catch (error) {
      if (error.response?.status === 401 || axios.isCancel(error)) {
        return;
      }
      showModal(
        t("modal.error"),
        t("errors.updateCurrentLocationFailed"),
        "Failed"
      );
    }
  };

  const handleCreateAddress = async (addressData) => {
    if (saving.current) return;
    if (!addressData.title.trim() || !addressData.address.trim()) {
      showModal(t("modal.error"), t("errors.incompleteAddress"), "Failed");
      return;
    }
    if (addresses.length >= 5) {
      showModal(
        t("modal.warning"),
        t("errors.maxAddresses"),
        t("Warning")
      );
      setModalVisible(false);
      return;
    }

    saving.current = true;
    setLoading(true);
    try {
      const response = await axiosInstance.post("/address", addressData);
      if (response.status === 201) {
        setAddresses((prev) => [...prev, response.data]);
        setModalVisible(false);
        setNewAddress({ title: "", address: "" });
        showModal(t("modal.success"),
          t(response.data.latitude == null ? "addressLookup.savedWithoutCoordinates" : "saveAddressSuccess"),
        );
      }
    } catch (error) {
      if (error.response?.status === 401 || axios.isCancel(error)) {
        return;
      }
      showModal(
        t("modal.error"),
        errorMessage(error, t("errors.saveAddressFailed")),
        "Failed"
      );
    } finally {
      saving.current = false;
      setLoading(false);
    }
  };

  const handleUpdateAddress = async () => {
    if (saving.current) return;
    if (!editingAddress.title.trim() || !editingAddress.address.trim()) {
      showModal(
        t("modal.error"),
        t("errors.incompleteAddress"),
        "Failed"
      );

      return;
    }
    saving.current = true;
    setLoading(true);
    try {
      const { id, title, address, latitude, longitude } = editingAddress;
      const previous = addresses.find(item => item.id === id);
      const locationChanged = address !== previous?.address || latitude != null || longitude != null;
      const payload = { id, title, ...(locationChanged ? { address, latitude, longitude } : {}) };
      const response = await axiosInstance.put("/address", payload);
      if (response.status === 200) {
        setAddresses(current => current.map(addr => addr.id === id ? response.data : addr));
        if (selectedId === id) await saveSelectedAddress(response.data);
        setModalVisible(false);
        setIsEdit(false);
        setEditingAddress(null);
        showModal(t("modal.success"),
          t(locationChanged && response.data.latitude == null ? "addressLookup.savedWithoutCoordinates" : "updateAddressSuccess"),
        );
      }
    } catch (error) {
      if (error.response?.status === 401) {
        return;
      }
      if (axios.isCancel(error)) {
        return;
      }
      showModal(
        t("modal.error"),
        errorMessage(error, t("errors.updateAddressFailed")),
        "Failed"
      );
    } finally {
      saving.current = false;
      setLoading(false);
    }
  };

  const handleDeleteAddress = async (id) => {
    showConfirm(t("deleteAddress"), t("deleteAddressMessage"), () =>
      requireAuthAndNetWork(async () => {
        try {
          const response = await axiosInstance.delete(`/address/${id}`);
          if (response.status === 200) {
            setAddresses(addresses.filter((addr) => addr.id !== id));
            if (selectedId === id) {
              setSelectedId(null);
              await AsyncStorage.removeItem("selectedAddress");
            }
            showModal(t("modal.success"),
              t("deleteAddressSuccess"),
            );
          }
        } catch (error) {
          if (error.response?.status === 401) {
            return;
          }
          if (axios.isCancel(error)) {
            return;
          }
          showModal(
            t("modal.error"),
            t("errors.deleteAddressFailed"),
            "Failed"
          );
        }
      })
    );
  };

  const renderAddressItem = (item) => (
    <View
      key={item.id}
      style={{
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: "#ddd",
        justifyContent: "space-between",
      }}
    >
      <TouchableOpacity
        onPress={() => {
          setSelectedId(item.id);
          saveSelectedAddress(item);
        }}
        style={{ flexDirection: "row", alignItems: "center", flex: 1 }}
      >
        <Ionicons
          name={selectedId === item.id ? "radio-button-on" : "radio-button-off"}
          size={24}
          color={selectedId === item.id ? "#A64B2A" : "gray"}
        />
        <Ionicons
          name={
            item.type === "home"
              ? "home"
              : item.type === "work"
                ? "business"
                : "location-outline"
          }
          size={20}
          color="black"
          style={{ marginLeft: 10 }}
        />
        <Text style={{ marginLeft: 10, fontSize: 16, color: "#333", flex: 1, fontFamily: "nunito-regular" }}>
          {item.address}
        </Text>
      </TouchableOpacity>
      <View style={{ flexDirection: "row" }}>
        <TouchableOpacity
          onPress={() => {
            setIsEdit(true);
            setEditingAddress({ ...item, latitude: null, longitude: null });
            setModalVisible(true);
          }}
        >
          <Text
            style={{ color: "#A9411D", fontFamily: "nunito-bold", marginRight: 15 }}
          >
            {t("edit")}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => handleDeleteAddress(item.id)}>
          <Ionicons name="trash-outline" size={20} color="red" />
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={commonStyles.containerContent}>
      <Header title={t("address")} />
      {!isGuest && (
        <>
          <ScrollView style={{ marginBottom: 80 }}>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                marginBottom: 10,
              }}
            >
              <Text style={{ color: "#666", fontSize: 16, fontFamily: "nunito-regular" }}>
                {t("addressList")}
              </Text>
              <TouchableOpacity onPress={() => setModalVisible(true)}>
                <Text style={{ color: "#A64B2A", fontFamily: "nunito-bold" }}>
                  {t("addNew")}
                </Text>
              </TouchableOpacity>
            </View>

            {addresses.map(renderAddressItem)}

            <Modal visible={modalVisible} animationType="slide" transparent>
              <View style={styles.modalContainer}>
                <View style={styles.modalContent}>
                  <Text style={styles.modalTitle}>
                    {editingAddress ? t("editAddress") : t("addNewAddress")}
                  </Text>

                  <TextInput
                    style={styles.input}
                    placeholder={t("addressLabel")}
                    value={
                      editingAddress ? editingAddress.title : newAddress.title
                    }
                    onChangeText={(text) =>
                      editingAddress
                        ? setEditingAddress({ ...editingAddress, title: text })
                        : setNewAddress({ ...newAddress, title: text })
                    }
                  />

                  <AddressAutocomplete
                    api={axiosInstance}
                    enabled={modalVisible && !loading}
                    style={styles.input}
                    value={editingAddress ? editingAddress.address : newAddress.address}
                    onChangeText={address => {
                      const update = previous => ({ ...previous, address, latitude: null, longitude: null });
                      if (editingAddress) setEditingAddress(update);
                      else setNewAddress(update);
                    }}
                    onSelect={({ address, latitude, longitude }) => {
                      const update = previous => ({ ...previous, address, latitude, longitude });
                      if (editingAddress) setEditingAddress(update);
                      else setNewAddress(update);
                    }}
                  />

                  <View style={styles.buttonContainer}>
                    <TouchableOpacity
                      onPress={() => {
                        setModalVisible(false);
                        setEditingAddress(null);
                        setNewAddress({ title: "", address: "" });
                      }}
                      style={styles.cancelButton}
                      disabled={loading}
                    >
                      <Text style={styles.cancelText}>{t("cancel")}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={
                        editingAddress
                          ? handleUpdateAddress
                          : () => handleCreateAddress(newAddress)
                      }
                      style={styles.saveButton}
                      disabled={loading}
                    >
                      <Text style={styles.saveText}>
                        {editingAddress ? t("update") : t("save")}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </Modal>
          </ScrollView>

          <TouchableOpacity
            onPress={getCurrentLocation}
            style={{
              position: "absolute",
              bottom: 50,
              left: 20,
              right: 20,
              backgroundColor: "#A64B2A",
              padding: 15,
              borderRadius: 10,
              alignItems: "center",
              elevation: 5,
            }}
          >
            {loading ? (
              <ActivityIndicator size="small" color="white" />
            ) : (
              <Text
                style={{ color: "white", fontFamily: "nunito-bold", fontSize: 16 }}
              >
                {t("useCurrentLocation")}
              </Text>
            )}
          </TouchableOpacity>
        </>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  modalContainer: {
    flex: 1,
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  modalContent: {
    backgroundColor: "white",
    margin: 20,
    padding: 20,
    borderRadius: 10,
  },
  modalTitle: {
    fontSize: 18,
    fontFamily: "nunito-bold",
    marginBottom: 15,
  },
  input: {
    borderWidth: 1,
    borderColor: "#ddd",
    padding: 10,
    marginBottom: 10,
    borderRadius: 5,
    fontSize: 16,
    fontFamily: "nunito-regular"
  },
  buttonContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  cancelButton: {
    padding: 10,
  },
  cancelText: {
    color: "gray",
    fontSize: 16,
    fontFamily: "nunito-bold",
  },
  saveButton: {
    backgroundColor: "#A64B2A",
    padding: 10,
    borderRadius: 5,
  },
  saveText: {
    color: "white",
    fontFamily: "nunito-bold",
    fontSize: 16,
  },
});

export default EditAddress;
