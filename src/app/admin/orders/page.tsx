import { adminOrders } from "@/db/queries/admin";
import { requireAdminPage } from "@/lib/dal";
import { exactPrice } from "@/lib/order";

/** Blocking, for the reason `/admin` documents. */
export const instant = false;

export const metadata = { title: "Orders" };

/**
 * Test orders, read-only.
 *
 * Deliberately no controls. Payment state is owned by the lifecycle in
 * `docs/plans/ORD-01.md` — a verified Stripe test webhook or an authenticated
 * status check, with the first terminal transition winning — and an admin
 * button that marked something paid would be a second, unverified authority
 * over the same column. Stock follows from that lifecycle too, so nothing here
 * writes.
 */
const STATUS: Record<string, string> = {
  pending: "Awaiting payment",
  paid: "Paid",
  expired: "Released",
};

const when = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

export default async function AdminOrdersPage() {
  await requireAdminPage();

  const orders = await adminOrders();

  return (
    <div>
      <h2 className="text-display-sm mb-2">
        {orders.length} {orders.length === 1 ? "order" : "orders"}
      </h2>
      <p className="text-body-sm text-ink-muted mb-8">
        Test payments only. Payment status is settled by Stripe, never from this
        screen.
      </p>

      {orders.length === 0 ? (
        <p className="text-ink-muted">No orders yet.</p>
      ) : (
        <ul className="border-line border-t">
          {orders.map((order) => (
            <li
              key={order.id}
              className="border-line flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-b py-4"
            >
              <span className="min-w-0 flex-1">
                <span className="block">
                  #{order.id.slice(0, 8).toUpperCase()} ·{" "}
                  {STATUS[order.status] ?? order.status}
                </span>
                <span className="text-body-sm text-ink-subtle block break-all">
                  {order.customerEmail} · {order.lineCount}{" "}
                  {order.lineCount === 1 ? "line" : "lines"} · {order.unitCount}{" "}
                  {order.unitCount === 1 ? "unit" : "units"}
                </span>
              </span>
              <span className="text-body-sm text-ink-muted">
                {when.format(order.createdAt)} UTC
                {order.settledAt
                  ? ` · settled ${when.format(order.settledAt)} UTC`
                  : null}
              </span>
              <span className="price">
                {exactPrice(order.totalCents)} {order.currency}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
