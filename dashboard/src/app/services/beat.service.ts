import { Injectable, signal, computed } from '@angular/core';
import { io } from 'socket.io-client';
import { StatBeat } from '../models/stat-beat.model';
import { BankSnapshot } from '../models/bank.model';
import { Atlas } from '../models/atlas.model';
import { AchievementsSnapshot } from '../models/achievements.model';
import { Minimap } from '../models/minimap.model';
import { MonsterData } from '../models/monster-data.model';
import { ItemData } from '../models/item-data.model';
import { DropsSnapshot } from '../models/drops.model';
import { CommandResult, SettingsFile } from '../models/settings.model';
import { HistoryReply } from '../models/history.model';

@Injectable({ providedIn: 'root' })
export class BeatService {
  private readonly beats = signal<Record<string, StatBeat>>({});
  readonly bank = signal<BankSnapshot | null>(null);
  readonly atlas = signal<Atlas | null>(null);
  readonly achievements = signal<AchievementsSnapshot | null>(null);
  readonly monsterData = signal<MonsterData | null>(null);
  readonly itemData = signal<ItemData | null>(null);
  readonly drops = signal<DropsSnapshot | null>(null);

  private readonly socket = io(`${location.protocol}//${location.hostname}:1925`);
  readonly settings = signal<SettingsFile | null>(null);
  readonly capabilities = signal<{ commands: boolean } | null>(null);

  readonly connected = signal(false);

  readonly characters = computed(() =>
    Object.values(this.beats()).sort((a, b) => a.name.localeCompare(b.name)),
  );

  readonly characterGold = computed(() =>
    this.characters().reduce((sum, c) => sum + (c.gold ?? 0), 0),
  );

  readonly totalGold = computed(() => this.characterGold() + (this.bank()?.gold ?? 0));

  /** Gold per hour for all characters together, or null until at least one has a rate. */
  readonly totalGoldPerHour = computed(() => {
    const rates = this.characters()
      .map((c) => c.rates?.goldPerHour)
      .filter((r): r is number => typeof r === 'number');
    return rates.length === 0 ? null : rates.reduce((sum, r) => sum + r, 0);
  });

  readonly minimaps = signal<Record<string, Minimap>>({});

  readonly conditionData = signal<Record<string, Record<string, unknown>> | null>(null);

  constructor() {
    const socket = this.socket;

    socket.on('connect', () => this.connected.set(true));
    socket.on('disconnect', () => this.connected.set(false));

    socket.on('beat', (b: StatBeat) =>
      this.beats.update((all) => ({ ...all, [b.name]: b })),
    );
    socket.on('bank', (b: BankSnapshot) => this.bank.set(b));
    socket.on('atlas', (a: Atlas) => this.atlas.set(a));
    socket.on('achievements', (a: AchievementsSnapshot) => this.achievements.set(a));
    socket.on('minimap', (m: Minimap) =>
      this.minimaps.update((all) => ({ ...all, [m.name]: m })),
    );
    socket.on('monster_data', (d: MonsterData) => this.monsterData.set(d));
    socket.on('item_data', (d: ItemData) => this.itemData.set(d));
    socket.on('condition_data', (d: Record<string, Record<string, unknown>>) => this.conditionData.set(d));
    socket.on('drops', (d: DropsSnapshot) => this.drops.set(d));

    socket.on('settings', (s: SettingsFile) => this.settings.set(s));
    socket.on('capabilities', (c: { commands: boolean }) => this.capabilities.set(c));

    socket.on('gone', (name: string) => {
      this.beats.update((all) => {
        const { [name]: _removed, ...rest } = all;
        return rest;
      });
      this.minimaps.update((all) => {
        const { [name]: _removed, ...rest } = all;
        return rest;
      });
    });
  }

  sendCommand(cmd: {
    type: 'set' | 'unset';
    character: string;
    path: string;
    value?: unknown;
    token: string;
    }): Promise<CommandResult> {
      return new Promise((resolve) => {
        // needs socket.io-client 4.4 or newer for timeout()
        this.socket.timeout(5000).emit('command', cmd, (err: Error | null, res: CommandResult) => {
          resolve(err ? { ok: false, error: 'No answer from the feed' } : res);
        });
      });
  }

  /** Gold samples from the database, asked for through the feed. */
  loadHistory(days: number): Promise<HistoryReply> {
    return new Promise((resolve) => {
      this.socket.timeout(15000).emit('history', { days }, (err: Error | null, res: HistoryReply) => {
        resolve(err ? { ok: false, error: 'No answer from the feed' } : res);
      });
    });
  }
}