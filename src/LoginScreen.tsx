import React, { useState } from 'react';
import {
  Alert,
  Image,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  GoogleSignin,
  isSuccessResponse,
} from '@react-native-google-signin/google-signin';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
} from '@react-native-firebase/auth';

const WEB_CLIENT_ID =
  '764684798203-t93up6k1ba8kf1nlemeho17mm9t6pq09.apps.googleusercontent.com';

GoogleSignin.configure({ webClientId: WEB_CLIENT_ID });

function LoginScreen() {
  const [busy, setBusy] = useState(false);
  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [login, setLogin] = useState({
    email: '',
    password: '',
  });

  async function handleEmailAuth() {
    if (busy) return;

    const trimmedEmail = login.email.trim();
    if (!trimmedEmail || !login.password) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập đầy đủ Email và Password.');
      return;
    }

    setBusy(true);
    try {
      if (isRegisterMode) {
        await createUserWithEmailAndPassword(
          getAuth(),
          trimmedEmail,
          login.password,
        );
      } else {
        await signInWithEmailAndPassword(
          getAuth(),
          trimmedEmail,
          login.password,
        );
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.log(error);
      Alert.alert(isRegisterMode ? 'Lỗi đăng ký' : 'Lỗi đăng nhập', message);
    } finally {
      setBusy(false);
    }
  }

  async function handleForgotPassword() {
    const trimmedEmail = login.email.trim();
    if (!trimmedEmail) {
      Alert.alert('Nhập Email', 'Vui lòng nhập email để đặt lại mật khẩu.');
      return;
    }
    try {
      await sendPasswordResetEmail(getAuth(), trimmedEmail);
      Alert.alert('Thành công', 'Đã gửi email đặt lại mật khẩu!');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      Alert.alert('Lỗi', message);
    }
  }

  async function handleGoogleLogin() {
    if (busy) return;
    setBusy(true);
    try {
      await GoogleSignin.hasPlayServices({
        showPlayServicesUpdateDialog: true,
      });
      const response = await GoogleSignin.signIn();
      if (!isSuccessResponse(response)) {
        return;
      }
      const idToken = response.data.idToken;
      if (!idToken) {
        throw new Error(
          'Không lấy được Google ID Token. Kiểm tra lại WEB_CLIENT_ID.',
        );
      }
      const credential = GoogleAuthProvider.credential(idToken);
      await signInWithCredential(getAuth(), credential);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.log(error);
      Alert.alert('Lỗi Google Sign-In', message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <View
        style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 25 }}
      >
        <View
          style={{
            flex: 1,
            justifyContent: 'center',
            alignItems: 'center',
            gap: 15,
          }}
        >
          <Text style={{ fontSize: 30, fontWeight: '900' }}>
            {isRegisterMode ? 'Create Account' : 'Welcome'}
          </Text>
          <Text style={{ fontSize: 18 }}>Taking-Note</Text>
        </View>

        <View style={{ flex: 1, gap: 20, marginBottom: 50 }}>
          <TextInput
            placeholder="Email"
            placeholderTextColor={'#6e6e6e'}
            autoCapitalize="none"
            keyboardType="email-address"
            style={{
              paddingHorizontal: 15,
              paddingVertical: 18,
              backgroundColor: '#dfdfdf',
              borderRadius: 15,
              fontSize: 15,
              fontWeight: '600',
            }}
            value={login.email}
            onChangeText={text => setLogin({ ...login, email: text })}
          />
          <TextInput
            placeholder="Password (tối thiểu 6 ký tự)"
            placeholderTextColor={'#6e6e6e'}
            secureTextEntry
            style={{
              paddingHorizontal: 15,
              paddingVertical: 18,
              backgroundColor: '#dfdfdf',
              borderRadius: 15,
              fontSize: 15,
              fontWeight: '600',
            }}
            value={login.password}
            onChangeText={text => setLogin({ ...login, password: text })}
          />

          {!isRegisterMode && (
            <View>
              <TouchableOpacity
                onPress={handleForgotPassword}
                style={{ alignSelf: 'flex-end' }}
              >
                <Text style={{ fontWeight: '600' }}>Forgot Password ?</Text>
              </TouchableOpacity>
            </View>
          )}

          <TouchableOpacity
            disabled={busy}
            style={{
              width: '100%',
              backgroundColor: busy ? '#ccc' : 'rgb(221, 124, 213)',
              alignItems: 'center',
              paddingVertical: 15,
              borderRadius: 15,
            }}
            onPress={handleEmailAuth}
          >
            <Text style={{ color: 'white', fontWeight: '600', fontSize: 22 }}>
              {busy
                ? 'Please wait...'
                : isRegisterMode
                ? 'Register'
                : 'Sign In'}
            </Text>
          </TouchableOpacity>

          <View style={{ flexDirection: 'row', justifyContent: 'center' }}>
            <Text
              style={{ fontWeight: '600', color: '#222', alignItems: 'center' }}
            >
              {isRegisterMode
                ? 'Already have an account?'
                : "Don't have an account?"}
            </Text>
            <TouchableOpacity
              onPress={() => setIsRegisterMode(!isRegisterMode)}
              style={{
                borderBottomWidth: 1,
                borderBottomColor: '#444',
                alignSelf: 'flex-start', 
                marginLeft: 4, 
              }}
            >
              <Text
                style={{
                  fontWeight: '600',
                  color: '#444',
                }}
              >
                {isRegisterMode ? ' Sign In' : ' Register'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={{ flex: 1, alignItems: 'center', gap: 15 }}>
          <View>
            <Text>Or Continue With</Text>
          </View>
          <View>
            <TouchableOpacity onPress={handleGoogleLogin} disabled={busy}>
              <Image
                source={require('../assets/googleicon.png')}
                style={{ width: 50, height: 50 }}
              />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

export default LoginScreen;
