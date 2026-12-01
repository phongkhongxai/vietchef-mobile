import React, { useState } from "react";
import { View, TextInput, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { commonStyles } from "../../style";
import { colors } from "../../theme";
import { useTranslation } from "react-i18next";

export const PasswordInput = ({ placeholder, onPasswordChange }) => {
  const { t } = useTranslation();
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [password, setPassword] = useState("");
  const handlePasswordChange = (value) => {
    setPassword(value);
    onPasswordChange(value);
  };
  return (
    <View style={{ position: "relative" }}>
      <TextInput
        style={[commonStyles.input, { paddingRight: 58 }]}
        accessibilityLabel={placeholder}
        autoCapitalize="none"
        placeholder={placeholder}
        secureTextEntry={!passwordVisible}
        placeholderTextColor={"#968B7B"}
        value={password}
        onChangeText={handlePasswordChange}
      />
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={t("ui.togglePassword")}
        onPress={() => setPasswordVisible(!passwordVisible)}
        style={{
          position: "absolute",
          right: 4,
          top: 11,
          minWidth: 48,
          minHeight: 48,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Ionicons
          name={passwordVisible ? "eye-off" : "eye"}
          size={24}
          color={colors.muted}
        />
      </TouchableOpacity>
    </View>
  );
};
