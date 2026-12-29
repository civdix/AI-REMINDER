import React, {useCallback, useState} from 'react';
import {Alert, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {api} from '../services/api';
import {colors} from '../theme/colors';
import {PersonProfile} from '../types';

export const PeopleScreen: React.FC = () => {
  const [items, setItems] = useState<PersonProfile[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get<{items: PersonProfile[]}>('/api/people');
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

  const handleForget = (p: PersonProfile) => {
    Alert.alert(
      `Forget ${p.name}?`,
      'This deletes memories, tasks, and events directly linked to this person.',
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Forget',
          style: 'destructive',
          onPress: async () => {
            await api.del(`/api/people/${p.id}/forget`);
            load();
          },
        },
      ],
    );
  };

  return (
    <ScrollView
      style={{flex: 1, backgroundColor: colors.bg}}
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}>
      {items.map((p) => (
        <View key={p.id} style={styles.card}>
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.name}>{p.name}</Text>
              <Text style={styles.role}>Role: {p.role}</Text>
            </View>
            <TouchableOpacity style={styles.forgetBtn} onPress={() => handleForget(p)}>
              <Text style={{color: colors.danger, fontWeight: '700', fontSize: 12}}>Forget</Text>
            </TouchableOpacity>
          </View>
          {p.important_facts?.length ? (
            <View style={styles.section}>
              <Text style={styles.secTitle}>Memory</Text>
              {p.important_facts.map((f, i) => <Text key={i} style={styles.bullet}>• {f}</Text>)}
            </View>
          ) : null}
          {p.pending_tasks?.length ? (
            <View style={styles.section}>
              <Text style={styles.secTitle}>Pending Tasks</Text>
              {p.pending_tasks.map((t) => <Text key={t.id} style={styles.bullet}>• {t.title}</Text>)}
            </View>
          ) : null}
          {p.upcoming_events?.length ? (
            <View style={styles.section}>
              <Text style={styles.secTitle}>Events</Text>
              {p.upcoming_events.map((e) => <Text key={e.id} style={styles.bullet}>• {e.title} ({e.event_date})</Text>)}
            </View>
          ) : null}
        </View>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {padding: 16, gap: 12, paddingBottom: 32},
  card: {backgroundColor: colors.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.border, gap: 8},
  rowBetween: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  name: {fontSize: 18, fontWeight: '800', color: colors.text},
  role: {fontSize: 12, color: colors.muted},
  forgetBtn: {backgroundColor: colors.dangerSoft, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8},
  section: {marginTop: 4},
  secTitle: {fontSize: 12, fontWeight: '800', color: colors.primary, marginBottom: 2},
  bullet: {fontSize: 13, color: '#334155', lineHeight: 19},
});
