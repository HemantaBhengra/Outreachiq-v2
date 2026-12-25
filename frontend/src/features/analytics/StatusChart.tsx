import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis } from "recharts";
import type { DeliveryStats } from "../../types/api";
import { formatNumber } from "../../utils/format";

const rows: [label: string, key: keyof DeliveryStats][] = [
  ["Pending", "pending"],
  ["Queued", "queued"],
  ["Sending", "processing"],
  ["Accepted", "accepted"],
  ["Delivered", "delivered"],
  ["Bounced", "bounced"],
  ["Failed", "failed"],
  ["Opted out", "suppressed"],
  ["Stopped", "cancelled"],
  ["Unknown", "unknown"],
];

/** One color, because the row label already says which status a bar is. */
export function StatusChart({ stats }: { stats: DeliveryStats }) {
  const data = rows.map(([label, key]) => ({
    label,
    count: stats[key],
    // Next to the label, so a zero is visible too.
    tick: `${label}: ${formatNumber(stats[key])}`,
  }));
  return (
    <>
      <div aria-hidden className="h-88">
        <ResponsiveContainer>
          <BarChart layout="vertical" data={data} margin={{ left: 8, right: 16 }} accessibilityLayer={false}>
            <XAxis type="number" hide domain={[0, "dataMax"]} />
            <YAxis
              type="category"
              dataKey="tick"
              width={120}
              axisLine={false}
              tickLine={false}
              tick={{ fill: "#1b2621", fontSize: 13 }}
            />
            <Bar dataKey="count" fill="#1f4a3d" barSize={14} radius={[0, 2, 2, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {/* The same numbers for screen readers. */}
      <div className="sr-only">
        <table>
          <caption>Emails by status</caption>
          <tbody>
            {data.map(({ label, count }) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
