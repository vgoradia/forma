import {
  PLAN_COMPARISON_COLUMNS,
  PLAN_COMPARISON_HEADING,
  PLAN_COMPARISON_INTRO,
  planComparisonRows,
} from "@/lib/pricing-copy";

export function PricingPlanComparison() {
  const rows = planComparisonRows();

  return (
    <section className="mt-8" aria-labelledby="pricing-comparison-heading">
      <h2 id="pricing-comparison-heading" className="text-lg font-semibold text-gray-900 sm:text-xl">
        {PLAN_COMPARISON_HEADING}
      </h2>
      <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-forma-muted">{PLAN_COMPARISON_INTRO}</p>

      <div className="mt-3 overflow-hidden rounded-2xl border border-forma-border bg-white">
        <table className="hidden w-full table-fixed border-collapse text-left md:table">
          <caption className="sr-only">Guest, free account, and Forma Plus comparison</caption>
          <thead>
            <tr className="border-b border-forma-border bg-[#f9fafb]">
              <th scope="col" className="w-[28%] px-4 py-3 text-xs font-semibold uppercase tracking-wide text-forma-muted">
                Feature
              </th>
              {PLAN_COMPARISON_COLUMNS.map((column) => (
                <th
                  key={column.id}
                  scope="col"
                  className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-forma-muted"
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.feature} className="border-b border-forma-border last:border-b-0">
                <th scope="row" className="px-4 py-3 align-top text-sm font-semibold text-gray-900">
                  {row.feature}
                </th>
                <td className="px-4 py-3 align-top text-sm leading-relaxed text-gray-700">{row.guest}</td>
                <td className="px-4 py-3 align-top text-sm leading-relaxed text-gray-700">{row.free}</td>
                <td className="px-4 py-3 align-top text-sm leading-relaxed text-gray-700">{row.plus}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <ul className="divide-y divide-forma-border md:hidden">
          {rows.map((row) => (
            <li key={row.feature} className="min-w-0 px-3 py-3">
              <p className="text-sm font-semibold text-gray-900">{row.feature}</p>
              <dl className="mt-2 grid grid-cols-3 gap-2">
                {PLAN_COMPARISON_COLUMNS.map((column) => (
                  <div key={column.id} className="min-w-0">
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-forma-muted">{column.label}</dt>
                    <dd className="mt-0.5 text-xs leading-snug text-gray-700">{row[column.id]}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
