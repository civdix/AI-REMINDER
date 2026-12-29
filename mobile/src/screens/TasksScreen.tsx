import React, {useCallback, useState} from 'react';
import {Alert, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {PriorityChip, TagChip} from '../components/PriorityChip';
import {api} from '../services/api';
import {colors} from '../theme/colors';
import {TaskItem} from '../types';

export const TasksScreen: React.FC = () => {
  const [filter, setFilter] = useState<'pending' | 'completed' | 'all'>('pending');
  const [items, setItems] = useState<TaskItem[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const q = filter === 'all' ? '' : `?status=${filter}`;
      const res = await api.get<{items: TaskItem[]}>(`/api/tasks${q}`);
      setItems(res.items || []);
    } catch (err: any) {
      Alert.alert('Error', err.message);
    } finally {
      setRefreshing(false);
    }
  }, [filter]);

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
      <View style={styles.filterRow}>
        {(['pending', 'completed', 'all'] as const).map((s) => (
          <TouchableOpacity key={s} style={[styles.pill, filter === s && styles.pillActive]} onPress={() => setFilter(s)}>
            <Text style={[styles.pillText, filter === s && {color: '#fff'}]}>{s.toUpperCase()}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {items.map((t) => (
        <View key={t.id} style={styles.card}>
          <View style={styles.chipRow}>
            <PriorityChip priority={t.priority} />
            {t.person_name ? <TagChip label={`👤 ${t.person_name}`} /> : null}
          </View>
          <Text style={[styles.title, t.status === 'completed' && {textDecorationLine: 'line-through', opacity: 0.6}]}>
            {t.title}
          </Text>
          {t.description ? <Text style={styles.sub}>{t.description}</Text> : null}
          <Text style={styles.meta}>Due: {t.due_date || 'Unscheduled'} {t.due_time || ''}</Text>
          {t.source_context ? <Text style={styles.ctx}>Source: {t.source_context}</Text> : null}
          <View style={styles.btnRow}>
            {t.status === 'pending' ? (
              <TouchableOpacity style={styles.okBtn} onPress={async () => { await api.post(`/api/tasks/${t.id}/complete`); load(); }}>
                <Text style={{color: '#fff', fontWeight: '700', fontSize: 12}}>✓ Done</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity style={styles.delBtn} onPress={async () => { await api.del(`/api/tasks/${t.id}`); load(); }}>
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
  filterRow: {flexDirection: 'row', gap: 8},
  pill: {paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border},
  pillActive: {backgroundColor: colors.primary, borderColor: colors.primary},
  pillText: {fontSize: 12, fontWeight: '700', color: colors.muted},
  card: {backgroundColor: colors.surface, borderRadius: 16, padding: 15, borderWidth: 1, borderColor: colors.border, gap: 6},
  chipRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  title: {fontSize: 15, fontWeight: '800', color: colors.text},
  sub: {fontSize: 13, color: '#334155'},
  meta: {fontSize: 12, color: colors.muted},
  ctx: {backgroundColor: colors.primarySoft, padding: 8, borderRadius: 6, fontSize: 11, color: colors.text},
  btnRow: {flexDirection: 'row', gap: 8, marginTop: 4},
  okBtn: {backgroundColor: colors.success, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8},
  delBtn: {backgroundColor: colors.dangerSoft, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8},
});
