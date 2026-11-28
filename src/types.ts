export type Units = 'mi' | 'km';
export type Plan = 'free' | 'plus';
export type Climate = 'cold' | 'mixed' | 'hot-humid' | 'hot-dry' | 'marine';
export type FuelType = 'gas' | 'hybrid' | 'diesel' | 'electric';
export type Usage = 'normal' | 'severe';
export type OwnerType = 'place' | 'vehicle';

export interface Profile {
  name: string;
  units: Units;
  plan: Plan;
  createdAt: string;
}

export interface Place {
  id: string;
  name: string;
  address?: string;
  yearBuilt?: number;
  climate: Climate;
  systems: string[];
  createdAt: string;
}

export interface Vehicle {
  id: string;
  name: string;
  year?: number;
  make?: string;
  model?: string;
  trim?: string;
  vin?: string;
  fuel: FuelType;
  usage: Usage;
  odometer: number;
  odometerAt: string;
  milesPerYear: number;
  createdAt: string;
}

export interface Task {
  id: string;
  ownerId: string;
  ownerType: OwnerType;
  name: string;
  group: string;
  everyMonths?: number;
  everyMiles?: number;
  /** When the schedule started counting (date added) if never logged. */
  startAt: string;
  startMiles?: number;
  lastDoneAt?: string;
  lastDoneMiles?: number;
  source: 'standard' | 'custom';
  tip?: string;
}

export interface AttachmentMeta {
  id: string;
  name: string;
  type: string;
  size: number;
}

export interface LogEntry {
  id: string;
  ownerId: string;
  ownerType: OwnerType;
  date: string;
  odometer?: number;
  title: string;
  taskIds: string[];
  vendor?: string;
  cost?: number;
  notes?: string;
  summary?: string;
  attachments: AttachmentMeta[];
  createdAt: string;
}

export interface AppState {
  version: 1;
  profile: Profile | null;
  places: Place[];
  vehicles: Vehicle[];
  tasks: Task[];
  entries: LogEntry[];
  usage: { month: string; aiScans: number };
  /** True while the user is exploring the built-in sample household. */
  isSample?: boolean;
  onboarded?: boolean;
}

export const emptyState = (): AppState => ({
  version: 1,
  profile: null,
  places: [],
  vehicles: [],
  tasks: [],
  entries: [],
  usage: { month: '', aiScans: 0 },
});
