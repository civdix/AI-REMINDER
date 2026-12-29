export type PriorityLevel = 'critical' | 'high' | 'medium' | 'low' | 'memory';
export type MemoryType = 'MEMORY' | 'TASK' | 'REMINDER' | 'EVENT' | 'NOTE';

export interface User {
  id: string;
  name: string;
  email: string;
  is_demo: boolean;
  created_at: string;
}

export interface UserSettings {
  app_lock_enabled: boolean;
  has_pin: boolean;
  biometric_enabled: boolean;
  encrypt_local_data: boolean;
  audio_auto_delete: boolean;
  audio_retention_hours: number;
  transcript_auto_delete_days: number;
  memory_retention_days: number;
  cloud_sync_enabled: boolean;
  ai_cloud_processing: boolean;
  consent_policy_accepted_at: string | null;
  preferred_language: string;
  default_reminder_mode: string;
  voice_enabled: boolean;
  alarm_enabled: boolean;
  voice_rate: number;
  voice_lang: string;
  daily_briefing_time: string;
  night_review_time: string;
  timezone: string;
}

export interface Reminder {
  id: string;
  task_id: string | null;
  person_id: string | null;
  person_name: string | null;
  source_conversation_id: string | null;
  title: string;
  message: string;
  source_context: string | null;
  scheduled_at: string;
  notification_type: string;
  priority: PriorityLevel;
  status: string;
  repeat_rule: string;
  snooze_count: number;
  escalation_prompt: string | null;
  action_type: string;
  action_target: string | null;
  display_time?: string;
  display_date?: string;
}

export interface TaskItem {
  id: string;
  title: string;
  description: string | null;
  person_id: string | null;
  person_name: string | null;
  due_date: string | null;
  due_date_human?: string | null;
  due_time: string | null;
  priority: PriorityLevel;
  status: string;
  source_context: string | null;
}

export interface MemoryItem {
  id: string;
  type: MemoryType;
  title: string;
  content: string;
  is_encrypted: boolean;
  person_name: string | null;
  importance: PriorityLevel;
  source_context: string | null;
  created_at: string;
}

export interface EventItem {
  id: string;
  title: string;
  description: string | null;
  event_type: string;
  event_date: string;
  event_time: string | null;
  person_name: string | null;
  suggest_reminder: boolean;
  source_context: string | null;
}

export interface PersonProfile {
  id: string;
  name: string;
  role: string;
  phone: string | null;
  important_facts: string[];
  pending_tasks: {id: string; title: string; due_date: string | null; priority: string}[];
  memories: {id: string; title: string; content: string; type: string}[];
  upcoming_events: {id: string; title: string; event_date: string; event_type: string}[];
  recent_conversations: {id: string; title: string; recorded_at: string}[];
}

export interface ConversationItem {
  id: string;
  title: string;
  summary: string | null;
  language: string;
  source_type: string;
  duration_seconds: number;
  processing_provider: string;
  audio_retained: boolean;
  recorded_at: string;
  analysis_metadata?: {detected_tags?: string[]; commitments?: string[]; follow_ups?: string[]};
  transcripts?: {id: string; speaker: string; text: string; is_encrypted: boolean}[];
}

export interface DashboardData {
  greeting: string;
  today_date: string;
  today_display: string;
  now_item: Reminder | null;
  today_reminders: Reminder[];
  upcoming_reminders: Reminder[];
  pending_tasks: TaskItem[];
  important_memories: MemoryItem[];
  suggested_events: {id: string; title: string; event_date: string; prompt: string}[];
  stats: {
    today_count: number;
    pending_count: number;
    memories_count: number;
    people_count: number;
    unread_notifications: number;
  };
}

export interface SearchHit {
  kind: string;
  id: string;
  title: string;
  content: string;
  source_context?: string | null;
  score?: number;
}

export interface TranscriptLine {
  speaker: string;
  text: string;
  timestamp_offset_seconds: number;
}
