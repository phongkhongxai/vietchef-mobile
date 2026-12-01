import { ActionButton } from "../../components/VietChefUI";
import { colors } from "../../theme";
import { View, Text, TextInput, TouchableOpacity, ScrollView, Linking } from 'react-native';
import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { commonStyles } from '../../style';
import Header from '../../components/header';
import axios from 'axios';
import { useCommonNoification } from '../../context/commonNoti';
import useAxiosBase from '../../config/AXIOS_BASE';
import { t } from 'i18next';
export default function SignUpScreen() {
    const [phone, setPhone] = useState('');
    const [password,setPassword]=useState('');
    const [confirmPassword,setConfirmPassword]=useState('');
    const [dob,setDob]=useState('');
    const [gender,setGender]=useState('');
    const [mail, setMail] = useState('');
    const [fullName, setFullName] = useState('');
    const [username, setUsername] = useState('');
    const router = useRouter();
    const { showModal } = useCommonNoification();
    const [agreeTerms, setAgreeTerms] = useState(false);
    const axiosInstanceBase = useAxiosBase();
    const [loading, setLoading] = useState(false);
    const [errors, setErrors] = useState({});


    const handleSignUp = async () => {
        const currentErrors = {};
        if (!username || username.trim() === "")
            currentErrors.username = "Username is required";

        if (!fullName.trim())
            currentErrors.fullName = "Full name is required";

        if (!phone.trim()) {
            currentErrors.phone = "Phone is required";
        } else if (!/^0\d{9}$/.test(phone)) {
            currentErrors.phone =
                "Phone must start with 0 and be exactly 10 digits";
        }

        if (!mail || mail.trim() === "") {
            currentErrors.email = "Email is required";
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
            currentErrors.email = "Invalid email format";
        }
        if (password.length < 6 || password !== confirmPassword) currentErrors.password = 'Mật khẩu phải có ít nhất 6 ký tự và khớp xác nhận';
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || Number.isNaN(Date.parse(dob))) currentErrors.dob = 'Ngày sinh cần có dạng YYYY-MM-DD';
        if (!['Male','Female','Other'].includes(gender)) currentErrors.gender = 'Chọn giới tính';
        if (!agreeTerms) currentErrors.terms = 'Vui lòng đồng ý điều khoản';
        if (Object.keys(currentErrors).length > 0) {
            setErrors(currentErrors);

            return;
        }
        setLoading(true);
        try {
            const signUpPayload = {
                username: username.trim(),
                email: mail.trim(),
                fullName: fullName.trim(),
                dob,
                gender,
                password,
                phone: phone.trim(),
            };
            const response = await axiosInstanceBase.post('/register', signUpPayload);
            if (response.status === 201) {
                router.push({
                    pathname: "screen/verify",
                    params: { username, fullName, phone, mail, mode: "register" }
                });
            }

        } catch (error) {
            if (axios.isCancel(error)) {
                return;
            }
            // showModal(t("modal.error"), "Có lỗi xảy ra trong quá trình đăng ký.", "Failed".failed"));
            showModal(t("modal.error"), error.response?.data?.message || "Không thể đăng ký", "Failed");
        } finally { setLoading(false); }
    };

    return (

        <ScrollView style={commonStyles.container}>
            <Header title={t("register")} />
            <View style={commonStyles.containerContent}>
                <Text style={{ fontSize: 18, fontFamily: "nunito-bold" }}> {t("pleasure")}</Text>
                <Text style={{ fontSize: 16, marginTop: 10, marginBottom: 20, fontFamily: "nunito-regular" }}> {t("createAccount")}</Text>

                <Text style={commonStyles.labelInput}>{t("username")}</Text>
                <TextInput
                    style={commonStyles.input}
                    placeholder={t("username")}
                    value={username}
                    onChangeText={(text) => {
                        setUsername(text);
                        if (errors.username && text.trim() !== "") {
                            setErrors((prev) => ({ ...prev, username: null }));
                        }
                    }} />
                {errors.username && (
                    <Text style={{ color: "red", fontSize: 12 }}>{errors.username}</Text>
                )}
                <Text style={commonStyles.labelInput}>{t("fullName")}</Text>
                <TextInput
                    style={[commonStyles.input, { fontFamily: "nunito-regular" }]}
                    placeholder={t("fullName")}
                    value={fullName}
                    onChangeText={(text) => {
                        setFullName(text);
                        if (errors.fullName && text.trim() !== "") {
                            setErrors((prev) => ({ ...prev, fullName: null }));
                        }
                    }}
                />
                {errors.fullName && (
                    <Text style={{ color: "red", fontSize: 12 }}>{errors.fullName}</Text>
                )}
                <Text style={commonStyles.labelInput}>{t("phone")}</Text>
                <TextInput
                    style={[commonStyles.input, { fontFamily: "nunito-regular" }]}
                    placeholder="03730xxxxx"
                    keyboardType="numeric"
                    value={phone}
                    onChangeText={(text) => {
                        setPhone(text);
                        if (errors.phone && text.trim() !== "") {
                            setErrors((prev) => ({ ...prev, phone: null }));
                        }
                    }}
                />
                {errors.phone && (
                    <Text style={{ color: "red", fontSize: 12 }}>{errors.phone}</Text>
                )}
                <Text style={commonStyles.labelInput}>{t("mailAddress")}</Text>
                <TextInput
                    style={[commonStyles.input, { fontFamily: "nunito-regular" }]}
                    placeholder="xxx@gmail.com"
                    keyboardType="email-address"
                    value={mail}
                    onChangeText={(text) => {
                        setMail(text);
                        if (errors.email && text.trim() !== "") {
                            setErrors((prev) => ({ ...prev, mail: null }));
                        }
                    }}
                />
                {errors.email && (
                    <Text style={{ color: "red", fontSize: 12, fontFamily: "nunito-regular" }}>{errors.email}</Text>
                )}
                <Text style={commonStyles.labelInput}>{t("password")}</Text><TextInput style={commonStyles.input} value={password} onChangeText={setPassword} secureTextEntry />
                <Text style={commonStyles.labelInput}>{t("ui.confirmPassword")}</Text><TextInput style={commonStyles.input} value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry />
                {errors.password && <Text>{errors.password}</Text>}
                <Text style={commonStyles.labelInput}>{t("ui.dateOfBirth")}</Text><TextInput style={commonStyles.input} value={dob} onChangeText={setDob} placeholder="YYYY-MM-DD" />{errors.dob && <Text>{errors.dob}</Text>}
                <Text style={commonStyles.labelInput}>{t("ui.gender")}</Text><View style={{flexDirection:'row'}}>{[['Male',t('ui.male')],['Female',t('ui.female')],['Other',t('ui.other')]].map(([value,label])=><TouchableOpacity key={value} accessibilityRole="radio" accessibilityState={{checked: gender === value}} onPress={()=>setGender(value)} style={{padding: 12, minHeight: 48, backgroundColor: gender === value ? colors.brandSoft : colors.surface, borderRadius: 10}}><Text>{gender===value?'✓ ':''}{label}</Text></TouchableOpacity>)}</View>{errors.gender && <Text>{errors.gender}</Text>}{errors.terms && <Text>{errors.terms}</Text>}
                <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: 10 }}>
                    <TouchableOpacity onPress={() => setAgreeTerms(!agreeTerms)} style={{
                        width: 24,
                        height: 24,
                        borderRadius: 4,
                        borderWidth: 1,
                        borderColor: '#333',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginRight: 10,
                    }}>
                        {agreeTerms && (
                            <View style={{
                                width: 12,
                                height: 12,
                                backgroundColor: '#333',
                                borderRadius: 2,
                            }} />
                        )}
                    </TouchableOpacity>
                    <Text style={{ flex: 1 }}>
                        {t("termsAgreement")}{' '}
                        <Text
                            style={{ color: '#007AFF', textDecorationLine: 'underline', fontFamily: 'nunito-regular' }}
                            onPress={() => {
                                Linking.openURL('https://www.termsfeed.com/live/34c3495d-1cd2-4b4c-95f2-cf216da991ed');
                            }}
                        >
                            {t("termsLink")}
                        </Text>
                    </Text>
                </View>

                <ActionButton label={t("next")} busy={loading} onPress={handleSignUp} />
            </View>
        </ScrollView>
    );
}
