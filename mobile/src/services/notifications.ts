import {PermissionsAndroid, Platform} from 'react-native';

let notifee: any = null;
let AndroidImportance: any = null;
let TriggerType: any = null;

try {
  const mod = require('@notifee/react-native');
  notifee = mod.default;
  AndroidImportance = mod.AndroidImportance;
  TriggerType = mod.TriggerType;
} catch {
  notifee = null;
}

export const mobileNotifications = {
  available: () => Boolean(notifee),

  async ensurePermissionAndChannel(): Promise<boolean> {
    if (Platform.OS === 'android' && Platform.Version >= 33) {
      try {
        await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
      } catch {}
    }
    if (!notifee) {
      return false;
    }
    try {
      await notifee.requestPermission();
      await notifee.createChannel({
        id: 'ai-reminder-alarms',
        name: 'AI REMINDER Alarms & Voice Alerts',
        importance: AndroidImportance.HIGH,
        sound: 'default',
        vibration: true,
      });
      return true;
    } catch {
      return false;
    }
  },

  async displayNow(title: string, body: string): Promise<void> {
    if (!notifee) {
      return;
    }
    try {
      await this.ensurePermissionAndChannel();
      await notifee.displayNotification({
        title,
        body,
        android: {
          channelId: 'ai-reminder-alarms',
          importance: AndroidImportance.HIGH,
          pressAction: {id: 'default'},
        },
      });
    } catch {}
  },

  async scheduleAt(id: string, title: string, body: string, scheduledAtIso: string): Promise<void> {
    if (!notifee || !TriggerType) {
      return;
    }
    const ts = new Date(scheduledAtIso).getTime();
    if (isNaN(ts) || ts <= Date.now()) {
      return;
    }
    try {
      await this.ensurePermissionAndChannel();
      await notifee.createTriggerNotification(
        {
          id,
          title,
          body,
          android: {
            channelId: 'ai-reminder-alarms',
            importance: AndroidImportance.HIGH,
            pressAction: {id: 'default'},
          },
        },
        {
          type: TriggerType.TIMESTAMP,
          timestamp: ts,
        },
      );
    } catch {}
  },
};
