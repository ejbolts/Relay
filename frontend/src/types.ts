import type { BodySizeLog } from './bodySizes';
import type { TrainedWith } from './trainTogether';
export type SessionStatus =
  | 'draft'
  | 'uploading'
  | 'upload_failed'
  | 'queued'
  | 'normalizing'
  | 'stitching'
  | 'uploading_to_youtube'
  | 'youtube_processing'
  | 'complete'
  | 'failed'
  | 'cancelled';

export type ClipUploadStatus = 'waiting' | 'uploading' | 'uploaded' | 'failed';

export interface Clip {
  id: string;
  client_clip_id: string;
  original_filename: string;
  order_index: number;
  exercise_label: string | null;
  file_size: number;
  upload_status: ClipUploadStatus;
  uploaded_at: string | null;
  duration_ms: number | null;
}

export interface Timestamp {
  clip_id: string;
  order_index: number;
  label: string;
  start_seconds: number;
  youtube_url: string | null;
}

export interface WorkoutSession {
  id: string;
  name: string;
  workout_date: string;
  notes: string | null;
  status: SessionStatus;
  expected_clip_count: number;
  uploaded_clip_count: number;
  processing_error: string | null;
  youtube_video_id: string | null;
  youtube_url: string | null;
  created_at: string;
  updated_at: string;
  clips: Clip[];
  timestamps: Timestamp[];
}

export interface Health {
  status: string;
  upload_concurrency: number;
  youtube_mock_mode: boolean;
}

export interface YouTubeConnection {
  status: 'mock' | 'unavailable' | 'not_connected' | 'connected' | 'reconnect_required';
  channel_id: string | null;
  channel_title: string | null;
  channel_url: string | null;
  can_disconnect: boolean;
  message: string;
  privacy_status: 'unlisted' | 'private' | 'public';
}

export interface PushConfig {
  enabled: boolean;
  public_key: string | null;
}

export interface LocalClip {
  clientId: string;
  file: File;
  previewUrl: string;
  exerciseLabel: string;
  status: ClipUploadStatus;
  progress: number;
  error?: string;
}

export type WorkoutCategory =
  'upper' | 'lower' | 'push' | 'pull' | 'full_body' | 'cardio' | 'other';

export type WorkoutTypeColors = Record<WorkoutCategory, string>;

export interface WorkoutType {
  id: string;
  name: string;
  color: string;
  is_custom: boolean;
  archived: boolean;
}

export type ExerciseKind = 'strength' | 'cardio';

export type SetType = 'warmup' | 'normal' | 'drop';
export type PersonalRecordType =
  | 'weight'
  | 'reps_at_weight'
  | 'relative_strength'
  | 'estimated_1rm'
  | 'duration'
  | 'distance'
  /** The fastest time over a set distance, which `normalized_weight` holds in km. */
  | 'pace';

export interface MuscleContribution {
  muscle_name: string;
  role: 'primary' | 'secondary';
  contribution_factor: number;
}

export interface Exercise {
  merged_from_ids?: string[];
  /** Other names for a standard exercise, such as Military Press for Overhead Press. */
  alternative_names?: string[];
  id: string;
  name: string;
  category: WorkoutCategory;
  kind: ExerciseKind;
  muscle_group: string;
  equipment: string | null;
  is_custom: boolean;
  is_favorite: boolean;
  /** Left out of exercise pickers and lists; history and progress are kept. */
  hidden?: boolean;
  muscle_contributions: MuscleContribution[];
  muscle_set_credits?: { muscle_name: string; sets: number }[];
  default_muscle_set_credits?: { muscle_name: string; sets: number }[];
  partial_sets_enabled?: boolean;
  partial_sets_default?: boolean;
  partial_set_weeks?: { week_start: string; enabled: boolean }[];
  /**
   * Each machine's multiplier to the reference machine, by photo id, while the exercise's machine
   * weights are normalised; null while they are not. Only the exercise list carries it.
   */
  machine_factors?: Record<string, number> | null;
}

export interface MuscleSetCreditInput {
  muscle_name: string;
  sets: 0.5 | 1;
}

export type ExerciseCreateInput = Pick<
  Exercise,
  'name' | 'category' | 'kind' | 'muscle_group' | 'equipment'
> & { muscle_set_credit?: 0.5 | 1; muscle_set_credits?: MuscleSetCreditInput[] };

export interface MachinePhotoImage {
  id: string;
  exercise_id: string;
  caption: string;
  thumbnail_url: string;
  /** 1080 px copy for inline views. Missing from older servers and saved copies. */
  medium_url?: string;
  full_url: string;
  width: number;
  height: number;
  created_at: string;
}

export interface MachinePhoto extends MachinePhotoImage {
  images?: MachinePhotoImage[];
}

/** A photo of the whole session. Friends who can see the workout see it too. */
export interface WorkoutPhoto {
  id: string;
  thumbnail_url: string;
  /** 1080 px copy for feed cards. Missing from older servers and saved copies. */
  medium_url?: string;
  full_url: string;
  width: number;
  height: number;
  created_at: string;
}

/** A saved machine with when, and how often, saved workouts have pinned it. */
export interface MachinePhotoUsage extends MachinePhoto {
  exercise_name: string;
  workout_count: number;
  last_used_date: string | null;
}

export interface TrackedSet {
  machine_photo_id?: string | null;
  id: string;
  order_index: number;
  /** Full reps. Partial and assisted reps are counted beside them, never in them. */
  reps: number | null;
  partial_reps?: number | null;
  assisted_reps?: number | null;
  weight_kg: number | null;
  rpe: number | null;
  rest_seconds: number | null;
  duration_seconds: number | null;
  distance_km: number | null;
  calories_kcal?: number | null;
  average_heart_rate_bpm?: number | null;
  incline_percent: number | null;
  steps_per_minute?: number | null;
  speed_kph: number | null;
  bodyweight_kg: number | null;
  percentile: number | null;
  warmup: boolean;
  set_type: SetType;
  failed: boolean;
  target_reps: number | null;
  notes: string | null;
  completed: boolean;
}

export interface MachineSetting {
  name: string;
  value: string;
}

export interface TrackedMovement {
  id: string;
  order_index: number;
  notes: string | null;
  exercise: Exercise;
  sets: TrackedSet[];
  machine_photos: MachinePhoto[];
  machine_settings?: MachineSetting[];
  superset_group_id: string | null;
  superset_name: string | null;
  /** Only on this device's copy of a cardio session still waiting to be sent. */
  cardio_metrics?: WorkoutCardioMetrics | null;
}

export interface TrackedWorkout {
  client_session_id?: string | null;
  id: string;
  name: string;
  workout_date: string;
  category: WorkoutCategory;
  workout_type_id?: string | null;
  workout_type?: WorkoutType | null;
  notes: string | null;
  duration_minutes: number | null;
  start_time: string | null;
  end_time: string | null;
  is_sample: boolean;
  /**
   * Advances with every saved change. Editors send the revision they loaded so a stale device
   * cannot overwrite newer edits. Absent only from data cached before revisions existed.
   */
  revision?: number;
  created_at: string;
  updated_at: string;
  movements: TrackedMovement[];
  /** Absent from data saved before workouts could carry photos. */
  photos?: WorkoutPhoto[];
  /** Train together: who it was trained with, as the viewer may see them. Absent from older servers. */
  trained_with?: TrainedWith[];
  /** Everyone it was trained with, including people the viewer cannot see. */
  trained_with_count?: number;
}

