import React, {useEffect, useState} from 'react';
import {Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {api} from '../services/api';
import {colors} from '../theme/colors';
import {SearchHit} from '../types';

interface Msg {
  role: 'user' | 'ai';
  text: string;
  sources?: SearchHit[];
}

const PRESETS = [
  'What do I need to do today?',
  'Agent ko call kyun karna tha?',
  'Mere teacher ne kya bola tha?',
  'Rahul se kya pending hai?',
  'school project',
];

export const AskMemoryScreen: React.FC<{route: any}> = ({route}) => {
  const [query, setQuery] = useState('');
  const [messages, setMessages] = useState<Msg[]>([]);
  const [searchQ, setSearchQ] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);

  const ask = async (q: string) => {
    const clean = q.trim();
    if (!clean) {
      return;
    }
    setMessages((prev) => [...prev, {role: 'user', text: clean}]);
    try {
      const res = await api.post<{answer: string; sources: SearchHit[]}>('/api/assistant/ask', {query: clean});
      setMessages((prev) => [...prev, {role: 'ai', text: res.answer, sources: res.sources || []}]);
    } catch (err: any) {
      Alert.alert('Error', err.message);
    }
  };

  useEffect(() => {
    if (route?.params?.preset) {
      ask(route.params.preset);
    }
  }, [route?.params?.preset]);

  const handleSemantic = async () => {
    if (!searchQ.trim()) {
      return;
    }
    const res = await api.get<{items: SearchHit[]}>(`/api/assistant/search?q=${encodeURIComponent(searchQ.trim())}`);
    setHits(res.items || []);
  };

  return (
    <ScrollView style={{flex: 1, backgroundColor: colors.bg}} contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>🧠 Ask My Memory</Text>
        <View style={styles.presetWrap}>
          {PRESETS.map((p) => (
            <TouchableOpacity key={p} style={styles.presetBtn} onPress={() => ask(p)}>
              <Text style={styles.presetText}>{p}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.chatBox}>
          {messages.map((m, i) => (
            <View key={i} style={[styles.bubble, m.role === 'user' ? styles.userBubble : styles.aiBubble]}>
              <Text style={[styles.bubbleText, m.role === 'user' && {color: '#fff'}]}>{m.text}</Text>
              {(m.sources || []).slice(0, 2).map((s) => (
                <View key={s.id} style={styles.srcBox}>
                  <Text style={styles.srcTitle}>{s.kind.toUpperCase()}: {s.title}</Text>
                  {s.source_context ? <Text style={styles.srcText}>{s.source_context}</Text> : null}
                </View>
              ))}
            </View>
          ))}
        </View>

        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            value={query}
            onChangeText={setQuery}
            placeholder="Ask in English, Hindi, or Hinglish..."
            placeholderTextColor={colors.muted}
            onSubmitEditing={() => { ask(query); setQuery(''); }}
          />
          <TouchableOpacity style={styles.sendBtn} onPress={() => { ask(query); setQuery(''); }}>
            <Text style={styles.sendText}>Ask</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>🔎 Semantic Search</Text>
        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            value={searchQ}
            onChangeText={setSearchQ}
            placeholder='Try "school project"...'
            placeholderTextColor={colors.muted}
            onSubmitEditing={handleSemantic}
          />
          <TouchableOpacity style={styles.softBtn} onPress={handleSemantic}>
            <Text style={styles.softText}>Find</Text>
          </TouchableOpacity>
        </View>
        {hits.map((h) => (
          <View key={h.id} style={styles.hitBox}>
            <Text style={styles.hitKind}>{h.kind.toUpperCase()} • match {h.score}</Text>
            <Text style={styles.hitTitle}>{h.title}</Text>
            <Text style={styles.hitSub}>{h.content}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {padding: 16, gap: 14, paddingBottom: 32},
  card: {backgroundColor: colors.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.border, gap: 10},
  title: {fontSize: 16, fontWeight: '800', color: colors.text},
  presetWrap: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  presetBtn: {backgroundColor: colors.primarySoft, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999},
  presetText: {color: colors.primary, fontSize: 11, fontWeight: '600'},
  chatBox: {gap: 10},
  bubble: {padding: 12, borderRadius: 14, maxWidth: '90%'},
  userBubble: {alignSelf: 'flex-end', backgroundColor: colors.primary},
  aiBubble: {alignSelf: 'flex-start', backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border},
  bubbleText: {fontSize: 13, lineHeight: 19, color: colors.text},
  srcBox: {marginTop: 8, backgroundColor: colors.primarySoft, padding: 8, borderRadius: 6, borderLeftWidth: 3, borderLeftColor: colors.primary},
  srcTitle: {fontSize: 11, fontWeight: '800', color: colors.primary},
  srcText: {fontSize: 11, color: '#334155', marginTop: 2},
  inputRow: {flexDirection: 'row', gap: 8},
  input: {flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10, color: colors.text, backgroundColor: colors.surfaceAlt, fontSize: 13},
  sendBtn: {backgroundColor: colors.primary, borderRadius: 10, paddingHorizontal: 16, justifyContent: 'center'},
  sendText: {color: '#fff', fontWeight: '700'},
  softBtn: {backgroundColor: colors.primarySoft, borderRadius: 10, paddingHorizontal: 14, justifyContent: 'center'},
  softText: {color: colors.primary, fontWeight: '700'},
  hitBox: {padding: 10, backgroundColor: colors.surfaceAlt, borderRadius: 10, borderWidth: 1, borderColor: colors.border},
  hitKind: {fontSize: 10, fontWeight: '800', color: colors.primary},
  hitTitle: {fontSize: 14, fontWeight: '700', color: colors.text, marginTop: 2},
  hitSub: {fontSize: 12, color: colors.muted, marginTop: 2},
});
