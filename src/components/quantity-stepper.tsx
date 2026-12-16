"use client";

/**
 * The −/+ quantity control, shared by the product page and the bag.
 *
 * Deliberately not a `<select>` and not a free-text `<input type="number">`:
 * the bounds are small and known, and two buttons are a larger tap target than
 * a spinner's arrows at 375px. The value is rendered as text beside them and
 * announced on change, since pressing a button moves focus nowhere.
 *
 * Two modes, because the two callers submit differently and neither should have
 * to reimplement the hairline styling or the disabled-at-the-bounds logic:
 *
 *   `local`   plain buttons driving the caller's state. The product page holds
 *             a quantity until "Add to bag" is pressed.
 *   `submit`  submit buttons carrying `name`/`value`, so the bag's stepper
 *             posts the new quantity itself. That is what keeps the bag usable
 *             with JavaScript disabled — no handler required.
 */
export function QuantityStepper({
  value,
  min = 1,
  max,
  mode = "local",
  name = "quantity",
  disabled = false,
  busy = false,
  label,
  onDecrease,
  onIncrease,
}: {
  value: number;
  min?: number;
  max: number;
  mode?: "local" | "submit";
  /** The field the submit buttons post. Ignored in `local` mode. */
  name?: string;
  disabled?: boolean;
  /** Dims the value while a write is in flight, without collapsing the row. */
  busy?: boolean;
  /** Names the piece, so two steppers on a page are distinguishable. */
  label: string;
  onDecrease?: () => void;
  onIncrease?: () => void;
}) {
  const submits = mode === "submit";
  const atMin = value <= min;
  const atMax = value >= max;

  const stepProps = (next: number) =>
    submits
      ? ({ type: "submit", name, value: String(next) } as const)
      : ({ type: "button" } as const);

  return (
    <div className="border-line inline-flex items-center border">
      <button
        {...stepProps(value - 1)}
        className="btn btn-ghost btn-sm"
        disabled={disabled || atMin}
        aria-label={`Decrease quantity of ${label}`}
        onClick={submits ? undefined : onDecrease}
      >
        <span aria-hidden>−</span>
      </button>

      {/* `aria-live` on the value, not the row: a screen reader should hear the
          new number, not the two buttons re-announced around it. */}
      <span
        aria-live="polite"
        className={`text-body-sm w-8 text-center tabular-nums${
          busy ? " opacity-50" : ""
        }`}
      >
        {value}
      </span>

      <button
        {...stepProps(value + 1)}
        className="btn btn-ghost btn-sm"
        disabled={disabled || atMax}
        aria-label={`Increase quantity of ${label}`}
        onClick={submits ? undefined : onIncrease}
      >
        <span aria-hidden>+</span>
      </button>
    </div>
  );
}