export interface WorkoutCacheRevision {
  revision: string;
}

export interface WorkoutSnapshot {
  /** Null when the workouts were asked for without it. */
  revision: string | null;
  workouts: TrackedWorkout[];
}

export interface WorkoutSetInput {
  machine_photo_id?: string | null;
  reps: number | null;
  partial_reps?: number | null;
  assisted_reps?: number | null;
  weight_kg: number | null;
  rpe: number | null;
  rest_seconds: number | null;
  duration_seconds: number | null;
  distance_km: number | null;
  calories_kcal?: number | null;
  average_heart_rate_bpm?: number | null;
  incline_percent?: number | null;
  steps_per_minute?: number | null;
  speed_kph?: number | null;
  bodyweight_kg?: number | null;
  percentile?: number | null;
  warmup?: boolean;
  set_type?: SetType;
  failed?: boolean;
  target_reps?: number | null;
  notes: string | null;
  completed: boolean;
}

/** What the cardio form logs that no set has a place for. */
export interface WorkoutCardioMetrics {
  average_power_watts: number | null;
  average_mets: number | null;
  elevation_gain_m: number | null;
}

export interface WorkoutInput {
  client_session_id?: string;
  active_workout_revision?: number;
  active_workout_session_id?: string;
  /** No save of the live workout was ever answered, so there is no revision to name. */
  active_workout_unanswered?: boolean;
  name: string;
  workout_date: string;
  category: WorkoutCategory;
  workout_type_id?: string | null;
  notes: string | null;
  duration_minutes: number | null;
  start_time: string | null;
  end_time: string | null;
  movements: Array<{
    exercise_id: string;
    notes: string | null;
    machine_photo_ids: string[];
    machine_settings?: MachineSetting[];
    superset_key?: string | null;
    /** Sent for a session from the cardio form. Leaving it out keeps a saved session's own. */
    cardio_metrics?: WorkoutCardioMetrics | null;
    sets: WorkoutSetInput[];
  }>;
  /** Edits: the revision the editor loaded. Omitted, the save replaces the workout regardless. */
  base_revision?: number;
}

export interface HeatmapDay {
  workout_date: string;
  categories: WorkoutCategory[];
  workout_types?: WorkoutType[];
  workout_count: number;
  set_count: number;
  workouts: Array<{
    id: string;
    name: string;
    category: WorkoutCategory;
    workout_type_id?: string | null;
    workout_type?: WorkoutType | null;
    duration_minutes: number | null;
    exercises: Array<{
      exercise_name: string;
      /** Absent from older servers and cached days. */
      kind?: ExerciseKind | null;
      /** Working sets; a cardio exercise's entries, which are not sets. */
      set_count: number;
      bodyweight_kg: number | null;
    }>;
  }>;
}

export interface BodyMeasurement {
  id: string;
  measurement_date: string;
  weight_kg: number;
  body_fat_pct: number | null;
  notes: string | null;
  is_sample: boolean;
  created_at: string;
}

export interface BodyMeasurementCsvImportResult {
  measurements_created: number;
  measurements_updated: number;
  rows_imported: number;
}

export interface WeeklyExerciseBreakdown {
  exercise_id: string;
  exercise_name: string;
  muscle_group: string;
  category: WorkoutCategory;
  set_count: number;
  volume_kg: number;
}

export interface WeeklyDayBreakdown {
  workout_date: string;
  workout_count: number;
  total_sets: number;
  volume_kg: number;
  workout_names: string[];
  categories: WorkoutCategory[];
  exercises: WeeklyExerciseBreakdown[];
}

export interface MuscleFrequency {
  muscle_group: string;
  sessions_last_7_days: number;
  target_sessions: number;
}

export interface WorkoutRecommendation {
  category: WorkoutCategory;
  session_name: string;
  rotation_next: WorkoutCategory;
  reason: string;
  muscle_frequency: MuscleFrequency[];
  workout_type?: WorkoutType | null;
  is_rest_day?: boolean;
  needs_split_update?: boolean;
  scheduled_date?: string | null;
  split_name?: string | null;
  routine_day?: RoutineDay | null;
  /** On a split's rest day: the next training day, which starting a workout then trains. */
  next_training_day?: WorkoutRecommendation | null;
  /** A mixed split day's other workout types; the workout starts as `workout_type`. */
  extra_workout_types?: WorkoutType[];
}

export type SplitProgression = 'calendar' | 'workouts';

/**
 * A day of a split: its workout type, or null for rest. A mixed day plans more types, such as
 * Upper body + Cardio; servers before mixed days omit `extra_workout_type_ids`.
 */
export interface SplitStep {
  workout_type_id: string | null;
  extra_workout_type_ids?: string[];
}

export interface TrainingSplit {
  name: string;
  enabled: boolean;
  start_date: string;
  /** Splits follow logged workouts unless set to calendar, which pins each day to a date. */
  progression?: SplitProgression;
  steps: SplitStep[];
  routine_id?: string | null;
  /** Where a workout-following split stands, from the server's replay of logged workouts. */
  next_step?: number | null;
  rest_saved?: boolean;
  next_date?: string | null;
  /** Past days whose planned workout was not done, from the server's replay (last year only). */
  missed_days?: SplitMissedDay[];
  /** The latest skip: from this date the split stands at this step. */
  shift?: SplitShift | null;
  /**
   * The first day whose workouts can count in another order than by start time. Older servers
   * don't send it and never do so.
   */
  any_order_from?: string | null;
}

/** The split after a skip or its Undo, with Up next on that day; servers before 1.5.0 omit it. */
export interface SplitPosition extends TrainingSplit {
  recommendation?: WorkoutRecommendation | null;
}

export interface SplitMissedDay {
  workout_date: string;
  workout_type_id: string;
  workout_type_ids?: string[];
  /** The split day it was; missing from servers before 1.5.0. */
  step?: number | null;
}

export interface SplitShift {
  from_date: string;
  step: number;
  rest_saved?: boolean;
}

export interface RoutineSet {
  reps: number | null;
  weight_kg: number | null;
  duration_seconds: number | null;
  distance_km: number | null;
  rest_seconds: number | null;
  set_type: SetType;
}

/** The reps to aim for in each working set of a planned exercise. */
export interface RepRange {
  min: number;
  max: number;
}

export interface RoutineDay {
  workout_type_id: string | null;
  workout_type: WorkoutType | null;
  /** A mixed day's other workout types, in order; absent from servers before mixed days. */
  extra_workout_type_ids?: string[];
  /** Those types resolved by the server, for a friend's split whose types you don't have. */
  extra_workout_types?: WorkoutType[];
  movements: {
    exercise_id: string;
    exercise: Exercise;
    sets: RoutineSet[];
    rep_range?: RepRange | null;
  }[];
}

