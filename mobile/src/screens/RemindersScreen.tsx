import React, {useCallback, useState} from 'react';
import {Alert, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {PriorityChip, TagChip} from '../components/PriorityChip';
import {useAuth} from '../context/AuthContext';
import {api} from '../services/api';
import {mobileNotifications} from '../services/notifications';
import {colors} from '../theme/colors';
import {Reminder} from '../types';

export const RemindersScreen: React.FC = () => {
  const {openTriggerModal} = useAuth();
  const [items, setItems] = useState<Reminder[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get<{items: Reminder[]}>('/api/reminders');
      setItems(res.items || []);
    } catch (err: any) {
      Alert.alert('Error', err.message);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const syncAllToAndroidAlarms = async () => {
    const active = items.filter((r) => r.status === 'scheduled' || r.status === 'snoozed');
    for (const r of active) {
      await mobileNotifications.scheduleAt(r.id, r.title, r.message, r.scheduled_at);
    }
    Alert.alert('Scheduled', `Synced ${active.length} reminder(s) with Android notification scheduler.`);
  };

  const handleDone = async (id: string) => {
    await api.post(`/api/reminders/${id}/done`);
    load();
  };

  const handleDelete = async (id: string) => {
    await api.del(`/api/reminders/${id}`);
    load();
  };

  return (
    <ScrollView
      style={{flex: 1, backgroundColor: colors.bg}}
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}>
      <View style={styles.topRow}>
        <Text style={styles.heading}>Reminders ({items.length})</Text>
        <TouchableOpacity style={styles.syncBtn} onPress={syncAllToAndroidAlarms}>
          <Text style={styles.syncText}>Sync Alarms</Text>
        </TouchableOpacity>
      </View>

      {items.map((r) => (
        <View key={r.id} style={styles.card}>
          <View style={styles.chipRow}>
            <PriorityChip priority={r.priority} />
            <TagChip label={r.notification_type} />
            <TagChip label={r.status} bg="#F1F5F9" fg="#334155" />
          </View>
          <Text style={styles.title}>{r.title}</Text>
          <Text style={styles.msg}>{r.message}</Text>
          <Text style={styles.meta}>⏰ {new Date(r.scheduled_at).toLocaleString()}</Text>
          {r.escalation_prompt ? <Text style={styles.warn}>{r.escalation_prompt}</Text> : null}
          {r.source_context ? <Text style={styles.ctx}>Source: {r.source_context}</Text> : null}
          <View style={styles.btnRow}>
            <TouchableOpacity style={styles.softBtn} onPress={() => openTriggerModal(r)}>
              <Text style={styles.softText}>🔊 Trigger</Text>
            </TouchableOpacity>
            {r.status !== 'completed' && r.status !== 'cancelled' ? (
              <TouchableOpacity style={styles.okBtn} onPress={() => handleDone(r.id)}>
                <Text style={{color: '#fff', fontWeight: '700', fontSize: 12}}>✓ Done</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity style={styles.delBtn} onPress={() => handleDelete(r.id)}>
              <Text style={{color: colors.danger, fontWeight: '700', fontSize: 12}}>Delete</Text>
            </TouchableOpacity>
          </View>
        </View>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {padding: 16, gap: 12, paddingBottom: 32},
  topRow: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  heading: {fontSize: 18, fontWeight: '800', color: colors.text},
  syncBtn: {backgroundColor: colors.primarySoft, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10},
  syncText: {color: colors.primary, fontWeight: '700', fontSize: 12},
  card: {backgroundColor: colors.surface, borderRadius: 16, padding: 15, borderWidth: 1, borderColor: colors.border, gap: 6},
  chipRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  title: {fontSize: 15, fontWeight: '800', color: colors.text, marginTop: 2},
  msg: {fontSize: 13, color: '#334155'},
  meta: {fontSize: 12, color: colors.muted},
  warn: {backgroundColor: colors.warnSoft, color: '#92400E', padding: 8, borderRadius: 8, fontSize: 12},
  ctx: {backgroundColor: colors.primarySoft, color: colors.text, padding: 8, borderRadius: 6, fontSize: 11},
  btnRow: {flexDirection: 'row', gap: 8, marginTop: 6},
  softBtn: {backgroundColor: colors.primarySoft, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8},
  softText: {color: colors.primary, fontWeight: '700', fontSize: 12},
  okBtn: {backgroundColor: colors.success, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8},
  delBtn: {backgroundColor: colors.dangerSoft, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8},
});
