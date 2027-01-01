// ── Google Calendar Integration Types ─────────────────────────────────────────
// access_token and refresh_token are stored AES-256-GCM encrypted in DB.
// These types never expose the raw token values to the client.

export type GoogleSyncStatus = "idle" | "syncing" | "success" | "error";

export interface GoogleCalendarConnection {
  id:                     string;
  user_id:                string;
  google_account_email:   string;
  google_account_name:    string | null;
  google_account_picture: string | null;
  token_expires_at:       string | null;
  scopes:                 string[];
  is_active:              boolean;
  auto_create_events:     boolean;
  last_sync_at:           string | null;
  last_sync_status:       GoogleSyncStatus;
  last_error:             string | null;
  created_at:             string;
  updated_at:             string;
}

// Internal DB row — includes encrypted token fields (server-only)
export interface GoogleCalendarConnectionRow extends GoogleCalendarConnection {
  access_token:  string;  // AES-256-GCM encrypted
  refresh_token: string;  // AES-256-GCM encrypted
}

// Public shape returned by GET /api/google-calendar/status (no tokens)
export interface GoogleConnectionStatus {
  connected:  boolean;
  connection: Omit<GoogleCalendarConnection, "user_id"> | null;
}

// Google OAuth token exchange response
export interface GoogleTokenResponse {
  access_token:  string;
  refresh_token?: string;
  expires_in:    number;
  token_type:    string;
  scope:         string;
}

// Google userinfo response
export interface GoogleUserInfo {
  id:             string;
  email:          string;
  name:           string;
  picture:        string;
  verified_email: boolean;
}

// Normalized event shape returned by GET /api/google-calendar/events
// Shared by the dashboard and workspace calendar.
export interface CalendarReminder {
  method: "popup" | "email";
  minutes: number;
}

export interface CreateCalendarEventInput {
  title: string;
  description: string;
  location: string;
  start: string;
  end: string;
  timezone: string;
  reminders: CalendarReminder[];
}

export interface NormalizedCalendarEvent {
  id:          string;
  title:       string;
  description: string | null;
  location:    string | null;
  htmlLink:    string;
  start:       string;   // ISO datetime (timed) or "YYYY-MM-DD" (all-day)
  end:         string;
  isAllDay:    boolean;
  timezone:    string | null;
  reminders?: { useDefault: boolean; overrides?: CalendarReminder[] };
  attendees: {
    email:          string;
    name:           string | null;
    responseStatus: string | null;
    isSelf:         boolean;
  }[];
}

export interface CalendarEventsResponse {
  connected: boolean;
  events:    NormalizedCalendarEvent[];
  error?:    string;
}

// Payload passed to GoogleCalendarSyncService
export interface SyncBookingPayload {
  bookingId:        string;
  calendarId:       string;
  calendarName:     string;
  userId:           string;
  visitorName:      string;
  visitorEmail:     string;
  visitorPhone:     string | null;
  visitorNotes:     string | null;
  startsAt:         string;  // ISO UTC
  endsAt:           string;  // ISO UTC
  timezone:         string;
  meetingUrl:       string | null;
  location:         string | null;
  customFormResponses: Record<string, unknown>;
  correlationId:    string | null;
  /** Quem recebe o evento no Google (auth user id do responsável da agenda).
   *  Sem ele, usa a conexão do dono e respeita "criar eventos automaticamente". */
  organizerUserId?: string | null;
}