export type RoutineMovement = RoutineDay['movements'][number];

/** Exercises saved to one workout type, filled in when a workout of that type starts. */
export interface WorkoutTypeExercises {
  workout_type_id: string;
  movements: RoutineMovement[];
}

export interface Routine {
  id: string;
  name: string;
  shared: boolean;
  days: RoutineDay[];
}

export interface WeeklyMuscleContribution {
  workout_id: string;
  workout_name: string;
  workout_date: string;
  movement_id: string;
  exercise_id: string;
  exercise_name: string;
  working_sets: number;
  credit_per_set: number;
  set_credits: number;
}

export interface WeeklyMuscleSets {
  muscle_group: string;
  raw_sets: number;
  effective_sets: number;
  average_rpe: number | null;
  /** Absent in dashboards cached before the muscle contribution sheet was added. */
  contributions?: WeeklyMuscleContribution[];
}

export interface WeeklySets {
  week_start: string;
  week_end: string;
  raw_sets: number;
  effective_sets: number;
  unrated_sets: number;
  low_rpe_sets: number;
  rpe_logging_percent: number;
  muscle_groups: WeeklyMuscleSets[];
}

/** Lifetime minutes on Profile; `total_minutes` counts cardio inside a workout once. */
export interface TrainingTime {
  workout_minutes: number;
  workout_count: number;
  cardio_minutes: number;
  cardio_count: number;
  total_minutes: number;
  /** The share of each total brought in by CSV import; missing from older servers. */
  imported_workout_minutes?: number;
  imported_workout_count?: number;
  imported_cardio_minutes?: number;
  imported_cardio_count?: number;
  imported_total_minutes?: number;
}

/** Cardio for one week: all minutes, and each goal zone's progress. */
export interface CardioWeek {
  week_start: string;
  total_minutes: number;
  goals: CardioGoalWeek[];
}

/** Weeks trained in a row. Once it starts, up to two of the seven before each one can be missed. */
export interface WeekStreak {
  /** Trained weeks in the streak still open; 0 when none is. */
  weeks: number;
  /** Trained weeks in the longest streak so far. */
  best: number;
  /** The current week is already trained, so another workout in it doesn't add to `weeks`. */
  this_week: boolean;
}

export interface DashboardData {
  cardio_goals?: CardioGoalWeek[];
  /** The current week then earlier weeks, newest first; absent from dashboards cached by earlier releases. */
  cardio_weeks?: CardioWeek[];
  workouts_this_week: number;
  /** Without cardio-only workouts; missing from older servers. */
  strength_workouts_this_week?: number | null;
  sets_this_week: number;
  volume_this_week_kg: number;
  /** Days in a row, which only the native app shows. */
  current_streak: number;
  /** Absent from older servers and from dashboards cached by earlier releases. */
  week_streak?: WeekStreak | null;
  total_cardio_sessions: number;
  /** Days of cardio saved without a workout by older apps; missing from older servers. */
  cardio_dates_without_workout?: string[];
  cardio_minutes_this_week: number;
  cardio_energy_periods: CardioEnergyPeriod[];
  heatmap: HeatmapDay[];
  weekly_days: WeeklyDayBreakdown[];
  recommendation: WorkoutRecommendation;
  weekly_sets: WeeklySets;
  /** The weeks before `weekly_sets`, newest first; absent from dashboards cached by earlier releases. */
  weekly_sets_history?: WeeklySets[];
  muscle_volume: MuscleVolume[];
  zone2: Zone2Week;
  recent_workouts: TrackedWorkout[];
  /** Whole-log facts; absent from dashboards cached by earlier releases. */
  history?: WorkoutHistorySummary | null;
  /** The saved split and its progress; absent from servers and caches before it was added. */
  training_split?: TrainingSplit | null;
  /**
   * The active split's own days with their exercises, one per step. Empty for a split without a
   * routine, and absent from servers and caches before 1.5.0.
   */
  split_routine_days?: RoutineDay[];
}

export interface WorkoutHistorySummary {
  total_workouts: number;
  /** Workouts other than cardio-only sessions; missing from older servers. */
  strength_workouts?: number | null;
  first_workout_date: string | null;
  last_workout_date: string | null;
  has_sample_workouts: boolean;
}

export interface TrainingBlock {
  id: string;
  name: string;
  start_date: string;
  end_date: string | null;
  /** Optional inclusive target for “days left”; it never ends the block. */
  planned_end_date?: string | null;
  /** A recovery block: its summary has no comparison and later blocks skip it. */
  deload?: boolean;
  /** The block's #rrggbb colour on timelines; absent uses the app's palette. */
  color?: string | null;
  /** Derived by the server on read. */
  workout_count?: number;
  /** Without cardio-only workouts; missing from older servers. */
  strength_workout_count?: number;
}

export interface TrainingBlockInput {
  name: string;
  start_date: string;
  planned_end_date: string | null;
  /** Omit to keep the saved value when editing. */
  deload?: boolean;
  /** Null uses the app's palette; omit to keep the saved colour when editing. */
  color?: string | null;
}

export interface BlockStats {
  block_id: string;
  name: string;
  start_date: string;
  deload?: boolean;
  workout_count: number;
  /** Without cardio-only workouts; missing from older servers. */
  strength_workout_count?: number | null;
  set_count: number;
  volume_kg: number;
  /** Weight and volume PRs dated inside the block. */
  pr_count: number;
}

/** A block's totals next to the last regular block before it. */
export interface TrainingBlockSummary {
  block: BlockStats;
  previous: BlockStats | null;
}

export interface TrainingBlocks {
  blocks: TrainingBlock[];
  /** Workouts dated before the first block. */
  earlier_workout_count?: number;
  earlier_strength_workout_count?: number;
  /** Date of the earliest logged workout. */
  history_start?: string | null;
  /**
   * PR fresh starts, oldest first. "Fresh start" records compare with lifts from a fresh start
   * until the next one.
   */
  fresh_starts?: string[];
  /** Body fresh starts, oldest first. Body graphs open at the latest; PRs ignore them. */
  body_fresh_starts?: string[];
}

/** An exercise's history before the loaded window, condensed by the server. */
/** A cardio exercise's bests, for live distance, time and pace PRs; absent before they existed. */
export interface CardioBests {
  best_distance_km?: number | null;
  best_duration_seconds?: number | null;
  /** The fastest seconds over each set distance reached. */
  best_times?: Array<{ distance_km: number; seconds: number }>;
}

/** The set holding a strength best, for live PR checks and their details. */
export interface StrengthBest {
  /** Estimated 1RM / bodyweight (strength_best), or estimated 1RM in kg (estimate_best). */
  value: number;
  weight_kg: number;
  reps: number;
  bodyweight_kg?: number | null;
  workout_date: string;
  /** What its weight was multiplied by to compare it, on a normalised machine. */
  machine_factor?: number;
}

