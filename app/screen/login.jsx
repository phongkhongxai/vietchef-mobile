import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import * as SecureStore from 'expo-secure-store';
import { parse } from 'expo-linking';
import { openAuthSessionAsync } from 'expo-web-browser';
import { ActionButton, IconButton, StatePanel } from '../../components/VietChefUI';
import { PasswordInput } from '../../components/PasswordInput/passwordInput';
import { AuthContext } from '../../config/AuthContext';
import { API_ORIGIN } from '../../config/origin';
import { errorMessage } from '../../config/session';
import useActionCheckNetwork from '../../hooks/useAction';
import { colors, fonts, radius, space, uiStyles } from '../../theme';
import { commonStyles } from '../../style';

const googleAvailable = Platform.OS !== 'web' && API_ORIGIN.startsWith('https://');
const googleCallback = 'vietchef:///screen/google-callback';

export default function LoginScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { user, login, startGoogleLogin, loading } = useContext(AuthContext);
  const requireNetwork = useActionCheckNetwork();
  const submitted = useRef(false);
  const navigated = useRef(false);
  const [usernameOrEmail, setUsernameOrEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');

  const openAccount = useCallback(role => {
    if (navigated.current || !['ROLE_CUSTOMER', 'ROLE_CHEF'].includes(role)) return;
    navigated.current = true;
    router.replace(role === 'ROLE_CHEF' ? '/(chef)/home' : '/(tabs)/home');
  }, [router]);

  useEffect(() => {
    if (user?.token && !loading) openAccount(user.roleName);
  }, [user?.token, user?.roleName, loading, openAccount]);

  async function submit() {
    if (submitted.current) return;
    if (!usernameOrEmail.trim() || !password.trim()) {
      setError(t('errors.loginFailedMessage'));
      return;
    }
    submitted.current = true;
    setError('');
    setBusy('password');
    try {
      const expoToken = await SecureStore.getItemAsync('expoPushToken').catch(() => null);
      const result = await login(usernameOrEmail.trim(), password, expoToken);
      if (result?.roleName) openAccount(result.roleName);
      else setError(result?.error || t('loginFailed'));
    } catch (requestError) {
      setError(requestError.message || t('loginFailed'));
    } finally {
      submitted.current = false;
      setBusy(null);
    }
  }

  async function submitGoogle() {
    if (!googleAvailable || submitted.current) return;
    submitted.current = true;
    setError('');
    setBusy('google');
    try {
      const url = await startGoogleLogin();
      const result = await openAuthSessionAsync(url, googleCallback);
      // Android delivers the deep link to Expo Router. iOS returns it to the auth session.
      if (Platform.OS === 'ios' && result.type === 'success') {
        const state = parse(result.url).queryParams?.state;
        router.replace({ pathname: '/screen/google-callback', params: { state } });
      }
    } catch (requestError) {
      if ([404, 405, 503].includes(requestError.response?.status)) setError(t('googleSignIn.backendUnavailable'));
      else if (requestError.request || requestError.response) setError(errorMessage(requestError, t('googleSignIn.failed')));
      else setError(t('googleSignIn.failed'));
    } finally {
      submitted.current = false;
      setBusy(null);
    }
  }

  return (
    <SafeAreaView style={uiStyles.screen}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
          <IconButton icon="arrow-back" label={t('ui.back')} onPress={() => router.replace('/')} />
          <View style={styles.brand}>
            <Image source={require('../../assets/images/logo.png')} style={styles.logo} resizeMode="contain" accessible={false} />
            <Text accessibilityRole="header" style={uiStyles.title}>{t('login')}</Text>
          </View>
          <View style={styles.form}>
            <View>
              <Text style={styles.label}>{t('usernameOrEmail')}</Text>
              <TextInput accessibilityLabel={t('usernameOrEmail')} style={commonStyles.input}
                value={usernameOrEmail} onChangeText={setUsernameOrEmail}
                autoCapitalize="none" autoCorrect={false} autoComplete="username" keyboardType="email-address" />
            </View>
            <View>
              <Text style={styles.label}>{t('password')}</Text>
              <PasswordInput placeholder={t('password')} onPasswordChange={setPassword} />
              <Pressable accessibilityRole="button" onPress={() => router.push('/screen/forgot')} style={styles.linkAction}>
                <Text style={styles.link}>{t('forgot')}</Text>
              </Pressable>
            </View>
            {!!error && <StatePanel state="error" title={t('loginFailed')} description={error} />}
            <ActionButton label={t('login')} busy={busy === 'password'} disabled={busy === 'google'} onPress={() => requireNetwork(submit)} />
            {googleAvailable && <ActionButton secondary label={t('signInWithGoogle')} icon="logo-google"
              busy={busy === 'google'} disabled={busy === 'password'} onPress={() => requireNetwork(submitGoogle)} />}
            <ActionButton secondary label={t('signup')} disabled={!!busy} onPress={() => router.push('/screen/signup')} />
          </View>
          {!googleAvailable && <Text style={styles.google}>{t('signInWithGoogle')} · {t('ui.disabledFeature')}</Text>}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { alignItems: 'flex-start', padding: space.lg, gap: space.lg },
  brand: { alignSelf: 'stretch', alignItems: 'center', gap: space.sm },
  logo: { width: 84, height: 84, backgroundColor: colors.surface, borderRadius: radius.card },
  form: { ...uiStyles.surface, alignSelf: 'stretch', padding: space.lg, gap: space.sm },
  label: { ...uiStyles.body, fontFamily: fonts.bold },
  linkAction: { minHeight: 48, alignSelf: 'flex-end', justifyContent: 'center' },
  link: { fontFamily: fonts.bold, color: colors.brand },
  google: { ...uiStyles.caption, alignSelf: 'center', textAlign: 'center' },
});
