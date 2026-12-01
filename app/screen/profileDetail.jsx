import React, { useContext, useRef, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  SafeAreaView,
  TextInput,
  Keyboard,
} from "react-native";
import { commonStyles } from "../../style";
import { useFocusEffect } from "expo-router";
import { AuthContext } from "../../config/AuthContext";
import Header from "../../components/header";
import AddressAutocomplete from "../../components/AddressAutocomplete";
import useAxios from "../../config/AXIOS_API";
import { Feather } from "@expo/vector-icons";
import { ActionButton, MediaTile } from "../../components/VietChefUI";
import { dateForProfile, profileChanges, savePersonalProfile } from "../../config/profile";
import { errorMessage } from "../../config/session";
import { useCommonNoification } from "../../context/commonNoti";
import * as ImagePicker from "expo-image-picker";
import { TabBar, TabView } from "react-native-tab-view";
import axios from "axios";
import DateTimePicker from "@react-native-community/datetimepicker";
import { t } from "i18next";

const profileGenders = [["Male", "male"], ["Female", "female"], ["Other", "ui.other"]];
const chefTextFields = ["bio", "description", "address", "country", "specialization", "certification"];
const chefNumberFields = ["price", "maxServingSize", "yearsOfExperience"];

const ProfileDetail = () => {
  const [saving, setSaving] = useState(false);
  const saveInFlight = useRef(false);
  const { user, setUser } = useContext(AuthContext);
  const axiosInstance = useAxios();
  const [data, setData] = useState({});
  const [dataChef, setDataChef] = useState({});
  const [updateData, setUpdateData] = useState({});
  const [updateDataChef, setUpdateDataChef] = useState({});
  const [avatar, setAvatar] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState(null);
  const { showModal } = useCommonNoification();
  const [index, setIndex] = useState(0);
  const [chefCoordinates, setChefCoordinates] = useState(null);

  const [routes] = useState([
    { key: "profile", title: t("personalInformation") },
    { key: "chef", title: t("chefInformation") },
  ]);
  const [errors, setErrors] = useState({});
  const [showDatePicker, setShowDatePicker] = useState(false);

  const handleProfile = async () => {
    try {
      const response = await axiosInstance.get("/users/profile");
      if (response.status === 200) {
        setData(response.data);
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
        t("errors.fetchProfileFailed"),
        "Failed"
      );
    }
  };

  const fetchChefDetail = async () => {
    try {
      const response = await axiosInstance.get(`/chefs/${user.chefId}`);
      if (response.status === 200) {
        setDataChef(response.data);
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
        t("errors.fetchChefProfileFailed"),
      );
    }
  };

  useFocusEffect(
    React.useCallback(() => {
      handleProfile();
      if (user?.roleName === "ROLE_CHEF" && user.chefId) fetchChefDetail();
    }, [user?.userId, user?.roleName, user?.chefId])
  );

  const pickImage = async () => {
    const permissionResult =
      await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permissionResult.granted === false) {
      showModal(
        t("modal.warning"),
        t("errors.imagePermissionRequired"),
        t("Warning")
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 1,
    });

    if (!result.canceled) setAvatar(result.assets[0]);
  };

  const startEditing = () => {
    setUpdateData(data);
    setUpdateDataChef(dataChef);
    setAvatar(null);
    setChefCoordinates(null);
    setErrors({});
    setSaveFeedback(null);
    setIsEditing(true);
  };

  const finishEditing = () => {
    setAvatar(null);
    setChefCoordinates(null);
    setErrors({});
    setIsEditing(false);
  };

  const cancelEditing = () => {
    setSaveFeedback(null);
    finishEditing();
  };

  const showSaveFeedback = (message, error = false) => setSaveFeedback({ message, error });

  const save = async (request, fallback) => {
    if (saveInFlight.current) return;
    saveInFlight.current = true;
    setSaveFeedback(null);
    setSaving(true);
    try {
      await request();
    } catch (error) {
      if (!axios.isCancel(error)) showSaveFeedback(errorMessage(error, t(fallback)), true);
    } finally {
      saveInFlight.current = false;
      setSaving(false);
    }
  };

  const handleSaveProfile = () => {
    Keyboard.dismiss();
    const changes = profileChanges(data, updateData);
    const invalidName = changes.fullName === "";
    const invalidPhone = !!changes.phone && !/^\d{10}$/.test(changes.phone);
    setErrors({ name: invalidName, phone: invalidPhone });
    if (invalidName || invalidPhone) {
      showSaveFeedback(t(invalidName ? "fullNameIsRequired" : "profileEdit.invalidPhone"), true);
      return;
    }
    if (!avatar && !Object.keys(changes).length) {
      showSaveFeedback(t("profileEdit.noChanges"));
      return;
    }

    return save(async () => {
      const updated = await savePersonalProfile(axiosInstance, changes, avatar);
      setData(updated);
      setUser(prev => prev?.userId === user?.userId
        ? { ...prev, fullName: updated.fullName, avatarUrl: updated.avatarUrl } : prev);
      finishEditing();
      showSaveFeedback(t("updateProfileSuccess"));
    }, "errors.updateProfileFailed");
  };

  const handleDateChange = (event, selectedDate) => {
    if (event.type === "dismissed") {
      setShowDatePicker(false);
      return;
    }
    if (selectedDate) {
      const formattedDate = dateForProfile(selectedDate);
      setUpdateData((prev) => ({ ...prev, dob: formattedDate }));
    }
    setShowDatePicker(false);
  };

  const handleSaveChefProfile = () => {
    Keyboard.dismiss();
    const payload = {};
    for (const field of chefTextFields) {
      if (updateDataChef[field] !== dataChef[field]) payload[field] = updateDataChef[field].trim();
    }
    if (chefCoordinates?.latitude != null && chefCoordinates?.longitude != null) {
      Object.assign(payload, { address: updateDataChef.address, ...chefCoordinates });
    }
    for (const field of chefNumberFields) {
      if (updateDataChef[field] === dataChef[field]) continue;
      const input = String(updateDataChef[field]).trim().replace(",", ".");
      const value = Number(input);
      if (!input || !Number.isFinite(value) || value < 0 || (field !== "price" && !Number.isInteger(value))) {
        showSaveFeedback(t("profileEdit.invalidNumber", { field: t(field) }), true);
        return;
      }
      payload[field] = value;
    }
    if (!Object.keys(payload).length) {
      showSaveFeedback(t("profileEdit.noChanges"));
      return;
    }

    return save(async () => {
      const { data: updated } = await axiosInstance.put("/chefs/my-chef", payload);
      setDataChef(updated);
      finishEditing();
      showSaveFeedback(t(payload.address && updated.latitude == null ? "addressLookup.savedWithoutCoordinates" : "updateChefProfileSuccess"));
    }, "errors.updateChefProfileFailed");
  };

  const renderEditActions = (onSave, ready) => (
    <View style={styles.editFooter}>
      {saveFeedback && (
        <Text
          accessibilityLiveRegion="polite"
          style={[styles.saveFeedback, saveFeedback.error && styles.saveError]}
        >
          {saveFeedback.message}
        </Text>
      )}
      {isEditing ? (
        <View style={styles.editActions}>
          <ActionButton label={t("save")} onPress={onSave} busy={saving} style={styles.editAction} />
          <ActionButton label={t("cancel")} onPress={cancelEditing} secondary disabled={saving} style={styles.editAction} />
        </View>
      ) : (
        <ActionButton label={t("editProfile")} onPress={startEditing} disabled={!ready || saving} />
      )}
    </View>
  );

  const renderProfileTab = () => (
    <ScrollView
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      pointerEvents={saving ? "none" : "auto"}
      contentContainerStyle={{ padding: 10, paddingBottom: 16, paddingTop: 20 }}
    >
      {isEditing ? (
        <View style={{ alignItems: "center", marginBottom: 20 }}>
          <TouchableOpacity onPress={pickImage}>
            <View style={{ position: "relative" }}>
              <MediaTile
                uri={avatar?.uri || updateData.avatarUrl}
                token={user?.token}
                fallbackIcon="person-outline"
                style={styles.avatar}
              />
              <Feather
                name="camera"
                size={32}
                color="white"
                style={{
                  position: "absolute",
                  top: "50%",
                  left: "50%",
                  transform: [{ translateX: -16 }, { translateY: -16 }],
                }}
              />
            </View>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={{ alignItems: "center", marginBottom: 20 }}>
          <MediaTile uri={data.avatarUrl} token={user?.token} fallbackIcon="person-outline" style={styles.avatar} />
        </View>
      )}

      <Text style={styles.label}>{t("username")}</Text>
      {isEditing ? (
        <TextInput
          style={styles.input}
          value={updateData.username}
          editable={false}
        />
      ) : (
        <Text style={styles.text}>{data.username}</Text>
      )}

      <Text style={styles.label}>{t("fullName")}</Text>
      {isEditing ? (
        <TextInput
          style={[styles.input, errors.name && styles.errorInput]}
          value={updateData.fullName}
          onChangeText={(text) => {
            setUpdateData((prev) => ({ ...prev, fullName: text }));
            setErrors((prev) => ({ ...prev, name: false }));
          }}
        />
      ) : (
        <Text style={styles.text}>{data.fullName}</Text>
      )}

      <Text style={styles.label}>{t("email")}</Text>
      {isEditing ? (
        <TextInput
          style={styles.input}
          value={updateData.email}
          editable={false}
        />
      ) : (
        <Text style={styles.text}>{data.email}</Text>
      )}

      <Text style={styles.label}>{t("phone")}</Text>
      {isEditing ? (
        <TextInput
          style={[styles.input, errors.phone && styles.errorInput]}
          value={updateData.phone ?? ""}
          onChangeText={(text) => {
            setUpdateData((prev) => ({ ...prev, phone: text }));
            setErrors((prev) => ({ ...prev, phone: false }));
          }}
          keyboardType="phone-pad"
        />
      ) : (
        <Text style={styles.text}>{data.phone}</Text>
      )}

      <Text style={styles.label}>{t("dob")}</Text>
      {isEditing ? (
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => setShowDatePicker(true)}
        >
          <Text style={styles.input}>{updateData.dob || t("profileEdit.chooseDate")}</Text>
        </TouchableOpacity>
      ) : (
        <Text style={styles.text}>{data.dob}</Text>
      )}
      {showDatePicker && (
        <DateTimePicker
          value={updateData.dob ? new Date(`${updateData.dob}T00:00:00`) : new Date()}
          mode="date"
          maximumDate={new Date()}
          onChange={handleDateChange}
          locale="vi-VN"
        />
      )}

      <Text style={styles.label}>{t("gender")}</Text>
      {isEditing ? (
        <View style={styles.genderContainer}>
          {profileGenders.map(([gender, label]) => {
            const selected = updateData.gender === gender;
            return (
              <TouchableOpacity
                key={gender}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                style={[styles.genderButton, selected && styles.genderSelected]}
                onPress={() => setUpdateData(prev => ({ ...prev, gender }))}
              >
                <Text style={selected ? styles.genderTextSelected : styles.genderText}>{t(label)}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : (
        <Text style={styles.text}>{t(profileGenders.find(([gender]) => gender === data.gender)?.[1] ?? "profileEdit.unspecified")}</Text>
      )}
    </ScrollView>
  );

  const renderChefTab = () => (
    <ScrollView
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      pointerEvents={saving ? "none" : "auto"}
      contentContainerStyle={{ padding: 10, paddingBottom: 16, paddingTop: 20 }}
    >
      <Text style={styles.label}>{t("bio")}</Text>
      {isEditing ? (
        // <TextInput
        //   style={styles.input}
        //   value={updateDataChef.bio}
        //   onChangeText={(text) =>
        //     setUpdateDataChef((prev) => ({ ...prev, bio: text }))
        //   }
        // />
        <TextInput
          multiline
          numberOfLines={3}
          style={styles.textArea}
          value={updateDataChef.bio}
          onChangeText={(text) =>
            setUpdateDataChef((prev) => ({ ...prev, bio: text }))
          }
        />
      ) : (
        <Text style={styles.text}>{dataChef.bio}</Text>
      )}

      <Text style={styles.label}>{t("description")}</Text>
      {isEditing ? (
        <TextInput
          multiline
          numberOfLines={3}
          style={styles.textArea}
          value={updateDataChef.description}
          onChangeText={(text) =>
            setUpdateDataChef((prev) => ({ ...prev, description: text }))
          }
        />
      ) : (
        <Text style={styles.text}>{dataChef.description}</Text>
      )}

      <Text style={styles.label}>{t("address")}</Text>
      {isEditing ? (
        <AddressAutocomplete
          api={axiosInstance}
          enabled={!saving}
          style={styles.input}
          value={updateDataChef.address}
          onChangeText={address => {
            setUpdateDataChef(previous => ({ ...previous, address }));
            setChefCoordinates(null);
          }}
          onSelect={({ address, latitude, longitude }) => {
            setUpdateDataChef(previous => ({ ...previous, address }));
            setChefCoordinates({ latitude, longitude });
          }}
        />


      ) : (
        <Text style={styles.text}>{dataChef.address}</Text>
      )}

      <Text style={styles.label}>{t("country")}</Text>
      {isEditing ? (
        <TextInput
          style={styles.input}
          value={updateDataChef.country}
          onChangeText={(text) =>
            setUpdateDataChef((prev) => ({ ...prev, country: text }))
          }
        />
      ) : (
        <Text style={styles.text}>{dataChef.country}</Text>
      )}

      <Text style={styles.label}>{t("price")}</Text>
      {isEditing ? (
        <TextInput
          style={styles.input}
          value={String(updateDataChef.price ?? "")}
          onChangeText={(text) =>
            setUpdateDataChef((prev) => ({ ...prev, price: text }))
          }
          keyboardType="decimal-pad"
        />
      ) : (
        <Text style={styles.text}>{dataChef.price}</Text>
      )}

      <Text style={styles.label}>{t("maxServingSize")}</Text>
      {isEditing ? (
        <TextInput
          style={styles.input}
          value={String(updateDataChef.maxServingSize ?? "")}
          onChangeText={(text) =>
            setUpdateDataChef((prev) => ({ ...prev, maxServingSize: text }))
          }
          keyboardType="number-pad"
        />
      ) : (
        <Text style={styles.text}>{dataChef.maxServingSize}</Text>
      )}

      <Text style={styles.label}>{t("specialization")}</Text>
      {isEditing ? (
        <TextInput
          style={styles.input}
          value={updateDataChef.specialization}
          onChangeText={(text) =>
            setUpdateDataChef((prev) => ({ ...prev, specialization: text }))
          }
        />
      ) : (
        <Text style={styles.text}>{dataChef.specialization}</Text>
      )}

      <Text style={styles.label}>{t("yearsOfExperience")}</Text>
      {isEditing ? (
        <TextInput
          style={styles.input}
          value={String(updateDataChef.yearsOfExperience ?? "")}
          onChangeText={(text) =>
            setUpdateDataChef((prev) => ({ ...prev, yearsOfExperience: text }))
          }
          keyboardType="number-pad"
        />
      ) : (
        <Text style={styles.text}>{dataChef.yearsOfExperience}</Text>
      )}

      <Text style={styles.label}>{t("certification")}</Text>
      {isEditing ? (
        <TextInput
          style={styles.input}
          value={updateDataChef.certification}
          onChangeText={(text) =>
            setUpdateDataChef((prev) => ({ ...prev, certification: text }))
          }
        />
      ) : (
        <Text style={styles.text}>{dataChef.certification}</Text>
      )}
    </ScrollView>
  );
  const renderScene = ({ route }) => {
    switch (route.key) {
      case "profile":
        return renderProfileTab();
      case "chef":
        return renderChefTab();
      default:
        return null;
    }
  };

  const isChef = user?.roleName === "ROLE_CHEF";
  const editingChefTab = isChef && index === 1;

  return (
    <SafeAreaView style={commonStyles.containerContent}>
      <Header title={t("titleP")} />
      {isChef ? (
        <TabView
          navigationState={{ index, routes }}
          renderScene={renderScene}
          swipeEnabled={!saving}
          onIndexChange={(index) => {
            if (saveInFlight.current) return;
            setIndex(index);
            cancelEditing();
          }}
          renderTabBar={(props) => (
            <TabBar
              {...props}
              inactiveColor="gray"
              activeColor="#9C583F"
              indicatorStyle={{ backgroundColor: "#A9411D" }}
              style={{
                backgroundColor: "#EBE5DD",
                elevation: 0,
                shadowOpacity: 0,
                borderBottomWidth: 0,
              }}
              labelStyle={{ color: "#A9411D", fontFamily: "nunito-bold" }}
            />
          )}
        />
      ) : renderProfileTab()}
      {editingChefTab
        ? renderEditActions(handleSaveChefProfile, !!dataChef.id)
        : renderEditActions(handleSaveProfile, !!data.id)}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  label: { fontSize: 16, fontFamily: "nunito-bold", marginBottom: 8 },
  text: {
    fontSize: 16,
    padding: 10,
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
    marginBottom: 16,
    color: "#333",
    fontFamily: "nunito-regular",
  },
  editFooter: { paddingHorizontal: 12, paddingVertical: 10 },
  editActions: { flexDirection: "row", gap: 12 },
  editAction: { flex: 1 },
  saveFeedback: { color: "#333", marginBottom: 8, fontFamily: "nunito-regular" },
  saveError: { color: "#b42318" },

  input: {
    borderWidth: 1,
    borderColor: "#ccc",
    borderRadius: 8,
    padding: 10,
    fontSize: 16,
    marginBottom: 16,
    color: "#333",
    zIndex: 10,
    fontFamily: "nunito-regular",
  },
  errorInput: {
    borderColor: "red",
    fontFamily: "nunito-regular",
  },
  textArea: {
    borderColor: "#ccc",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: "#333",
    minHeight: 120,
    textAlignVertical: "top",
    marginBottom: 10,
  },
  genderContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  genderButton: {
    flex: 1,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
    alignItems: "center",
    marginHorizontal: 5,
  },
  genderSelected: {
    backgroundColor: "#A9411D",
    borderColor: "#A9411D",
  },
  genderText: {
    fontSize: 16,
    color: "black",
    fontFamily: "nunito-regular",
  },
  genderTextSelected: {
    fontSize: 16,
    color: "white",
    fontFamily: "nunito-regular",
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
  },


});

export default ProfileDetail;
