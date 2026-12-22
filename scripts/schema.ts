import { writeFileSync } from "node:fs";
import { schema, example } from "../src/services/plan";
for (const [name, data] of Object.entries({ schema, example }))
  writeFileSync("public/plan." + name + ".json", JSON.stringify(data, null, 2));
