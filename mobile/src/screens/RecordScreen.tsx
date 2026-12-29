import React, {useEffect, useRef, useState} from 'react';
import {Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {formatClock} from '../components/RecordingBanner';
import {TagChip} from '../components/PriorityChip';
import {useAuth} from '../context/AuthContext';
import {api} from '../services/api';
import {backgroundListening} from '../services/backgroundListening';
import {speechService} from '../services/speech';
import {colors} from '../theme/colors';
import {TranscriptLine} from '../types';

export const RecordScreen: React.FC = () => {
  const {setRecordingState, settings} = useAuth();
  const [active, setActive] = useState(false);
  const [paused, setPaused] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [lines, setLines] = useState<TranscriptLine[]>([]);
  const [partial, setPartial] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [manualSpeaker, setManualSpeaker] = useState('Teacher');
  const [manualText, setManualText] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [summaryMsg, setSummaryMsg] = useState('');
  const [micLevel, setMicLevel] = useState(0);
  const [recLang, setRecLang] = useState(settings?.voice_lang || 'en-IN');
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    backgroundListening.getStatus().then((st) => {
      if (st.running) {
        setActive(true);
      }
    });
    return backgroundListening.subscribe((ev) => {
      if (ev.type === 'rms') {
        const db = parseFloat(ev.data);
        const pct = isNaN(db) ? 0 : Math.max(0, Math.min(100, Math.round(((db + 2) / 12) * 100)));
        setMicLevel(pct);
      } else if (ev.type === 'partial') {
        setPartial(ev.data);
        if (ev.data.length >= 4) {
          refreshDetect([{speaker: 'Speech', text: ev.data, timestamp_offset_seconds: 0}]);
        }
      } else if (ev.type === 'transcript') {
        setPartial('');
        setMicLevel(0);
        setLines((prev) => {
          const next = [...prev, {speaker: 'Speech', text: ev.data, timestamp_offset_seconds: 0}];
          refreshDetect(next);
          return next;
        });
      } else if (ev.type === 'status') {
        if (ev.data === 'stopped') {
          setActive(false);
          setMicLevel(0);
          setPartial('');
          setRecordingState(false, 0);
          setSummaryMsg('');
        } else if (ev.data === 'listening') {
          setActive(true);
          setSummaryMsg(`Listening live (${recLang}) — speak clearly now!`);
        } else if (ev.data === 'hearing') {
          setSummaryMsg('Hearing your voice...');
        } else if (ev.data === 'switching_lang') {
          setSummaryMsg('Switching speech language to en-US...');
        }
      } else if (ev.type === 'detected') {
        setSummaryMsg(`✓ Detected & saved: ${ev.data}`);
      } else if (ev.type === 'error') {
        setSummaryMsg(`Speech engine: ${ev.data}`);
      }
    });
  }, [setRecordingState, recLang]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      speechService.stopListening();
    };
  }, []);

  const refreshDetect = async (nextLines: TranscriptLine[]) => {
    const transcript = nextLines.map((l) => `${l.speaker}: ${l.text}`).join('\n');
    if (!transcript.trim()) {
      return;
    }
    try {
      const res = await api.post<{detected_tags: string[]}>('/api/conversations/live-detect', {transcript});
      setTags(res.detected_tags || []);
    } catch {}
  };

  const handleStart = async () => {
    setActive(true);
    setPaused(false);
    setSeconds(0);
    setLines([]);
    setTags([]);
    setSummaryMsg('');
    timerRef.current = setInterval(() => {
      setSeconds((s) => s + 1);
    }, 1000);

    if (backgroundListening.isSupported()) {
      try {
        await backgroundListening.start(recLang);
        setSummaryMsg(`Listening live (${recLang}) — speak clearly now!`);
        return;
      } catch (err: any) {
        Alert.alert('Background Listening', err.message);
      }
    }

    await speechService.startListening(
      settings?.voice_lang || 'en-IN',
      (p) => setPartial(p),
      (finalText) => {
        setPartial('');
        setLines((prev) => {
          const next = [...prev, {speaker: 'Speaker', text: finalText, timestamp_offset_seconds: seconds}];
          refreshDetect(next);
          return next;
        });
      },
      (msg) => Alert.alert('Microphone Note', msg),
    );
  };

  const handleStop = async () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    await speechService.stopListening();
    try {
      await backgroundListening.stop();
    } catch {}
    setActive(false);
    setPaused(false);
    setRecordingState(false, 0);

    if (!lines.length) {
      return;
    }
    try {
      const res = await api.post<any>('/api/conversations', {
        language: settings?.preferred_language || 'hinglish',
        source_type: 'recording',
        duration_seconds: seconds,
        consent_acknowledged: true,
        transcript_lines: lines,
        auto_analyze: true,
      });
      setSummaryMsg(
        `Saved! ${res.counts.tasks} task(s), ${res.counts.reminders} reminder(s), ${res.counts.memories} memory item(s).\n${res.conversation.summary || ''}`,
      );
    } catch (err: any) {
      Alert.alert('Processing Error', err.message);
    }
  };

  const handleAddLine = () => {
    if (!manualText.trim()) {
      return;
    }
    const next = [...lines, {speaker: manualSpeaker.trim() || 'Speaker', text: manualText.trim(), timestamp_offset_seconds: seconds}];
    setLines(next);
    setManualText('');
    refreshDetect(next);
  };

  const handleProcessPaste = async () => {
    if (!pasteText.trim()) {
      return;
    }
    try {
      const res = await api.post<any>('/api/conversations', {
        language: settings?.preferred_language || 'hinglish',
        source_type: 'recording',
        consent_acknowledged: true,
        transcript_text: pasteText.trim(),
        auto_analyze: true,
      });
      setPasteText('');
      setTags(res.analysis?.detected_tags || []);
      setSummaryMsg(
        `Processed! ${res.counts.tasks} task(s), ${res.counts.reminders} reminder(s), ${res.counts.memories} memory item(s).\n${res.conversation.summary || ''}`,
      );
    } catch (err: any) {
      Alert.alert('Error', err.message);
    }
  };

  return (
    <ScrollView style={{flex: 1, backgroundColor: colors.bg}} contentContainerStyle={styles.container}>
      <View style={styles.consentBanner}>
        <Text style={styles.consentText}>
          🛡️ Visible recording only — obtain participant consent where required by law. Raw audio is NOT kept permanently.
        </Text>
      </View>

      <View style={styles.hero}>
        <View style={[styles.statusPill, active && !paused && styles.statusLive]}>
          <Text style={[styles.statusText, active && !paused && {color: colors.dangerDark}]}>
            {active ? (paused ? '⏸ PAUSED' : '🔴 RECORDING') : 'READY'}
          </Text>
        </View>
        <Text style={styles.timer}>{formatClock(seconds)}</Text>

        {active ? (
          <View style={styles.meterWrap}>
            <View style={[styles.meterFill, {width: `${micLevel}%`}]} />
          </View>
        ) : null}

        <View style={styles.langRow}>
          {[
            {code: 'en-IN', label: 'Hinglish'},
            {code: 'hi-IN', label: 'Hindi'},
            {code: 'en-US', label: 'English'},
          ].map((l) => (
            <TouchableOpacity
              key={l.code}
              style={[styles.langPill, recLang === l.code && styles.langPillActive]}
              onPress={() => setRecLang(l.code)}>
              <Text style={[styles.langText, recLang === l.code && {color: '#fff'}]}>{l.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.row}>
          {!active ? (
            <TouchableOpacity style={styles.recBtn} onPress={handleStart}>
              <Text style={styles.recBtnText}>🎙️ Start Recording</Text>
            </TouchableOpacity>
          ) : (
            <>
              <TouchableOpacity style={styles.altBtn} onPress={() => setPaused(!paused)}>
                <Text style={styles.altBtnText}>{paused ? '▶ Resume' : '⏸ Pause'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.stopBtn} onPress={handleStop}>
                <Text style={styles.recBtnText}>⏹ Stop &amp; Process</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Live Detected</Text>
        <View style={styles.chipWrap}>
          {tags.length
            ? tags.map((t, i) => <TagChip key={`${t}-${i}`} label={`✓ ${t}`} />)
            : <Text style={styles.muted}>{partial ? `Hearing: "${partial}"` : (active ? '🎤 Mic ON — speak now...' : 'Waiting for speech...')}</Text>}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Live Transcript</Text>
        {lines.map((l, idx) => (
          <View key={idx} style={styles.lineBox}>
            <Text style={styles.speaker}>{l.speaker}</Text>
            <Text style={styles.lineText}>{l.text}</Text>
          </View>
        ))}
        {partial ? <Text style={styles.muted}>Listening: {partial}...</Text> : null}

        <View style={styles.manualRow}>
          <TextInput style={[styles.input, {flex: 0.4}]} value={manualSpeaker} onChangeText={setManualSpeaker} placeholder="Speaker" placeholderTextColor={colors.muted} />
          <TextInput style={[styles.input, {flex: 0.6}]} value={manualText} onChangeText={setManualText} placeholder="Add spoken line..." placeholderTextColor={colors.muted} />
        </View>
        <TouchableOpacity style={styles.softBtn} onPress={handleAddLine}>
          <Text style={styles.softBtnText}>+ Add Line</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Or Paste Full Conversation</Text>
        <TextInput
          style={[styles.input, {height: 92, textAlignVertical: 'top'}]}
          multiline
          value={pasteText}
          onChangeText={setPasteText}
          placeholder={'Teacher: "Shiv, Friday ko Class 6 ka project dikha dena."\nShiv: "Okay sir."'}
          placeholderTextColor={colors.muted}
        />
        <View style={styles.row}>
          <TouchableOpacity
            style={styles.softBtn}
            onPress={() => setPasteText('Teacher: "Shiv, Friday ko Class 6 ka project mujhe dikha dena."\nShiv: "Okay sir."')}>
            <Text style={styles.softBtnText}>Fill Example</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.primaryBtn} onPress={handleProcessPaste}>
            <Text style={styles.recBtnText}>Process Now</Text>
          </TouchableOpacity>
        </View>
      </View>

      {summaryMsg ? (
        <View style={[styles.card, {borderColor: colors.success, backgroundColor: colors.successSoft}]}>
          <Text style={{color: '#065F46', fontWeight: '700', lineHeight: 20}}>{summaryMsg}</Text>
        </View>
      ) : null}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {padding: 16, gap: 14, paddingBottom: 32},
  consentBanner: {backgroundColor: colors.infoSoft, borderRadius: 12, padding: 12},
  consentText: {color: '#1E40AF', fontSize: 12, lineHeight: 17},
  hero: {backgroundColor: colors.surface, borderRadius: 20, padding: 22, alignItems: 'center', borderWidth: 1, borderColor: colors.border},
  statusPill: {backgroundColor: colors.surfaceAlt, paddingHorizontal: 14, paddingVertical: 5, borderRadius: 999},
  statusLive: {backgroundColor: colors.dangerSoft},
  statusText: {fontWeight: '800', fontSize: 12, color: colors.muted},
  timer: {fontSize: 40, fontWeight: '800', color: colors.text, marginVertical: 14},
  meterWrap: {width: '80%', height: 10, borderRadius: 999, backgroundColor: colors.surfaceAlt, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, marginBottom: 12},
  meterFill: {height: '100%', backgroundColor: colors.success, borderRadius: 999},
  langRow: {flexDirection: 'row', gap: 8, marginBottom: 14},
  langPill: {paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceAlt},
  langPillActive: {backgroundColor: colors.primary, borderColor: colors.primary},
  langText: {fontSize: 12, fontWeight: '700', color: colors.muted},
  row: {flexDirection: 'row', gap: 10, flexWrap: 'wrap', justifyContent: 'center'},
  recBtn: {backgroundColor: colors.danger, paddingHorizontal: 22, paddingVertical: 13, borderRadius: 999},
  stopBtn: {backgroundColor: colors.dangerDark, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 12},
  recBtnText: {color: '#fff', fontWeight: '800', fontSize: 14},
  altBtn: {borderWidth: 1, borderColor: colors.border, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 12},
  altBtnText: {color: colors.text, fontWeight: '700'},
  card: {backgroundColor: colors.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.border, gap: 10},
  cardTitle: {fontSize: 15, fontWeight: '800', color: colors.text},
  chipWrap: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  lineBox: {backgroundColor: colors.surfaceAlt, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.border},
  speaker: {fontSize: 11, fontWeight: '800', color: colors.primary},
  lineText: {fontSize: 13, color: colors.text, marginTop: 2},
  manualRow: {flexDirection: 'row', gap: 8},
  input: {borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10, color: colors.text, backgroundColor: colors.surfaceAlt, fontSize: 13},
  softBtn: {backgroundColor: colors.primarySoft, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, alignItems: 'center'},
  softBtnText: {color: colors.primary, fontWeight: '700', fontSize: 13},
  primaryBtn: {backgroundColor: colors.primary, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, alignItems: 'center'},
  muted: {color: colors.muted, fontSize: 12},
});
