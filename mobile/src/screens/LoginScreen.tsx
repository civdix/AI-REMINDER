import React, {useState} from 'react';
import {ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {useAuth} from '../context/AuthContext';
import {colors} from '../theme/colors';

export const LoginScreen: React.FC<{navigation: any}> = ({navigation}) => {
  const {login, demoLogin} = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      return Alert.alert('Missing fields', 'Enter email and password.');
    }
    setBusy(true);
    try {
      await login(email.trim(), password);
    } catch (err: any) {
      Alert.alert('Sign In Failed', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDemo = async () => {
    setBusy(true);
    try {
      await demoLogin();
    } catch (err: any) {
      Alert.alert('Demo Mode Error', `${err.message}\n\nMake sure the FastAPI backend is running and reachable.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{flex: 1, backgroundColor: colors.bg}} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.card}>
          <View style={styles.brandRow}>
            <View style={styles.logo}><Text style={{fontSize: 28}}>🧠</Text></View>
            <View>
              <Text style={styles.title}>AI REMINDER</Text>
              <Text style={styles.tagline}>You Talk. We Remember.</Text>
            </View>
          </View>

          <Text style={styles.label}>Email</Text>
          <TextInput style={styles.input} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="you@example.com" placeholderTextColor={colors.muted} />

          <Text style={styles.label}>Password</Text>
          <TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry placeholder="Enter password" placeholderTextColor={colors.muted} />

          <TouchableOpacity style={styles.btnPrimary} onPress={handleLogin} disabled={busy}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Sign In</Text>}
          </TouchableOpacity>

          <TouchableOpacity style={styles.btnDemo} onPress={handleDemo} disabled={busy}>
            <Text style={styles.btnText}>✨ Try Demo Mode (Teacher, Rahul, Agent)</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.linkBtn} onPress={() => navigation.navigate('Register')}>
            <Text style={styles.linkText}>New here? Create Private Account</Text>
          </TouchableOpacity>

          <Text style={styles.privacy}>🔒 Local-first & private. Zero ads. Zero data selling.</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {flexGrow: 1, justifyContent: 'center', padding: 20},
  card: {backgroundColor: colors.surface, borderRadius: 22, padding: 24, borderWidth: 1, borderColor: colors.border},
  brandRow: {flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 24},
  logo: {width: 54, height: 54, borderRadius: 16, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center'},
  title: {fontSize: 22, fontWeight: '800', color: colors.text},
  tagline: {fontSize: 13, fontWeight: '600', color: colors.primary, marginTop: 2},
  label: {fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 6, marginTop: 10},
  input: {borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12, color: colors.text, backgroundColor: colors.surfaceAlt},
  btnPrimary: {backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 18},
  btnDemo: {backgroundColor: colors.primaryDark, borderRadius: 12, paddingVertical: 13, alignItems: 'center', marginTop: 10},
  btnText: {color: '#FFFFFF', fontWeight: '700', fontSize: 14},
  linkBtn: {alignItems: 'center', marginTop: 16},
  linkText: {color: colors.primary, fontWeight: '600', fontSize: 13},
  privacy: {textAlign: 'center', color: colors.muted, fontSize: 11, marginTop: 18},
});
