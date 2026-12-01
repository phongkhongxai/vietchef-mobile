import { localChatTime, reconcileMessages } from '../../config/chat';
import { CHAT_IMAGE_MAX_BYTES, CHAT_IMAGE_TYPES, mediaSource, uploadChatImage } from '../../config/media';
import { API_ORIGIN } from '../../config/origin';
import { errorMessage } from '../../config/session';
import React, { useContext, useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  Modal,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AuthContext } from "../../config/AuthContext";
import { commonStyles } from "../../style";
import { useRouter, useLocalSearchParams } from "expo-router";
import useAxios from "../../config/AXIOS_API";
import { Stomp } from "@stomp/stompjs";
import SockJS from "sockjs-client";
import * as ImagePicker from "expo-image-picker";
import { AntDesign, Ionicons } from "@expo/vector-icons";
import Header from "../../components/header";
import { t } from "i18next";
import { useCommonNoification } from "../../context/commonNoti";

const imageTypeByExtension = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };

const Message = () => {
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const sendInFlight = useRef(false);
  const [selectedImage, setSelectedImage] = useState(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedImageUri, setSelectedImageUri] = useState(null);
  const [isPickingImage, setIsPickingImage] = useState(false); // Trạng thái mới để ngăn sự kiện kép
  const { user } = useContext(AuthContext);
  const router = useRouter();
  const axiosInstance = useAxios();
  const { contact: contactString } = useLocalSearchParams();
  const stompClientRef = useRef(null);
  const flatListRef = useRef(null);
  const WEB_SOCKET_ENDPOINT = API_ORIGIN + '/ws';
  const { showModal } = useCommonNoification();

  const contact = contactString ? JSON.parse(contactString) : {};

  const contactId = contact?.id;
  const refreshHistory = useRef(() => {});
  const refreshTimers = useRef([]);

  const syncAfterSend = () => {
    refreshTimers.current.forEach(clearTimeout);
    refreshTimers.current = [400, 1500, 4000].map(delay => setTimeout(() => refreshHistory.current(), delay));
  };

  useEffect(() => {
    if (!user?.sub || !contactId) return;
    const controller = new AbortController();
    let requestNumber = 0;
    setMessages([]);
    setLoading(true);
    const fetchHistory = async () => {
      const request = ++requestNumber;
      try {
        const path = "/messages/" + encodeURIComponent(user.sub) + "/" + encodeURIComponent(contactId);
        const { data } = await axiosInstance.get(path, { signal: controller.signal });
        if (!controller.signal.aborted && request === requestNumber) {
          setMessages(previous => reconcileMessages(data, previous));
        }
      } catch (error) {
        if (!controller.signal.aborted && error.response?.status !== 500) showModal(t("modal.error"), "Không thể tải lịch sử tin nhắn.", "Failed");
      }
    };
    refreshHistory.current = fetchHistory;
    void fetchHistory().finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => {
      controller.abort();
      refreshTimers.current.forEach(clearTimeout);
      refreshHistory.current = () => {};
    };
  }, [contactId, user?.sub, axiosInstance]);

  useEffect(() => {
    if (!user?.token) return;
    const client = Stomp.over(() => new SockJS(WEB_SOCKET_ENDPOINT));
    client.reconnectDelay = 3000;
    client.debug = () => {};
    stompClientRef.current = client;
    client.connect({ Authorization: "Bearer " + user.token }, () => {
      client.subscribe("/user/queue/messages", frame => {
        const message = JSON.parse(frame.body);
        if (message.senderId === contactId && message.recipientId === user.sub) refreshHistory.current();

      });
      refreshHistory.current();
    });
    return () => {
      stompClientRef.current = null;
      void client.deactivate();
    };
  }, [user?.token, user?.sub, contactId]);
  const pickImage = async () => {
    if (isPickingImage || sendInFlight.current) return;
    setIsPickingImage(true);

    try {
      const { granted } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!granted) {
        showModal(t("modal.error"), t("errors.mediaLibraryPermissionDenied"), "Failed");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [4, 4],
        quality: 0.5,
      });

      if (result.canceled) return;
      const { uri, fileSize, mimeType } = result.assets[0];
      const extension = uri.split("?")[0].match(/\.(\w+)$/)?.[1]?.toLowerCase();
      const type = imageTypeByExtension[extension] || mimeType?.toLowerCase();
      if (!CHAT_IMAGE_TYPES.includes(type)) {
        showModal(t("modal.error"), t("chatImage.unsupported"), "Failed");
        return;
      }
      if (fileSize > CHAT_IMAGE_MAX_BYTES) {
        showModal(t("modal.error"), t("errors.imageTooLarge"), "Failed");
        return;
      }
      setSelectedImage({ uri, type, name: `chat-image.${type === "image/jpeg" ? "jpg" : type.split("/")[1]}` });
    } catch (error) {
      showModal(t("modal.error"), errorMessage(error, t("chatImage.pickFailed")), "Failed");
    } finally {
      setIsPickingImage(false);
    }
  };

  const sendMessage = async () => {
    if (sendInFlight.current || !contactId || (!inputText.trim() && !selectedImage)) return;
    if (!stompClientRef.current?.connected) {
      showModal(t("modal.error"), t("chatImage.connectionLost"), "Failed");
      return;
    }

    sendInFlight.current = true;
    setIsSending(true);
    try {
      let content = selectedImage?.url || inputText;
      if (selectedImage && !selectedImage.url) {
        content = await uploadChatImage(axiosInstance, contactId, selectedImage);
        setSelectedImage({ ...selectedImage, url: content });
      }
      const client = stompClientRef.current;
      if (!client?.connected) throw new Error(t("chatImage.connectionLost"));

      const newMessage = {
        senderId: user.sub,
        recipientId: contactId,
        senderName: user.fullName,
        recipientName: contact.name,
        content,
        contentType: selectedImage ? "image" : "text",
        timestamp: localChatTime(),
      };
      client.send("/app/chat", {}, JSON.stringify(newMessage));
      setMessages(previous => [...previous, { ...newMessage, pending: true }]);
      syncAfterSend();
      if (selectedImage) setSelectedImage(null);
      else setInputText("");
    } catch (error) {
      showModal(t("modal.error"), errorMessage(error, t("chatImage.sendFailed")), "Failed");
    } finally {
      sendInFlight.current = false;
      setIsSending(false);
    }
  };

  const sendLike = () => {
    const client = stompClientRef.current;
    if (!client || !client.connected) {
      console.warn("No underlying stomp connection");
      return;
    }
    const timestamp = localChatTime();

    const likeMessage = {
      senderId: user?.sub,
      recipientId: contact.id,
      senderName: user.fullName,
      recipientName: contact.name,
      content: "👍",
      contentType: "text",
      timestamp: timestamp,
    };

    
    client.send("/app/chat", {}, JSON.stringify(likeMessage));
    setMessages(previous => [...previous, { ...likeMessage, pending: true }]);
    syncAfterSend();
  };

  const renderMessage = ({ item, index }) => {
    const messageDate = new Date(item.timestamp);
    const prevMessage = index > 0 ? messages[index - 1] : null;
    const prevMessageDate = prevMessage
      ? new Date(prevMessage.timestamp)
      : null;

    const showDate =
      !prevMessage ||
      messageDate.getDate() !== prevMessageDate.getDate() ||
      messageDate.getMonth() !== prevMessageDate.getMonth() ||
      messageDate.getFullYear() !== prevMessageDate.getFullYear();

    if (item.contentType === "image") {
      return (
        <>
          {showDate && (
            <View style={styles.dateContainer}>
              <Text style={styles.dateText}>
                {messageDate.toLocaleDateString("en-US", {
                  day: "2-digit",
                  month: "2-digit",
                  year: "numeric",
                })}
              </Text>
            </View>
          )}
          <View
            style={[
              styles.imageContainer,
              item.senderId === user?.sub
                ? styles.senderAlign
                : styles.receiverAlign,
            ]}
          >
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => {
                setSelectedImageUri(item.content);
                setModalVisible(true);
              }}
            >
              <Image
                source={mediaSource(item.content, user?.token)}
                style={styles.messageImage}
                resizeMode="contain"
              />
            </TouchableOpacity>
            <Text style={styles.messageTime}>
              {messageDate.toLocaleTimeString("en-US", {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </Text>
          </View>
        </>
      );
    } else {
      return (
        <>
          {showDate && (
            <View style={styles.dateContainer}>
              <Text style={styles.dateText}>
                {messageDate.toLocaleDateString("en-US", {
                  day: "2-digit",
                  month: "2-digit",
                  year: "numeric",
                })}
              </Text>
            </View>
          )}
          <View
            style={[
              styles.messageContainer,
              item.senderId === user?.sub ? styles.sender : styles.receiver,
            ]}
          >
            <Text style={styles.messageText}>{item.content}</Text>
            <Text style={styles.messageTime}>
              {messageDate.toLocaleTimeString("en-US", {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </Text>
          </View>
        </>
      );
    }
  };

  return (
    <SafeAreaView style={commonStyles.container}>
      <Header title={contact.name} />
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#68A7AD" />
          <Text style={{ marginTop: 10, fontFamily: "nunito-regular" }}>{t("loadingMessages")}</Text>
        </View>
      ) : (
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item, index) => `${item.timestamp}_${index}`}
          renderItem={renderMessage}
          style={styles.chatContainer}
          onContentSizeChange={() =>
            flatListRef.current?.scrollToEnd({ animated: true })
          }
          onLayout={() => flatListRef.current?.scrollToEnd({ animated: true })}
          keyboardShouldPersistTaps="handled"
        // inverted
        />
      )}
      <Modal
        animationType="fade"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalContainer}>
          <TouchableOpacity
            style={styles.closeButton}
            onPress={() => setModalVisible(false)}
          >
            <Text style={styles.closeButtonText}>X</Text>
          </TouchableOpacity>
          <Image
            source={mediaSource(selectedImageUri, user?.token)}
            style={styles.fullImage}
            resizeMode="contain"
          />
        </View>
      </Modal>
      {selectedImage && (
        <View style={styles.imagePreviewContainer}>
          <Text style={styles.imagePreviewText}>{t("selectedPhoto")}:</Text>
          <View style={styles.imagePreviewWrapper}>
            <Image
              source={{ uri: selectedImage.uri }}
              style={styles.imagePreview}
              resizeMode="contain" // Thay đổi để hiển thị ảnh đầy đủ
            />
            <TouchableOpacity
              style={styles.removeImageButton}
              onPress={() => setSelectedImage(null)}
              accessibilityRole="button"
              accessibilityLabel={t("chatImage.remove")}
              disabled={isSending}
            >
              <Text style={styles.removeImageButtonText}>x</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
      <View style={styles.inputContainer}>
        <TouchableOpacity onPress={pickImage} disabled={isPickingImage || isSending}
          accessibilityRole="button" accessibilityLabel={t("chatImage.attach")}>
          <Ionicons
            name="image"
            size={24}
            color={isPickingImage ? "gray" : "black"}
          />
        </TouchableOpacity>
        <TextInput
          style={styles.input}
          placeholder={t("enterMessage")}
          value={inputText}
          onChangeText={setInputText}
          editable={!isSending}
        />
        {inputText.trim() || selectedImage ? (
          <TouchableOpacity onPress={sendMessage} disabled={isSending}>
            {isSending ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="send" size={24} color="black" />
            )}
          </TouchableOpacity>
        ) : (
          <TouchableOpacity onPress={sendLike}>
            <AntDesign name="like1" size={24} color="black" />
          </TouchableOpacity>
        )}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 10,
    paddingLeft: 0,
    borderBottomWidth: 1.5,
    borderBottomColor: "#e0e0e0",
    paddingBottom: 20,
  },
  buttonContainer: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: "center",
    alignItems: "center",
  },
  buttonText: {
    fontSize: 16,
    color: "#000",
    fontFamily: "nunito-bold",
  },
  textContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  title: {
    color: "#000",
    fontSize: 20,
    fontFamily: "nunito-bold",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  messageContainer: {
    maxWidth: "75%",
    marginVertical: 5,
    paddingVertical: 12,
    paddingHorizontal: 15,
    borderRadius: 15,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 2.0,
    elevation: 3,
    marginBottom: 20,
  },
  sender: {
    alignSelf: "flex-end",
    backgroundColor: "#DCF8C6",
    marginRight: 10,
  },
  receiver: {
    alignSelf: "flex-start",
    backgroundColor: "#FFFFFF",
    marginLeft: 10,
  },
  messageText: {
    fontSize: 16,
    fontFamily: "nunito-regular"
  },
  messageTime: {
    fontSize: 12,
    color: "gray",
    marginTop: 5,
    alignSelf: "flex-end",
    fontFamily: "nunito-regular"
  },
  dateContainer: {
    alignItems: "center",
    marginVertical: 10,
  },
  dateText: {
    fontSize: 14,
    color: "gray",
    fontFamily: "nunito-regular"
  },
  imageContainer: {
    marginVertical: 5,
    alignItems: "flex-start", // hoặc "flex-end" nếu sender
  },
  senderAlign: {
    alignSelf: "flex-end",
    marginRight: 10,
  },
  receiverAlign: {
    alignSelf: "flex-start",
    marginLeft: 10,
  },
  messageImage: {
    width: 200,
    height: 200,
    borderRadius: 8,
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    padding: 10,
    marginTop: 20,
    borderTopWidth: 1,
    borderTopColor: "#E0E0E0",
    backgroundColor: "#F4EDE4",
  },
  input: {
    flex: 1,
    borderRadius: 25,
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#ddd",
    marginHorizontal: 10,
    fontFamily: "nunito-regular"
  },
  actionButton: {
    paddingHorizontal: 15,
    paddingVertical: 10,
    backgroundColor: "#68A7AD",
    borderRadius: 20,
  },
  actionButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontFamily: "nunito-bold",
  },
  imagePreviewContainer: {
    padding: 10,
  },
  imagePreviewText: {
    color: "#000",
    marginBottom: 4,
    fontFamily: "nunito-regular"
  },
  imagePreviewWrapper: {
    width: 100,
    height: 100,
    position: "relative",
  },
  imagePreview: {
    width: 100,
    height: 100,
    borderRadius: 8,
  },
  removeImageButton: {
    position: "absolute",
    top: -7,
    right: -7,
    backgroundColor: "#FF0000",
    borderRadius: "100%",
    height: 20,
    width: 20,
    justifyContent: "center",
    alignItems: "center",
  },
  removeImageButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontFamily: "nunito-bold",
  },
  chatContainer: {
    flex: 1,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.9)",
    justifyContent: "center",
    alignItems: "center",
  },
  fullImage: {
    width: "100%",
    height: "80%",
  },
  closeButton: {
    position: "absolute",
    top: 40,
    left: 20,
    borderRadius: 20,
    width: 40,
    height: 40,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 1,
  },
  closeButtonText: {
    color: "#FFFFFF",
    fontSize: 20,
    fontFamily: "nunito-bold",
  },
});

export default Message;
