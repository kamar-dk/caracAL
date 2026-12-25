import { Injectable, computed, inject, signal } from '@angular/core';
import { BeatService } from './beat.service';
import { CommandResult } from '../models/settings.model';

const TOKEN_KEY = 'dashboard-command-token';

function readStoredToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? '';
  } catch {
    return '';
  }
}

@Injectable({ providedIn: 'root' })
export class CommandService {
  private readonly beats = inject(BeatService);

  readonly token = signal(readStoredToken());
  readonly remember = signal(readStoredToken() !== '');

  /** The feed only accepts commands when caracAL was started with DASHBOARD_TOKEN. */
  readonly enabled = computed(() => this.beats.capabilities()?.commands ?? false);

  setToken(value: string, remember: boolean) {
    this.token.set(value);
    this.remember.set(remember);
    try {
      if (remember && value) localStorage.setItem(TOKEN_KEY, value);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      // storage blocked: the token then only lives until the page is closed
    }
  }

  set(character: string, path: string, value: unknown): Promise<CommandResult> {
    return this.beats.sendCommand({ type: 'set', character, path, value, token: this.token() });
  }

  unset(character: string, path: string): Promise<CommandResult> {
    return this.beats.sendCommand({ type: 'unset', character, path, token: this.token() });
  }
}