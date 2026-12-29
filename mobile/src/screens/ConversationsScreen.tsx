import React, {useCallback, useState} from 'react';
import {Alert, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {TagChip} from '../components/PriorityChip';
import {api} from '../services/api';
import {colors} from '../theme/colors';
import {ConversationItem} from '../types';

export const ConversationsScreen: React.FC = () => {
  const [items, setItems] = useState<ConversationItem[]>([]);
  const [selected, setSelected] = useState<ConversationItem | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get<{items: ConversationItem[]}>('/api/conversations');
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

  const openDetail = async (id: string) => {
    const detail = await api.get<ConversationItem>(`/api/conversations/${id}`);
    setSelected(detail);
  };

  if (selected) {
    return (
      <ScrollView style={{flex: 1, backgroundColor: colors.bg}} contentContainerStyle={styles.container}>
        <TouchableOpacity style={styles.backBtn} onPress={() => setSelected(null)}>
          <Text style={styles.backText}>← Back to History</Text>
        </TouchableOpacity>
        <View style={styles.card}>
          <Text style={styles.title}>{selected.title}</Text>
          <Text style={styles.meta}>
            {new Date(selected.recorded_at).toLocaleString()} • AI: {selected.processing_provider} • Audio kept: {selected.audio_retained ? 'Yes' : 'No'}
          </Text>
          <Text style={styles.body}>{selected.summary}</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.secTitle}>Transcript</Text>
          {(selected.transcripts || []).map((t) => (
            <View key={t.id} style={styles.lineBox}>
              <Text style={styles.speaker}>{t.speaker} {t.is_encrypted ? '🔒' : ''}</Text>
              <Text style={styles.body}>{t.text}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={{flex: 1, backgroundColor: colors.bg}}
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}>
      {items.map((c) => (
        <TouchableOpacity key={c.id} style={styles.card} onPress={() => openDetail(c.id)}>
          <Text style={styles.title}>{c.title}</Text>
          <Text style={styles.meta}>{new Date(c.recorded_at).toLocaleString()} • {c.source_type}</Text>
          {c.summary ? <Text style={styles.body}>{c.summary}</Text> : null}
          <View style={styles.chipRow}>
            {(c.analysis_metadata?.detected_tags || []).map((t, i) => <TagChip key={`${t}-${i}`} label={t} />)}
          </View>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {padding: 16, gap: 12, paddingBottom: 32},
  card: {backgroundColor: colors.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.border, gap: 6},
  title: {fontSize: 15, fontWeight: '800', color: colors.text},
  meta: {fontSize: 11, color: colors.muted},
  body: {fontSize: 13, color: '#334155', lineHeight: 19},
  chipRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4},
  backBtn: {alignSelf: 'flex-start', paddingVertical: 6},
  backText: {color: colors.primary, fontWeight: '700'},
  secTitle: {fontSize: 14, fontWeight: '800', color: colors.text},
  lineBox: {backgroundColor: colors.surfaceAlt, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.border},
  speaker: {fontSize: 11, fontWeight: '800', color: colors.primary},
});