export interface HistoryBest extends CardioBests {
  best_relative_strength?: number | null;
  /** The best estimated 1RM / bodyweight, which relative strength records compare. */
  strength_best?: StrengthBest | null;
  /** The best estimated 1RM, which a set without a known bodyweight must beat. */
  estimate_best?: StrengthBest | null;
  best_weight_kg: number | null;
  reps_by_weight: Array<{ weight_kg: number; reps: number }>;
}

export interface ExerciseHistoryBaseline extends CardioBests {
  best_relative_strength?: number | null;
  /** The best estimated 1RM / bodyweight, which relative strength records compare. */
  strength_best?: StrengthBest | null;
  /** The best estimated 1RM, which a set without a known bodyweight must beat. */
  estimate_best?: StrengthBest | null;
  block_bests?: Array<HistoryBest & { block_id: string }>;
  /** Bests within each fresh start, until the next one. */
  fresh_start_bests?: Array<HistoryBest & { start_date: string }>;
  exercise_id: string;
  best_weight_kg: number | null;
  /**
   * The most weight lifted at all, also in a warm-up, a drop set or a missed target. Absent from
   * answers of servers before 1.5.0.
   */
  heaviest_weight_kg?: number | null;
  reps_by_weight: Array<{ weight_kg: number; reps: number }>;
  /** Its last workout, with every set of it: two of that workout's exercises can be merged. */
  latest: ExerciseLatestSession | null;
  /** The last one with a working set, when `latest` only has warm-ups. */
  latest_working?: ExerciseLatestSession | null;
  /** How many working sets the workout before that one had, when it had more. */
  working_sets_before?: number | null;
}

export interface ExerciseLatestSession {
  workout_id: string;
  workout_date: string;
  workout_name: string;
  movement_notes: string | null;
  sets: TrackedSet[];
}

export interface MuscleVolume {
  muscle_name: string;
  set_total: number;
}

export interface PersonalRecord {
  bodyweight_kg?: number | null;
  scope?: 'all_time' | 'block' | 'fresh_start';
  block_id?: string | null;
  block_name?: string | null;
  fresh_start_date?: string | null;
  id: string;
  exercise_id: string;
  workout_id: string;
  set_id: string;
  achieved_date: string;
  record_type: PersonalRecordType;
  value: number;
  unit: string;
  /** A strength record's weight in the display unit, or a pace record's set distance in km. */
  normalized_weight: number | null;
  weight_kg?: number | null;
  formula: string | null;
  exercise_name: string | null;
}

export interface TrainingPreferences {
  preferred_weight_unit: 'kg' | 'lb';
  week_start: 'monday' | 'sunday' | 'saturday';
  zone2_goal_minutes: number;
  weekly_muscle_set_goal: number;
  /** Absent on older servers and cached preferences. */
  weekly_muscle_set_goals?: Record<string, number>;
  /** The rest a new set gets when last time gives none; unset by default. Absent on older servers. */
  default_rest_seconds?: number | null;
  /** Partial and assisted reps on every strength set (see extraReps.ts). Absent on older servers. */
  extra_reps_enabled?: boolean;
}

export interface HeartRateZone {
  zone: number;
  min_bpm: number;
  max_bpm: number;
}

export interface CardioGoal {
  zone: number;
  minutes: number;
}

export interface CardioPreferences {
  heart_rate_zones: HeartRateZone[];
  goals: CardioGoal[];
}

export interface CardioGoalWeek {
  zone: number;
  goal_minutes: number;
  completed_minutes: number;
  remaining_minutes: number;
  complete: boolean;
  /** Whether the account has heart-rate zones; missing from older servers. */
  zones_set?: boolean;
}

export interface Zone2Week {
  week_start: string;
  week_end: string;
  goal_minutes: number;
  completed_minutes: number;
  remaining_minutes: number;
  percentage: number;
  complete: boolean;
}

export interface CardioSessionInput {
  session_date: string;
  exercise_id?: string | null;
  activity_type: string;
  duration_minutes: number;
  calories_kcal?: number | null;
  average_heart_rate_bpm?: number | null;
  distance_km?: number | null;
  average_steps_per_minute?: number | null;
  average_speed_kph?: number | null;
  incline_percent?: number | null;
  average_power_watts?: number | null;
  average_mets?: number | null;
  elevation_gain_m?: number | null;
  intensity: string | null;
  zone: string | null;
  qualifies_zone2: boolean;
  notes: string | null;
}

export interface CardioSession extends CardioSessionInput {
  id: string;
  source_workout_id: string | null;
  workout_context?: 'pure_cardio' | 'workout_plus_cardio';
  performed_after_strength?: boolean;
  source_workout_name?: string | null;
  /** Calculated by the server for when the logged value is blank. */
  estimated_mets?: number | null;
  estimated_elevation_gain_m?: number | null;
  created_at: string;
  updated_at: string;
}

export interface CardioScreenshotScan {
  session_date: string | null;
  activity_type: string | null;
  duration_minutes: number | null;
  calories_kcal: number | null;
  average_heart_rate_bpm: number | null;
  distance_km: number | null;
  average_steps_per_minute?: number | null;
  average_speed_kph: number | null;
  elevation_gain_m?: number | null;
  incline_percent?: number | null;
  fields_found: string[];
  warning: string | null;
}

export interface CardioOverview {
  cardio_preferences?: CardioPreferences;
  goal_weeks?: CardioGoalWeek[];
  preferences: TrainingPreferences;
  current_week: Zone2Week;
  previous_weeks: Zone2Week[];
  sessions: CardioSession[];
  energy_periods: CardioEnergyPeriod[];
}

export interface CardioEnergyPeriod {
  period: 'week' | 'month' | '3m' | '6m' | 'year' | 'all';
  start_date: string;
  end_date: string;
  calories_kcal: number;
  logged_sessions: number;
  total_sessions: number;
  previous_start_date: string | null;
  previous_end_date: string | null;
  previous_calories_kcal: number | null;
  average_heart_rate_bpm: number | null;
  previous_average_heart_rate_bpm: number | null;
  distance_km: number;
  previous_distance_km: number | null;
  average_steps_per_minute?: number | null;
  average_speed_kph: number | null;
  previous_average_steps_per_minute?: number | null;
  previous_average_speed_kph: number | null;
  average_incline_percent: number | null;
  previous_average_incline_percent: number | null;
  average_mets: number | null;
  previous_average_mets: number | null;
  elevation_gain_m?: number;
  previous_elevation_gain_m?: number | null;
  heart_rate_sessions: number;
  distance_sessions: number;
  speed_sessions: number;
  incline_sessions: number;
  mets_sessions: number;
  elevation_sessions?: number;
}

export interface CardioMetricsInput {
  calories_kcal: number | null;
  average_heart_rate_bpm: number | null;
  distance_km: number | null;
  average_steps_per_minute?: number | null;
  average_speed_kph: number | null;
  incline_percent: number | null;
  average_power_watts?: number | null;
  average_mets?: number | null;
  elevation_gain_m?: number | null;
}

