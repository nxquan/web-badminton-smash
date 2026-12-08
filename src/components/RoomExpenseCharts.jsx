import { useMemo } from 'react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell, LabelList } from 'recharts'
import { BarChart3, PieChart } from 'lucide-react'
import { calculateRoomExpenseSummary, formatMonthDisplay, formatVND, parseMoneyInput } from '../utils/roomExpenseUtils'

// Chart colors (validated for CVD + contrast in light and dark mode)
const MONTH_COLOR = '#3B82F6'
const CATEGORY_COLOR = '#16A34A'
const MAX_CATEGORIES = 8

const formatPercent = (value) => {
  if (!Number.isFinite(value) || value <= 0) return '0%'
  if (value < 1) return '<1%'
  return `${value >= 10 ? Math.round(value) : value.toFixed(1).replace(/\.0$/, '')}%`
}

const formatMonthChange = (change) => {
  if (change === null || change === undefined) return null
  if (change === 0) return 'Bằng tháng trước'
  return `${change > 0 ? 'Tăng' : 'Giảm'} ${formatVND(Math.abs(change))} so với tháng trước`
}

const formatAxisMoney = (value) => {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(value % 1_000_000 === 0 ? 0 : 1)}tr`
  if (value >= 1_000) return `${Math.round(value / 1_000)}k`
  return String(value)
}

const shortMonth = (month) => {
  const [year, m] = String(month || '').split('-')
  return year && m ? `T${Number(m)}/${year.slice(2)}` : month
}

function TooltipBox({ title, rows, footer }) {
  return (
    <div
      style={{
        background: 'var(--card-bg)',
        color: 'var(--text)',
        border: '1px solid var(--border)',
        borderRadius: 10,
        padding: '10px 12px',
        fontSize: '0.8rem',
        boxShadow: '0 10px 24px rgba(15, 23, 42, 0.18)',
        minWidth: 190,
      }}
    >
      <div style={{ fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>{title}</div>
      {rows.map((row) => (
        <div key={row.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, padding: '2px 0' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-secondary)' }}>
            {row.color && <span style={{ width: 12, height: 2, borderRadius: 1, background: row.color, display: 'inline-block' }} />}
            {row.label}
          </span>
          <strong style={{ color: 'var(--text)' }}>{formatVND(row.value)}</strong>
        </div>
      ))}
      {footer && <div style={{ marginTop: 4, color: 'var(--text-secondary)' }}>{footer}</div>}
    </div>
  )
}

const cardStyle = {
  background: 'var(--bg)',
  border: '1px solid var(--border)',
  borderRadius: 12,
  padding: '14px 16px 8px',
  minWidth: 0,
}

const titleStyle = { display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800, fontSize: '0.92rem', color: 'var(--text)' }

/**
 * Two charts for the room-expense page:
 * 1. Total spending per month (all months); the filtered month is emphasised.
 * 2. Spending by expense item for the sessions in the current filter.
 */
export default function RoomExpenseCharts({ allSessions = [], filteredSessions = [], selectedMonth = 'all', scopeLabel: scopeLabelProp }) {
  const monthlyData = useMemo(() => {
    const byMonth = new Map()
    for (const session of allSessions) {
      if (!session?.month) continue
      const summary = calculateRoomExpenseSummary(session)
      const row = byMonth.get(session.month) || { month: session.month, total: 0 }
      row.total += summary.totalExpense
      byMonth.set(session.month, row)
    }
    return [...byMonth.values()]
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((row, index, rows) => ({
        ...row,
        label: shortMonth(row.month),
        change: index > 0 ? row.total - rows[index - 1].total : null,
      }))
  }, [allSessions])

  const categoryData = useMemo(() => {
    const byName = new Map()
    for (const session of filteredSessions) {
      for (const item of [...(session.quanExpenses || []), ...(session.triExpenses || [])]) {
        const name = String(item?.name || '').trim() || 'Khác'
        const amount = parseMoneyInput(item?.amount)
        if (amount > 0) byName.set(name, (byName.get(name) || 0) + amount)
      }
    }
    const sorted = [...byName.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
    const grandTotal = sorted.reduce((sum, item) => sum + item.value, 0)
    let rows = sorted
    if (sorted.length > MAX_CATEGORIES) {
      const head = sorted.slice(0, MAX_CATEGORIES - 1)
      const rest = sorted.slice(MAX_CATEGORIES - 1).reduce((sum, item) => sum + item.value, 0)
      rows = [...head, { name: 'Khác', value: rest }]
    }
    return rows.map((row) => ({ ...row, percent: grandTotal > 0 ? (row.value / grandTotal) * 100 : 0 }))
  }, [filteredSessions])

  if (monthlyData.length === 0) return null

  const isMonthSelected = selectedMonth !== 'all'
  const scopeLabel = scopeLabelProp || (isMonthSelected ? formatMonthDisplay(selectedMonth) : 'Tất cả các tháng')
  const isDimmed = (row) => isMonthSelected && row.month !== selectedMonth
  const categoryHeight = Math.max(160, categoryData.length * 34 + 30)

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))',
        gap: 12,
        marginTop: 16,
      }}
    >
      {/* Chart 1: total spending per month; the filtered month is emphasised */}
      <div style={cardStyle}>
        <div style={{ ...titleStyle, marginBottom: 6 }}>
          <BarChart3 size={16} style={{ color: 'var(--primary)' }} /> Chi phí theo tháng
        </div>
        <div style={{ width: '100%', height: 240 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlyData} margin={{ top: 18, right: 8, left: 0, bottom: 0 }} barCategoryGap="28%">
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: 'var(--border)' }} stroke="var(--text-secondary)" fontSize={11} />
              <YAxis tickFormatter={formatAxisMoney} tickLine={false} axisLine={false} stroke="var(--text-secondary)" fontSize={11} width={44} />
              <Tooltip
                cursor={{ fill: 'var(--border)', opacity: 0.35 }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null
                  const row = payload[0].payload
                  return (
                    <TooltipBox
                      title={formatMonthDisplay(row.month)}
                      rows={[{ label: 'Tổng chi', value: row.total, color: MONTH_COLOR }]}
                      footer={formatMonthChange(row.change)}
                    />
                  )
                }}
              />
              <Bar dataKey="total" fill={MONTH_COLOR} radius={[4, 4, 0, 0]} maxBarSize={44} isAnimationActive={false}>
                {monthlyData.map((row) => (
                  <Cell key={row.month} fillOpacity={isDimmed(row) ? 0.3 : 1} />
                ))}
                {/* Label only the emphasised month (or the latest one) to keep the chart quiet */}
                <LabelList
                  dataKey="total"
                  position="top"
                  content={({ x, y, width, value, index }) => {
                    const row = monthlyData[index]
                    const show = isMonthSelected ? row?.month === selectedMonth : index === monthlyData.length - 1
                    if (!show) return null
                    return (
                      <text x={x + width / 2} y={y - 6} textAnchor="middle" fontSize={11} fontWeight={700} style={{ fill: 'var(--text)' }}>
                        {formatAxisMoney(value)}
                      </text>
                    )
                  }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Chart 2: spending by expense item, following the filter */}
      <div style={cardStyle}>
        <div style={{ ...titleStyle, marginBottom: 6 }}>
          <PieChart size={16} style={{ color: 'var(--primary)' }} /> Cơ cấu chi phí
          <span style={{ fontWeight: 600, fontSize: '0.78rem', color: 'var(--text-secondary)' }}>· {scopeLabel}</span>
        </div>
        {categoryData.length === 0 ? (
          <div style={{ padding: '40px 0', textAlign: 'center', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Chưa có khoản chi.</div>
        ) : (
          <div style={{ width: '100%', height: categoryHeight }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData} layout="vertical" margin={{ top: 0, right: 92, left: 0, bottom: 0 }} barCategoryGap="22%">
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" tickFormatter={formatAxisMoney} tickLine={false} axisLine={false} stroke="var(--text-secondary)" fontSize={11} />
                <YAxis type="category" dataKey="name" width={140} tickLine={false} axisLine={false} stroke="var(--text-secondary)" fontSize={11} />
                <Tooltip
                  cursor={{ fill: 'var(--border)', opacity: 0.35 }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null
                    const row = payload[0].payload
                    return (
                      <TooltipBox
                        title={row.name}
                        rows={[{ label: scopeLabel, value: row.value, color: CATEGORY_COLOR }]}
                        footer={`Chiếm ${formatPercent(row.percent)} tổng chi phí`}
                      />
                    )
                  }}
                />
                <Bar dataKey="value" fill={CATEGORY_COLOR} radius={[0, 4, 4, 0]} maxBarSize={22} isAnimationActive={false}>
                  <LabelList
                    dataKey="value"
                    position="right"
                    content={({ x, y, width, height, value, index }) => (
                      <text x={x + width + 6} y={y + height / 2} dominantBaseline="central" fontSize={11} fontWeight={700} style={{ fill: 'var(--text)' }}>
                        {formatAxisMoney(value)}
                        <tspan fontWeight={600} style={{ fill: 'var(--text-secondary)' }}>
                          {` · ${formatPercent(categoryData[index]?.percent)}`}
                        </tspan>
                      </text>
                    )}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  )
}
