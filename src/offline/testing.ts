/** Shared by the tests. */
import { readFileSync } from "node:fs";
import { ValueNet } from "./engine/net";

const file = (name: string) => readFileSync(new URL(`./engine/${name}`, import.meta.url));
const bytes = (name: string) => new Uint8Array(file(name)).buffer;

export const loadNet = () => ValueNet.load(bytes("kernel.wasm"), bytes("expert.bin"));
export const fixture = <T>(name: string): T => JSON.parse(file(`fixtures/${name}`).toString());

/** localStorage, which Node does not have. */
export const memoryStorage = () => {
    const items = new Map<string, string>();
    return {
        getItem: (key: string) => items.get(key) ?? null,
        setItem: (key: string, value: string) => void items.set(key, value),
        removeItem: (key: string) => void items.delete(key),
    };
};
