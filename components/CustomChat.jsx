import { Ionicons } from "@expo/vector-icons";
import { t } from "i18next";
import React, { useState, useEffect, useRef } from "react";
import { StyleSheet, TextInput, ActivityIndicator } from "react-native";
import { TouchableOpacity } from "react-native";
import { Text } from "react-native";
import { ScrollView } from "react-native";
import { View } from "react-native";

const suggestions = ['askStaff', 'whatIsVietChef', 'guideSingleBooking', 'guideLongTermBooking', 'chatbotCancellation', 'chatbotWalletTopUp'];

const CustomChat = ({ messages, onSendMessage, callApi, onContactAdmin, unavailable = false }) => {
  const [inputText, setInputText] = useState("");
  const [isBotTyping, setIsBotTyping] = useState(false);
  const sending = useRef(false);
  const scrollViewRef = useRef();
  const showSuggestions = !messages.some(message => message.role === 'customer')
    || messages.at(-1)?.suggestContactAdmin;

  useEffect(() => {
    scrollViewRef.current?.scrollToEnd({ animated: true });
  }, []);

  const send = async (text) => {
    const message = text.trim();
    if (!message || unavailable || sending.current) return;
    sending.current = true;
    onSendMessage({ role: "customer", content: message, suggestContactAdmin: false });
    setInputText("");
    setIsBotTyping(true);
    try {
      await callApi(message);
    } finally {
      sending.current = false;
      setIsBotTyping(false);
    }
  };

  return (
    <View style={customStyles.chatContainer}>
      <ScrollView
        style={customStyles.messageContainer}
        ref={scrollViewRef}
        onContentSizeChange={() => scrollViewRef.current.scrollToEnd({ animated: true })}
      >
        {messages.map((message, index) => (
          message.content ? (
            <View key={index}>
              <View
                style={[
                  customStyles.messageBubble,
                  message.role === "customer"
                    ? customStyles.userMessage
                    : customStyles.botMessage,
                ]}
              >
                {message.role === "customer" ? (
                  <View style={customStyles.messageHeader}>
                    <Text style={customStyles.messageRole}>{t("you")}</Text>
                  </View>
                ) : (
                  <View style={customStyles.messageHeader}>
                    <Text style={customStyles.messageRole}>Bot</Text>
                  </View>
                )}
                <Text style={customStyles.messageText}>{message.content}</Text>
              </View>
              {message.suggestContactAdmin && message.role === "assistant" && (
                <TouchableOpacity
                  style={customStyles.contactAdminButton}
                  onPress={onContactAdmin}
                >
                  <Text style={customStyles.contactAdminText}>{t("contactSupport")}</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : null
        ))}
        {isBotTyping && (
          <View style={[customStyles.messageBubble, customStyles.botMessage]}>
            <View style={customStyles.messageHeader}>
              <Text style={customStyles.messageRole}>Bot</Text>
            </View>
            <ActivityIndicator size="small" color="#333" />
          </View>
        )}
        {showSuggestions && !unavailable && !isBotTyping && (
          <View style={customStyles.suggestionContainer}>
            {suggestions.map(key => (
              <TouchableOpacity key={key} style={customStyles.suggestionButton} onPress={() => send(t(key))}>
                <Text style={customStyles.suggestionText}>{t(key)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>
      <View style={customStyles.inputContainer}>
        <TextInput
          style={customStyles.input}
          value={inputText}
          onChangeText={setInputText}
          placeholder={t("inputPlaceholder")}
          maxLength={500}
          editable={!unavailable && !isBotTyping}
        />
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("chatbotSend")} onPress={() => send(inputText)}
          disabled={unavailable || isBotTyping || !inputText.trim()}>
          <Ionicons name="send" size={24} color="black" />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const customStyles = StyleSheet.create({
  chatContainer: {
    flex: 1,
    backgroundColor: "#EBE5DD",
  },
  messageContainer: {
    flex: 1,
    padding: 10,
  },
  messageBubble: {
    padding: 10,
    borderRadius: 10,
    marginVertical: 5,
    maxWidth: "80%",
  },
  userMessage: {
    backgroundColor: "#3498db",
    alignSelf: "flex-end",
  },
  botMessage: {
    backgroundColor: "#e0e0e0",
    alignSelf: "flex-start",
  },
  messageText: {
    color: "black",
    fontFamily: "nunito-regular"
  },
  inputContainer: {
    flexDirection: "row",
    padding: 10,
    borderTopWidth: 1,
    borderTopColor: "#ddd",
  },
  input: {
    flex: 1,
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 10,
    marginRight: 10,
    fontFamily: "nunito-regular"
  },
  suggestionContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-start",
    marginTop: 10,
  },
  suggestionButton: {
    backgroundColor: "#e0e0e0",
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 15,
    marginRight: 10,
    marginBottom: 10,
  },
  suggestionText: {
    color: "#333",
    fontSize: 14,
    fontFamily: "nunito-regular"
  },
  messageHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 5,
  },
  messageRole: {
    fontSize: 12,
    fontFamily: "nunito-bold",
    color: "#333",
    marginLeft: 5,
  },
  contactAdminButton: {
    backgroundColor: "#A9411D",
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 15,
    marginTop: 5,
    marginBottom: 10,
    alignSelf: "flex-start",
  },
  contactAdminText: {
    color: "#fff",
    fontSize: 14,
    fontFamily: "nunito-bold",
  },
});

export default CustomChat;
