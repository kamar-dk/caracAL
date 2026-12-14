import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { BeatService } from './beat.service';

interface HuntTotal {
  name: string;
  total: number;
}

const STORAGE_KEY = 'hunt-totals';

function load(): Record<string, HuntTotal> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
  } catch {
    return {};
  }
}

/** Remembers how many kills each character's current hunt started with. */
@Injectable({ providedIn: 'root' })
export class HuntProgressService {
  private readonly beats = inject(BeatService);

  readonly totals = signal<Record<string, HuntTotal>>(load());

  constructor() {
    effect(() => {
      const characters = this.beats.characters();
      const current = untracked(() => this.totals());
      const next = { ...current };
      let changed = false;

      for (const c of characters) {
        const hunt = c.hunt;
        const known = next[c.name];

        if (!hunt) {
          if (known) {
            delete next[c.name];
            changed = true;
          }
        } else if (!known || known.name !== hunt.name || hunt.left > known.total) {
          next[c.name] = { name: hunt.name, total: hunt.left };
          changed = true;
        }
      }

      if (!changed) return;
      this.totals.set(next);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // storage can be unavailable or full: the bar still works without it
      }
    });
  }
}
