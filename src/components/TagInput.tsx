"use client";

import { useId, useState } from "react";
import { dangerButton, inputClass } from "@/components/structure/styles";
import { nameKey, TAG_MAX_LENGTH, uniqueTags } from "@/lib/tags";

/** Tags hinzufügen und entfernen; schon vergebene Tags werden beim Tippen vorgeschlagen. */
export function TagInput({
  label,
  tags,
  known,
  disabled,
  onChange,
}: {
  label: string;
  tags: string[];
  known: string[];
  disabled?: boolean;
  onChange: (tags: string[]) => void;
}) {
  const listId = useId();
  const [text, setText] = useState("");

  function add() {
    const next = uniqueTags([...tags, ...text.split(",")]);
    setText("");
    if (next.length > tags.length) onChange(next);
  }

  const used = new Set(tags.map(nameKey));
  return (
    <div>
      {tags.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2">
          {tags.map((tag) => (
            <li
              key={tag}
              className="inline-flex min-w-0 items-center bg-slate-100 pl-3 text-sm text-slate-900 dark:bg-slate-700 dark:text-slate-100"
            >
              <span className="min-w-0 break-words">{tag}</span>
              <button
                type="button"
                disabled={disabled}
                aria-label={`Tag „${tag}“ entfernen`}
                className={`${dangerButton} !min-h-8`}
                onClick={() => onChange(tags.filter((t) => t !== tag))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <input
          className={inputClass}
          aria-label={label}
          placeholder="Tag eingeben, z. B. Ofen"
          list={listId}
          value={text}
          maxLength={TAG_MAX_LENGTH}
          disabled={disabled}
          onChange={(e) => setText(e.target.value)}
          // Sonst ginge ein getippter, aber nicht hinzugefügter Tag beim Speichern verloren.
          onBlur={add}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            add();
          }}
        />
        <button type="button" className="btn-secondary h-10 shrink-0" disabled={disabled} onClick={add}>
          Hinzufügen
        </button>
      </div>
      <datalist id={listId}>
        {known
          .filter((t) => !used.has(nameKey(t)))
          .map((t) => (
            <option key={t} value={t} />
          ))}
      </datalist>
    </div>
  );
}
