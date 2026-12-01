import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useContext, useRef, useState } from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  TouchableOpacity,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { commonStyles } from "../../style";
import Header from "../../components/header";
import { ActionButton, formatPrice } from "../../components/VietChefUI";
import { MaterialIcons } from "@expo/vector-icons";
import useAxios from "../../config/AXIOS_API";
import { createWithdrawalRequest, parseWalletAmount } from "../../config/wallet";
import { AuthContext } from "../../config/AuthContext";
import { useCommonNoification } from "../../context/commonNoti";
import { useConfirmModal } from "../../context/commonConfirm";
import axios from "axios";
import { t } from "i18next";

const predefinedAmounts = [5, 10, 20, 50, 100, 500];
const isEmail = value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

const WithdrawalScreen = () => {
  const params = useLocalSearchParams();
  const balance = params.balance == null ? null : Number(params.balance);
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [email, setEmail] = useState(typeof params.paypalAccountEmail === "string" ? params.paypalAccountEmail : "");
  const [isEditing, setIsEditing] = useState(false);
  const [operation, setOperation] = useState("");
  const inFlight = useRef(false);
  const axiosInstance = useAxios();
  const { user } = useContext(AuthContext);
  const { showModal } = useCommonNoification();
  const { showConfirm } = useConfirmModal();
  const router = useRouter();

  const amount = parseWalletAmount(withdrawAmount);
  const error = !withdrawAmount ? "" : amount === null ? t("errors.invalidAmount") :
    amount < 2 ? t("amountTooLow") : amount > balance ? t("amountOverBalance") : "";
  const canWithdraw = !!user?.userId && Number.isFinite(balance) && amount !== null && !error && !isEditing;

  const handleWithdraw = () => {
    if (!canWithdraw || inFlight.current) return;
    if (!isEmail(email)) {
      showModal(t("modal.error"), t(email ? "emailInvalid" : "emailRequired"), "Failed");
      return;
    }

    showConfirm(t("createWithdrawalRequest"), t("confirmWithdrawal", { amount: formatPrice(amount) }), async () => {
      if (inFlight.current) return;
      inFlight.current = true;
      setOperation("withdrawal");
      try {
        await createWithdrawalRequest(axiosInstance, user.userId, amount, t("withdrawalNote"));
        setWithdrawAmount("");
        showModal(t("modal.success"), t("walletFlow.withdrawalPending"));
      } catch (requestError) {
        if (axios.isCancel(requestError) || requestError.response?.status === 401) return;
        const details = requestError.response && requestError.response.status < 500
          ? requestError.message : t("walletFlow.withdrawalUnconfirmed");
        showModal(t("modal.error"), details, "Failed");
      } finally {
        setOperation("");
        inFlight.current = false;
      }
    });
  };

  const toggleEditing = async () => {
    if (inFlight.current) return;
    if (!isEditing) {
      setIsEditing(true);
      return;
    }

    const newEmail = email.trim();
    if (!isEmail(newEmail)) {
      showModal(t("modal.error"), t(newEmail ? "emailInvalid" : "emailRequired"), "Failed");
      return;
    }

    inFlight.current = true;
    setOperation("email");
    try {
      await axiosInstance.put("/users/profile/my-wallet", null, { params: { email: newEmail } });
      setEmail(newEmail);
      setIsEditing(false);
      showModal(t("modal.success"), t("updateEmailSuccess"));
    } catch (requestError) {
      if (axios.isCancel(requestError) || requestError.response?.status === 401) return;
      showModal(t("modal.error"), requestError.message, "Failed");
    } finally {
      setOperation("");
      inFlight.current = false;
    }
  };

  const handleBack = () => router.replace("/screen/wallet");
  return (
    <SafeAreaView style={commonStyles.containerContent}>
      <Header
        title={t("withdrawal")}
        onLeftPress={handleBack}
        rightText={t("myRequest")}
        onRightPress={() => router.push("/screen/walletRequest")}
      />
      <View style={styles.container}>
        <Text style={styles.title}>{t("withdrawFrom")}</Text>
        <View style={styles.walletContainer}>
          <Text style={styles.walletText}>{t("vietchefWallet")}</Text>
          <Text style={styles.balanceText}>{formatPrice(balance)}</Text>
        </View>
        <View style={styles.emailContainer}>
          <Text style={styles.label}>{t("paypalAccountEmail")}</Text>
          <View style={styles.row}>
            <TextInput
              style={styles.inputEmail}
              value={email}
              onChangeText={setEmail}
              editable={isEditing && !operation}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder={t("enterPayPalEmail")}
              placeholderTextColor="#999"
            />
            <TouchableOpacity onPress={toggleEditing} disabled={!!operation}>
              {isEditing ? (
                <MaterialIcons name="check" size={24} color="green" />
              ) : (
                <MaterialIcons name="edit" size={24} color="black" />
              )}
            </TouchableOpacity>
          </View>
        </View>
        <View style={styles.inputContainer}>
          <Text style={styles.label}>{t("withdrawAmount")}</Text>
          <View style={{ position: "relative" }}>
            <TextInput
              style={styles.input}
              placeholder="$0"
              value={withdrawAmount}
              onChangeText={(text) => {
                setWithdrawAmount(text);
              }}
              keyboardType="decimal-pad"
              editable={!operation}
            />
            {withdrawAmount.length > 0 && (
              <TouchableOpacity
                onPress={() => setWithdrawAmount("")}
                disabled={!!operation}
                style={styles.clearIcon}
              >
                <MaterialIcons
                  name="highlight-remove"
                  size={24}
                  color="black"
                />
              </TouchableOpacity>
            )}
          </View>
          {error ? (
            <Text style={{ color: "red", marginTop: 5 }}>{error}</Text>
          ) : null}
        </View>
      </View>
      <View style={styles.amountButtonsContainer}>
        {predefinedAmounts.map((amount, index) => (
          <TouchableOpacity
            key={index}
            style={styles.amountButton}
            onPress={() => setWithdrawAmount(String(amount))}
            disabled={!!operation}
          >
            <Text style={styles.amountText}>${amount}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={styles.footer}>
        <ActionButton label={t("withdraw")} onPress={handleWithdraw}
          disabled={!canWithdraw || !!operation} busy={operation === "withdrawal"} />
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderColor: "#CCCCCC",
    borderRadius: 10,
    padding: 15,
    backgroundColor: "#fff",
    marginHorizontal: 5,
  },
  title: {
    fontSize: 18,
    fontFamily: "nunito-bold",
    color: "#333",
  },
  walletContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "#FF6347",
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
    backgroundColor: "#FFE4E1",
  },
  walletText: {
    fontSize: 16,
    fontFamily: "nunito-bold",
    color: "#333",
  },
  balanceText: {
    fontSize: 16,
    fontFamily: "nunito-bold",
    color: "#333",
  },
  emailContainer: {
    marginTop: 10,
  },
  inputEmail: {
    flex: 1,
    height: 40,
    fontSize: 16,
    color: "#333",
    fontFamily: "nunito-regular"
  },
  row: {
    flexDirection: "row",
    borderWidth: 1,
    borderColor: "#CCCCCC",
    borderRadius: 5,
    padding: 5,
    justifyContent: "space-between",
    alignItems: "center",
  },
  inputContainer: {
    marginTop: 10,
  },
  label: {
    fontSize: 16,
    fontFamily: "nunito-bold",
    color: "#333",
    marginBottom: 5,
  },
  input: {
    borderWidth: 1,
    borderColor: "#CCCCCC",
    borderRadius: 5,
    padding: 10,
    fontSize: 16,
    backgroundColor: "#F5F5F5",
    fontFamily: "nunito-regular"
  },
  amountButtonsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#E0E0E0",
    borderRadius: 10,
    backgroundColor: "#fff",
    padding: 10,
    marginHorizontal: 5,
  },
  amountButton: {
    width: "30%",
    borderWidth: 1,
    borderColor: "#CCCCCC",
    borderRadius: 10,
    padding: 10,
    marginVertical: 5,
    backgroundColor: "#F5F5F5",
    alignItems: "center",
  },
  amountText: {
    fontSize: 14,
    fontFamily: "nunito-bold",
    color: "#333",
  },
  footer: {
    position: "absolute",
    bottom: 20,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    alignItems: "center",
  },
  clearIcon: {
    position: "absolute",
    right: 10,
    top: "50%",
    transform: [{ translateY: -12 }], // Căn giữa icon theo chiều dọc (24/2 = 12)
    zIndex: 1,
  },
});

export default WithdrawalScreen;
