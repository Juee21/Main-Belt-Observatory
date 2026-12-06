import React, { useEffect, useRef, useState } from 'react';

interface EditableProbeValueProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  ariaLabel: string;
  onChange: (nextValue: number) => void;
}

function formatProbeValue(v: number): string {
  const r3 = Number(v.toFixed(3));
  if (Math.abs(v - r3) > 5e-5) {
    return v.toFixed(4);
  }
  return v.toFixed(3);
}

function clampAndClean(v: number, min: number, max: number): number {
  const clamped = Math.min(max, Math.max(min, v));
  return Number(clamped.toFixed(5));
}

export const EditableProbeValue: React.FC<EditableProbeValueProps> = ({
  value,
  min,
  max,
  step = 0.001,
  ariaLabel,
  onChange,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelRef = useRef(false);
  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState(() => formatProbeValue(value));

  useEffect(() => {
    if (!isFocused) {
      setDraft(formatProbeValue(value));
    }
  }, [value, isFocused]);

  const commitDraft = () => {
    const trimmed = draft.trim();
    const parsed = Number.parseFloat(trimmed);
    if (trimmed === '' || !Number.isFinite(parsed)) {
      setDraft(formatProbeValue(value));
      return;
    }
    const next = clampAndClean(parsed, min, max);
    onChange(next);
    setDraft(formatProbeValue(next));
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    cancelRef.current = false;
    setIsFocused(true);
    setDraft(formatProbeValue(value));
    // Defer select slightly so pointer click doesn't clear selection on some browsers
    const el = e.currentTarget;
    requestAnimationFrame(() => el.select());
  };

  const handleBlur = () => {
    setIsFocused(false);
    if (cancelRef.current) {
      cancelRef.current = false;
      setDraft(formatProbeValue(value));
      return;
    }
    commitDraft();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation();

    if (e.key === 'Enter') {
      e.preventDefault();
      commitDraft();
      setIsFocused(false);
      inputRef.current?.blur();
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      cancelRef.current = true;
      setDraft(formatProbeValue(value));
      setIsFocused(false);
      inputRef.current?.blur();
      return;
    }

    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const delta = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
      const base = Number.isFinite(Number.parseFloat(draft)) ? Number.parseFloat(draft) : value;
      const next = clampAndClean(base + delta, min, max);
      onChange(next);
      setDraft(formatProbeValue(next));
    }
  };

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode="decimal"
      aria-label={ariaLabel}
      title="Click to type value"
      className={`probe-value-input mono${isFocused ? ' focused' : ''}`}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      onMouseDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    />
  );
};