export interface BodyWeightGoalInput {
  start_date: string;
  target_date: string;
  start_weight_kg: number;
  target_weight_kg: number;
  maintenance_min_kg?: number | null;
  maintenance_max_kg?: number | null;
  active: boolean;
}

export interface BodyWeightGoal extends BodyWeightGoalInput {
  id: string;
  created_at: string;
}

export interface ProgressPoint {
  relative_strength?: number | null;
  bodyweight_kg?: number | null;
  workout_date: string;
  workout_id: string;
  best_weight_kg: number;
  best_reps: number;
  estimated_1rm: number;
  volume_kg: number;
  best_rpe: number | null;
}

/** One workout's sets on one saved machine; null when none or several were pinned. */
export interface MachineProgressPoint extends ProgressPoint {
  machine_photo_id: string | null;
}

export interface ExerciseProgress {
  exercise: Exercise;
  points: ProgressPoint[];
  machine_points?: MachineProgressPoint[];
  personal_best_weight_kg: number;
  personal_best_estimated_1rm: number;
}

export interface ExerciseLibrarySummary {
  exercise_id: string;
  session_count: number;
  last_date: string;
  latest_estimated_1rm: number | null;
  change_kg: number | null;
  change_percent: number | null;
  trend: { date: string; estimated_1rm: number }[];
  /** Estimates are in the reference machine's weights; missing from older servers. */
  normalised?: boolean;
}

export interface ArchiveCounts {
  workouts: number;
  cardio_sessions: number;
  body_check_ins: number;
  custom_exercises: number;
  photos: number;
  /** Absent from servers that predate workout photos. */
  workout_photos?: number;
}

/** What restoring a full backup would bring back, next to what the account holds now. */
export interface ArchivePreview {
  created_at: string | null;
  username: string | null;
  archive: ArchiveCounts;
  current: ArchiveCounts;
  photos_skipped: number;
  /** The backup shared something the account keeps private now; missing on older servers. */
  sharing_kept?: boolean;
  /** The backup shared less than the account does now, and that comes back; missing likewise. */
  sharing_reduced?: boolean;
}

export interface ArchiveRestored {
  restored: ArchiveCounts;
  photos_skipped: number;
}

export interface CsvImportResult {
  batch_id?: string | null;
  workouts_created: number;
  workouts_skipped: number;
  exercises_created: number;
  sets_imported: number;
  body_measurements_created: number;
  body_measurements_updated: number;
  warnings: string[];
}

export interface ImportBatch {
  id: string;
  file_name: string;
  source: string;
  created_at: string;
  workouts: number;
  body_measurements: number;
}
export interface ImportUndoResult {
  workouts_removed: number;
  body_measurements_removed: number;
  body_measurements_preserved: number;
  exercises_removed: number;
}
export interface WorkoutImportOptions {
  exercise_mappings?: Record<string, string>;
  source: 'gym' | 'strengthlevel' | 'hevy' | 'strong';
  weight_unit: 'kg' | 'lb';
  distance_unit: 'km' | 'mi';
  /** Add sessions the member deleted after an earlier import again. */
  restore_deleted?: boolean;
  /** Leave out sessions that look like ones already in Relay. */
  leave_out_similar?: boolean;
}

export interface CsvImportPreview {
  exercise_matches?: { incoming_name: string; exercise_id: string | null; exercise_name: string }[];
  available_exercises?: { id: string; name: string; kind: string }[];
  sessions: {
    workout_date: string;
    name: string;
    exercises: string[];
    sets: number;
    duplicate: boolean;
    /** Deleted by the member after an earlier import; older servers leave it out. */
    deleted?: boolean;
    /** Same day and sets as an imported workout, under another exercise. */
    similar?: boolean;
  }[];
  workouts_to_create: number;
  workouts_to_skip: number;
  /** Sessions the member deleted, whether they are skipped or added again. */
  workouts_deleted?: number;
  /** Sessions that look like ones already in Relay, whether they are added or left out. */
  workouts_similar?: number;
  sets_to_import: number;
  new_exercises: string[];
  warnings: string[];
  body_measurements_to_create?: number;
  body_measurements_to_skip?: number;
}

export interface User {
  id: string;
  username: string;
  display_name: string;
  is_admin: boolean;
  can_upload_videos: boolean;
  created_at: string;
  /** Set after an admin reset: a new password must be chosen before the app can be used. */
  must_change_password?: boolean;
  /** Versioned URL of the account's profile photo; null when it has none. */
  profile_photo_url?: string | null;
  /** Set once by the owner; after that only an administrator can change it. */
  sex?: Sex | null;
  /** Key of the earned border worn around the photo; null for the plain photo. */
  profile_border?: string | null;
  profile_border_name?: string | null;
  /** Earned badges pinned under the name, in order; missing from older servers. */
  profile_badges?: PinnedBadge[];
}

/**
 * A challenge is started by the account and runs for set days; every other badge is earned along
 * the way.
 */
export type BadgeKind = 'badge' | 'challenge';

/** A badge shown on a profile. */
export interface PinnedBadge {
  key: string;
  name: string;
  kind: BadgeKind;
  /** The badge's challenge; missing from older servers. */
  requirement?: string | null;
  /** Tiered badges: the family and the tier in it (1 bronze, 2 silver, 3 gold). */
  family?: string | null;
  tier?: number | null;
  /** Missing where the viewer can't see the profile's details. */
  earned_on?: string | null;
}

export interface BadgeGoal {
  label: string;
  current: number;
  target: number;
  unit: string;
  /** "time" for seconds, where less is better. */
  kind?: 'time' | null;
}

/** A challenge's latest attempt, while its badge is not earned. */
export interface ChallengeRun {
  started_on: string;
  ends_on: string;
  status: 'active' | 'ended';
  /** Including today while active; 0 once ended. */
  days_left: number;
  /** Tiers this run has reached; a run that reached one runs to its end. */
  tiers_reached?: number;
  goals: BadgeGoal[];
  /** What to do next, when the goals alone don't say. */
  note?: string | null;
}

export interface ProfileBadge {
  key: string;
  name: string;
  kind: BadgeKind;
  requirement: string;
  /** Challenges only: how many days a run lasts. */
  days?: number | null;
  /** Tiered badges: the family and the tier in it (1 bronze, 2 silver, 3 gold). */
  family?: string | null;
  tier?: number | null;
  earned_on?: string | null;
  /** Your own qualifying workout when known; absent for friends. */
  earned_workout_id?: string | null;
  pinned: boolean;
  run?: ChallengeRun | null;
  /** How far a counted badge is, while it is not earned. */
  progress?: BadgeGoal | null;
}

export interface ProfileBadges {
  badges: ProfileBadge[];
  /** The pinned badges' keys, in the order shown. */
  pinned: string[];
}

