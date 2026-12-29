import React, {useState} from 'react';
import {Alert, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {useAuth} from '../context/AuthContext';
import {api} from '../services/api';
import {colors} from '../theme/colors';

export const PrivacyScreen: React.FC = () => {
  const {settings, refreshSettings, lockApp} = useAuth();
  const [pin, setPin] = useState('');

  const update = async (patch: Record<string, any>) => {
    await api.patch('/api/settings', patch);
    await refreshSettings();
  };

  const handleSetPin = async () => {
    if (pin.length < 4) {
      return Alert.alert('Invalid PIN', 'Enter at least 4 digits.');
    }
    await update({new_pin: pin});
    setPin('');
    Alert.alert('PIN Saved', 'App lock is now enabled.');
  };

  const handleDeleteAll = () => {
    Alert.alert(
      'Delete All Data?',
      'This permanently deletes all conversations, memories, tasks, reminders, events, and people.',
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Delete Everything',
          style: 'destructive',
          onPress: async () => {
            await api.post('/api/privacy/delete-all', {confirm_phrase: 'DELETE'});
            Alert.alert('Deleted', 'All personal data has been erased.');
          },
        },
      ],
    );
  };

  return (
    <ScrollView style={{flex: 1, backgroundColor: colors.bg}} contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>🛡️ Privacy Center</Text>

        <View style={styles.switchRow}>
          <View style={{flex: 1}}>
            <Text style={styles.lbl}>Encrypt Local Data</Text>
            <Text style={styles.sub}>Fernet encryption for transcripts & memories.</Text>
          </View>
          <Switch value={settings?.encrypt_local_data ?? true} onValueChange={(v) => update({encrypt_local_data: v})} trackColor={{true: colors.primary}} />
        </View>

        <View style={styles.switchRow}>
          <View style={{flex: 1}}>
            <Text style={styles.lbl}>Audio Auto-Delete</Text>
            <Text style={styles.sub}>Never keep raw audio permanently.</Text>
          </View>
          <Switch value={settings?.audio_auto_delete ?? true} onValueChange={(v) => update({audio_auto_delete: v})} trackColor={{true: colors.primary}} />
        </View>

        <View style={styles.switchRow}>
          <View style={{flex: 1}}>
            <Text style={styles.lbl}>Cloud Sync</Text>
            <Text style={styles.sub}>Disabled by default for privacy.</Text>
          </View>
          <Switch value={settings?.cloud_sync_enabled ?? false} onValueChange={(v) => update({cloud_sync_enabled: v})} trackColor={{true: colors.primary}} />
        </View>

        <View style={styles.switchRow}>
          <View style={{flex: 1}}>
            <Text style={styles.lbl}>AI Cloud Processing (Consent)</Text>
            <Text style={styles.sub}>Leave OFF for 100% local processing.</Text>
          </View>
          <Switch value={settings?.ai_cloud_processing ?? false} onValueChange={(v) => update({ai_cloud_processing: v})} trackColor={{true: colors.primary}} />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>🔒 App Lock PIN</Text>
        <View style={styles.pinRow}>
          <TextInput
            style={styles.input}
            value={pin}
            onChangeText={setPin}
            secureTextEntry
            keyboardType="number-pad"
            placeholder="New PIN (4+ digits)"
            placeholderTextColor={colors.muted}
          />
          <TouchableOpacity style={styles.primaryBtn} onPress={handleSetPin}>
            <Text style={styles.btnWhite}>Save</Text>
          </TouchableOpacity>
        </View>
        {settings?.has_pin ? (
          <View style={styles.btnRow}>
            <TouchableOpacity style={styles.softBtn} onPress={lockApp}>
              <Text style={styles.softText}>Lock Now</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.delBtn} onPress={() => update({clear_pin: true})}>
              <Text style={{color: colors.danger, fontWeight: '700', fontSize: 12}}>Disable PIN</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Data Rights</Text>
        <TouchableOpacity
          style={styles.softBtn}
          onPress={async () => {
            const data = await api.get<any>('/api/privacy/export');
            Alert.alert('Export Ready', `Memories: ${data.memories.length}, Tasks: ${data.tasks.length}, Reminders: ${data.reminders.length}`);
          }}>
          <Text style={styles.softText}>Check Data Export Summary</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.dangerBtn} onPress={handleDeleteAll}>
          <Text style={styles.btnWhite}>⚠ Delete All Data (Forget Everything)</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {padding: 16, gap: 14, paddingBottom: 32},
  card: {backgroundColor: colors.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.border, gap: 12},
  title: {fontSize: 16, fontWeight: '800', color: colors.text},
  switchRow: {flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.border},
  lbl: {fontSize: 14, fontWeight: '700', color: colors.text},
  sub: {fontSize: 11, color: colors.muted, marginTop: 2},
  pinRow: {flexDirection: 'row', gap: 8},
  input: {flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10, color: colors.text, backgroundColor: colors.surfaceAlt},
  primaryBtn: {backgroundColor: colors.primary, paddingHorizontal: 16, borderRadius: 10, justifyContent: 'center'},
  softBtn: {backgroundColor: colors.primarySoft, paddingHorizontal: 14, paddingVertical: 11, borderRadius: 10, alignItems: 'center'},
  softText: {color: colors.primary, fontWeight: '700', fontSize: 13},
  delBtn: {backgroundColor: colors.dangerSoft, paddingHorizontal: 14, paddingVertical: 11, borderRadius: 10, alignItems: 'center'},
  dangerBtn: {backgroundColor: colors.danger, paddingVertical: 13, borderRadius: 10, alignItems: 'center'},
  btnRow: {flexDirection: 'row', gap: 10},
  btnWhite: {color: '#fff', fontWeight: '700', fontSize: 13},
});
