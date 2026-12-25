export interface Place {
  map: string;
  x: number;
  y: number;
}

export type PlaceValue = string | Place;

export interface SettingsValues {
  combat?: {
    monsters?: string[];
    places?: PlaceValue[];
    switchMinutes?: number;
    minXp?: number;
  };
  hunt?: {
    maxMonsterAttack?: number;
    skipMonsters?: string[];
    fallbackMonsters?: string[];
    fallbackPlaces?: PlaceValue[];
    switchMinutes?: number;
    minXp?: number;
  };
}

/** The contents of dashboard-settings.json */
export interface SettingsFile {
  version: number;
  global: SettingsValues;
  characters: Record<string, SettingsValues>;
}

export interface CommandResult {
  ok: boolean;
  error?: string;
}