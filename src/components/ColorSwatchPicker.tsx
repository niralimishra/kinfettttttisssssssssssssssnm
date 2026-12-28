import {
  ALL_OBJECT_SWATCHES,
  MACCHIATO_SWATCHES,
  type CatppuccinSwatch,
} from '../shared/palette';

interface ColorSwatchPickerProps {
  value: string;
  onChange: (hex: string, swatch: CatppuccinSwatch) => void;
  swatches?: CatppuccinSwatch[];
  includeNeutrals?: boolean;
  label?: string;
  size?: 'sm' | 'md';
  useKeyAsValue?: boolean;
}

/**
 * Reusable circular Catppuccin Macchiato color swatches inspired by Adobe Fresco / Apple Notes.
 */
export function ColorSwatchPicker({
  value,
  onChange,
  swatches,
  includeNeutrals = false,
  label,
  size = 'md',
  useKeyAsValue = false,
}: ColorSwatchPickerProps) {
  const list = swatches ?? (includeNeutrals ? ALL_OBJECT_SWATCHES : MACCHIATO_SWATCHES);
  const dim = size === 'sm' ? 'h-6 w-6' : 'h-7 w-7';

  return (
    <div className="space-y-2">
      {label && (
        <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
          <span>{label}</span>
          <span className="font-mono-tabular">
            {list.find((s) => (useKeyAsValue ? s.key : s.hex.toLowerCase()) === value.toLowerCase())?.name ?? value}
          </span>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {list.map((swatch) => {
          const isSelected =
            (useKeyAsValue ? swatch.key : swatch.hex).toLowerCase() === value.toLowerCase();
          return (
            <button
              key={swatch.key}
              type="button"
              onClick={() => onChange(useKeyAsValue ? swatch.key : swatch.hex, swatch)}
              title={swatch.name}
              aria-label={`Select ${swatch.name} color`}
              aria-pressed={isSelected}
              className={`${dim} rounded-full shrink-0 transition-transform duration-150 hover:scale-110 focus-visible:scale-110 relative cursor-pointer`}
              style={{
                backgroundColor: swatch.hex,
                boxShadow: isSelected
                  ? '0 0 0 2px var(--bg-elevated), 0 0 0 4px var(--text-primary)'
                  : 'inset 0 0 0 1px rgba(0,0,0,0.18)',
                transform: isSelected ? 'scale(1.12)' : undefined,
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
