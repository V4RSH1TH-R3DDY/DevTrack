import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { labels, statuses } from './api';

export default function StatusChart({ byStatus }) {
  return (
    <div className="chart-visual" aria-hidden="true">
      <ResponsiveContainer width="100%" height={230} minWidth={0}>
        <BarChart accessibilityLayer={false}
          data={statuses.map((status) => ({ status: labels[status], Issues: byStatus[status] }))}>
          <CartesianGrid stroke="var(--line)" vertical={false} strokeDasharray="4 5" />
          <XAxis dataKey="status" tick={{ fill: 'var(--muted)', fontSize: 11 }} tickLine={false} axisLine={false} />
          <YAxis allowDecimals={false} width={30} tick={{ fill: 'var(--muted)', fontSize: 11 }} tickLine={false} axisLine={false} />
          <Tooltip contentStyle={{ background: 'var(--raised)', border: '1px solid var(--line)', borderRadius: 8 }}
            labelStyle={{ color: 'var(--text)' }} itemStyle={{ color: 'var(--text)' }} cursor={{ fill: 'var(--raised)' }} />
          <Bar dataKey="Issues" radius={[5, 5, 0, 0]} maxBarSize={66} isAnimationActive={false}>
            {statuses.map((status) => <Cell key={status} fill={`var(--status-${status.toLowerCase()})`} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
