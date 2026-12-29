import React, {useCallback, useEffect, useState} from 'react';
import {Alert, RefreshControl, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {PriorityChip} from '../components/PriorityChip';
import {useAuth} from '../context/AuthContext';
import {api} from '../services/api';
import {backgroundListening} from '../services/backgroundListening';
import {colors} from '../theme/colors';
import {DashboardData} from '../types';

export const DashboardScreen: React.FC<{navigation: any}> = ({navigation}) => {
  const {user, settings, openTriggerModal, setRecordingState} = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [quickText, setQuickText] = useState('');
  const [bgRunning, setBgRunning] = useState(false);
  const [bgLast, setBgLast] = useState('');
  const [bgDetected, setBgDetected] = useState(0);

  const load = useCallback(async () => {
    try {
      const [d, st] = await Promise.all([
        api.get<DashboardData>('/api/assistant/dashboard'),
        backgroundListening.getStatus(),
      ]);
      setData(d);
      setBgRunning(st.running);
      setBgLast(st.lastTranscript || '');
      setBgDetected(st.detectedCount || 0);
      setRecordingState(st.running, 0);
    } catch (err: any) {
      Alert.alert('Load Error', err.message);
    } finally {
      setRefreshing(false);
    }
  }, [setRecordingState]);

  useEffect(() => {
    return backgroundListening.subscribe((ev) => {
      if (ev.type === 'status') {
        const running = ev.data === 'listening';
        setBgRunning(running);
        setRecordingState(running, 0);
      } else if (ev.type === 'transcript') {
        setBgLast(ev.data);
      } else if (ev.type === 'detected') {
        setBgDetected(ev.detectedCount);
        load();
      } else if (ev.type === 'error') {
        Alert.alert('Background Listening', ev.data);
      }
    });
  }, [load, setRecordingState]);

  const toggleBackgroundListening = async (next: boolean) => {
    try {
      if (next) {
        await backgroundListening.start(settings?.voice_lang || 'en-IN');
        setBgRunning(true);
        setRecordingState(true, 0);
      } else {
        await backgroundListening.stop();
        setBgRunning(false);
        setRecordingState(false, 0);
      }
    } catch (err: any) {
      Alert.alert('Background Listening', err.message);
    }
  };

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const handleQuickCapture = async () => {
    if (!quickText.trim()) {
      return;
    }
    try {
      const res = await api.post<any>('/api/assistant/quick-capture', {
        text: quickText.trim(),
        speaker: user?.name || 'User',
      });
      setQuickText('');
      Alert.alert(
        'Saved by AI',
        `Tasks: ${res.counts.tasks} • Reminders: ${res.counts.reminders} • Memories: ${res.counts.memories}`,
      );
      load();
    } catch (err: any) {
      Alert.alert('Error', err.message);
    }
  };

  const handleDoneTask = async (id: string) => {
    await api.post(`/api/tasks/${id}/complete`);
    load();
  };

  const handlePromoteEvent = async (id: string) => {
    await api.post(`/api/events/${id}/create-reminder`);
    Alert.alert('Reminder Created', 'Added a reminder for this memory event.');
    load();
  };

  return (
    <ScrollView
      style={{flex: 1, backgroundColor: colors.bg}}
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}>
      <View style={styles.hero}>
        <Text style={styles.heroTitle}>{data?.greeting || `Hello, ${user?.name || ''}`}</Text>
        <Text style={styles.heroSub}>{data?.today_display || 'Your Personal Memory Assistant'}</Text>
        <View style={styles.heroBtns}>
          <TouchableOpacity style={styles.talkBtn} onPress={() => navigation.navigate('Record')}>
            <Text style={styles.talkBtnText}>🎙️ TALK TO AI</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.askBtn} onPress={() => navigation.navigate('Ask')}>
            <Text style={styles.askBtnText}>🧠 Ask My Memory</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={[styles.card, bgRunning ? styles.bgCardLive : undefined]}>
        <View style={styles.rowBetween}>
          <View style={{flex: 1, paddingRight: 10}}>
            <Text style={styles.cardTitle}>
              {bgRunning ? '🔴 Background Listening ON' : '🎙️ Always-On Background Listening'}
            </Text>
            <Text style={styles.itemSub}>
              {bgRunning
                ? `Auto-detecting even when you switch apps • Detected: ${bgDetected}`
                : 'Keeps running with a visible notification & Stop button (no hidden recording).'}
            </Text>
          </View>
          <Switch value={bgRunning} onValueChange={toggleBackgroundListening} trackColor={{true: colors.danger}} />
        </View>
        {bgLast ? <Text style={styles.timeText}>Last heard: "{bgLast}"</Text> : null}
      </View>

      <View style={styles.quickRow}>
        <TextInput
          style={styles.quickInput}
          value={quickText}
          onChangeText={setQuickText}
          placeholder='e.g. "Kal 11 baje agent ko call karna hai"'
          placeholderTextColor={colors.muted}
          onSubmitEditing={handleQuickCapture}
        />
        <TouchableOpacity style={styles.quickSaveBtn} onPress={handleQuickCapture}>
          <Text style={styles.quickSaveText}>Save</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statNum}>{data?.stats.today_count ?? 0}</Text>
          <Text style={styles.statLbl}>Today</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statNum}>{data?.stats.pending_count ?? 0}</Text>
          <Text style={styles.statLbl}>Pending</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statNum}>{data?.stats.memories_count ?? 0}</Text>
          <Text style={styles.statLbl}>Memories</Text>
        </View>
      </View>

      {(data?.suggested_events || []).map((ev) => (
        <View key={ev.id} style={styles.suggestCard}>
          <Text style={styles.suggestText}>💡 {ev.prompt}</Text>
          <TouchableOpacity style={styles.smallBtn} onPress={() => handlePromoteEvent(ev.id)}>
            <Text style={styles.smallBtnText}>Remind Me</Text>
          </TouchableOpacity>
        </View>
      ))}

      <View style={[styles.card, styles.nowCard]}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>🔴 NOW</Text>
          {data?.now_item ? <PriorityChip priority={data.now_item.priority} /> : null}
        </View>
        {data?.now_item ? (
          <>
            <Text style={styles.itemTitle}>{data.now_item.title}</Text>
            <Text style={styles.itemSub}>{data.now_item.message}</Text>
            <View style={styles.actionRow}>
              <TouchableOpacity style={styles.smallBtn} onPress={() => openTriggerModal(data.now_item!)}>
                <Text style={styles.smallBtnText}>🔊 Trigger Alert</Text>
              </TouchableOpacity>
              <Text style={styles.timeText}>
                ⏰ {data.now_item.display_date} • {data.now_item.display_time}
              </Text>
            </View>
          </>
        ) : (
          <Text style={styles.muted}>Nothing urgent right now.</Text>
        )}
      </View>

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>📅 TODAY</Text>
          <TouchableOpacity onPress={() => navigation.navigate('Reminders')}>
            <Text style={styles.link}>View all</Text>
          </TouchableOpacity>
        </View>
        {(data?.today_reminders || []).length ? (
          data!.today_reminders.map((r) => (
            <TouchableOpacity key={r.id} style={styles.itemRow} onPress={() => openTriggerModal(r)}>
              <View style={{flex: 1}}>
                <Text style={styles.timeBadge}>{r.display_time}</Text>
                <Text style={styles.itemTitle}>{r.title}</Text>
                <Text style={styles.itemSub}>{r.message}</Text>
              </View>
              <PriorityChip priority={r.priority} />
            </TouchableOpacity>
          ))
        ) : (
          <Text style={styles.muted}>No reminders scheduled today.</Text>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>⚠ Pending Tasks</Text>
        {(data?.pending_tasks || []).slice(0, 5).map((t) => (
          <View key={t.id} style={styles.itemRow}>
            <View style={{flex: 1}}>
              <Text style={styles.itemTitle}>{t.title}</Text>
              <Text style={styles.itemSub}>
                {t.due_date_human || 'No due date'}
                {t.person_name ? ` • ${t.person_name}` : ''}
              </Text>
            </View>
            <TouchableOpacity style={styles.checkBtn} onPress={() => handleDoneTask(t.id)}>
              <Text style={{color: colors.success, fontWeight: '800'}}>✓</Text>
            </TouchableOpacity>
          </View>
        ))}
      </View>

      <TouchableOpacity style={styles.forgotBtn} onPress={() => navigation.navigate('Ask', {preset: 'Mujhe yaad nahi aa raha kal kya karna tha'})}>
        <Text style={styles.forgotBtnText}>🧠 I FORGOT — What do I need to remember?</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {padding: 16, gap: 14, paddingBottom: 32},
  hero: {backgroundColor: colors.primaryDark, borderRadius: 20, padding: 20},
  heroTitle: {fontSize: 22, fontWeight: '800', color: '#FFFFFF'},
  heroSub: {fontSize: 13, color: 'rgba(255,255,255,0.8)', marginTop: 4},
  heroBtns: {flexDirection: 'row', gap: 10, marginTop: 16, flexWrap: 'wrap'},
  talkBtn: {backgroundColor: colors.danger, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 999},
  talkBtnText: {color: '#FFFFFF', fontWeight: '800', fontSize: 14},
  askBtn: {backgroundColor: 'rgba(255,255,255,0.18)', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 999},
  askBtnText: {color: '#FFFFFF', fontWeight: '700', fontSize: 13},
  quickRow: {flexDirection: 'row', gap: 8, backgroundColor: colors.surface, padding: 8, borderRadius: 14, borderWidth: 1, borderColor: colors.border},
  quickInput: {flex: 1, paddingHorizontal: 10, color: colors.text, fontSize: 13},
  quickSaveBtn: {backgroundColor: colors.primary, borderRadius: 10, paddingHorizontal: 14, justifyContent: 'center'},
  quickSaveText: {color: '#fff', fontWeight: '700', fontSize: 13},
  statsRow: {flexDirection: 'row', gap: 10},
  statCard: {flex: 1, backgroundColor: colors.surface, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: colors.border, alignItems: 'center'},
  statNum: {fontSize: 22, fontWeight: '800', color: colors.text},
  statLbl: {fontSize: 11, color: colors.muted, marginTop: 2},
  suggestCard: {backgroundColor: colors.primarySoft, borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10},
  suggestText: {flex: 1, fontSize: 13, color: colors.text, fontWeight: '600'},
  card: {backgroundColor: colors.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.border, gap: 10},
  bgCardLive: {borderColor: colors.danger, backgroundColor: colors.dangerSoft},
  nowCard: {borderLeftWidth: 5, borderLeftColor: colors.danger},
  cardTitle: {fontSize: 15, fontWeight: '800', color: colors.text},
  rowBetween: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  itemRow: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: 10, backgroundColor: colors.surfaceAlt, borderRadius: 10, borderWidth: 1, borderColor: colors.border},
  itemTitle: {fontSize: 14, fontWeight: '700', color: colors.text},
  itemSub: {fontSize: 12, color: colors.muted, marginTop: 2},
  timeBadge: {fontSize: 11, fontWeight: '700', color: colors.primary, marginBottom: 2},
  actionRow: {flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6, flexWrap: 'wrap'},
  timeText: {fontSize: 12, color: colors.muted, fontWeight: '600'},
  smallBtn: {backgroundColor: colors.primarySoft, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8},
  smallBtnText: {color: colors.primary, fontWeight: '700', fontSize: 12},
  checkBtn: {width: 34, height: 34, borderRadius: 10, backgroundColor: colors.successSoft, alignItems: 'center', justifyContent: 'center'},
  muted: {color: colors.muted, fontSize: 13},
  link: {color: colors.primary, fontWeight: '700', fontSize: 12},
  forgotBtn: {backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: colors.primary, borderRadius: 14, padding: 14, alignItems: 'center'},
  forgotBtnText: {color: colors.primary, fontWeight: '800', fontSize: 13},
});