/** A member's collection as their friends see it: what they earned, not how close they are. */
export interface SharedCollection {
  borders: {
    key: string;
    name: string;
    group: string;
    rarity: BorderRarity;
    family?: string | null;
    tier?: number | null;
    unlocked: boolean;
    unlocked_on?: string | null;
    /** Missing from servers before this was added. */
    requirement?: string | null;
  }[];
  badges: {
    key: string;
    name: string;
    kind: BadgeKind;
    requirement: string;
    family?: string | null;
    tier?: number | null;
    earned_on?: string | null;
  }[];
}

export type BorderRarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';

/** A border or badge the account earned and has not yet seen celebrated. */
export interface ProfileUnlock {
  kind: 'border' | 'badge';
  key: string;
  name: string;
  requirement: string;
  unlocked_on: string;
  /** Borders only. */
  rarity?: BorderRarity | null;
  /** Tiered borders and badges. */
  family?: string | null;
  tier?: number | null;
  /** Badges only. */
  badge_kind?: BadgeKind | null;
}

export interface ProfileUnlocks {
  unlocks: ProfileUnlock[];
}

/**
 * A streak border's runs: the latest one and the longest, in Mondays, weeks or months, with room
 * for some time off. In days, the days logged in the border's window up to today, and in its best.
 */
export interface BorderStreak {
  /** "days", "Mondays", "weeks" or "months"; an unknown unit is shown as sent. */
  unit: string;
  /** Length of the latest run, 0 if none. */
  current: number;
  current_start?: string | null;
  current_end?: string | null;
  /** The latest run can still be continued. */
  active: boolean;
  /** When the latest run is over: the first day of the Monday, week or month whose miss ended it. */
  broken_on?: string | null;
  best: number;
  best_start?: string | null;
  best_end?: string | null;
}

/** One profile border: a challenge, and how far the account is towards it. */
export interface ProfileBorder {
  key: string;
  name: string;
  group: string;
  rarity: BorderRarity;
  requirement: string;
  unlocked: boolean;
  /** The day the account first met the requirement; null while locked or from older servers. */
  unlocked_on?: string | null;
  /**
   * Missing only for a strength or speed border while the account has not set its sex. A time
   * (`kind: 'time'`) is in seconds and less is better; its current is 0 before a first try.
   */
  progress: { current: number; target: number; unit: string; kind?: 'time' } | null;
  needs_sex: boolean;
  /** Streak borders only; a locked one's progress counts the current run. */
  streak?: BorderStreak | null;
  /** A tiered border's family and its place in it, from 1; absent for a single border. */
  family?: string | null;
  tier?: number | null;
  /** Limited editions only: a yearly event, and whether it can be earned now. */
  kind?: 'event' | null;
  status?: 'active' | 'upcoming' | 'ended' | null;
  starts_on?: string | null;
  ends_on?: string | null;
  /** Days left including today while open, or days until it opens while upcoming. */
  days_left?: number | null;
  /** Your own qualifying workout when known. */
  unlocked_workout_id?: string | null;
  /** A locked border chased inside a time limit: the window it is being chased in now. */
  attempt?: BorderAttempt | null;
}

/**
 * Where a time-limited border stands now. "rolling": the last `days` days up to today (Everest,
 * Seven Summits), with each day's amount. "period": this calendar month or week (Marathon Month,
 * Cardiomaniac). Amounts are in the border's progress unit. Missing from older servers.
 */
export interface BorderAttempt {
  kind: 'rolling' | 'period' | (string & {});
  days: number;
  starts_on: string;
  ends_on: string;
  current: number;
  /** Rolling only: [day, amount] for each day with an amount, oldest first. */
  entries?: [string, number][];
}

export interface ProfileBorders {
  selected: string | null;
  sex: Sex | null;
  borders: ProfileBorder[];
}

/** The account's whole collection in one request; older servers answer 404. */
export interface ProfileCollection {
  borders: ProfileBorders;
  badges: ProfileBadges;
}

/** A border or badge earned inside a weekly review's range. */
export interface CollectionProgressEarned {
  type: 'border' | 'badge' | (string & {});
  key: string;
  name: string;
  rarity?: BorderRarity | null;
  family?: string | null;
  tier?: number | null;
  badge_kind?: BadgeKind | null;
  earned_on: string;
}

/** A border's next tier that moved closer inside a weekly review's range. */
export interface CollectionProgressItem {
  key: string;
  name: string;
  group: string;
  rarity: BorderRarity;
  family?: string | null;
  tier?: number | null;
  /** Progress read the day before the range, and at its end. */
  before: number;
  current: number;
  target: number;
  unit: string;
  /** "time": seconds, less is better, 0 before a first try. */
  kind?: 'time' | null;
}

export interface CollectionProgress {
  start: string;
  end: string;
  earned: CollectionProgressEarned[];
  /** Closest to unlocking first. */
  progressed: CollectionProgressItem[];
}

/** The borders deleting a workout would take away, in the order the collection lists them. */
export interface WorkoutBorderImpact {
  borders: { key: string; name: string; rarity: BorderRarity; worn: boolean }[];
  /** Missing from older servers. */
  badges?: {
    key: string;
    name: string;
    kind: BadgeKind;
    family?: string | null;
    tier?: number | null;
    pinned: boolean;
  }[];
}

/** Who may upload workout videos: nobody, administrators only, or every account. */
export type VideoUploadMode = 'off' | 'admin' | 'everyone';

export interface AdminUser {
  id: string;
  username: string;
  display_name: string;
  is_admin: boolean;
  disabled_at: string | null;
  /** An admin reset the password and the person has not chosen a new one yet. */
  must_change_password: boolean;
  /** The person asked for a temporary password from the sign-in screen and is still waiting. */
  password_reset_requested_at?: string | null;
  /** Someone gave this account's name on the sign-in screen and is waiting for its username. */
  username_reminder_requested_at?: string | null;
  created_at: string;
  last_active_at: string | null;
  /** Admin-only live activity, including accounts that do not share with friends. */
  presence?: FriendPresence;
  signed_in_devices: number;
  /** Versions of all unexpired sign-ins, newest first; null means not reported. */
  client_versions?: { version: string | null; devices: number }[];
  workouts: number;
  photos: number;
  photo_bytes: number;
  video_sessions: number;
  sex?: Sex | null;
}

/** A signed-out person waiting for an administrator to give them a temporary password. */
export interface PasswordResetRequest {
  user_id: string;
  username: string;
  display_name: string;
  requested_at: string;
}

/** A signed-out person who gave this account's name and is waiting to be told its username. */
export type UsernameReminderRequest = PasswordResetRequest;

export interface ServerSettings {
  video_uploads: VideoUploadMode;
  allow_registration: boolean;
  invite_code_required: boolean;
}

/** Hidden limits an admin can adjust; users are never told they exist. */
export interface AccountLimits {
  workouts_per_account: number;
  cardio_sessions_per_account: number;
  custom_exercises_per_account: number;
  photos_per_account: number;
  workout_photos_per_account: number;
  saves_per_minute: number;
  exercises_per_workout: number;
  sets_per_workout: number;
  workout_note_characters: number;
  exercise_note_characters: number;
  set_note_characters: number;
  photo_upload_megabytes: number;
}

