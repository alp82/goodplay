import { useId } from "react";
import { audience as t } from "../texts/public-lists";

export function Audience({ privateList, guest, change }: { privateList: boolean; guest: boolean; change: (hidden: boolean) => void }) {
  const hint = useId();
  return (
    <div className="audience">
      <label>
        <input
          type="checkbox"
          role="switch"
          aria-checked={privateList}
          aria-describedby={hint}
          checked={privateList}
          onChange={(e) => change(e.target.checked)}
        />
        {t.mine}
      </label>
      <small id={hint}>{privateList ? t.hidden : guest ? t.guest : t.everyone}</small>
    </div>
  );
}
