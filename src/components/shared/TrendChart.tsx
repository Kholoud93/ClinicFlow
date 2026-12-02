import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { DatedValue } from '../../types/dashboard.types.ts'
import { formatDay, formatMonth } from '../../utils/formatDate.ts'

const tooltipStyle = {
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 12,
  color: 'var(--text)',
}

type TrendChartProps = {
  data: DatedValue[]
  language: string
  kind: 'day' | 'month'
  variant?: 'area' | 'bar'
}

export function TrendChart({ data, language, kind, variant = 'area' }: TrendChartProps) {
  const points = data.map((item) => ({
    label: kind === 'day' ? formatDay(item.date, language) : formatMonth(item.date, language),
    value: item.value,
  }))

  return (
    <div className="h-64" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        {variant === 'bar' ? (
          <BarChart data={points}>
            <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
            <XAxis dataKey="label" tick={{ fill: 'var(--chart-text)', fontSize: 12 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: 'var(--chart-text)', fontSize: 12 }} axisLine={false} tickLine={false} width={48} />
            <Tooltip contentStyle={tooltipStyle} />
            <Bar dataKey="value" fill="var(--chart-1)" radius={[8, 8, 0, 0]} />
          </BarChart>
        ) : (
          <AreaChart data={points}>
            <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
            <XAxis dataKey="label" tick={{ fill: 'var(--chart-text)', fontSize: 12 }} axisLine={false} tickLine={false} />
            <YAxis allowDecimals={false} tick={{ fill: 'var(--chart-text)', fontSize: 12 }} axisLine={false} tickLine={false} width={32} />
            <Tooltip contentStyle={tooltipStyle} />
            <Area type="monotone" dataKey="value" stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.16} strokeWidth={2} />
          </AreaChart>
        )}
      </ResponsiveContainer>
    </div>
  )
}