export type AccountLimitName = keyof AccountLimits;

export interface AccountLimitsSettings {
  values: AccountLimits;
  defaults: AccountLimits;
  bounds: Record<AccountLimitName, { minimum: number; maximum: number }>;
}

export interface ServerSettingsUpdate {
  video_uploads?: VideoUploadMode;
  allow_registration?: boolean;
}

export interface ServerStatus {
  disk: { total_bytes: number; used_bytes: number; free_bytes: number };
  database_bytes: number;
  photos: number;
  photo_bytes: number;
  video_file_bytes: number;
  video_queue: Record<string, number>;
  /** Releases used by sign-ins in the last 30 days, newest first. */
  client_versions?: ClientVersionUsage[];
  /** Saves from older releases are refused; null accepts every release. */
  minimum_write_version?: string | null;
}

export interface ClientVersionUsage {
  /** Null for sign-ins not used since releases started reporting their version. */
  version: string | null;
  users: number;
  sessions: number;
  last_seen_at: string;
  /** Native builds within this compatibility release. Older servers omit the breakdown. */
  native_clients?: { client: string; sessions: number }[];
}

export interface AuthConfig {
  registration_open: boolean;
  invite_code_required: boolean;
}

export interface LoginInput {
  username: string;
  password: string;
}

export interface RegisterInput {
  username: string;
  password: string;
  display_name: string;
  invite_code: string | null;
}

/** What to check before registering; leave out a name that is not known yet. */
export interface SignupCheckInput {
  invite_code: string | null;
  display_name?: string;
  username?: string;
}

/** Null, or missing, for a name that was not asked about. */
export interface SignupCheck {
  display_name_available?: boolean | null;
  username_available?: boolean | null;
  /** The username asked about when it is free, or else a free one like it. */
  username_suggestion?: string | null;
}

export interface ProfileUpdateInput {
  display_name?: string;
  username?: string;
  /** Accepted once: the server refuses to change a sex that is already set. */
  sex?: Sex;
}

export type Sex = 'male' | 'female';
export interface AppFeedback {
  id: string;
  username: string;
  message: string;
  created_at: string;
  resolved_at: string | null;
  resolved_by: string | null;
}

/** Who can see a profile: nobody, its friends (`followers`, "Friends only"), or everyone. */
export type ProfileVisibility = 'private' | 'followers' | 'public';

/** Who can see the profile and what it shares beyond its workouts, cardio and profile photo. */
export interface SharingChoices {
  visibility: ProfileVisibility;
  share_notes: boolean;
  share_body_weight: boolean;
  /** Tape measurements, drawn on the profile's body outline. */
  share_body_sizes: boolean;
  share_goals: boolean;
  share_machine_photos: boolean;
  /** Friends see whether you are online and when you were last active. */
  share_online_status: boolean;
  /** Friends see the name of a workout while you are doing it. */
  share_live_workouts: boolean;
}

export interface SharingSettings extends SharingChoices {
  /** Friend requests waiting for this account to accept or decline. */
  pending_requests: number;
}

/** What identifies a member beside their name: their photo and the border around it. */
type MemberAvatarField = 'id' | 'display_name' | 'profile_photo_url' | 'profile_border';

/** `incoming` requests asked you; `outgoing` requests are yours, waiting for them. */
export type FriendStatus = 'none' | 'incoming' | 'outgoing' | 'friends';

export interface SharedProfileSummary {
  id: string;
  display_name: string;
  profile_photo_url: string | null;
  /** The earned border around the photo, and its name for the profile itself. */
  profile_border?: string | null;
  profile_border_name?: string | null;
  /** The day the member unlocked the border they wear; null when unknown. */
  profile_border_unlocked_on?: string | null;
  /** The worn border's challenge at the member's standard; only for those who can view. */
  profile_border_requirement?: string | null;
  /** Sent only to those who can view the profile. */
  sex?: Sex | null;
  member_since: string;
  /** Private is returned only when viewing your own profile. */
  visibility: ProfileVisibility;
  is_you: boolean;
  friend_status: FriendStatus;
  /** When the friendship was accepted; requests have no start date. */
  friends_since?: string | null;
  /** False for a friends-only profile of a non-friend: only its name and photo are shown. */
  can_view: boolean;
  workout_count: number | null;
  /** Workouts in the last 30 days. */
  recent_workout_count: number | null;
  last_workout_date: string | null;
  /** Shared cardio sessions and PRs (one per set), as counted on the member's Today. */
  cardio_count?: number | null;
  record_count?: number | null;
  /** Workouts other than cardio-only sessions; missing from older servers. */
  strength_workout_count?: number | null;
  /** How many of the strength workouts, and of the workouts in the last 30 days, came from a CSV import. */
  imported_workout_count?: number | null;
  imported_recent_workout_count?: number | null;
  /** The last 30 days without cardio-only sessions; missing from older servers. */
  recent_strength_workout_count?: number | null;
  imported_recent_strength_workout_count?: number | null;
  /** Badges pinned under the name; on a single profile from newer servers only. */
  profile_badges?: PinnedBadge[] | null;
  shares: {
    notes: boolean;
    body_weight: boolean;
    body_sizes?: boolean;
    goals: boolean;
    machine_photos: boolean;
  } | null;
}

export interface SuggestedProfileSummary extends SharedProfileSummary {
  username: string;
}

export interface SuggestedProfilePage {
  profiles: SuggestedProfileSummary[];
  total: number;
  page: number;
  page_size: number;
}

export interface SharingConnection {
  id: string;
  display_name: string;
  profile_photo_url: string | null;
  profile_border?: string | null;
  since: string;
  /** Present on notification snapshots; read notices remain available in the bell. */
  is_read?: boolean;
}

/** A friend, `since` the friendship began, with their latest session and recent training. */
/** A friend's workout in progress. */
export interface LiveWorkout {
  name: string;
  kind: 'strength' | 'cardio';
  started_at: string;
}

/** What a friend shares live. Online fields are null when they hide their online status. */
export interface FriendPresence {
  online: boolean | null;
  last_active_at: string | null;
  workout: LiveWorkout | null;
}

export interface FriendActivity extends SharingConnection {
  latest: { workout: TrackedWorkout; reactions: WorkoutReactions } | null;
  /** Workouts in the last 30 days. */
  recent_workout_count: number;
  /** The same without cardio-only sessions; missing from older servers. */
  recent_strength_workout_count?: number;
  /** Dates with a workout in roughly the last week, oldest first. */
  training_dates: string[];
  /** Absent when the friend shares no live activity. */
  presence?: FriendPresence | null;
}

export interface FriendConnections {
  /** A private account sees only the members it blocked, so it can still unblock them. */
  locked?: boolean;
  /** Most recent activity first. */
  friends: FriendActivity[];
  /** Requests waiting for you, and yours waiting for them. */
  requests: SharingConnection[];
  sent: SharingConnection[];
  blocked: SharingConnection[];
}

/**
 * A member's best set of one lift: the working set with their highest estimated one-rep max, or on
 * an assisted lift the one with the least help.
 */
