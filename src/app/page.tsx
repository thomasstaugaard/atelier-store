const checklist = [
  { label: "Next.js 16 · App Router · TypeScript", done: true },
  { label: "Tailwind CSS v4", done: true },
  { label: "Drizzle ORM + Neon Postgres client", done: true },
  { label: "Better Auth instance and route handler", done: true },
  { label: "Database schema", done: false },
  { label: "Storefront, auth flows, payments", done: false },
];

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-8 px-6 py-16">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Atalier Store</h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          Scaffold is in place. Nothing is built yet.
        </p>
      </header>

      <ul className="space-y-2 text-sm">
        {checklist.map((item) => (
          <li key={item.label} className="flex items-baseline gap-3">
            <span
              aria-hidden
              className={
                item.done
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-neutral-400 dark:text-neutral-600"
              }
            >
              {item.done ? "✓" : "○"}
            </span>
            <span
              className={
                item.done ? "" : "text-neutral-500 dark:text-neutral-500"
              }
            >
              {item.label}
            </span>
          </li>
        ))}
      </ul>

      <footer className="text-sm text-neutral-600 dark:text-neutral-400">
        Check the database connection at{" "}
        <a
          className="underline underline-offset-4 hover:text-neutral-900 dark:hover:text-neutral-100"
          href="/api/health"
        >
          /api/health
        </a>
        .
      </footer>
    </main>
  );
}
