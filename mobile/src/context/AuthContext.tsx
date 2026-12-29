import React, {createContext, useContext, useEffect, useState} from 'react';
import {api, setUnauthorizedHandler} from '../services/api';
import {backgroundListening} from '../services/backgroundListening';
import {storage} from '../services/storage';
import {Reminder, User, UserSettings} from '../types';

interface AuthContextValue {
  user: User | null;
  settings: UserSettings | null;
  loading: boolean;
  locked: boolean;
  isRecording: boolean;
  recordingSeconds: number;
  activeTrigger: Reminder | null;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string, consentAccepted: boolean) => Promise<void>;
  demoLogin: () => Promise<void>;
  logout: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  unlockWithPin: (pin: string) => Promise<boolean>;
  lockApp: () => void;
  setRecordingState: (active: boolean, seconds?: number) => void;
  openTriggerModal: (rem: Reminder) => void;
  closeTriggerModal: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [user, setUser] = useState<User | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [locked, setLocked] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [activeTrigger, setActiveTrigger] = useState<Reminder | null>(null);

  const logout = async () => {
    try {
      await backgroundListening.stop();
    } catch {}
    await storage.setToken(null);
    setUser(null);
    setSettings(null);
    setLocked(false);
    setIsRecording(false);
    setActiveTrigger(null);
  };

  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout();
    });
    (async () => {
      try {
        const token = await storage.getToken();
        if (token) {
          const [me, s] = await Promise.all([
            api.get<User>('/api/auth/me'),
            api.get<UserSettings>('/api/settings'),
          ]);
          setUser(me);
          setSettings(s);
          if (s.app_lock_enabled && s.has_pin) {
            setLocked(true);
          }
        }
      } catch {
        await storage.setToken(null);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const hydrateSession = async (token: string, u: User) => {
    await storage.setToken(token);
    setUser(u);
    const s = await api.get<UserSettings>('/api/settings');
    setSettings(s);
  };

  const login = async (email: string, password: string) => {
    const res = await api.post<{access_token: string; user: User}>('/api/auth/login', {email, password});
    await hydrateSession(res.access_token, res.user);
  };

  const register = async (name: string, email: string, password: string, consentAccepted: boolean) => {
    const res = await api.post<{access_token: string; user: User}>('/api/auth/register', {
      name,
      email,
      password,
      consent_accepted: consentAccepted,
    });
    await hydrateSession(res.access_token, res.user);
  };

  const demoLogin = async () => {
    const res = await api.post<{access_token: string; user: User}>('/api/auth/demo');
    await hydrateSession(res.access_token, res.user);
  };

  const refreshSettings = async () => {
    const s = await api.get<UserSettings>('/api/settings');
    setSettings(s);
  };

  const unlockWithPin = async (pin: string): Promise<boolean> => {
    try {
      await api.post('/api/auth/verify-pin', {pin});
      setLocked(false);
      return true;
    } catch {
      return false;
    }
  };

  const setRecordingState = (active: boolean, seconds = 0) => {
    setIsRecording(active);
    setRecordingSeconds(seconds);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        settings,
        loading,
        locked,
        isRecording,
        recordingSeconds,
        activeTrigger,
        login,
        register,
        demoLogin,
        logout,
        refreshSettings,
        unlockWithPin,
        lockApp: () => setLocked(true),
        setRecordingState,
        openTriggerModal: (rem) => setActiveTrigger(rem),
        closeTriggerModal: () => setActiveTrigger(null),
      }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
