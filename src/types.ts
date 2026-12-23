export type UserRole = 'ADMIN' | 'GESTOR' | 'CIDADÃO';
export type EventSeverity = 'Baixa' | 'Média' | 'Alta';
export type EventStatus = 'Aberto' | 'Em Atendimento' | 'Resolvido';

export interface EventAddress {
  street?: string;
  street_number?: string;
  complement?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  country?: string;
  postal_code?: string;
}

export interface UserProfile {
  id: string;
  email: string;
  role: UserRole;
  name?: string;
  municipality?: string;
}

export interface MarkerEvent extends EventAddress {
  id: string;
  event_type_id: string; // Refers to event_types.id
  event_type_name?: string; // Loaded via JOIN for display/export
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  observation: string;
  municipality: string;
  lat: number;
  lng: number;
  user_id?: string;
  severity?: EventSeverity;
  status?: EventStatus;
  photo_url?: string | null;
}

export interface FilterState {
  municipality: string;
  eventType: string;
  startDate: string;
  endDate: string;
}

export const INITIAL_TYPES = [
  'Afundamento do Pavimento',
  'Alagamento',
  'Cheia',
  'Deslizamento',
  'Enxurrada',
  'Estiagem',
  'Falta de Água',
  'Inundação',
  'Queda de Ponte',
  'Seca'
];
