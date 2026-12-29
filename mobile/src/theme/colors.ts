export const colors = {
  bg: '#F4F6FB',
  surface: '#FFFFFF',
  surfaceAlt: '#F8FAFC',
  border: '#E5E9F2',
  text: '#0F172A',
  muted: '#64748B',
  primary: '#4F46E5',
  primaryDark: '#312E81',
  primarySoft: '#EEF2FF',
  success: '#10B981',
  successSoft: '#ECFDF5',
  danger: '#EF4444',
  dangerDark: '#B91C1C',
  dangerSoft: '#FEF2F2',
  warn: '#F59E0B',
  warnSoft: '#FFFBEB',
  info: '#3B82F6',
  infoSoft: '#EFF6FF',
};

export const priorityMeta: Record<string, {bg: string; fg: string; emoji: string}> = {
  critical: {bg: '#FEE2E2', fg: '#B91C1C', emoji: '🔴'},
  high: {bg: '#FFEDD5', fg: '#C2410C', emoji: '🟠'},
  medium: {bg: '#FEF9C3', fg: '#A16207', emoji: '🟡'},
  low: {bg: '#DCFCE7', fg: '#15803D', emoji: '🟢'},
  memory: {bg: '#DBEAFE', fg: '#1D4ED8', emoji: '🔵'},
};