export interface LiftBest {
  /** The member's own exercise. */
  exercise_id: string;
  weight_kg: number;
  reps: number;
  estimated_1rm: number;
  achieved_date: string;
  /** The member normalises this exercise's machines, so the weights are its reference machine's. */
  normalised: boolean;
  /** The weight is help: less is better, and the estimate says nothing. Absent on older servers. */
  assisted?: boolean;
}

/** One of your strength exercises, with each member's best when they have logged it. */
export interface LiftComparison {
  exercise_id: string;
  name: string;
  muscle_group: string;
  equipment: string | null;
  yours: LiftBest | null;
  theirs: LiftBest | null;
}

export interface LiftComparisons {
  /** The exercises your head to heads show, in the order you added them. */
  selected: string[];
  /** Every exercise you can choose, by name. */
  lifts: LiftComparison[];
}

export interface LiftRanking {
  member: Pick<SharedProfileSummary, MemberAvatarField>;
  is_you: boolean;
  best: LiftBest;
}

/**
 * A saved reaction: one of the original names ('like', 'love', 'strong', 'fire', 'clap',
 * 'trophy', 'run') or any single emoji. See `reactionEmoji` in friendFeedData.
 */
export type WorkoutReactionKind = string;

export interface WorkoutReactions {
  counts: Array<{ reaction: WorkoutReactionKind; count: number }>;
  yours: WorkoutReactionKind | null;
  comment_count?: number;
}

export interface WorkoutReactionPerson {
  id: string;
  display_name: string;
  profile_photo_url: string | null;
  profile_border?: string | null;
  reaction: WorkoutReactionKind;
}

export interface WorkoutReactionPage {
  items: WorkoutReactionPerson[];
  total: number;
  next_offset: number | null;
}

export interface WorkoutComment {
  id: string;
  author: Pick<SharingConnection, MemberAvatarField>;
  body: string;
  reaction?: WorkoutReactionKind | null;
  parent_id: string | null;
  reply_to: WorkoutComment['author'] | null;
  created_at: string;
  edited_at: string | null;
  can_edit: boolean;
  can_delete: boolean;
  reactions: WorkoutReactions;
}

export interface CommentPage {
  reactions?: WorkoutReactions;
  total: number;
  next_offset: number | null;
  items: WorkoutComment[];
}

export interface CommentNotice extends SharingConnection {
  notice_id: string;
  kind: 'comment' | 'reply' | 'comment_reaction';
  comment_id: string;
  workout_id: string;
  workout_name: string;
  body: string;
  reaction: WorkoutReactionKind | null;
}

/** A friend's latest workout or cardio session. */
export interface FriendFeedItem {
  friend: Pick<SharingConnection, MemberAvatarField> & {
    presence?: FriendPresence | null;
  };
  workout: TrackedWorkout;
  reactions: WorkoutReactions;
}

/** One workout in Social's feed: yours or a friend's, with only what its owner shares. */
export interface TimelineItem {
  member: Pick<SharingConnection, MemberAvatarField> & {
    is_you: boolean;
  };
  workout: TrackedWorkout;
  reactions: WorkoutReactions;
  /** Weight and reps records set in the workout. */
  record_count: number;
}

export interface Timeline {
  /** Newest first. */
  items: TimelineItem[];
  has_more: boolean;
}

export interface FriendFeed {
  items: FriendFeedItem[];
  /** Friends who share, including those without a session yet. */
  friends: number;
  /** Friends with a session available in the feed. */
  with_sessions: number;
}

/** A reaction to one of your workouts; `since` is when it was given. */
export interface ReactionNotice extends SharingConnection {
  workout_id: string;
  workout_name: string;
  reaction: WorkoutReactionKind;
}

export interface SharingNotifications {
  comments?: CommentNotice[];
  /** Friend requests waiting for you. */
  requests: SharingConnection[];
  /** Your friend requests that were accepted; `since` is when. */
  accepted: SharingConnection[];
  reactions?: ReactionNotice[];
}

export interface NotificationReadReference {
  kind: 'request' | 'accepted' | 'reaction' | 'comment';
  id: string;
  since: string;
  workout_id?: string;
}

export interface SharedBodyMeasurement {
  measurement_date: string;
  weight_kg: number;
  body_fat_pct: number | null;
}

export interface SharedGoals {
  cardio_goals?: CardioGoalWeek[];
  body_weight: Omit<BodyWeightGoalInput, 'active'> | null;
  zone2: Zone2Week;
}

export type SharedCardioSession = Pick<
  CardioSession,
  | 'id'
  | 'session_date'
  | 'activity_type'
  | 'duration_minutes'
  | 'calories_kcal'
  | 'average_heart_rate_bpm'
  | 'distance_km'
  | 'average_steps_per_minute'
  | 'average_speed_kph'
  | 'incline_percent'
  | 'average_power_watts'
  | 'average_mets'
  | 'zone'
  | 'qualifies_zone2'
  | 'notes'
>;

/** Complete calendar data for the viewed account, independent of workout list filters. */
export interface SharedConsistency {
  heatmap: HeatmapDay[];
  /** Days in a row, which only the native app shows. */
  current_streak: number;
  /** Absent from older servers. */
  week_streak?: WeekStreak | null;
  training_days: number;
  workout_types: WorkoutType[];
  /** The member's split while it is on; absent from servers before it was shared. */
  training_split?: TrainingSplit | null;
}

export interface SharedProfile extends SharedProfileSummary {
  consistency?: SharedConsistency | null;
  body_weight: SharedBodyMeasurement[] | null;
  /** Newest first; absent or null unless the member shares them. */
  body_sizes?: BodySizeLog[] | null;
  goals: SharedGoals | null;
  cardio_sessions: SharedCardioSession[] | null;
  cardio_total?: number | null;
  training_time?: TrainingTime | null;
  /** The same totals from this day last year onwards. */
  training_time_past_year?: TrainingTime | null;
}

export interface SharedWorkoutPage {
  total: number;
  workouts: TrackedWorkout[];
  personal_records: PersonalRecord[];
  reactions?: Record<string, WorkoutReactions>;
}

export interface SharedWorkoutFilters {
  category: WorkoutCategory | '';
  workout_type_id?: string;
  exercise_id: string;
  machine_photo_id: string;
  start_date: string;
  end_date: string;
}

/** A profile history tab's server filter: no cardio-only workouts, or only those. */
export type SharedWorkoutKind = 'strength' | 'cardio';

export interface SharedWorkoutFilterOptions {
  workout_types?: WorkoutType[];
  exercises: { id: string; name: string }[];
  machines: MachinePhoto[];
}

/** `machine_kg` on this machine feels like `reference_kg` on the reference machine. */
export interface MachineWeight {
  id: string;
  caption: string;
  thumbnail_url: string;
  workout_count: number;
  last_used_date: string | null;
  machine_kg: number | null;
  reference_kg: number | null;
}

export interface WeightMapping {
  enabled: boolean;
  reference_machine_id: string | null;
  machines: MachineWeight[];
}
