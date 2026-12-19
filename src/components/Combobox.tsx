import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

type ComboboxProps = {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  emptyMessage?: string;
  ariaLabel?: string;
};

/**
 * Click-to-type searchable input with a suggestion list. Accepts free text as
 * well as picking an option so customers in smaller towns are never blocked.
 */
export function Combobox({
  value,
  onChange,
  options,
  placeholder,
  required,
  disabled,
  emptyMessage = "No matches found",
  ariaLabel,
}: ComboboxProps) {
  const listId = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const query = value.trim().toLowerCase();
  const filtered = useMemo(() => {
    const unique = [...new Set(options)];
    if (!query) return unique;
    const exact = unique.some((option) => option.toLowerCase() === query);
    if (exact) return unique;
    return unique.filter((option) => option.toLowerCase().includes(query));
  }, [options, query]);

  const visible = filtered.slice(0, 120);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
    };
  }, [open]);

  function choose(option: string) {
    onChange(option);
    setOpen(false);
    setActiveIndex(-1);
  }

  return (
    <div ref={wrapperRef} className="relative">
      <div className="relative">
        <input
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-label={ariaLabel}
          autoComplete="off"
          required={required}
          disabled={disabled}
          value={value}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(event) => {
            onChange(event.target.value);
            setOpen(true);
            setActiveIndex(-1);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setOpen(true);
              setActiveIndex((index) => Math.min(index + 1, visible.length - 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActiveIndex((index) => Math.max(index - 1, 0));
            } else if (event.key === "Enter" && open && activeIndex >= 0 && visible[activeIndex]) {
              event.preventDefault();
              choose(visible[activeIndex]);
            } else if (event.key === "Escape") {
              setOpen(false);
              setActiveIndex(-1);
            }
          }}
          className="field mt-1 pr-9"
        />
        <ChevronDown
          aria-hidden
          className={`pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-mauve transition ${
            open ? "rotate-180" : ""
          }`}
        />
      </div>

      {open && !disabled ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 z-40 mt-1 max-h-56 overflow-y-auto rounded-xl border border-line bg-white py-1 text-sm shadow-[0_18px_40px_-20px_rgba(81,64,71,0.45)]"
        >
          {visible.length === 0 ? (
            <li className="px-3 py-2 text-[12px] text-mauve">{emptyMessage}</li>
          ) : (
            visible.map((option, index) => {
              const selected = option.toLowerCase() === query;
              return (
                <li key={option}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      choose(option);
                    }}
                    onMouseEnter={() => setActiveIndex(index)}
                    className={`block w-full px-3 py-2 text-left text-[13px] transition ${
                      index === activeIndex
                        ? "bg-blush text-berry"
                        : selected
                          ? "bg-blush/60 font-semibold text-berry"
                          : "text-navy hover:bg-blush/60"
                    }`}
                  >
                    {option}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      ) : null}
    </div>
  );
}
