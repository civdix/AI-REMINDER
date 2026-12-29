import React, {useCallback, useState} from 'react';
import {Alert, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {api} from '../services/api';
import {colors} from '../theme/colors';
import {EventItem} from '../types';

export const CalendarScreen: React.FC = () => {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get<{items: EventItem[]}>('/api/events');
      setEvents(res.items || []);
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

  return (
    <ScrollView
      style={{flex: 1, backgroundColor: colors.bg}}
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}>
      <Text style={styles.heading}>Upcoming Events &amp; Birthdays</Text>
      {events.map((e) => (
        <View key={e.id} style={styles.card}>
          <Text style={styles.title}>{e.event_type === 'birthday' ? '🎂 ' : '📅 '}{e.title}</Text>
          <Text style={styles.meta}>{e.event_date} {e.event_time || ''} • {e.event_type}</Text>
          {e.description ? <Text style={styles.body}>{e.description}</Text> : null}
          <View style={styles.btnRow}>
            {e.suggest_reminder ? (
              <TouchableOpacity
                style={styles.softBtn}
                onPress={async () => {
                  await api.post(`/api/events/${e.id}/create-reminder`);
                  Alert.alert('Done', 'Reminder scheduled for this event.');
                  load();
                }}>
                <Text style={styles.softText}>Add Reminder</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity style={styles.delBtn} onPress={async () => { await api.del(`/api/events/${e.id}`); load(); }}>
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
  heading: {fontSize: 18, fontWeight: '800', color: colors.text},
  card: {backgroundColor: colors.surface, borderRadius: 16, padding: 15, borderWidth: 1, borderColor: colors.border, gap: 6},
  title: {fontSize: 15, fontWeight: '800', color: colors.text},
  meta: {fontSize: 12, color: colors.muted},
  body: {fontSize: 13, color: '#334155'},
  btnRow: {flexDirection: 'row', gap: 8, marginTop: 4},
  softBtn: {backgroundColor: colors.primarySoft, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8},
  softText: {color: colors.primary, fontWeight: '700', fontSize: 12},
  delBtn: {backgroundColor: colors.dangerSoft, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8},
});
