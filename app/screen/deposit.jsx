import React, { useRef, useState } from "react";
import { Linking, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import axios from "axios";
import Header from "../../components/header";
import { ActionBar, ActionButton, StatePanel, formatPrice } from "../../components/VietChefUI";
import useAxios from "../../config/AXIOS_API";
import { API_ORIGIN } from "../../config/origin";
import { createDepositCheckout, parseWalletAmount, supportsWalletDeposit } from "../../config/wallet";
import { colors, fonts, radius, space, uiStyles } from "../../theme";

const predefinedAmounts = [5, 10, 20, 50, 100, 500];
// The current Spring controller uses this origin for both PayPal callbacks.
const callbackOrigin = process.env.EXPO_PUBLIC_PAYPAL_CALLBACK_ORIGIN || "https://vietchef-api.myddns.me";
const depositAvailable = supportsWalletDeposit(API_ORIGIN, callbackOrigin);

export default function DepositScreen() {
  const { t } = useTranslation();
  const { id, balance } = useLocalSearchParams();
  const client = useAxios();
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkoutUrl, setCheckoutUrl] = useState("");
  const [error, setError] = useState("");
  const requestInFlight = useRef(false);
  const depositAmount = parseWalletAmount(amount);
  const walletId = Number(id);
  const hasWallet = Number.isSafeInteger(walletId) && walletId > 0;

  const goToWallet = () => router.replace("/screen/wallet");

  async function openCheckout() {
    if (requestInFlight.current || !depositAvailable || !hasWallet || depositAmount === null) return;
    requestInFlight.current = true;
    setBusy(true);
    setError("");
    let url = checkoutUrl;
    try {
      if (!url) {
        url = await createDepositCheckout(client, walletId, depositAmount);
        setCheckoutUrl(url);
      }
      await Linking.openURL(url);
    } catch (checkoutError) {
      if (!axios.isCancel(checkoutError)) {
        setError(url ? t("walletFlow.openPayPalFailed") :
          axios.isAxiosError(checkoutError) ? checkoutError.message : t("walletFlow.checkoutFailed"));
      }
    } finally {
      requestInFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={uiStyles.screen}>
      <View style={styles.heading}>
        <Header title={t("topUp")} onLeftPress={goToWallet} />
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={uiStyles.caption}>{t("currentBalance")}</Text>
            <Text style={styles.label}>{formatPrice(balance)}</Text>
          </View>
          <Text style={styles.label}>{t("enterDepositAmount")}</Text>
          <TextInput
            accessibilityLabel={t("enterDepositAmount")}
            style={styles.input}
            placeholder="$0.00"
            placeholderTextColor={colors.muted}
            keyboardType="decimal-pad"
            value={amount}
            editable={!busy && !checkoutUrl && depositAvailable}
            onChangeText={setAmount}
          />
          <View style={styles.amounts}>
            {predefinedAmounts.map(value => (
              <TouchableOpacity key={value} accessibilityRole="button" accessibilityState={{ selected: depositAmount === value }}
                style={[styles.amount, depositAmount === value && styles.selected]}
                onPress={() => setAmount(String(value))} disabled={busy || !!checkoutUrl || !depositAvailable}>
                <Text style={styles.label}>{formatPrice(value)}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={styles.paymentMethod}>
            <Ionicons name="logo-paypal" size={24} color="#003087" />
            <Text style={styles.label}>PayPal</Text>
          </View>
        </View>
        {!depositAvailable && <StatePanel title={t("walletFlow.depositUnavailable")} />}
        {!hasWallet && <StatePanel state="error" title={t("walletIdNotFound")} />}
        {!!error && <StatePanel state="error" description={error} />}
        {!!checkoutUrl && <StatePanel title={t("walletFlow.checkoutCreated")} description={t("walletFlow.checkWalletAfterPayPal")} />}
      </ScrollView>
      <ActionBar>
        <ActionButton label={t(checkoutUrl ? "walletFlow.reopenPayPal" : "payWithPaypal")}
          icon="open-outline" busy={busy} disabled={!depositAvailable || !hasWallet || depositAmount === null}
          onPress={openCheckout} />
        {!!checkoutUrl && <ActionButton secondary label={t("walletFlow.checkWallet")} onPress={goToWallet} />}
      </ActionBar>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  heading: { paddingHorizontal: space.lg },
  content: { padding: space.lg, gap: space.md },
  card: { ...uiStyles.surface, padding: space.lg, gap: space.md },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  label: { color: colors.ink, fontFamily: fonts.bold, fontSize: 16 },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: radius.control,
    paddingHorizontal: space.md, color: colors.ink, fontFamily: fonts.regular, fontSize: 16 },
  amounts: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  amount: { minWidth: 72, minHeight: 48, alignItems: "center", justifyContent: "center", borderWidth: 1,
    borderColor: colors.border, borderRadius: radius.control },
  selected: { backgroundColor: colors.brandSoft, borderColor: colors.brand },
  paymentMethod: { flexDirection: "row", gap: space.sm, alignItems: "center" },
});
