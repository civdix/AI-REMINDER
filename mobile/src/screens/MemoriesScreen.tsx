import React, {useCallback, useState} from 'react';
import {Alert, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {PriorityChip, TagChip} from '../components/PriorityChip';
import {api} from '../services/api';
import {colors} from '../theme/colors';
import {MemoryItem} from '../types';

const TYPES = ['ALL', 'MEMORY', 'NOTE', 'TASK', 'REMINDER', 'EVENT'];

export const MemoriesScreen: React.FC = () => {
  const [filter, setFilter] = useState('ALL');
  const [items, setItems] = useState<MemoryItem[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const q = filter === 'ALL' ? '' : `?type=${filter}`;
      const res = await api.get<{items: MemoryItem[]}>(`/api/memories${q}`);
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

  const handleForget = async (id: string) => {
    await api.del(`/api/memories/${id}`);
    load();
  };

  return (
    <ScrollView
      style={{flex: 1, backgroundColor: colors.bg}}
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        {TYPES.map((t) => (
          <TouchableOpacity
            key={t}
            style={[styles.pill, filter === t && styles.pillActive]}
            onPress={() => setFilter(t)}>
            <Text style={[styles.pillText, filter === t && {color: '#fff'}]}>{t}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {items.map((m) => (
        <View key={m.id} style={styles.card}>
          <View style={styles.chipRow}>
            <TagChip label={m.type} />
            <PriorityChip priority={m.importance} />
            {m.is_encrypted ? <TagChip label="🔒 Encrypted" bg={colors.successSoft} fg="#047857" /> : null}
          </View>
          <Text style={styles.title}>{m.title}</Text>
          <Text style={styles.body}>{m.content}</Text>
          {m.source_context ? <Text style={styles.ctx}>Source: {m.source_context}</Text> : null}
          <TouchableOpacity style={styles.delBtn} onPress={() => handleForget(m.id)}>
            <Text style={{color: colors.danger, fontWeight: '700', fontSize: 12}}>Forget</Text>
          </TouchableOpacity>
        </View>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {padding: 16, gap: 12, paddingBottom: 32},
  filterRow: {gap: 8, paddingBottom: 4},
  pill: {paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border},
  pillActive: {backgroundColor: colors.primary, borderColor: colors.primary},
  pillText: {fontSize: 12, fontWeight: '700', color: colors.muted},
  card: {backgroundColor: colors.surface, borderRadius: 16, padding: 15, borderWidth: 1, borderColor: colors.border, gap: 6},
  chipRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  title: {fontSize: 15, fontWeight: '800', color: colors.text},
  body: {fontSize: 13, color: '#334155', lineHeight: 19},
  ctx: {backgroundColor: colors.primarySoft, padding: 8, borderRadius: 6, fontSize: 11, color: colors.text},
  delBtn: {alignSelf: 'flex-start', backgroundColor: colors.dangerSoft, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, marginTop: 4},
});
