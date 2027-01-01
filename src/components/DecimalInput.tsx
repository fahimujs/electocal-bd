import React, { useEffect, useState } from 'react';

interface DecimalInputProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  fallback?: number;
  emptyWhenZero?: boolean;
  className?: string;
  id?: string;
  name?: string;
  placeholder?: string;
  disabled?: boolean;
  'aria-label'?: string;
}

export const DecimalInput: React.FC<DecimalInputProps> = ({
  value,
  onChange,
  min,
  max,
  fallback,
  emptyWhenZero = false,
  className = '',
  id,
  name,
  placeholder,
  disabled = false,
  'aria-label': ariaLabel,
}) => {
  const formatDisplay = (v: number) => {
    if (!Number.isFinite(v)) return '';
    if (emptyWhenZero && v === 0) return '';
    return String(v);
  };

  const [draft, setDraft] = useState<string>(() => formatDisplay(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(formatDisplay(value));
    }
  }, [value, focused, emptyWhenZero]);

  const clamp = (n: number) => {
    let v = n;
    if (typeof min === 'number' && v < min) v = min;
    if (typeof max === 'number' && v > max) v = max;
    return v;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    // Allow empty, minus sign, digits, single decimal point
    if (!/^-?\d*\.?\d*$/.test(raw)) return;
    setDraft(raw);
    if (raw === '' && emptyWhenZero) {
      onChange(fallback ?? 0);
      return;
    }
    if (raw === '' || raw === '-' || raw === '.' || raw === '-.') return;
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      if ((typeof min === 'number' && parsed < min) || (typeof max === 'number' && parsed > max)) {
        // Wait until blur or valid intermediate digit before clamping so typing "0.75" never snaps
        return;
      }
      onChange(parsed);
    }
  };

  const handleBlur = () => {
    setFocused(false);
    const trimmed = draft.trim();
    if (trimmed === '') {
      if (typeof fallback === 'number') {
        const fb = clamp(fallback);
        onChange(fb);
        setDraft(formatDisplay(fb));
      } else {
        setDraft(formatDisplay(value));
      }
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      setDraft(formatDisplay(value));
      return;
    }
    const finalVal = clamp(parsed);
    onChange(finalVal);
    setDraft(formatDisplay(finalVal));
  };

  return (
    <input
      id={id}
      name={name}
      type="text"
      inputMode="decimal"
      value={draft}
      onChange={handleChange}
      onFocus={() => setFocused(true)}
      onBlur={handleBlur}
      placeholder={placeholder}
      disabled={disabled}
      aria-label={ariaLabel}
      className={className}
    />
  );
};

interface NullableDecimalInputProps {
  value: number | null | undefined;
  onChange: (value: number | null) => void;
  min?: number;
  max?: number;
  className?: string;
  id?: string;
  name?: string;
  placeholder?: string;
  disabled?: boolean;
  'aria-label'?: string;
}

export const NullableDecimalInput: React.FC<NullableDecimalInputProps> = ({
  value,
  onChange,
  min,
  max,
  className = '',
  id,
  name,
  placeholder,
  disabled = false,
  'aria-label': ariaLabel,
}) => {
  const [draft, setDraft] = useState<string>(() =>
    value != null && Number.isFinite(value) ? String(value) : ''
  );
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(value != null && Number.isFinite(value) ? String(value) : '');
    }
  }, [value, focused]);

  const clamp = (n: number) => {
    let v = n;
    if (typeof min === 'number' && v < min) v = min;
    if (typeof max === 'number' && v > max) v = max;
    return v;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (!/^-?\d*\.?\d*$/.test(raw)) return;
    setDraft(raw);
    if (raw.trim() === '') {
      onChange(null);
      return;
    }
    if (raw === '-' || raw === '.' || raw === '-.') return;
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      if ((typeof min === 'number' && parsed < min) || (typeof max === 'number' && parsed > max)) {
        return;
      }
      onChange(parsed);
    }
  };

  const handleBlur = () => {
    setFocused(false);
    const trimmed = draft.trim();
    if (trimmed === '') {
      onChange(null);
      setDraft('');
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      setDraft(value != null && Number.isFinite(value) ? String(value) : '');
      return;
    }
    const finalVal = clamp(parsed);
    onChange(finalVal);
    setDraft(String(finalVal));
  };

  return (
    <input
      id={id}
      name={name}
      type="text"
      inputMode="decimal"
      value={draft}
      onChange={handleChange}
      onFocus={() => setFocused(true)}
      onBlur={handleBlur}
      placeholder={placeholder}
      disabled={disabled}
      aria-label={ariaLabel}
      className={className}
    />
  );
};
