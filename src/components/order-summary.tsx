import { exactPrice } from "@/lib/order";

type Item = { name: string; quantity: number; unitPriceCents: number };

export function OrderSummary({ lines, total }: { lines: Item[]; total: number }) {
  return (
    <section className="bg-paper-alt my-8 p-6" aria-label="Order summary">
      <ul>
        {lines.map((line, index) => (
          <li key={index} className="border-line flex justify-between gap-5 border-b py-4">
            <div className="min-w-0">
              <h2 className="text-body-sm">{line.name}</h2>
              <p className="text-body-sm text-ink-muted mt-2">
                {line.quantity} × {exactPrice(line.unitPriceCents)}
              </p>
            </div>
            <span className="price whitespace-nowrap">{exactPrice(line.unitPriceCents * line.quantity)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-6 flex justify-between gap-4">
        <span className="text-caps">Total · USD</span>
        <strong className="price">{exactPrice(total)}</strong>
      </div>
    </section>
  );
}
