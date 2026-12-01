import { useCommonNoification } from "../../context/commonNoti";
import React, { useCallback, useRef, useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import Header from "../../components/header";
import { t } from "i18next";
import { ActivityIndicator, Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useAuth } from "../../config/AuthContext";
import useAxios from "../../config/AXIOS_API";
import { errorMessage } from "../../config/session";
import { router, useFocusEffect } from "expo-router";
import { commonStyles } from "../../style";

const HelpCentre = () => {
  const { showModal } = useCommonNoification();
  const { user } = useAuth();
  const api = useAxios();
  const request = useRef(null);
  const [opening, setOpening] = useState(false);

  useFocusEffect(useCallback(() => {
    setOpening(false);
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, []));

  const handleNavigation = async () => {
    if (!user) {
      router.push("/screen/login");
      return;
    }
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setOpening(true);
    try {
      const { data } = await api.get("/support/contact", { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (typeof data?.username !== "string" || !data.username.trim()) {
        throw new Error(t("errors.supportUnavailable"));
      }
      router.push({
        pathname: "/screen/message",
        params: {
          contact: JSON.stringify({ id: data.username, name: data.fullName || data.username }),
        },
      });
    } catch (error) {
      if (!controller.signal.aborted) {
        showModal(t("modal.error"), errorMessage(error, t("errors.supportUnavailable")), "Failed");
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setOpening(false);
      }
    }
  };
  return (
    <SafeAreaView style={commonStyles.container}>
      <Header title={t("helpCentre")} />
      <View style={commonStyles.containerContent}>
        <View style={styles.container}>
          <Text style={styles.text}>
            {t("greeting", { name: user?.fullName || t("guest") })}
          </Text>
          <Text style={styles.text}>{t("serviceMessage")}</Text>
          <View style={styles.imageWrapper}>
            <Image
              source={require("../../assets/images/help.png")}
              style={styles.bgImage}
            />
          </View>
        </View>
        <TouchableOpacity
          style={styles.contentContainer}
          onPress={handleNavigation}
          accessibilityRole="button"
          accessibilityState={{ disabled: opening, busy: opening }}
          disabled={opening}
        >
          <View
            style={{
              backgroundColor: "#F5EBDD",
              borderRadius: 27,
              padding: 7,
            }}
          >
            {opening ? <ActivityIndicator style={styles.image} color="#A9411D" /> : <Image
              source={require("../../assets/images/help-centre.png")}
              style={styles.image}
            />}
          </View>
          <View style={styles.content}>
            <Text style={{ color: "#4E342E", fontSize: 16, fontFamily: "nunito-bold" }}>
              {t("chatSupport")}
            </Text>
            <Text style={{ color: "#3E3E3E", fontSize: 14, fontFamily: "nunito-regular" }}>
              {t("supportDescription")}
            </Text>
          </View>
        </TouchableOpacity>
      </View>

    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 20,
    borderRadius: 16,
    backgroundColor: "#A9411D",
    height: 150,
    justifyContent: "center",
    position: "relative",
    overflow: "hidden",
  },
  text: {
    color: "#fff",
    fontSize: 16,
    fontFamily: "nunito-regular"
  },
  imageWrapper: {
    position: "absolute",
    right: 0,
    bottom: 0,
  },
  bgImage: {
    width: 150,
    height: 150,
    resizeMode: "contain",
  },
  contentContainer: {
    backgroundColor: "#DCC6B2",
    padding: 20,
    marginTop: 20,
    marginHorizontal: 30,
    borderRadius: 15,
    flexDirection: "row",
  },
  image: {
    width: 40,
    height: 40,
  },
  content: {
    marginLeft: 10,
  },
});

export default HelpCentre;
