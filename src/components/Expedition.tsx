import { Star } from "lucide-react";
import { useApp } from "../stores";
import { Robot } from "./Pet";

export function Expedition() {
  const { settings, pet } = useApp((s) => s.d);
  const xp = Object.values(pet.awards).reduce(
    (sum, award) => sum + award[0],
    0,
  );
  return (
    <div className="expedition">
      <span className="meteor" aria-hidden="true" />
      {settings.pet && (
        <>
          <Robot />
          <span className="xp">
            <Star fill="currentColor" />
            {xp} 成长值
          </span>
        </>
      )}
    </div>
  );
}
