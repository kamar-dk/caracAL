import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { BeatService } from '../../services/beat.service';
import { CommandService } from '../../services/command.service';
import { CommandResult } from '../../models/settings.model';

interface Row {
  path: string;
  label: string;
  hint: string;
}

const ROWS: Row[] = [
  {
    path: 'sell.items',
    label: 'Combat characters sell',
    hint: 'item ids or names. Nothing else is sold',
  },
  {
    path: 'sell.merchantItems',
    label: 'Merchant sells',
    hint: 'item ids or names. Nothing else is sold',
  },
];

function splitList(text: string): string[] {
  return text.split(',').map((s) => s.trim()).filter(Boolean);
}

function getPath(obj: unknown, path: string): unknown {
  let cur: unknown = obj;
  for (const key of path.split('.')) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[key];
  }
  return cur;
}

/** Settings that are the same for every character. They are saved for "*" (all characters). */
@Component({
  selector: 'app-shared-card',
  imports: [FormsModule, MatCardModule],
  templateUrl: './shared-card.component.html',
  styleUrl: './shared-card.component.scss',
})
export class SharedCardComponent {
  private readonly beats = inject(BeatService);
  private readonly commands = inject(CommandService);

  readonly rows = ROWS;
  readonly canSend = computed(() => this.commands.enabled() && !!this.commands.token());

  /** Every item, for the suggestions when adding one. */
  readonly itemOptions = computed(() => {
    const data = this.beats.itemData();
    if (!data) return [];
    return Object.entries(data.items)
      .map(([id, def]) => ({ id, name: def.name ?? id }))
      .sort((a, b) => a.name.localeCompare(b.name));
  });

  readonly drafts = signal<Record<string, string>>({});
  readonly status = signal('');
  private statusTimer: ReturnType<typeof setTimeout> | undefined;

  /** What a character is using right now (the first one that reports it). */
  private current(row: Row): string[] | null {
    for (const c of this.beats.characters()) {
      const v = c.effective?.[row.path];
      if (Array.isArray(v)) return v.map(String);
    }
    return null;
  }

  display(row: Row): string {
    const v = this.current(row);
    if (!v) return 'no character reports this yet';
    return v.length ? v.join(', ') : 'nothing';
  }

  /** The list saved for all characters from the dashboard, if any. */
  private saved(row: Row): string[] | undefined {
    const v = getPath(this.beats.settings()?.global, row.path);
    return Array.isArray(v) ? v.map(String) : undefined;
  }

  isShared(row: Row): boolean {
    return this.saved(row) !== undefined;
  }

  /** Saved, but the characters are not using it yet. */
  waiting(row: Row): string | null {
    const saved = this.saved(row);
    const now = this.current(row);
    if (!saved || !now) return null;
    if (JSON.stringify(saved) === JSON.stringify(now)) return null;
    return saved.length ? saved.join(', ') : 'nothing';
  }

  /** Characters that have their own list, which wins over the shared one. */
  overrides(row: Row): string[] {
    const characters = this.beats.settings()?.characters ?? {};
    return Object.entries(characters)
      .filter(([, values]) => getPath(values, row.path) !== undefined)
      .map(([name]) => name);
  }

  draft(row: Row): string {
    return this.drafts()[row.path] ?? (this.current(row) ?? []).join(', ');
  }

  setDraft(path: string, text: string) {
    this.drafts.update((d) => ({ ...d, [path]: text }));
  }

  /** From the "Add an item" box: accepts the item's id or its name. */
  add(row: Row, value: string) {
    const text = value.trim().toLowerCase();
    if (!text) return;
    const hit = this.itemOptions().find((o) => o.id.toLowerCase() === text || o.name.toLowerCase() === text);
    if (!hit) return this.show(`Unknown item "${value.trim()}"`);

    const list = splitList(this.draft(row));
    if (!list.includes(hit.id)) list.push(hit.id);
    this.setDraft(row.path, list.join(', '));
  }

  apply(row: Row) {
    this.run(this.commands.set('*', row.path, splitList(this.draft(row))), row.path);
  }

  reset(row: Row) {
    this.run(this.commands.unset('*', row.path), row.path);
  }

  private async run(request: Promise<CommandResult>, path: string) {
    const result = await request;
    if (result.ok) {
      // let the input follow what the characters really use again
      this.drafts.update((d) => {
        const { [path]: _gone, ...rest } = d;
        return rest;
      });
    }
    this.show(result.ok ? 'Saved' : (result.error ?? 'Failed'));
  }

  private show(text: string) {
    this.status.set(text);
    clearTimeout(this.statusTimer);
    this.statusTimer = setTimeout(() => this.status.set(''), 5000);
  }
}