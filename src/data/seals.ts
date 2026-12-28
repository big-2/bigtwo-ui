/**
 * Player avatars. Each design is a carved seal at /seals/{id}.svg.
 *
 * To add one: drop the SVG in public/seals and list it here. The server stores
 * the id as an opaque slug (a-z, 0-9 and "-", up to 32 characters), so it does
 * not need a release. Never reuse or rename an id, because players have it saved.
 */
export interface SealDesign {
    id: string;
    name: string;
    zh: string;
}

export const ZODIAC_SEALS: SealDesign[] = [
    { id: "rat", name: "Rat", zh: "鼠" },
    { id: "ox", name: "Ox", zh: "牛" },
    { id: "tiger", name: "Tiger", zh: "虎" },
    { id: "rabbit", name: "Rabbit", zh: "兔" },
    { id: "dragon", name: "Dragon", zh: "龍" },
    { id: "snake", name: "Snake", zh: "蛇" },
    { id: "horse", name: "Horse", zh: "馬" },
    { id: "goat", name: "Goat", zh: "羊" },
    { id: "monkey", name: "Monkey", zh: "猴" },
    { id: "rooster", name: "Rooster", zh: "雞" },
    { id: "dog", name: "Dog", zh: "狗" },
    { id: "pig", name: "Pig", zh: "豬" },
];

export const FESTIVAL_SEALS: SealDesign[] = [
    { id: "lantern", name: "Lantern", zh: "燈籠" },
    { id: "red-envelope", name: "Red envelope", zh: "利是" },
    { id: "mooncake", name: "Mooncake", zh: "月餅" },
    { id: "mahjong", name: "Mahjong tile", zh: "麻雀" },
    { id: "teapot", name: "Teapot", zh: "茶壺" },
    { id: "dumpling", name: "Dumpling", zh: "餃子" },
    { id: "fan", name: "Fan", zh: "扇" },
    { id: "lotus", name: "Lotus", zh: "蓮花" },
    { id: "firecracker", name: "Firecracker", zh: "炮仗" },
    { id: "mandarin", name: "Mandarin", zh: "柑" },
    { id: "double-happiness", name: "Double happiness", zh: "囍" },
    { id: "fortune", name: "Good fortune", zh: "福" },
];

/** The abacus. Reserved for bots, so it is not offered in the picker. */
export const BOT_SEAL_ID = "bot";

const PICKABLE_SEALS = new Map([...ZODIAC_SEALS, ...FESTIVAL_SEALS].map((seal) => [seal.id, seal]));

export const getSeal = (id: string): SealDesign | undefined => PICKABLE_SEALS.get(id);

/** A stable zodiac seal for players who have not picked one. */
const defaultSealId = (playerUuid: string): string => {
    let hash = 0;
    for (const char of playerUuid) {
        hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
    }
    return ZODIAC_SEALS[hash % ZODIAC_SEALS.length].id;
};

/**
 * The seal to show for a player. An id this build does not know (for example,
 * picked in a newer version) falls back to the player's default.
 */
export const resolveSealId = (playerUuid: string, avatar?: string | null, isBot = false): string => {
    if (isBot) {
        return BOT_SEAL_ID;
    }
    return avatar && PICKABLE_SEALS.has(avatar) ? avatar : defaultSealId(playerUuid);
};
