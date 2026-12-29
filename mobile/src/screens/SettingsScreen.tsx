import React, {useEffect, useState} from 'react';
import {Alert, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {useAuth} from '../context/AuthContext';
import {api} from '../services/api';
import {speechService} from '../services/speech';
import {DEFAULT_API_URL, storage} from '../services/storage';
import {colors} from '../theme/colors';

export const SettingsScreen: React.FC = () => {
  const {settings, refreshSettings, logout} = useAuth();
  const [apiUrl, setApiUrl] = useState(DEFAULT_API_URL);

  useEffect(() => {
    storage.getApiUrl().then(setApiUrl);
  }, []);

  const update = async (patch: Record<string, any>) => {
    await api.patch('/api/settings', patch);
    await refreshSettings();
  };

  const saveUrl = async () => {
    await storage.setApiUrl(apiUrl);
    Alert.alert('Saved', `Backend URL set to:\n${apiUrl}`);
  };

  return (
    <ScrollView style={{flex: 1, backgroundColor: colors.bg}} contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Backend Server URL</Text>
        <Text style={styles.sub}>
          Use http://10.0.2.2:8000 for Android Emulator, or your PC's Wi-Fi IP (e.g. http://192.168.1.10:8000) for a real phone.
        </Text>
        <TextInput style={styles.input} value={apiUrl} onChangeText={setApiUrl} autoCapitalize="none" placeholderTextColor={colors.muted} />
        <TouchableOpacity style={styles.primaryBtn} onPress={saveUrl}>
          <Text style={styles.btnWhite}>Save Server URL</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Voice &amp; Alarm Delivery</Text>
        <View style={styles.switchRow}>
          <Text style={styles.lbl}>Voice Reminders (TTS)</Text>
          <Switch value={settings?.voice_enabled ?? true} onValueChange={(v) => update({voice_enabled: v})} trackColor={{true: colors.primary}} />
        </View>
        <View style={styles.switchRow}>
          <Text style={styles.lbl}>Alarm Sound</Text>
          <Switch value={settings?.alarm_enabled ?? true} onValueChange={(v) => update({alarm_enabled: v})} trackColor={{true: colors.primary}} />
        </View>
        <TouchableOpacity
          style={styles.softBtn}
          onPress={() => speechService.speak('Shiv, your AI Reminder voice assistant is ready.', settings?.voice_lang || 'en-IN', settings?.voice_rate || 1.0)}>
          <Text style={styles.softText}>🔊 Test Voice Reminder</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.softBtn}
          onPress={async () => {
            await api.post('/api/settings/load-demo-data');
            Alert.alert('Demo Loaded', 'Sample conversations, tasks, and memories are ready.');
          }}>
          <Text style={styles.softText}>✨ Load Demo Data</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
        <Text style={styles.btnWhite}>Sign Out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {padding: 16, gap: 14, paddingBottom: 32},
  card: {backgroundColor: colors.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.border, gap: 10},
  title: {fontSize: 16, fontWeight: '800', color: colors.text},
  sub: {fontSize: 12, color: colors.muted, lineHeight: 17},
  input: {borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10, color: colors.text, backgroundColor: colors.surfaceAlt},
  switchRow: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6},
  lbl: {fontSize: 14, fontWeight: '700', color: colors.text},
  primaryBtn: {backgroundColor: colors.primary, paddingVertical: 12, borderRadius: 10, alignItems: 'center'},
  softBtn: {backgroundColor: colors.primarySoft, paddingVertical: 12, borderRadius: 10, alignItems: 'center'},
  softText: {color: colors.primary, fontWeight: '700', fontSize: 13},
  logoutBtn: {backgroundColor: colors.danger, paddingVertical: 13, borderRadius: 12, alignItems: 'center'},
  btnWhite: {color: '#fff', fontWeight: '700', fontSize: 14},
});
