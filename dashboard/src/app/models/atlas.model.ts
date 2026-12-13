export interface AtlasItem {
    skin?: string;
    skin_a?: string;
    name: string;
    upgrade: boolean;
    compound: boolean;
}

export interface ImageSet {
    file: string; // e.g. /images/tiles/items/pack_20vt8.png
    size: number; // sprite size in pixels
}

export interface Atlas {
    origin: string; // https://adventure.land
    imagesets: Record<string, ImageSet>;
    positions: Record<string, [string | undefined, number, number]>; // skin -> [sheet key, column, row]
    items: Record<string, AtlasItem>;
}