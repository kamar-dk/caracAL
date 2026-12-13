import { Injectable, signal, computed } from '@angular/core';
import { io } from 'socket.io-client';
import { StatBeat } from '../models/stat-beat.model';

@Injectable({ providedIn: 'root' })
export class BeatService {
    private readonly beats = signal<Record<string, StatBeat>>({});

    readonly connected = signal(false);

    readonly characters = computed(() =>
        Object.values(this.beats()).sort((a, b) => a.name.localeCompare(b.name)),
    );

    readonly totalGold = computed(() =>
        this.characters().reduce((sum, c) => sum + (c.gold ?? 0), 0),
    );

    constructor() {
        const socket = io('http://localhost:1925');

        socket.on('connect', () => this.connected.set(true));
        socket.on('disconnect', () => this.connected.set(false));

        socket.on('beat', (b: StatBeat) =>
            this.beats.update((all) => ({ ...all, [b.name]: b })),
        );

        socket.on('gone', (name: string) =>
            this.beats.update((all) => {
                const { [name]: _removed, ...rest } = all;
                return rest;
            }),
        );
    }
}