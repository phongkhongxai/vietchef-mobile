import { useEffect, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActionButton, StatePanel } from '../../components/VietChefUI';
import { useAuth } from '../../config/AuthContext';
import { errorMessage } from '../../config/session';
import { uiStyles } from '../../theme';

export default function GoogleCallbackScreen() {
  const router = useRouter();
  const { state } = useLocalSearchParams();
  const { t } = useTranslation();
  const { user, completeGoogleLogin } = useAuth();
  const [error, setError] = useState(null);
  const role = user?.roleName;

  useEffect(() => {
    if (role) {
      router.replace(role === 'ROLE_CHEF' ? '/(chef)/home' : '/(tabs)/home');
      return;
    }

    let active = true;
    completeGoogleLogin(state).then(account => {
      if (active && !account) setError('expired');
    }).catch(requestError => {
      if (active) setError(requestError.response?.status === 410 ? 'expired' : requestError);
    });
    return () => { active = false; };
  }, [completeGoogleLogin, role, router, state]);

  return (
    <SafeAreaView style={[uiStyles.screen, { justifyContent: 'center', padding: 24 }]}>
      {error && !role ? (
        <>
          <StatePanel state="error" title={t('loginFailed')} description={error === 'expired'
            ? t('googleSignIn.expired') : errorMessage(error, t('googleSignIn.failed'))} />
          <ActionButton secondary label={t('ui.back')} onPress={() => router.replace('/screen/login')} />
        </>
      ) : <StatePanel state="loading" title={t('googleSignIn.completing')} />}
    </SafeAreaView>
  );
}
