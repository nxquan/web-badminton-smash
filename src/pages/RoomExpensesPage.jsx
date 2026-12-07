import { Fragment, useState, useMemo, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import {
  Building2,
  Plus,
  Calendar,
  DollarSign,
  Copy,
  Download,
  Trash2,
  Pencil,
  CheckCircle2,
  Clock,
  ArrowRight,
  TrendingUp,
  AlertCircle,
  FileText,
  User,
  Split,
  ChevronDown,
  Sparkles,
  ExternalLink,
  Receipt,
  Eye,
} from 'lucide-react'
import html2canvas from 'html2canvas'
import { useModalClose, isSameData } from '../hooks/useModalClose'
import RoomExpenseCharts from '../components/RoomExpenseCharts'
import { toast } from 'react-toastify'
import {
  DEFAULT_ROOMMATES,
  COMMON_EXPENSE_PRESETS,
  DEFAULT_INITIAL_EXPENSE_NAMES,
  isEssentialRoomExpense,
  formatVND,
  parseMoneyInput,
  sanitizeMoneyInput,
  formatMoneyInput,
  getCurrentMonthStr,
  formatMonthDisplay,
  calculateRoomExpenseSummary,
  generateRoomExpenseText,
} from '../utils/roomExpenseUtils'

export default function RoomExpensesPage({
  roomExpenses = [],
  onSaveRoomExpense,
  onDeleteRoomExpense,
}) {
  const [selectedMonthFilter, setSelectedMonthFilter] = useState('all')
  const [selectedYearFilter, setSelectedYearFilter] = useState('all')
  const [editingSession, setEditingSession] = useState(null)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [viewingSession, setViewingSession] = useState(null)
  const billCaptureRef = useRef(null)

  // Bill image preview: render the bill offscreen, capture it, then show the image
  const [previewSession, setPreviewSession] = useState(null)
  const [billPreview, setBillPreview] = useState(null) // { url, fileName }
  const previewCaptureRef = useRef(null)

  useEffect(() => {
    if (!previewSession) return undefined
    let cancelled = false
    const frame = requestAnimationFrame(async () => {
      try {
        if (!previewCaptureRef.current) return
        const canvas = await html2canvas(previewCaptureRef.current, { scale: 2, backgroundColor: '#0F172A', useCORS: true, logging: false })
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
        if (!blob) throw new Error('Failed to create blob')
        if (cancelled) return
        setBillPreview({ url: URL.createObjectURL(blob), fileName: `Hoa-don-tro-${previewSession.month || 'room-bill'}.png` })
      } catch (err) {
        console.error('Preview bill error:', err)
        if (!cancelled) toast.error('Có lỗi xảy ra khi tạo ảnh xem trước.')
      } finally {
        if (!cancelled) setPreviewSession(null)
      }
    })
    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
    }
  }, [previewSession])

  const billPreviewUrlRef = useRef('')
  billPreviewUrlRef.current = billPreview?.url || ''
  useEffect(() => () => {
    if (billPreviewUrlRef.current) URL.revokeObjectURL(billPreviewUrlRef.current)
  }, [])

  const closeBillPreview = () => {
    setBillPreview((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url)
      return null
    })
  }

  // Sort sessions by month desc, then createdAt desc
  const sortedSessions = useMemo(() => {
    return [...roomExpenses].sort((a, b) => {
      const ma = String(a.month || '')
      const mb = String(b.month || '')
      if (ma !== mb) return mb.localeCompare(ma)
      const ta = new Date(a.createdAt || 0).getTime()
      const tb = new Date(b.createdAt || 0).getTime()
      return tb - ta
    })
  }, [roomExpenses])

  // Extract unique months for filter
  const availableMonths = useMemo(() => {
    const set = new Set()
    for (const s of sortedSessions) {
      if (s.month) set.add(s.month)
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a))
  }, [sortedSessions])

  const availableYears = useMemo(() => Array.from(new Set(availableMonths.map((m) => m.slice(0, 4)))), [availableMonths])

  // Sessions in the selected year (all years when no year is picked)
  const yearScopedSessions = useMemo(() => {
    if (selectedYearFilter === 'all') return sortedSessions
    return sortedSessions.filter((s) => String(s.month || '').startsWith(`${selectedYearFilter}-`))
  }, [sortedSessions, selectedYearFilter])

  // Filtered sessions: year filter, then month filter
  const filteredSessions = useMemo(() => {
    if (selectedMonthFilter === 'all') return yearScopedSessions
    return yearScopedSessions.filter((s) => s.month === selectedMonthFilter)
  }, [yearScopedSessions, selectedMonthFilter])

  const handleYearFilterChange = (year) => {
    setSelectedYearFilter(year)
    if (year !== 'all' && !selectedMonthFilter.startsWith(`${year}-`)) setSelectedMonthFilter('all')
  }

  const scopeLabel =
    selectedMonthFilter !== 'all'
      ? formatMonthDisplay(selectedMonthFilter)
      : selectedYearFilter !== 'all'
        ? `Năm ${selectedYearFilter}`
        : 'Tất cả các tháng'

  // Per-year totals for the divider rows; dividers only show when the list spans more than one year
  const yearSummaries = useMemo(() => {
    const map = new Map()
    for (const s of filteredSessions) {
      const year = String(s.month || '').slice(0, 4) || '—'
      const entry = map.get(year) || { count: 0, total: 0 }
      entry.count += 1
      entry.total += calculateRoomExpenseSummary(s).totalExpense
      map.set(year, entry)
    }
    return map
  }, [filteredSessions])
  const showYearDividers = yearSummaries.size > 1

  // Months grouped by year for the filter dropdown
  const monthsByYear = useMemo(() => {
    const groups = []
    for (const m of availableMonths) {
      if (selectedYearFilter !== 'all' && !m.startsWith(`${selectedYearFilter}-`)) continue
      const year = m.slice(0, 4)
      const last = groups[groups.length - 1]
      if (last && last.year === year) last.months.push(m)
      else groups.push({ year, months: [m] })
    }
    return groups
  }, [availableMonths, selectedYearFilter])

  // Overview statistics: aggregated over the sessions in the current filter
  const stats = useMemo(() => {
    if (filteredSessions.length === 0) return { hasData: false }
    const rows = filteredSessions.map((session) => ({ session, summary: calculateRoomExpenseSummary(session) }))
    const sum = (pick) => rows.reduce((total, row) => total + (Number(pick(row.summary)) || 0), 0)
    const unsettled = rows.filter((row) => !row.session.isSettled)
    // netQuan > 0: payer1 prepaid more than their share, so payer2 owes payer1
    const pendingNetPayer1 = unsettled.reduce((total, row) => total + (Number(row.summary.netQuan) || 0), 0)
    const pendingAmount = Math.abs(pendingNetPayer1)

    return {
      hasData: true,
      scopeLabel,
      sessionCount: rows.length,
      totalExpense: sum((x) => x.totalExpense),
      payer1Paid: sum((x) => x.totalQuanPaid),
      payer1Share: sum((x) => x.quanShare),
      payer2Paid: sum((x) => x.totalTriPaid),
      payer2Share: sum((x) => x.triShare),
      unsettledCount: unsettled.length,
      pendingAmount,
      pendingFrom: pendingNetPayer1 > 0 ? DEFAULT_ROOMMATES.payer2 : DEFAULT_ROOMMATES.payer1,
      pendingTo: pendingNetPayer1 > 0 ? DEFAULT_ROOMMATES.payer1 : DEFAULT_ROOMMATES.payer2,
    }
  }, [filteredSessions, scopeLabel])

  // Snapshot of the session when the edit modal opened, to detect unsaved changes
  const editingSnapshotRef = useRef(null)

  // Handlers
  const handleOpenCreateModal = () => {
    const curMonth = getCurrentMonthStr()
    const presetMap = new Map(COMMON_EXPENSE_PRESETS.map((preset) => [preset.name, preset]))
    const initialQuanExpenses = DEFAULT_INITIAL_EXPENSE_NAMES.map((name) => {
      const preset = presetMap.get(name)
      return {
        id: crypto.randomUUID(),
        name,
        amount: preset?.defaultAmount ?? '',
        split: preset?.defaultSplit || 'both',
      }
    })
    const newSession = {
      id: crypto.randomUUID(),
      month: curMonth,
      date: new Date().toISOString().split('T')[0],
      title: `Chi phí trọ ${formatMonthDisplay(curMonth)}`,
      payer1: DEFAULT_ROOMMATES.payer1,
      payer2: DEFAULT_ROOMMATES.payer2,
      quanExpenses: initialQuanExpenses,
      triExpenses: [],
      isSettled: false,
      note: '',
      createdAt: new Date().toISOString(),
    }
    editingSnapshotRef.current = newSession
    setEditingSession(newSession)
    setIsModalOpen(true)
  }

  const handleOpenEditModal = (session) => {
    if (session?.isSettled) {
      toast.warning('Phiên chi phí đã thanh toán không thể chỉnh sửa.')
      return
    }
    const copy = JSON.parse(JSON.stringify(session))
    editingSnapshotRef.current = copy
    setEditingSession(copy)
    setIsModalOpen(true)
  }

  const handleCloseModal = () => {
    setIsModalOpen(false)
    setEditingSession(null)
  }

  const handleSaveModal = (e) => {
    e.preventDefault()
    if (!editingSession) return

    const existingSession = roomExpenses.find((s) => s.id === editingSession.id)
    if (existingSession?.isSettled) {
      toast.warning('Phiên chi phí đã thanh toán không thể chỉnh sửa.')
      return
    }

    // Clean up empty expense entries
    const normalizeItems = (items) =>
      (items || [])
        .map((item) => ({
          ...item,
          name: String(item.name || '').trim(),
          amount: parseMoneyInput(item.amount),
        }))
        .filter((item) => item.name && item.amount > 0)

    const cleanQuan = normalizeItems(editingSession.quanExpenses)
    const cleanTri = normalizeItems(editingSession.triExpenses)

    if (cleanQuan.length === 0 && cleanTri.length === 0) {
      toast.warning('Vui lòng nhập ít nhất 1 khoản chi có số tiền hợp lệ.')
      return
    }

    const updated = {
      ...editingSession,
      quanExpenses: cleanQuan,
      triExpenses: cleanTri,
      updatedAt: new Date().toISOString(),
    }

    onSaveRoomExpense(updated)
    setIsModalOpen(false)
    setEditingSession(null)
  }

  const handleToggleSettled = (session) => {
    const updated = {
      ...session,
      isSettled: !session.isSettled,
      settledAt: !session.isSettled ? new Date().toISOString() : null,
      updatedAt: new Date().toISOString(),
    }
    onSaveRoomExpense(updated)
    toast.success(updated.isSettled ? 'Đã đánh dấu ĐÃ THANH TOÁN' : 'Đã chuyển thành CHỜ THANH TOÁN')
  }

  const handleDeleteSession = (session, monthDisplay) => {
    if (session?.isSettled) {
      toast.warning('Phiên chi phí đã thanh toán không thể xoá.')
      return
    }
    if (window.confirm(`Bạn có chắc chắn muốn xoá phiên chi phí "${session.title || monthDisplay}"?`)) {
      onDeleteRoomExpense(session.id)
    }
  }

  const handleCopyBill = (session) => {
    const text = generateRoomExpenseText(session)
    navigator.clipboard
      .writeText(text)
      .then(() => toast.success('Đã sao chép tóm tắt bill vào bộ nhớ tạm!'))
      .catch(() => toast.error('Không thể sao chép!'))
  }

  const handleDownloadBillImage = async () => {
    if (!billCaptureRef.current) return
    try {
      toast.info('Đang xuất ảnh hoá đơn...')
      const canvas = await html2canvas(billCaptureRef.current, {
        scale: 2,
        backgroundColor: '#0F172A',
        useCORS: true,
      })
      const link = document.createElement('a')
      const monthStr = viewingSession?.month || 'room-bill'
      link.download = `Hoa-don-tro-${monthStr}.png`
      link.href = canvas.toDataURL('image/png')
      link.click()
      toast.success('Đã tải ảnh hoá đơn thành công!')
    } catch (err) {
      console.error('Download bill error:', err)
      toast.error('Có lỗi xảy ra khi tạo ảnh.')
    }
  }

  return (
    <div className="room-expenses-page" style={{ padding: '0 0 40px 0' }}>
      {/* Top Header Card */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                background: 'linear-gradient(135deg, var(--primary) 0%, #059669 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                boxShadow: '0 4px 12px rgba(22, 163, 74, 0.25)',
              }}
            >
              <Building2 size={24} />
            </div>
            <div>
              <h1 style={{ fontSize: '1.4rem', fontWeight: 800, margin: 0, color: 'var(--text)' }}>
                Chi phí phòng trọ
              </h1>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                Quản lý chi phí sinh hoạt & tiền phòng giữa <strong>{DEFAULT_ROOMMATES.payer1}</strong> & <strong>{DEFAULT_ROOMMATES.payer2}</strong>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {availableMonths.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Calendar size={16} style={{ color: 'var(--text-secondary)' }} />
                <select
                  value={selectedYearFilter}
                  onChange={(e) => handleYearFilterChange(e.target.value)}
                  aria-label="Lọc theo năm"
                  style={{
                    padding: '8px 12px',
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                    background: 'var(--card-bg)',
                    color: 'var(--text)',
                    fontSize: '0.88rem',
                    fontWeight: 600,
                    outline: 'none',
                    cursor: 'pointer',
                  }}
                >
                  <option value="all">Tất cả các năm</option>
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      Năm {y}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Lọc theo tháng"
                  value={selectedMonthFilter}
                  onChange={(e) => setSelectedMonthFilter(e.target.value)}
                  style={{
                    padding: '8px 12px',
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                    background: 'var(--card-bg)',
                    color: 'var(--text)',
                    fontSize: '0.88rem',
                    fontWeight: 600,
                    outline: 'none',
                    cursor: 'pointer',
                  }}
                >
                  <option value="all">
                    📅 {selectedYearFilter === 'all' ? 'Tất cả các tháng' : `Cả năm ${selectedYearFilter}`} ({yearScopedSessions.length})
                  </option>
                  {monthsByYear.map((group) => (
                    <optgroup key={group.year} label={`Năm ${group.year}`}>
                      {group.months.map((m) => (
                        <option key={m} value={m}>
                          {formatMonthDisplay(m)}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            )}

            <button
              className="btn btn-add"
              onClick={handleOpenCreateModal}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '8px 18px',
                fontWeight: 700,
                fontSize: '0.92rem',
              }}
            >
              <Plus size={18} /> Tạo phiên chi phí mới
            </button>
          </div>
        </div>

        {/* Highlight Stats Row: follows the month filter */}
        {stats.hasData && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 12,
              marginTop: 20,
              paddingTop: 16,
              borderTop: '1px solid var(--border)',
            }}
          >
            <div style={{ background: 'var(--bg)', borderRadius: 10, padding: '12px 16px', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Tổng chi tiêu ({stats.scopeLabel})
              </div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--primary)', marginTop: 4 }}>
                {formatVND(stats.totalExpense)}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                {stats.sessionCount} phiên
              </div>
            </div>

            <div style={{ background: 'var(--bg)', borderRadius: 10, padding: '12px 16px', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                {DEFAULT_ROOMMATES.payer1} đã chi
              </div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#3B82F6', marginTop: 4 }}>
                {formatVND(stats.payer1Paid)}
              </div>
              <div
                style={{
                  marginTop: 8,
                  display: 'inline-flex',
                  alignItems: 'baseline',
                  gap: 6,
                  padding: '4px 10px',
                  borderRadius: 8,
                  background: 'rgba(59, 130, 246, 0.12)',
                  borderLeft: '3px solid #3B82F6',
                }}
              >
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Phải chịu:</span>
                <strong style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text)' }}>{formatVND(stats.payer1Share)}</strong>
              </div>
            </div>

            <div style={{ background: 'var(--bg)', borderRadius: 10, padding: '12px 16px', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                {DEFAULT_ROOMMATES.payer2} đã chi
              </div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#D97706', marginTop: 4 }}>
                {formatVND(stats.payer2Paid)}
              </div>
              <div
                style={{
                  marginTop: 8,
                  display: 'inline-flex',
                  alignItems: 'baseline',
                  gap: 6,
                  padding: '4px 10px',
                  borderRadius: 8,
                  background: 'rgba(217, 119, 6, 0.12)',
                  borderLeft: '3px solid #D97706',
                }}
              >
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Phải chịu:</span>
                <strong style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text)' }}>{formatVND(stats.payer2Share)}</strong>
              </div>
            </div>

            <div
              style={{
                background: stats.unsettledCount === 0 ? 'rgba(34, 197, 94, 0.08)' : 'rgba(249, 115, 22, 0.08)',
                borderRadius: 10,
                padding: '12px 16px',
                border: stats.unsettledCount === 0 ? '1px solid rgba(34, 197, 94, 0.3)' : '1px solid rgba(249, 115, 22, 0.3)',
              }}
            >
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Quyết toán ({stats.scopeLabel})
              </div>
              <div
                style={{
                  fontSize: '1rem',
                  fontWeight: 800,
                  color: stats.unsettledCount === 0 ? 'var(--success)' : 'var(--accent)',
                  marginTop: 4,
                  lineHeight: 1.3,
                }}
              >
                {stats.unsettledCount === 0
                  ? 'Đã thanh toán hết'
                  : stats.pendingAmount < 1
                    ? 'Hai bên đã cân bằng (0đ)'
                    : `${stats.pendingFrom} ➔ ${stats.pendingTo}: ${formatVND(stats.pendingAmount)}`}
              </div>
              <div style={{ fontSize: '0.75rem', marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                {stats.unsettledCount === 0 ? (
                  <span style={{ color: 'var(--success)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <CheckCircle2 size={13} /> {stats.sessionCount}/{stats.sessionCount} phiên đã thanh toán
                  </span>
                ) : (
                  <span style={{ color: 'var(--accent)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Clock size={13} /> {stats.unsettledCount} phiên chờ chuyển khoản
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        <RoomExpenseCharts allSessions={yearScopedSessions} filteredSessions={filteredSessions} selectedMonth={selectedMonthFilter} scopeLabel={scopeLabel} />
      </div>

      {/* Sessions List */}
      {filteredSessions.length === 0 ? (
        <div
          className="card"
          style={{
            textAlign: 'center',
            padding: '48px 24px',
            color: 'var(--text-secondary)',
          }}
        >
          <Building2 size={48} style={{ margin: '0 auto 16px auto', opacity: 0.4, color: 'var(--primary)' }} />
          <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text)', marginBottom: 8 }}>
            Chưa có phiên chi phí phòng trọ nào
          </h3>
          <p style={{ maxWidth: 460, margin: '0 auto 20px auto', fontSize: '0.9rem', lineHeight: 1.5 }}>
            Bắt đầu tạo phiên chi phí hằng tháng để tính toán tiền trọ, điện nước, wifi, nước uống và các chi phí sinh hoạt giữa Quân & Trí!
          </p>
          <button className="btn btn-primary" onClick={handleOpenCreateModal} style={{ fontWeight: 700 }}>
            <Plus size={18} style={{ marginRight: 6 }} /> Tạo phiên chi phí đầu tiên
          </button>
        </div>
      ) : (
        <div className="card" style={{ padding: 12 }}>
          <div className="table-wrap">
            <table className="result-table history-table" style={{ minWidth: 1160 }}>
              <thead>
                <tr>
                  <th style={{ whiteSpace: 'nowrap' }}>Tháng</th>
                  <th>Tên phiên</th>
                  <th style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>Số khoản</th>
                  <th style={{ textAlign: 'right', whiteSpace: 'nowrap', color: '#3B82F6' }}>{DEFAULT_ROOMMATES.payer1} đã ứng</th>
                  <th style={{ textAlign: 'right', whiteSpace: 'nowrap', color: '#F59E0B' }}>{DEFAULT_ROOMMATES.payer2} đã ứng</th>
                  <th style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>Tổng chi</th>
                  <th style={{ whiteSpace: 'nowrap' }}>Cần chuyển</th>
                  <th style={{ minWidth: 180 }}>Ghi chú</th>
                  <th style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>Trạng thái</th>
                  <th style={{ whiteSpace: 'nowrap' }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredSessions.map((session, index) => {
                  const year = String(session.month || '').slice(0, 4) || '—'
                  const prevYear = index > 0 ? String(filteredSessions[index - 1].month || '').slice(0, 4) || '—' : null
                  const yearInfo = showYearDividers && year !== prevYear ? yearSummaries.get(year) : null
                  const summary = calculateRoomExpenseSummary(session)
                  const monthDisplay = formatMonthDisplay(session.month)
                  const isSettled = Boolean(session.isSettled)
                  const isBalanced = summary.settlement.direction === 'balanced'
                  const itemCount = (session.quanExpenses || []).length + (session.triExpenses || []).length
                  const iconBtnStyle = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '5px 8px' }

                  return (
                    <Fragment key={session.id}>
                    {yearInfo && (
                      <tr className="room-year-divider">
                        <td colSpan={10}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                            <span style={{ fontFamily: 'var(--font-family-display)', fontWeight: 800, fontSize: '1rem', color: 'var(--text)' }}>
                              Năm {year}
                            </span>
                            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                              {yearInfo.count} tháng · Tổng chi {formatVND(yearInfo.total)}
                            </span>
                          </div>
                        </td>
                      </tr>
                    )}
                    <tr
                      className="history-row"
                      onClick={() => setViewingSession(session)}
                      title="Click để xem chi tiết"
                    >
                      <td style={{ whiteSpace: 'nowrap', borderLeft: isSettled ? '4px solid var(--success)' : '4px solid var(--accent)' }}>
                        <span
                          style={{
                            background: 'var(--color-court-green-soft)',
                            color: 'var(--primary)',
                            fontWeight: 800,
                            fontSize: '0.78rem',
                            padding: '2px 8px',
                            borderRadius: 20,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          <Calendar size={12} /> {monthDisplay}
                        </span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 700 }}>{session.title || `Chi phí trọ ${monthDisplay}`}</div>
                        {session.date && (
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 2 }}>Ngày ghi: {session.date}</div>
                        )}
                      </td>
                      <td style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>{itemCount}</td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 700, color: '#3B82F6' }}>{formatVND(summary.totalQuanPaid)}</td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 700, color: '#F59E0B' }}>{formatVND(summary.totalTriPaid)}</td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 800 }}>{formatVND(summary.totalExpense)}</td>
                      <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                        {isBalanced ? (
                          <span style={{ color: 'var(--success)' }}>✓ Cân bằng</span>
                        ) : (
                          <span>
                            <span style={{ color: 'var(--accent)' }}>{summary.settlement.from}</span>
                            <span style={{ color: 'var(--text-secondary)' }}> → </span>
                            <span style={{ color: 'var(--primary)' }}>{summary.settlement.to}</span>
                            <span style={{ color: 'var(--text-secondary)' }}>: </span>
                            <span style={{ color: 'var(--accent)', fontWeight: 800 }}>{formatVND(summary.settlement.amount)}</span>
                          </span>
                        )}
                      </td>
                      <td style={{ minWidth: 180, maxWidth: 280, whiteSpace: 'normal' }} onClick={(e) => e.stopPropagation()}>
                        <RoomNoteCell
                          note={session.note}
                          onSave={(note) => {
                            onSaveRoomExpense({ ...session, note, updatedAt: new Date().toISOString() })
                          }}
                        />
                      </td>
                      <td style={{ textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => handleToggleSettled(session)}
                          title="Click để đổi trạng thái thanh toán"
                          style={{
                            background: isSettled ? 'rgba(34, 197, 94, 0.12)' : 'rgba(249, 115, 22, 0.12)',
                            color: isSettled ? 'var(--success)' : 'var(--accent)',
                            border: isSettled ? '1px solid rgba(34, 197, 94, 0.3)' : '1px solid rgba(249, 115, 22, 0.3)',
                            padding: '3px 10px',
                            borderRadius: 20,
                            fontSize: '0.76rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {isSettled ? <CheckCircle2 size={13} /> : <Clock size={13} />}
                          {isSettled ? 'Đã thanh toán' : 'Chờ CK'}
                        </button>
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button className="btn btn-outline btn-sm" onClick={() => handleCopyBill(session)} title="Sao chép bill" aria-label="Sao chép bill" style={iconBtnStyle}>
                            <Copy size={14} />
                          </button>
                          <button className="btn btn-outline btn-sm" onClick={() => setViewingSession(session)} title="Xem chi tiết" aria-label="Xem chi tiết" style={iconBtnStyle}>
                            <FileText size={14} />
                          </button>
                          <button
                            className="btn btn-outline btn-sm"
                            onClick={() => setPreviewSession(session)}
                            disabled={Boolean(previewSession)}
                            title="Xem trước ảnh hoá đơn"
                            aria-label="Xem trước ảnh hoá đơn"
                            style={iconBtnStyle}
                          >
                            <Eye size={14} />
                          </button>
                          {!isSettled && (
                            <button
                              className="btn btn-outline btn-sm"
                              onClick={() => handleToggleSettled(session)}
                              title="Đánh dấu đã thanh toán"
                              aria-label="Đánh dấu đã thanh toán"
                              style={{ ...iconBtnStyle, color: 'var(--success)', borderColor: 'rgba(34, 197, 94, 0.4)' }}
                            >
                              <CheckCircle2 size={14} />
                            </button>
                          )}
                          {!isSettled && (
                            <button className="btn btn-outline btn-sm" onClick={() => handleOpenEditModal(session)} title="Sửa" aria-label="Sửa" style={iconBtnStyle}>
                              <Pencil size={14} />
                            </button>
                          )}
                          {!isSettled && (
                            <button className="btn btn-danger-soft btn-sm" onClick={() => handleDeleteSession(session, monthDisplay)} title="Xoá" aria-label="Xoá" style={iconBtnStyle}>
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Offscreen bill used to generate the preview image */}
      {previewSession && createPortal(
        <div aria-hidden="true" style={{ position: 'fixed', left: -10000, top: 0, width: 1200, pointerEvents: 'none' }}>
          <RoomBillContent session={previewSession} captureRef={previewCaptureRef} />
        </div>,
        document.body
      )}

      {/* MODAL: XEM TRƯỚC ẢNH HOÁ ĐƠN */}
      {billPreview && <RoomBillPreviewModal preview={billPreview} onClose={closeBillPreview} />}

      {/* MODAL: TẠO / CHỈNH SỬA PHIÊN CHI PHÍ */}
      {isModalOpen && editingSession && (
        <RoomExpenseEditModal
          session={editingSession}
          onClose={handleCloseModal}
          onSave={handleSaveModal}
          setSession={setEditingSession}
          isDirty={!isSameData(editingSession, editingSnapshotRef.current)}
        />
      )}

      {/* MODAL: XEM CHI TIẾT & XUẤT HOÁ ĐƠN */}
      {viewingSession && (
        <RoomExpenseDetailModal
          session={viewingSession}
          onClose={() => setViewingSession(null)}
          onEdit={() => {
            const s = viewingSession
            setViewingSession(null)
            handleOpenEditModal(s)
          }}
          onCopy={() => handleCopyBill(viewingSession)}
          onToggleSettled={() => {
            handleToggleSettled(viewingSession)
            setViewingSession((prev) => (prev ? { ...prev, isSettled: !prev.isSettled } : null))
          }}
          billCaptureRef={billCaptureRef}
          onDownloadImage={handleDownloadBillImage}
        />
      )}
    </div>
  )
}

/** Ô ghi chú sửa trực tiếp trên bảng: click để sửa, Enter / rời ô để lưu, Esc để huỷ */
function RoomNoteCell({ note = '', onSave }) {
  const [isEditing, setIsEditing] = useState(false)
  const [draft, setDraft] = useState(note || '')

  const startEdit = () => {
    setDraft(note || '')
    setIsEditing(true)
  }
  const commit = () => {
    setIsEditing(false)
    const next = draft.trim()
    if (next !== String(note || '').trim()) onSave(next)
  }

  if (isEditing) {
    return (
      <textarea
        autoFocus
        rows={Math.min(5, Math.max(2, Math.ceil((draft.length || 1) / 28)))}
        value={draft}
        placeholder="Nhập ghi chú... (Shift+Enter để xuống dòng)"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            commit()
          } else if (e.key === 'Escape') {
            e.preventDefault()
            setIsEditing(false)
          }
        }}
        style={{ width: '100%', padding: '5px 8px', fontSize: '0.82rem', borderRadius: 6, resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.4 }}
      />
    )
  }

  return (
    <button
      type="button"
      onClick={startEdit}
      title={note ? 'Click để sửa ghi chú' : 'Click để thêm ghi chú'}
      style={{
        width: '100%',
        textAlign: 'left',
        background: 'transparent',
        border: '1px dashed transparent',
        borderRadius: 6,
        padding: '4px 6px',
        cursor: 'text',
        fontSize: '0.82rem',
        fontWeight: 500,
        color: note ? 'var(--text)' : 'var(--text-muted)',
        fontStyle: note ? 'normal' : 'italic',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
        overflowWrap: 'anywhere',
        lineHeight: 1.4,
        display: 'block',
      }}
      onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--border)' }}
      onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'transparent' }}
    >
      {note || '+ Thêm ghi chú'}
    </button>
  )
}

/** Input tiền tự động format theo chuẩn Việt Nam (dấu chấm . phần nghìn, dấu phẩy , phần thập phân) */
function FormattedMoneyInput({ value, onChange, placeholder = 'Số tiền (đ)', style }) {
  const inputRef = useRef(null)
  const displayValue = formatMoneyInput(value)

  const handleChange = (e) => {
    const input = e.target
    const raw = input.value
    const cursor = input.selectionStart ?? raw.length
    let nonDotBeforeCursor = raw.slice(0, cursor).replace(/\./g, '').length

    let clean = sanitizeMoneyInput(raw)
    if (clean.startsWith('.')) {
      clean = `0${clean}`
        if (nonDotBeforeCursor >= 1) {
          nonDotBeforeCursor += 1
        }
      }
      const formatted = formatMoneyInput(clean)

      onChange(clean)

      requestAnimationFrame(() => {
        if (!inputRef.current) return
        let count = 0
        let nextPos = formatted.length
        for (let i = 0; i < formatted.length; i += 1) {
            if (count >= nonDotBeforeCursor) {
              nextPos = i
              break
            }
              if (formatted[i] !== '.') {
                count += 1
              }
                if (count === nonDotBeforeCursor) {
                  nextPos = i + 1
                  break
                }
              }
              inputRef.current.setSelectionRange(nextPos, nextPos)
            })
    }

    const handleBlur = () => {
      if (value === '' || value === null || value === undefined) return
        const str = String(value).trim()
        if (!str || str === '.') {
          onChange('')
          return
        }
          if (str.endsWith('.')) {
            onChange(str.slice(0, -1))
            return
          }
            if (str.startsWith('.')) {
              onChange(`0${str}`)
            }
          }

          return (
            <input
              ref={inputRef}
              type="text"
              inputMode="decimal"
              placeholder={placeholder}
              value={displayValue}
              onChange={handleChange}
              onBlur={handleBlur}
              style={style}
            />
          )
        }

        /** Hiển thị phép tính có tooltip cho từng hạng mục */
        function FormulaExpression({ terms, result, resultColor = '#F8FAFC', prefix = '' }) {
          const hasTerms = Array.isArray(terms) && terms.length > 0
          return (
            <span
              style={{
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                fontVariantNumeric: 'tabular-nums',
                overflowWrap: 'anywhere',
                wordBreak: 'break-word',
              }}
            >
              {prefix}
              {hasTerms && (
                <>
                  {terms.map((term, idx) => (
                    <span key={`${term.label}-${idx}`} title={term.label} style={{ color: '#CBD5E1' }}>
                      {idx === 0 ? (term.sign === '-' ? '-' : '') : ` ${term.sign} `}
                      {term.expr}
                    </span>
                  ))}
                  <span style={{ color: '#94A3B8' }}>{' = '}</span>
                </>
              )}
              <strong style={{ color: resultColor }}>{result}</strong>
            </span>
          )
        }

        /** Khối danh sách khoản chi theo từng người trong Modal Tạo/Sửa */
        function ExpensePayerSection({
          payerName,
          badgeLetter,
          badgeColor,
          totalPaid,
          expenses,
          listKey,
          splitOptions,
          emptyText,
          onAddItem,
          onUpdateItem,
          onRemoveItem,
        }) {
          return (
            <div
              style={{
                border: '1px solid var(--border)',
                borderRadius: 12,
                padding: '16px',
                background: 'var(--card-bg)',
                boxShadow: 'var(--shadow)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: '50%',
                      background: badgeColor,
                      color: '#fff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '0.85rem',
                      fontWeight: 800,
                    }}
                  >
                    {badgeLetter}
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text)' }}>
                      Chi phí {payerName} đã trả
                    </h3>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      Tổng {payerName} đã chi: <strong style={{ color: badgeColor }}>{formatVND(totalPaid)}</strong>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => onAddItem('', '', 'both')}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  <Plus size={14} /> Thêm khoản chi
                </button>
              </div>

              {/* Quick Preset Chips */}
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4, fontWeight: 600 }}>
                  Thêm nhanh khoản chi phí:
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {COMMON_EXPENSE_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => onAddItem(preset.name, preset.defaultAmount ?? '', preset.defaultSplit)}
                      style={{
                        padding: '3px 8px',
                        borderRadius: 6,
                        border: '1px solid var(--border)',
                        background: 'var(--bg)',
                        color: 'var(--text-secondary)',
                        fontSize: '0.75rem',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      <span>{preset.icon}</span> {preset.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* List of items */}
              {expenses.length === 0 ? (
                <div
                  style={{
                    padding: '24px 16px',
                    textAlign: 'center',
                    background: 'var(--bg)',
                    borderRadius: 8,
                    color: 'var(--text-muted)',
                    fontSize: '0.85rem',
                  }}
                >
                  {emptyText}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {expenses.map((item, idx) => (
                    <div
                      key={item.id || idx}
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 8,
                        alignItems: 'center',
                        background: 'var(--bg)',
                        padding: '10px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                      }}
                    >
                      <input
                        type="text"
                        placeholder="Tên khoản chi..."
                        value={item.name}
                        onChange={(e) => onUpdateItem(listKey, idx, 'name', e.target.value)}
                        style={{
                          flex: '1.6 1 150px',
                          minWidth: 130,
                          padding: '8px 10px',
                          borderRadius: 6,
                          border: '1px solid var(--border)',
                          background: 'var(--card-bg)',
                          color: 'var(--text)',
                          fontSize: '0.9rem',
                        }}
                      />

                      <div style={{ flex: '2.2 1 195px', minWidth: 185, position: 'relative' }}>
                        <FormattedMoneyInput
                          placeholder="Số tiền (đ)"
                          value={item.amount}
                          onChange={(val) => onUpdateItem(listKey, idx, 'amount', val)}
                          style={{
                            width: '100%',
                            padding: '8px 12px',
                            borderRadius: 6,
                            border: '1px solid var(--border)',
                            background: 'var(--card-bg)',
                            color: 'var(--text)',
                            fontSize: '0.92rem',
                            fontWeight: 700,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        />
                      </div>

                      <select
                        value={item.split || 'both'}
                        onChange={(e) => onUpdateItem(listKey, idx, 'split', e.target.value)}
                        title="Cách phân chia chi phí"
                        style={{
                          flex: '1.4 1 150px',
                          minWidth: 140,
                          padding: '8px 10px',
                          borderRadius: 6,
                          border: '1px solid var(--border)',
                          background: 'var(--card-bg)',
                          color: 'var(--text)',
                          fontSize: '0.84rem',
                          fontWeight: 600,
                        }}
                      >
                        {splitOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => onRemoveItem(listKey, idx)}
                        title="Xoá hàng này"
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: 'var(--danger)',
                          cursor: 'pointer',
                          padding: '6px',
                          display: 'flex',
                          alignItems: 'center',
                          borderRadius: 6,
                          flexShrink: 0,
                        }}
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        }

        /** Component Modal Tạo & Sửa Phiên Chi Phí Trọ */
        function RoomExpenseEditModal({ session, onClose, onSave, setSession, isDirty = false }) {
          const summary = useMemo(() => calculateRoomExpenseSummary(session), [session])
          const requestClose = useModalClose({ onClose, isDirty })

          // Helper to add item to Quân's list
          const handleAddQuanItem = (name = '', amount = '', split = 'both') => {
            setSession((prev) => ({
              ...prev,
              quanExpenses: [
                ...(prev.quanExpenses || []),
                { id: crypto.randomUUID(), name, amount, split },
              ],
            }))
          }

          // Helper to add item to Trí's list
          const handleAddTriItem = (name = '', amount = '', split = 'both') => {
            setSession((prev) => ({
              ...prev,
              triExpenses: [
                ...(prev.triExpenses || []),
                { id: crypto.randomUUID(), name, amount, split },
              ],
            }))
          }

          // Update item in list
          const handleUpdateItem = (listKey, index, field, value) => {
            setSession((prev) => {
              const list = [...(prev[listKey] || [])]
              list[index] = { ...list[index], [field]: value }
              return { ...prev, [listKey]: list }
            })
          }

          // Remove item from list
          const handleRemoveItem = (listKey, index) => {
            setSession((prev) => {
              const list = [...(prev[listKey] || [])]
              list.splice(index, 1)
              return { ...prev, [listKey]: list }
            })
          }

          return (
            <div className="modal-backdrop" style={{ pointerEvents: 'auto', zIndex: 1100 }}>
              <div
                className="modal-content"
                style={{
                  width: '96vw',
                  maxWidth: '1480px',
                  maxHeight: '94vh',
                  display: 'flex',
                  flexDirection: 'column',
                  padding: '20px 24px',
                  overflow: 'hidden',
                }}
              >
                {/* Modal Header */}
                <div className="modal-header" style={{ paddingBottom: 14, borderBottom: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Building2 size={22} style={{ color: 'var(--primary)' }} />
                    <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>
                      {session.createdAt && session.updatedAt ? 'Chỉnh sửa phiên chi phí trọ' : 'Tạo phiên chi phí trọ mới'}
                    </h2>
                  </div>
                  <button className="modal-close" onClick={requestClose} type="button">
                    ✕
                  </button>
                </div>

                {/* Modal Body */}
                <form onSubmit={onSave} style={{ flex: 1, overflowY: 'auto', padding: '16px 4px 10px 4px' }}>
                  {/* Top metadata inputs */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                      gap: 14,
                      marginBottom: 20,
                      background: 'var(--bg)',
                      padding: '14px 16px',
                      borderRadius: 12,
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div>
                      <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
                        📅 Tháng áp dụng:
                      </label>
                      <input
                        type="month"
                        value={session.month || getCurrentMonthStr()}
                        onChange={(e) => {
                          const m = e.target.value
                          setSession((prev) => ({
                            ...prev,
                            month: m,
                            title: `Chi phí trọ ${formatMonthDisplay(m)}`,
                          }))
                        }}
                        required
                        style={{
                          width: '100%',
                          padding: '8px 12px',
                          borderRadius: 8,
                          border: '1px solid var(--border)',
                          background: 'var(--card-bg)',
                          color: 'var(--text)',
                          fontSize: '0.9rem',
                          fontWeight: 600,
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
                        🏷️ Tiêu đề / Tên phiên:
                      </label>
                      <input
                        type="text"
                        value={session.title || ''}
                        onChange={(e) => setSession((prev) => ({ ...prev, title: e.target.value }))}
                        placeholder="Ví dụ: Chi phí trọ Tháng 11/2026"
                        style={{
                          width: '100%',
                          padding: '8px 12px',
                          borderRadius: 8,
                          border: '1px solid var(--border)',
                          background: 'var(--card-bg)',
                          color: 'var(--text)',
                          fontSize: '0.9rem',
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
                        🗓️ Ngày lập hoá đơn:
                      </label>
                      <input
                        type="date"
                        value={session.date || ''}
                        onChange={(e) => setSession((prev) => ({ ...prev, date: e.target.value }))}
                        style={{
                          width: '100%',
                          padding: '8px 12px',
                          borderRadius: 8,
                          border: '1px solid var(--border)',
                          background: 'var(--card-bg)',
                          color: 'var(--text)',
                          fontSize: '0.9rem',
                        }}
                      />
                    </div>
                  </div>

                  {/* TWO MAIN SECTIONS: QUÂN AP & TRÍ TRẦN */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(500px, 100%), 1fr))', gap: 20, marginBottom: 20 }}>
                    <ExpensePayerSection
                      payerName={session.payer1 || 'Quân AP'}
                      badgeLetter="Q"
                      badgeColor="#3B82F6"
                      totalPaid={summary.totalQuanPaid}
                      expenses={session.quanExpenses || []}
                      listKey="quanExpenses"
                      splitOptions={[
                        { value: 'both', label: 'Chia đôi (50/50)' },
                        { value: 'tri_only', label: 'Quân trả hộ Trí (Trí 100%)' },
                        { value: 'quan_only', label: 'Khoản riêng Quân (Quân 100%)' },
                      ]}
                      emptyText='Chưa có khoản chi nào của Quân. Nhấn vào các gợi ý bên trên hoặc nút "Thêm khoản chi".'
                      onAddItem={handleAddQuanItem}
                      onUpdateItem={handleUpdateItem}
                      onRemoveItem={handleRemoveItem}
                    />

                    <ExpensePayerSection
                      payerName={session.payer2 || 'Trí Trần'}
                      badgeLetter="T"
                      badgeColor="#F59E0B"
                      totalPaid={summary.totalTriPaid}
                      expenses={session.triExpenses || []}
                      listKey="triExpenses"
                      splitOptions={[
                        { value: 'both', label: 'Chia đôi (50/50)' },
                        { value: 'quan_only', label: 'Trí trả hộ Quân (Quân 100%)' },
                        { value: 'tri_only', label: 'Khoản riêng Trí (Trí 100%)' },
                      ]}
                      emptyText='Chưa có khoản chi nào của Trí. Nhấn vào các gợi ý bên trên hoặc nút "Thêm khoản chi".'
                      onAddItem={handleAddTriItem}
                      onUpdateItem={handleUpdateItem}
                      onRemoveItem={handleRemoveItem}
                    />
                  </div>

                  {/* REAL-TIME LIVE CALCULATION & SETTLEMENT RESULT BOX */}
                  <div
                    style={{
                      background: 'linear-gradient(135deg, rgba(22, 163, 74, 0.08) 0%, rgba(37, 99, 235, 0.08) 100%)',
                      border: '2px solid var(--primary)',
                      borderRadius: 12,
                      padding: '16px 20px',
                      marginBottom: 16,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Sparkles size={20} style={{ color: 'var(--primary)' }} />
                        <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text)' }}>
                          Bảng tính & Kết luận quyết toán trực tiếp
                        </h4>
                      </div>
                      <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text)' }}>
                        Tổng kinh phí: <strong style={{ color: 'var(--primary)', fontSize: '1.2rem' }}>{formatVND(summary.totalExpense)}</strong>
                      </div>
                    </div>

                    {/* Comparison line */}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                        gap: 12,
                        fontSize: '0.85rem',
                        marginBottom: summary.settlement.direction !== 'balanced' ? 14 : 0,
                        background: 'var(--card-bg)',
                        padding: '10px 14px',
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                      }}
                    >
                      <div>
                        👤 <strong>{summary.payer1}</strong>: Đã trả {formatVND(summary.totalQuanPaid)} — Chịu{' '}
                        <strong style={{ color: '#3B82F6' }}>{formatVND(summary.quanShare)}</strong>
                      </div>
                      <div>
                        👤 <strong>{summary.payer2}</strong>: Đã trả {formatVND(summary.totalTriPaid)} — Chịu{' '}
                        <strong style={{ color: '#F59E0B' }}>{formatVND(summary.triShare)}</strong>
                      </div>
                    </div>

                    {/* High-visibility conclusion box (chỉ hiển thị khi có khoản cần chuyển) */}
                    {summary.settlement.direction !== 'balanced' && (
                      <div
                        style={{
                          padding: '12px 16px',
                          borderRadius: 8,
                          background: 'rgba(249, 115, 22, 0.15)',
                          border: '1px solid rgba(249, 115, 22, 0.4)',
                          textAlign: 'center',
                        }}
                      >
                        <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text)' }}>
                          👉 <strong style={{ color: 'var(--accent)' }}>{summary.settlement.from}</strong> cần chuyển khoản cho{' '}
                          <strong style={{ color: 'var(--primary)' }}>{summary.settlement.to}</strong>:{' '}
                          <span style={{ color: 'var(--accent)', fontSize: '1.35rem' }}>{formatVND(summary.settlement.amount)}</span>
                        </div>
                        {summary.settlement.formula && (
                          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: 4, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace' }}>
                            Phép tính: {summary.settlement.formula} = <strong>{formatVND(summary.settlement.amount)}</strong>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Settle Status Checkbox & Note */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14, marginBottom: 12 }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: '0.9rem', fontWeight: 700, color: 'var(--text)' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(session.isSettled)}
                        onChange={(e) => setSession((prev) => ({ ...prev, isSettled: e.target.checked }))}
                        style={{ width: 18, height: 18, accentColor: 'var(--primary)', cursor: 'pointer' }}
                      />
                      Đánh dấu phiên này là &quot;Đã thanh toán / quyết toán xong&quot;
                    </label>

                    <input
                      type="text"
                      placeholder="Ghi chú thêm (nếu có)..."
                      value={session.note || ''}
                      onChange={(e) => setSession((prev) => ({ ...prev, note: e.target.value }))}
                      style={{
                        flex: 1,
                        minWidth: 240,
                        padding: '6px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                        background: 'var(--card-bg)',
                        color: 'var(--text)',
                        fontSize: '0.85rem',
                      }}
                    />
                  </div>

                  {/* Modal Footer Buttons */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'flex-end',
                      gap: 10,
                      paddingTop: 16,
                      borderTop: '1px solid var(--border)',
                    }}
                  >
                    <button type="button" className="btn btn-outline" onClick={requestClose}>
                      Hủy
                    </button>
                    <button type="submit" className="btn btn-primary" style={{ padding: '8px 24px', fontWeight: 700 }}>
                      Lưu phiên chi phí
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )
        }

        /** Component Modal Xem Chi Tiết Hoá Đơn & Xuất File / Sao Chép */
        /** Modal xem trước ảnh hoá đơn trọ */
        function RoomBillPreviewModal({ preview, onClose }) {
          useModalClose({ onClose })
          const handleDownload = () => {
            const link = document.createElement('a')
            link.href = preview.url
            link.download = preview.fileName
            link.click()
          }

          return createPortal(
            <div className="modal-backdrop" style={{ pointerEvents: 'auto', zIndex: 1200 }} onClick={onClose}>
              <div
                className="modal-content"
                style={{ width: 'calc(100vw - 32px)', maxWidth: '1280px', maxHeight: '94vh' }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="modal-header">
                  <h2>Xem trước hoá đơn</h2>
                  <button type="button" className="modal-close" onClick={onClose} aria-label="Đóng">✕</button>
                </div>
                <div className="modal-body" style={{ alignItems: 'center' }}>
                  <img src={preview.url} alt="Ảnh hoá đơn phòng trọ" style={{ width: '100%', height: 'auto', borderRadius: 12, display: 'block' }} />
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-outline" onClick={onClose}>Đóng</button>
                  <button type="button" className="btn btn-primary" onClick={handleDownload} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Download size={16} /> Tải xuống
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )
        }

        /** Nội dung hoá đơn trọ (dùng cho modal chi tiết, xuất ảnh và preview) */
        function RoomBillContent({ session, captureRef }) {
          const summary = calculateRoomExpenseSummary(session)
          const monthDisplay = formatMonthDisplay(session.month)
          const allExpenses = [
            ...(session.quanExpenses || []).map((item) => ({ ...item, payer: summary.payer1 })),
            ...(session.triExpenses || []).map((item) => ({ ...item, payer: summary.payer2 })),
          ]
          const essentialExpenses = allExpenses.filter(isEssentialRoomExpense)
          const regularExpenses = allExpenses.filter((item) => !isEssentialRoomExpense(item))
          const essentialTotal = essentialExpenses.reduce((total, item) => total + parseMoneyInput(item.amount), 0)
          const largestExpense = allExpenses.reduce((largest, item) =>
            parseMoneyInput(item.amount) > parseMoneyInput(largest?.amount) ? item : largest, null)
          const averageExpense = allExpenses.length ? summary.totalExpense / allExpenses.length : 0

          const getSplitLabel = (item) => {
            if (!item.split || item.split === 'both') return 'Chia đôi'
            const beneficiary = item.split === 'quan_only' ? summary.payer1 : summary.payer2
            return item.payer === beneficiary ? `Riêng ${beneficiary}` : `Hộ ${beneficiary} 100%`
          }

          const renderExpenseTable = (items, showPayer = false) => (
            <div style={{ overflowX: 'auto', border: '1px solid #334155', borderRadius: 10 }}>
              <table style={{ width: '100%', minWidth: showPayer ? 560 : 460, borderCollapse: 'collapse', fontSize: '0.86rem' }}>
                <thead>
                  <tr style={{ background: '#1E293B', color: '#94A3B8', textAlign: 'left' }}>
                    <th style={{ padding: '10px 12px', fontWeight: 700 }}>Khoản chi</th>
                    {showPayer && <th style={{ padding: '10px 12px', fontWeight: 700 }}>Người thanh toán</th>}
                    <th style={{ padding: '10px 12px', fontWeight: 700, whiteSpace: 'nowrap' }}>Thể loại</th>
                    <th style={{ padding: '10px 12px', fontWeight: 700, textAlign: 'right', whiteSpace: 'nowrap' }}>Số tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, index) => (
                    <tr key={`${item.id || item.name}-${item.payer}-${index}`} style={{ borderTop: '1px solid #334155' }}>
                      <td style={{ padding: '10px 12px', color: '#E2E8F0', fontWeight: 600 }}>{item.name}</td>
                      {showPayer && <td style={{ padding: '10px 12px', color: '#CBD5E1' }}>{item.payer}</td>}
                      <td style={{ padding: '10px 12px' }}>
                        <span style={{ display: 'inline-block', padding: '3px 9px', borderRadius: 20, background: item.split === 'both' || !item.split ? 'rgba(56, 189, 248, 0.14)' : 'rgba(251, 191, 36, 0.14)', color: item.split === 'both' || !item.split ? '#7DD3FC' : '#FCD34D', fontSize: '0.76rem', fontWeight: 700, whiteSpace: 'nowrap' }}>
                          {getSplitLabel(item)}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', color: '#F8FAFC', fontWeight: 700, whiteSpace: 'nowrap' }}>{formatVND(item.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )

          return (
          <div
            ref={captureRef}
            style={{
              background: '#0F172A',
              color: '#F8FAFC',
              borderRadius: 16,
              padding: '28px clamp(18px, 3vw, 40px)',
              boxShadow: '0 10px 30px rgba(0,0,0,0.3)',
              border: '1px solid #334155',
            }}
          >
            {/* Bill Header */}
            <div style={{ textAlign: 'center', borderBottom: '1px dashed #475569', paddingBottom: 16, marginBottom: 16 }}>
              <div style={{ fontSize: '0.8rem', color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.1em', fontWeight: 700 }}>
                BẢNG QUYẾT TOÁN CHI PHÍ TRỌ
              </div>
              <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: '#38BDF8', margin: '4px 0 6px 0' }}>
                {session.title || `Chi phí trọ ${monthDisplay}`}
              </h2>
              <div style={{ fontSize: '0.85rem', color: '#CBD5E1', display: 'flex', justifyContent: 'center', gap: 12 }}>
                <span>📅 {monthDisplay}</span>
                {session.date && <span>• Ngày: {session.date}</span>}
              </div>
              <div style={{ marginTop: 8 }}>
                <span
                  style={{
                    display: 'inline-block',
                    padding: '3px 10px',
                    borderRadius: 12,
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    background: session.isSettled ? 'rgba(34, 197, 94, 0.2)' : 'rgba(249, 115, 22, 0.2)',
                    color: session.isSettled ? '#4ADE80' : '#FB923C',
                    border: session.isSettled ? '1px solid #4ADE80' : '1px solid #FB923C',
                  }}
                >
                  {session.isSettled ? '✅ ĐÃ HOÀN TẤT THANH TOÁN' : '⏳ CHỜ CHUYỂN KHOẢN'}
                </span>
              </div>
            </div>

            {/* Overview metrics */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, marginBottom: 22 }}>
              {[
                { label: 'Tổng chi phí', value: formatVND(summary.totalExpense), detail: `${allExpenses.length} khoản chi`, color: '#4ADE80' },
                { label: 'Chi phí thiết yếu', value: formatVND(essentialTotal), detail: `${summary.totalExpense ? Math.round((essentialTotal / summary.totalExpense) * 100) : 0}% tổng bill`, color: '#38BDF8' },
                { label: 'Bình quân / khoản', value: formatVND(averageExpense), detail: 'Tổng bill ÷ số khoản', color: '#C4B5FD' },
                { label: 'Khoản cao nhất', value: largestExpense ? formatVND(largestExpense.amount) : '—', detail: largestExpense?.name || 'Chưa có dữ liệu', color: '#FBBF24' },
                { label: `Phần ${summary.payer1}`, value: formatVND(summary.quanShare), detail: `Đã thanh toán ${formatVND(summary.totalQuanPaid)}`, color: '#60A5FA' },
                { label: `Phần ${summary.payer2}`, value: formatVND(summary.triShare), detail: `Đã thanh toán ${formatVND(summary.totalTriPaid)}`, color: '#FBBF24' },
              ].map((metric) => (
                <div key={metric.label} style={{ padding: '14px 15px', borderRadius: 12, background: '#1E293B', border: '1px solid #334155', minWidth: 0 }}>
                  <div style={{ color: '#94A3B8', fontSize: '0.77rem', fontWeight: 700, marginBottom: 7 }}>{metric.label}</div>
                  <div style={{ color: metric.color, fontSize: '1.1rem', fontWeight: 800, overflowWrap: 'anywhere' }}>{metric.value}</div>
                  <div style={{ color: '#64748B', fontSize: '0.74rem', marginTop: 5 }}>{metric.detail}</div>
                </div>
              ))}
            </div>

            {/* Two columns on wide screens: expenses (left) | totals & settlement (right) */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 520px), 1fr))', gap: 20, alignItems: 'start' }}>
            <div style={{ minWidth: 0 }}>
            {/* Highlight rent and recurring utilities separately */}
            <section style={{ marginBottom: 22, padding: 16, borderRadius: 14, background: 'linear-gradient(135deg, rgba(14, 116, 144, 0.2), rgba(30, 41, 59, 0.75))', border: '1px solid rgba(56, 189, 248, 0.45)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                <div>
                  <div style={{ color: '#7DD3FC', fontSize: '1rem', fontWeight: 800 }}>🏠 Tiền phòng & dịch vụ thiết yếu</div>
                  <div style={{ color: '#94A3B8', fontSize: '0.78rem', marginTop: 3 }}>Tiền phòng, điện, nước sinh hoạt, Wifi / Internet</div>
                </div>
                <strong style={{ color: '#7DD3FC', fontSize: '1.15rem' }}>{formatVND(essentialTotal)}</strong>
              </div>
              {essentialExpenses.length ? renderExpenseTable(essentialExpenses, true) : (
                <div style={{ color: '#64748B', fontSize: '0.84rem', fontStyle: 'italic' }}>Chưa có khoản tiền phòng hoặc dịch vụ thiết yếu.</div>
              )}
            </section>

            {/* Other expenses grouped by payer */}
            {[
              { payer: summary.payer1, color: '#60A5FA', expenses: regularExpenses.filter((item) => item.payer === summary.payer1) },
              { payer: summary.payer2, color: '#FBBF24', expenses: regularExpenses.filter((item) => item.payer === summary.payer2) },
            ].map((group) => (
              <section key={group.payer} style={{ marginBottom: 20 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #334155', paddingBottom: 8, marginBottom: 10 }}>
                  <span style={{ fontWeight: 800, color: group.color, fontSize: '0.95rem' }}>👤 {group.payer.toUpperCase()} — CÁC KHOẢN KHÁC</span>
                  <span style={{ fontWeight: 800, color: group.color }}>{formatVND(group.expenses.reduce((total, item) => total + parseMoneyInput(item.amount), 0))}</span>
                </div>
                {group.expenses.length ? renderExpenseTable(group.expenses) : (
                  <div style={{ color: '#64748B', fontSize: '0.82rem', fontStyle: 'italic' }}>Không có khoản chi khác.</div>
                )}
              </section>
            ))}

            </div>
            <div style={{ minWidth: 0 }}>
            {/* Total & Summary Breakdown Table */}
            <div style={{ background: '#1E293B', borderRadius: 12, padding: '16px 18px', border: '1px solid #334155', marginBottom: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8, paddingBottom: 12, marginBottom: 12, borderBottom: '1px solid #334155' }}>
                <span style={{ color: '#94A3B8', fontSize: '0.95rem', fontWeight: 700 }}>📊 Tổng chi phí tháng:</span>
                <div style={{ fontSize: '0.95rem', textAlign: 'right' }}>
                  <FormulaExpression
                    terms={summary.totalTerms}
                    result={formatVND(summary.totalExpense)}
                    resultColor="#4ADE80"
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
                {[
                  {
                    name: summary.payer1,
                    color: '#60A5FA',
                    paid: summary.totalQuanPaid,
                    paidTerms: summary.quanPaidTerms,
                    share: summary.quanShare,
                    shareTerms: summary.quanShareTerms,
                    net: summary.netQuan,
                    netTerms: summary.quanNetTerms,
                  },
                  {
                    name: summary.payer2,
                    color: '#FBBF24',
                    paid: summary.totalTriPaid,
                    paidTerms: summary.triPaidTerms,
                    share: summary.triShare,
                    shareTerms: summary.triShareTerms,
                    net: summary.netTri,
                    netTerms: summary.triNetTerms,
                  },
                ].map((person) => {
                  const netLabel =
                    person.net > 0.001
                      ? `+${formatVND(person.net)} (Nhận lại)`
                      : person.net < -0.001
                        ? `${formatVND(person.net)} (Cần trả)`
                        : '0đ'
                  const netColor =
                    person.net > 0.001 ? '#4ADE80' : person.net < -0.001 ? '#FB923C' : '#94A3B8'

                  return (
                    <div
                      key={person.name}
                      style={{
                        background: '#0F172A',
                        borderRadius: 10,
                        padding: '12px 14px',
                        border: '1px solid #334155',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <div style={{ fontWeight: 800, color: person.color, fontSize: '0.92rem' }}>
                        👤 {person.name}
                      </div>

                      <div style={{ fontSize: '0.82rem', color: '#94A3B8' }}>
                        <div>Đã chi:</div>
                        <div style={{ marginTop: 2 }}>
                          {person.paidTerms.length > 1 ? (
                            <FormulaExpression
                              terms={person.paidTerms}
                              result={formatVND(person.paid)}
                              resultColor={person.color}
                            />
                          ) : (
                            <strong style={{ color: person.color }}>{formatVND(person.paid)}</strong>
                          )}
                        </div>
                      </div>

                      <div style={{ fontSize: '0.82rem', color: '#94A3B8' }}>
                        <div>Phần phải chịu (trách nhiệm):</div>
                        <div style={{ marginTop: 2 }}>
                          <FormulaExpression
                            terms={person.shareTerms}
                            result={formatVND(person.share)}
                            resultColor="#F8FAFC"
                          />
                        </div>
                      </div>

                      <div style={{ fontSize: '0.82rem', color: '#94A3B8', paddingTop: 6, borderTop: '1px dashed #334155' }}>
                        <div>Tổng kết cá nhân (Đã chi − Phải chịu):</div>
                        <div style={{ marginTop: 2 }}>
                          <FormulaExpression
                            terms={person.netTerms}
                            result={netLabel}
                            resultColor={netColor}
                          />
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Grand Conclusion Result */}
            <div
              style={{
                background: summary.settlement.direction === 'balanced' ? 'rgba(34, 197, 94, 0.15)' : 'rgba(249, 115, 22, 0.15)',
                border: summary.settlement.direction === 'balanced' ? '1px solid #22C55E' : '1px solid #F97316',
                borderRadius: 12,
                padding: '14px 16px',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: '0.8rem', color: '#94A3B8', fontWeight: 700, textTransform: 'uppercase', marginBottom: 4 }}>
                HƯỚNG THANH TOÁN
              </div>
              <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>
                {summary.settlement.direction === 'balanced' ? (
                  <span style={{ color: '#4ADE80' }}>🎉 Hai bên đã cân bằng chi phí (0đ)</span>
                ) : (
                  <span>
                    👉 <span style={{ color: '#FB923C' }}>{summary.settlement.from}</span> cần chuyển cho{' '}
                    <span style={{ color: '#4ADE80' }}>{summary.settlement.to}</span>:{' '}
                    <span style={{ color: '#FB923C', fontSize: '1.3rem' }}>{formatVND(summary.settlement.amount)}</span>
                  </span>
                )}
              </div>
              {summary.settlement.formula && (
                <div
                  style={{
                    marginTop: 8,
                    padding: '6px 12px',
                    borderRadius: 8,
                    background: 'rgba(15, 23, 42, 0.55)',
                    display: 'inline-block',
                    fontSize: '0.86rem',
                    color: '#E2E8F0',
                  }}
                >
                  <FormulaExpression
                    prefix={<span style={{ color: '#94A3B8', fontFamily: 'inherit' }}>Phép tính: </span>}
                    terms={summary.settlement.terms}
                    result={formatVND(summary.settlement.amount)}
                    resultColor={summary.settlement.direction === 'balanced' ? '#4ADE80' : '#FB923C'}
                  />
                </div>
              )}
            </div>

            {session.note && (
              <div style={{ marginTop: 12, fontSize: '0.8rem', color: '#94A3B8', textAlign: 'center', fontStyle: 'italic' }}>
                Ghi chú: {session.note}
              </div>
            )}
            </div>
            </div>
          </div>
          )
        }

        function RoomExpenseDetailModal({
          session,
          onClose,
          onEdit,
          onCopy,
          onToggleSettled,
          billCaptureRef,
          onDownloadImage,
        }) {
          useModalClose({ onClose })

          return (
            <div className="modal-backdrop" style={{ pointerEvents: 'auto', zIndex: 1100 }}>
              <div
                className="modal-content"
                style={{
                  width: 'calc(100vw - 32px)',
                  maxWidth: '1760px',
                  maxHeight: '92vh',
                  display: 'flex',
                  flexDirection: 'column',
                  padding: 0,
                  overflow: 'hidden',
                  borderRadius: 16,
                }}
              >
                {/* Top Header */}
                <div
                  style={{
                    padding: '16px 20px',
                    background: 'var(--card-bg)',
                    borderBottom: '1px solid var(--border)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Receipt size={20} style={{ color: 'var(--primary)' }} />
                    <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--text)' }}>
                      Chi tiết hoá đơn phòng trọ
                    </h3>
                  </div>
                  <button className="modal-close" onClick={onClose} type="button">
                    ✕
                  </button>
                </div>

                {/* Scrollable Bill Content */}
                <div style={{ flex: 1, overflowY: 'auto', padding: '20px' }}>
                  <RoomBillContent session={session} captureRef={billCaptureRef} />
                </div>

                {/* Modal Actions */}
                <div
                  style={{
                    padding: '12px 20px',
                    background: 'var(--card-bg)',
                    borderTop: '1px solid var(--border)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={onToggleSettled}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    {session.isSettled ? <Clock size={15} /> : <CheckCircle2 size={15} />}
                    {session.isSettled ? 'Đổi thành Chờ thanh toán' : 'Đánh dấu Đã thanh toán'}
                  </button>

                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={onCopy}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                      <Copy size={15} /> Sao chép tin nhắn
                    </button>

                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={onDownloadImage}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                      <Download size={15} /> Tải ảnh hoá đơn
                    </button>

                    {!session.isSettled && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={onEdit}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                      >
                        <Pencil size={15} /> Sửa phiên
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )
        }

