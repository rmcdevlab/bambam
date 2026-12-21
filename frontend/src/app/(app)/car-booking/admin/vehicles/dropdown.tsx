"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export type DropdownOption = { value: string; label: string };

export function AnimatedDropdown({
  value,
  options,
  placeholder,
  disabled,
  heightClass = "h-10",
  roundedClass = "rounded-xl",
  onChange,
}: {
  value: string;
  options: DropdownOption[];
  placeholder?: string;
  disabled?: boolean;
  heightClass?: string;
  roundedClass?: string;
  onChange: (val: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [hoverIdx, setHoverIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const selected = options.find((o) => o.value === value);
  const itemHeight = 40;
  const maxVisibleHeight = Math.min(Math.max(options.length, 1) * itemHeight + 36, 280);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((v) => !v)}
        className={`flex ${heightClass} w-full items-center justify-between gap-2 ${roundedClass} border bg-white px-3 text-sm font-normal text-foreground transition-all duration-200 focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400 disabled:opacity-70`}
      >
        <span className={selected ? "truncate text-foreground" : "truncate text-muted-foreground"}>
          {selected ? selected.label : placeholder ?? "เลือก..."}
        </span>
        <ChevronDown
          className="size-4 shrink-0 text-muted-foreground transition-transform duration-300"
          style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)" }}
        />
      </button>

      <div
        className={`absolute top-full right-0 left-0 z-40 overflow-hidden transition-[max-height,opacity] duration-300 ease-out ${
          open ? "pointer-events-auto" : "pointer-events-none"
        }`}
        style={{
          maxHeight: open ? `${maxVisibleHeight}px` : "0px",
          opacity: open ? 1 : 0,
        }}
      >
        <div className="relative mt-1.5 max-h-60 overflow-y-auto rounded-xl border border-slate-300 bg-white p-1.5 shadow-[0_10px_28px_rgba(15,23,42,0.16)] ring-1 ring-slate-200/80">
          <ul className="relative list-none">
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              return (
                <li key={opt.value} className="relative z-10">
                  <button
                    type="button"
                    onMouseEnter={() => setHoverIdx(idx)}
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    style={{ height: `${itemHeight}px` }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-sm transition-colors duration-200 ${
                      hoverIdx === idx || isSelected
                        ? "bg-secondary font-medium text-primary"
                        : "text-foreground hover:bg-muted/60"
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && <Check className="size-4 shrink-0 text-primary" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
