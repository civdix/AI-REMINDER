import React, {useEffect, useState} from 'react';
import {Alert, Linking, Modal, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {useAuth} from '../context/AuthContext';
import {api} from '../services/api';
import {mobileNotifications} from '../services/notifications';
import {speechService} from '../services/speech';
import {colors} from '../theme/colors';
import {Reminder} from '../types';

export const TriggerModal: React.FC<{onActionComplete?: () => void}> = ({onActionComplete}) => {
  const {activeTrigger, closeTriggerModal, settings, openTriggerModal} = useAuth();
  const [showContext, setShowContext] = useState(false);
  const [showSnooze, setShowSnooze] = useState(false);

  useEffect(() => {
    if (!activeTrigger) {
      return;
    }
    setShowContext(false);
    setShowSnooze(false);
    if (settings?.voice_enabled !== false && activeTrigger.notification_type.includes('voice')) {
      speechService.speak(activeTrigger.message, settings?.voice_lang || 'en-IN', settings?.voice_rate || 1.0);
    }
    mobileNotifications.displayNow(activeTrigger.title, activeTrigger.message);
  }, [activeTrigger, settings]);

  if (!activeTrigger) {
    return null;
  }

  const handleDone = async () => {
    try {
      await api.post(`/api/reminders/${activeTrigger.id}/done`);
      closeTriggerModal();
      onActionComplete?.();
    } catch (err: any) {
      Alert.alert('Error', err.message);
    }
  };

  const handleSnooze = async (payload: {minutes?: number; tomorrow?: boolean}) => {
    try {
      const updated = await api.post<Reminder>(`/api/reminders/${activeTrigger.id}/snooze`, payload);
      if (updated.escalation_prompt) {
        openTriggerModal(updated);
        Alert.alert('Priority Suggestion', updated.escalation_prompt);
      } else {
        closeTriggerModal();
      }
      onActionComplete?.();
    } catch (err: any) {
      Alert.alert('Error', err.message);
    }
  };

  const handleEscalate = async () => {
    try {
      await api.patch(`/api/reminders/${activeTrigger.id}`, {priority: 'high'});
      closeTriggerModal();
      onActionComplete?.();
    } catch (err: any) {
      Alert.alert('Error', err.message);
    }
  };

  const handleCancel = async () => {
    try {
      await api.post(`/api/reminders/${activeTrigger.id}/cancel`);
      closeTriggerModal();
      onActionComplete?.();
    } catch (err: any) {
      Alert.alert('Error', err.message);
    }
  };

  const handleCall = () => {
    const target = activeTrigger.action_target || 'Contact';
    Alert.alert('Call Now', `Ready to call ${target} (AI Calling Agent interface is ready for future integration).`, [
      {text: 'Open Dialer', onPress: () => Linking.openURL('tel:')},
      {text: 'Close', style: 'cancel'},
    ]);
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={closeTriggerModal}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>
              {activeTrigger.notification_type.includes('alarm') ? '🚨 ALARM REMINDER' : '🔊 VOICE REMINDER'}
            </Text>
          </View>
          <Text style={styles.title}>{activeTrigger.title}</Text>
          <Text style={styles.message}>{activeTrigger.message}</Text>

          {activeTrigger.escalation_prompt ? (
            <View style={styles.warnBox}>
              <Text style={styles.warnText}>{activeTrigger.escalation_prompt}</Text>
              <TouchableOpacity style={styles.smallPrimary} onPress={handleEscalate}>
                <Text style={styles.btnWhite}>Mark High Priority</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {showContext && activeTrigger.source_context ? (
            <View style={styles.contextBox}>
              <Text style={styles.contextText}>Source: {activeTrigger.source_context}</Text>
            </View>
          ) : null}

          <View style={styles.btnRow}>
            {activeTrigger.action_type === 'call' ? (
              <TouchableOpacity style={[styles.btn, {backgroundColor: colors.primary}]} onPress={handleCall}>
                <Text style={styles.btnWhite}>📞 CALL NOW</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity style={[styles.btn, {backgroundColor: colors.success}]} onPress={handleDone}>
              <Text style={styles.btnWhite}>✓ DONE</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.btn, {backgroundColor: colors.primarySoft}]} onPress={() => setShowSnooze(!showSnooze)}>
              <Text style={{color: colors.primary, fontWeight: '700', fontSize: 13}}>⏰ LATER</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.btn, {backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border}]} onPress={() => setShowContext(!showContext)}>
              <Text style={{color: colors.text, fontWeight: '600', fontSize: 13}}>📝 CONTEXT</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.btn, {backgroundColor: colors.dangerSoft}]} onPress={handleCancel}>
              <Text style={{color: colors.danger, fontWeight: '700', fontSize: 13}}>❌ CANCEL</Text>
            </TouchableOpacity>
          </View>

          {showSnooze ? (
            <View style={styles.snoozeGrid}>
              <TouchableOpacity style={styles.snoozeBtn} onPress={() => handleSnooze({minutes: 10})}>
                <Text style={styles.snoozeText}>10 min</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.snoozeBtn} onPress={() => handleSnooze({minutes: 30})}>
                <Text style={styles.snoozeText}>30 min</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.snoozeBtn} onPress={() => handleSnooze({minutes: 60})}>
                <Text style={styles.snoozeText}>1 hour</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.snoozeBtn} onPress={() => handleSnooze({tomorrow: true})}>
                <Text style={styles.snoozeText}>Tomorrow</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.6)',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 22,
    borderTopWidth: 6,
    borderTopColor: colors.danger,
  },
  badge: {
    alignSelf: 'center',
    backgroundColor: colors.dangerSoft,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 999,
    marginBottom: 10,
  },
  badgeText: {color: colors.dangerDark, fontWeight: '800', fontSize: 11},
  title: {fontSize: 20, fontWeight: '800', textAlign: 'center', color: colors.text},
  message: {fontSize: 15, textAlign: 'center', color: '#334155', marginTop: 8, lineHeight: 22},
  warnBox: {
    backgroundColor: colors.warnSoft,
    borderRadius: 10,
    padding: 12,
    marginTop: 12,
    alignItems: 'center',
    gap: 8,
  },
  warnText: {color: '#92400E', fontSize: 13, textAlign: 'center'},
  smallPrimary: {backgroundColor: colors.primary, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8},
  contextBox: {
    backgroundColor: colors.primarySoft,
    borderLeftWidth: 3,
    borderLeftColor: colors.primary,
    padding: 10,
    borderRadius: 6,
    marginTop: 12,
  },
  contextText: {fontSize: 12, color: colors.text},
  btnRow: {flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 18},
  btn: {paddingHorizontal: 13, paddingVertical: 10, borderRadius: 10},
  btnWhite: {color: '#FFFFFF', fontWeight: '700', fontSize: 13},
  snoozeGrid: {flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border},
  snoozeBtn: {backgroundColor: colors.primarySoft, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8},
  snoozeText: {color: colors.primary, fontWeight: '700', fontSize: 12},
});
