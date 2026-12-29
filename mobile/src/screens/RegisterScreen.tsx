import React, {useState} from 'react';
import {ActivityIndicator, Alert, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {useAuth} from '../context/AuthContext';
import {colors} from '../theme/colors';

export const RegisterScreen: React.FC<{navigation: any}> = ({navigation}) => {
  const {register} = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(true);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async () => {
    if (!name.trim() || !email.trim() || password.length < 6) {
      return Alert.alert('Invalid details', 'Enter name, valid email, and password (6+ chars).');
    }
    if (!consent) {
      return Alert.alert('Consent Required', 'Please accept the recording consent notice.');
    }
    setBusy(true);
    try {
      await register(name.trim(), email.trim(), password, consent);
    } catch (err: any) {
      Alert.alert('Registration Failed', err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Create Private Account</Text>
        <Text style={styles.sub}>Your memories stay private and encrypted by default.</Text>

        <Text style={styles.label}>Your Name</Text>
        <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="e.g. Shiv" placeholderTextColor={colors.muted} />

        <Text style={styles.label}>Email</Text>
        <TextInput style={styles.input} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="you@example.com" placeholderTextColor={colors.muted} />

        <Text style={styles.label}>Password</Text>
        <TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry placeholder="At least 6 characters" placeholderTextColor={colors.muted} />

        <View style={styles.consentRow}>
          <Switch value={consent} onValueChange={setConsent} trackColor={{true: colors.primary}} />
          <Text style={styles.consentText}>
            I understand AI REMINDER never records secretly and I will obtain consent where required when recording others.
          </Text>
        </View>

        <TouchableOpacity style={styles.btnPrimary} onPress={handleSubmit} disabled={busy}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Create Account</Text>}
        </TouchableOpacity>

        <TouchableOpacity style={styles.linkBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.linkText}>Already have an account? Sign In</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {flexGrow: 1, justifyContent: 'center', padding: 20, backgroundColor: colors.bg},
  card: {backgroundColor: colors.surface, borderRadius: 22, padding: 24, borderWidth: 1, borderColor: colors.border},
  title: {fontSize: 22, fontWeight: '800', color: colors.text},
  sub: {color: colors.muted, fontSize: 13, marginTop: 4, marginBottom: 12},
  label: {fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 6, marginTop: 10},
  input: {borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12, color: colors.text, backgroundColor: colors.surfaceAlt},
  consentRow: {flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16},
  consentText: {flex: 1, fontSize: 12, color: '#334155', lineHeight: 17},
  btnPrimary: {backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 20},
  btnText: {color: '#FFFFFF', fontWeight: '700', fontSize: 14},
  linkBtn: {alignItems: 'center', marginTop: 16},
  linkText: {color: colors.primary, fontWeight: '600', fontSize: 13},
});
