import { metadata, type Data } from "../models";
import { defaults } from "../config/defaults";
export function createWorkspace(): Data {
  return {
    schemaVersion: 1,
    items: [],
    timer: null,
    pet: { ...metadata(), skin: "原色", name: "小栖", awards: {} },
    settings: { ...metadata(), ...structuredClone(defaults) },
  };
}
