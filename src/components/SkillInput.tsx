import { useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { SKILL_CATALOG } from '../../shared/skill-catalog.js';

const CATALOG_NAMES = SKILL_CATALOG.map((skill) => skill.name);

/** Chip input with catalogue autocomplete; also accepts custom skills. */
export default function SkillInput({
  value,
  onChange,
  placeholder = 'Type a skill and press Enter',
  max = 60,
  disabled = false,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  max?: number;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState('');
  const [focused, setFocused] = useState(false);

  const suggestions = useMemo(() => {
    const query = draft.trim().toLowerCase();
    if (!query) return [];
    const taken = new Set(value.map((skill) => skill.toLowerCase()));
    return CATALOG_NAMES.filter((name) => !taken.has(name.toLowerCase()) && name.toLowerCase().includes(query)).slice(0, 8);
  }, [draft, value]);

  const addSkill = (raw: string) => {
    const skill = raw.trim();
    if (!skill) return;
    if (value.some((item) => item.toLowerCase() === skill.toLowerCase())) {
      setDraft('');
      return;
    }
    if (value.length >= max) return;
    onChange([...value, skill]);
    setDraft('');
  };

  const removeSkill = (skill: string) => {
    onChange(value.filter((item) => item !== skill));
  };

  return (
    <div>
      <div
        className={`flex flex-wrap items-center gap-2 rounded-xl border bg-white px-3 py-2 transition ${
          focused ? 'border-brand-500 ring-2 ring-brand-100' : 'border-slate-300'
        } ${disabled ? 'opacity-60' : ''}`}
      >
        {value.map((skill) => (
          <span
            key={skill}
            className="inline-flex items-center gap-1.5 rounded-full bg-navy-50 px-2.5 py-1 text-xs font-semibold text-navy-800 ring-1 ring-inset ring-navy-200"
          >
            {skill}
            <button
              type="button"
              onClick={() => removeSkill(skill)}
              disabled={disabled}
              className="rounded-full p-0.5 text-navy-500 transition hover:bg-navy-200/60 hover:text-navy-900"
              aria-label={`Remove ${skill}`}
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}

        <div className="relative min-w-[10rem] flex-1">
          <input
            type="text"
            value={draft}
            disabled={disabled}
            onFocus={() => setFocused(true)}
            onBlur={() => window.setTimeout(() => setFocused(false), 150)}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ',') {
                event.preventDefault();
                addSkill(suggestions[0] && draft.trim() ? suggestions[0] : draft);
              } else if (event.key === 'Backspace' && !draft && value.length) {
                removeSkill(value[value.length - 1]);
              }
            }}
            placeholder={value.length >= max ? `Maximum ${max} skills` : placeholder}
            className="w-full bg-transparent py-1 text-sm text-navy-900 placeholder:text-slate-400 focus:outline-none"
            aria-label="Add a skill"
          />

          {focused && suggestions.length > 0 && (
            <ul className="absolute top-full left-0 z-20 mt-1.5 max-h-56 w-full min-w-[14rem] overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
              {suggestions.map((suggestion) => (
                <li key={suggestion}>
                  <button
                    type="button"
                    onMouseDown={(event) => {
                      event.preventDefault();
                      addSkill(suggestion);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-navy-800 transition hover:bg-brand-50"
                  >
                    <Plus className="h-3.5 w-3.5 text-brand-600" />
                    {suggestion}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <p className="mt-1.5 text-xs text-slate-500">
        {value.length}/{max} skills · press Enter to add a custom skill
      </p>
    </div>
  );
}
