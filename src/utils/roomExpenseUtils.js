export const DEFAULT_ROOMMATES = {
  payer1: 'Quân AP',
  payer2: 'Trí Trần',
}

export const COMMON_EXPENSE_PRESETS = [
  { name: 'Tiền phòng', icon: '🏠', defaultSplit: 'both', defaultAmount: 3300000 },
  { name: 'Tiền điện', icon: '⚡', defaultSplit: 'both', defaultAmount: '' },
  { name: 'Tiền nước sinh hoạt', icon: '💧', defaultSplit: 'both', defaultAmount: 200000 },
  { name: 'Tiền Wifi / Internet', icon: '📶', defaultSplit: 'both', defaultAmount: 150000 },
  { name: 'Nước uống 20L', icon: '🚰', defaultSplit: 'both', defaultAmount: '' },
  { name: 'Đồ dùng / Tạp hóa', icon: '🛒', defaultSplit: 'both', defaultAmount: '' },
  { name: 'Tiền rác & vệ sinh', icon: '🗑️', defaultSplit: 'both', defaultAmount: '' },
  { name: 'Gia vị & nấu ăn', icon: '🧂', defaultSplit: 'both', defaultAmount: '' },
]

export const DEFAULT_INITIAL_EXPENSE_NAMES = [
  'Tiền phòng',
  'Tiền nước sinh hoạt',
  'Tiền Wifi / Internet',
  'Tiền điện',
]

export const ESSENTIAL_EXPENSE_KEYWORDS = [
  'tiền phòng',
  'tiền điện',
  'tiền nước sinh hoạt',
  'tiền wifi / internet',
  'wifi',
  'internet',
]

export function isEssentialRoomExpense(item) {
  const normalizedName = String(item?.name || '').toLocaleLowerCase('vi')
  return ESSENTIAL_EXPENSE_KEYWORDS.some((keyword) => normalizedName.includes(keyword))
}

function roundDecimal(value) {
  const num = Number(value) || 0
  return Math.round(num * 1000) / 1000
}

/** Parse canonical numeric string or number */
export function parseMoneyInput(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0
  }
  if (value === null || value === undefined || value === '') return 0
  const cleaned = String(value).trim()
  if (!cleaned || cleaned === '.') return 0
  const num = Number(cleaned)
  return Number.isFinite(num) ? num : 0
}

  /** Convert Vietnamese display input (dot thousands, comma decimals) to canonical numeric string */
  export function sanitizeMoneyInput(rawDisplayValue) {
    const str = String(rawDisplayValue ?? '').replace(/\./g, '')
    let result = ''
    let hasDecimal = false
    for (const ch of str) {
      if (ch >= '0' && ch <= '9') {
        result += ch
      } else if (ch === ',' && !hasDecimal) {
        hasDecimal = true
        result += '.'
      }
    }
    return result
  }

    /** Format canonical numeric value for Vietnamese input display (dot thousands, comma decimals) */
    export function formatMoneyInput(canonicalValue) {
      if (canonicalValue === null || canonicalValue === undefined || canonicalValue === '') return ''
      const str = String(canonicalValue).trim()
      if (!str) return ''

      let clean = ''
      let hasDot = false
      for (const ch of str) {
        if (ch >= '0' && ch <= '9') {
          clean += ch
        } else if (ch === '.' && !hasDot) {
          hasDot = true
          clean += ch
        }
      }
      if (!clean) return ''

      const dotIndex = clean.indexOf('.')
      const hasDecimal = dotIndex !== -1
      const rawInt = hasDecimal ? clean.slice(0, dotIndex) : clean
      const decPart = hasDecimal ? clean.slice(dotIndex + 1) : ''

      const normalizedInt = rawInt.replace(/^0+(?=\d)/, '')
      const intDisplay = normalizedInt === '' ? (hasDecimal ? '0' : '') : normalizedInt.replace(/\B(?=(\d{3})+(?!\d))/g, '.')

      return hasDecimal ? `${intDisplay},${decPart}` : intDisplay
    }

    /** Format number using Vietnamese format (dot thousand separators, comma decimal point) */
    export function formatAmountNumber(amount) {
      const num = roundDecimal(parseMoneyInput(amount))
      return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 }).format(num)
    }

    export function formatVND(amount) {
      return formatAmountNumber(amount) + 'đ'
    }

    export function formatTermsExpression(terms) {
      if (!Array.isArray(terms) || terms.length === 0) return ''
      return terms
        .map((term, index) => {
          if (index === 0) {
            return `${term.sign === '-' ? '-' : ''}${term.expr}`
          }
          return `${term.sign} ${term.expr}`
        })
        .join(' ')
    }

    export function getCurrentMonthStr() {
      const now = new Date()
      const year = now.getFullYear()
      const month = String(now.getMonth() + 1).padStart(2, '0')
      return `${year}-${month}`
    }

    export function formatMonthDisplay(monthStr) {
      if (!monthStr) return ''
      const parts = String(monthStr).split('-')
      if (parts.length === 2) {
        return `Tháng ${parseInt(parts[1], 10)}/${parts[0]}`
      }
      return monthStr
    }

    export function calculateRoomExpenseSummary(session) {
      const p1 = session?.payer1 || DEFAULT_ROOMMATES.payer1
      const p2 = session?.payer2 || DEFAULT_ROOMMATES.payer2

      const quanExpenses = session?.quanExpenses || []
      const triExpenses = session?.triExpenses || []

      const totalQuanPaid = roundDecimal(
        quanExpenses.reduce((sum, item) => sum + parseMoneyInput(item.amount), 0)
      )
      const totalTriPaid = roundDecimal(
        triExpenses.reduce((sum, item) => sum + parseMoneyInput(item.amount), 0)
      )
      const totalExpense = roundDecimal(totalQuanPaid + totalTriPaid)

      let quanShare = 0
      let triShare = 0

      let quanEssentialPaid = 0
      let quanOtherPaid = 0
      let triEssentialPaid = 0
      let triOtherPaid = 0

      let quanEssentialBoth = 0
      let quanOtherBoth = 0
      let triEssentialBoth = 0
      let triOtherBoth = 0

      let quanOnlyTotal = 0
      let triOnlyTotal = 0
      let quanPaidForTriFull = 0
      let triPaidForQuanFull = 0

      // Chi phí Quân đã trả
      for (const item of quanExpenses) {
        const amt = parseMoneyInput(item.amount)
        if (amt <= 0) continue
        const isEssential = isEssentialRoomExpense(item)

        if (isEssential) {
          quanEssentialPaid += amt
        } else {
          quanOtherPaid += amt
        }

        if (item.split === 'tri_only') {
          // Quân trả hộ Trí hoàn toàn => Trí chịu 100%
          triShare += amt
          triOnlyTotal += amt
          quanPaidForTriFull += amt
        } else if (item.split === 'quan_only') {
          // Khoản riêng của Quân => Quân chịu 100%
          quanShare += amt
          quanOnlyTotal += amt
        } else {
          // Chia đôi mặc định
          quanShare += amt / 2
          triShare += amt / 2
          if (isEssential) {
            quanEssentialBoth += amt
          } else {
            quanOtherBoth += amt
          }
        }
      }

      // Chi phí Trí đã trả
      for (const item of triExpenses) {
        const amt = parseMoneyInput(item.amount)
        if (amt <= 0) continue
        const isEssential = isEssentialRoomExpense(item)

        if (isEssential) {
          triEssentialPaid += amt
        } else {
          triOtherPaid += amt
        }

        if (item.split === 'quan_only') {
          // Trí trả hộ Quân hoàn toàn => Quân chịu 100%
          quanShare += amt
          quanOnlyTotal += amt
          triPaidForQuanFull += amt
        } else if (item.split === 'tri_only') {
          // Khoản riêng của Trí => Trí chịu 100%
          triShare += amt
          triOnlyTotal += amt
        } else {
          // Chia đôi mặc định
          quanShare += amt / 2
          triShare += amt / 2
          if (isEssential) {
            triEssentialBoth += amt
          } else {
            triOtherBoth += amt
          }
        }
      }

      const essentialPaidTotal = roundDecimal(quanEssentialPaid + triEssentialPaid)
      const roundedQuanEssentialPaid = roundDecimal(quanEssentialPaid)
      const roundedQuanOtherPaid = roundDecimal(quanOtherPaid)
      const roundedTriEssentialPaid = roundDecimal(triEssentialPaid)
      const roundedTriOtherPaid = roundDecimal(triOtherPaid)

      const essentialBothTotal = roundDecimal(quanEssentialBoth + triEssentialBoth)
      const roundedQuanEssentialBoth = roundDecimal(quanEssentialBoth)
      const roundedQuanOtherBoth = roundDecimal(quanOtherBoth)
      const roundedTriEssentialBoth = roundDecimal(triEssentialBoth)
      const roundedTriOtherBoth = roundDecimal(triOtherBoth)
      const roundedQuanOnlyTotal = roundDecimal(quanOnlyTotal)
      const roundedTriOnlyTotal = roundDecimal(triOnlyTotal)
      const roundedQuanPaidForTriFull = roundDecimal(quanPaidForTriFull)
      const roundedTriPaidForQuanFull = roundDecimal(triPaidForQuanFull)

      const totalTerms = []
      if (essentialPaidTotal > 0) {
        totalTerms.push({ expr: formatAmountNumber(essentialPaidTotal), sign: '+', label: 'Tiền phòng & dịch vụ thiết yếu' })
      }
      if (roundedQuanOtherPaid > 0) {
        totalTerms.push({ expr: formatAmountNumber(roundedQuanOtherPaid), sign: '+', label: `Các khoản khác (${p1})` })
      }
      if (roundedTriOtherPaid > 0) {
        totalTerms.push({ expr: formatAmountNumber(roundedTriOtherPaid), sign: '+', label: `Các khoản khác (${p2})` })
      }

      const quanPaidTerms = []
      if (roundedQuanEssentialPaid > 0) {
        quanPaidTerms.push({ expr: formatAmountNumber(roundedQuanEssentialPaid), sign: '+', label: `Tiền phòng & dịch vụ thiết yếu (${p1} chi)` })
      }
      if (roundedQuanOtherPaid > 0) {
        quanPaidTerms.push({ expr: formatAmountNumber(roundedQuanOtherPaid), sign: '+', label: `Các khoản khác (${p1} chi)` })
      }

      const triPaidTerms = []
      if (roundedTriEssentialPaid > 0) {
        triPaidTerms.push({ expr: formatAmountNumber(roundedTriEssentialPaid), sign: '+', label: `Tiền phòng & dịch vụ thiết yếu (${p2} chi)` })
      }
      if (roundedTriOtherPaid > 0) {
        triPaidTerms.push({ expr: formatAmountNumber(roundedTriOtherPaid), sign: '+', label: `Các khoản khác (${p2} chi)` })
      }

      const sharedTerms = []
      if (essentialBothTotal > 0) {
        sharedTerms.push({ expr: `${formatAmountNumber(essentialBothTotal)}/2`, sign: '+', label: 'Tiền phòng & dịch vụ thiết yếu (chia đôi)' })
      }
      if (roundedQuanOtherBoth > 0) {
        sharedTerms.push({ expr: `${formatAmountNumber(roundedQuanOtherBoth)}/2`, sign: '+', label: `Các khoản khác ${p1} chi (chia đôi)` })
      }
      if (roundedTriOtherBoth > 0) {
        sharedTerms.push({ expr: `${formatAmountNumber(roundedTriOtherBoth)}/2`, sign: '+', label: `Các khoản khác ${p2} chi (chia đôi)` })
      }

      const quanShareTerms = [...sharedTerms]
      if (roundedQuanOnlyTotal > 0) {
        quanShareTerms.push({ expr: formatAmountNumber(roundedQuanOnlyTotal), sign: '+', label: `Khoản riêng / được trả hộ (${p1} 100%)` })
      }

      const triShareTerms = [...sharedTerms]
      if (roundedTriOnlyTotal > 0) {
        triShareTerms.push({ expr: formatAmountNumber(roundedTriOnlyTotal), sign: '+', label: `Khoản riêng / được trả hộ (${p2} 100%)` })
      }

      const quanPositiveNetTerms = []
      if (roundedQuanEssentialBoth > 0) {
        quanPositiveNetTerms.push({ expr: `${formatAmountNumber(roundedQuanEssentialBoth)}/2`, sign: '+', label: `Tiền phòng & thiết yếu (${p1} chi, chia đôi)` })
      }
      if (roundedQuanOtherBoth > 0) {
        quanPositiveNetTerms.push({ expr: `${formatAmountNumber(roundedQuanOtherBoth)}/2`, sign: '+', label: `Các khoản khác (${p1} chi, chia đôi)` })
      }
      if (roundedQuanPaidForTriFull > 0) {
        quanPositiveNetTerms.push({ expr: formatAmountNumber(roundedQuanPaidForTriFull), sign: '+', label: `${p1} trả hộ ${p2} (100%)` })
      }

      const quanNegativeNetTerms = []
      if (roundedTriEssentialBoth > 0) {
        quanNegativeNetTerms.push({ expr: `${formatAmountNumber(roundedTriEssentialBoth)}/2`, sign: '-', label: `Tiền phòng & thiết yếu (${p2} chi, chia đôi)` })
      }
      if (roundedTriOtherBoth > 0) {
        quanNegativeNetTerms.push({ expr: `${formatAmountNumber(roundedTriOtherBoth)}/2`, sign: '-', label: `Các khoản khác (${p2} chi, chia đôi)` })
      }
      if (roundedTriPaidForQuanFull > 0) {
        quanNegativeNetTerms.push({ expr: formatAmountNumber(roundedTriPaidForQuanFull), sign: '-', label: `${p2} trả hộ ${p1} (100%)` })
      }

      const triPositiveNetTerms = quanNegativeNetTerms.map((term) => ({ ...term, sign: '+' }))
      const triNegativeNetTerms = quanPositiveNetTerms.map((term) => ({ ...term, sign: '-' }))

      const quanNetTerms = [...quanPositiveNetTerms, ...quanNegativeNetTerms]
      const triNetTerms = [...triPositiveNetTerms, ...triNegativeNetTerms]

      const roundedQuanShare = roundDecimal(quanShare)
      const roundedTriShare = roundDecimal(triShare)
      const netQuan = roundDecimal(totalQuanPaid - roundedQuanShare)
      const netTri = roundDecimal(totalTriPaid - roundedTriShare)

      let settlement = {
        direction: 'balanced',
        from: '',
        to: '',
        amount: 0,
        text: 'Đã cân bằng (0đ)',
        terms: quanNetTerms,
        formula: formatTermsExpression(quanNetTerms),
      }

      if (netQuan > 0.001) {
        settlement = {
          direction: 'tri_pays_quan',
          from: p2,
          to: p1,
          amount: netQuan,
          text: `${p2} cần chuyển cho ${p1}: ${formatVND(netQuan)}`,
          terms: quanNetTerms,
          formula: formatTermsExpression(quanNetTerms),
        }
      } else if (netTri > 0.001) {
        settlement = {
          direction: 'quan_pays_tri',
          from: p1,
          to: p2,
          amount: netTri,
          text: `${p1} cần chuyển cho ${p2}: ${formatVND(netTri)}`,
          terms: triNetTerms,
          formula: formatTermsExpression(triNetTerms),
        }
      }

      return {
        payer1: p1,
        payer2: p2,
        totalQuanPaid,
        totalTriPaid,
        totalExpense,
        quanShare: roundedQuanShare,
        triShare: roundedTriShare,
        netQuan,
        netTri,
        totalTerms,
        totalFormula: formatTermsExpression(totalTerms),
        quanPaidTerms,
        quanPaidFormula: formatTermsExpression(quanPaidTerms),
        triPaidTerms,
        triPaidFormula: formatTermsExpression(triPaidTerms),
        quanShareTerms,
        quanShareFormula: formatTermsExpression(quanShareTerms),
        triShareTerms,
        triShareFormula: formatTermsExpression(triShareTerms),
        quanNetTerms,
        quanNetFormula: formatTermsExpression(quanNetTerms),
        triNetTerms,
        triNetFormula: formatTermsExpression(triNetTerms),
        settlement,
      }
    }

    export function generateRoomExpenseText(session) {
      const summary = calculateRoomExpenseSummary(session)
      const monthDisplay = formatMonthDisplay(session.month)
      const title = session.title || `Chi phí trọ ${monthDisplay}`
      const p1 = summary.payer1
      const p2 = summary.payer2

      const lines = []
      lines.push(`🏠 QUYẾT TOÁN TIỀN TRỌ: ${title.toUpperCase()}`)
      lines.push(`📅 Thời gian: ${monthDisplay}`)
      lines.push('────────────────────────────')

      // Chi phí p1
      lines.push(`👤 ${p1.toUpperCase()} ĐÃ CHI: ${formatVND(summary.totalQuanPaid)}`)
      if ((session.quanExpenses || []).length === 0) {
        lines.push(`  (Chưa có khoản chi nào)`)
      } else {
        for (const item of session.quanExpenses || []) {
          const splitText = item.split === 'tri_only' ? ' (Trả hộ Trí)' : item.split === 'quan_only' ? ' (Khoản riêng)' : ' (Chia đôi)'
          lines.push(`  • ${item.name}: ${formatVND(item.amount)}${splitText}`)
        }
      }

      lines.push('')
      // Chi phí p2
      lines.push(`👤 ${p2.toUpperCase()} ĐÃ CHI: ${formatVND(summary.totalTriPaid)}`)
      if ((session.triExpenses || []).length === 0) {
        lines.push(`  (Chưa có khoản chi nào)`)
      } else {
        for (const item of session.triExpenses || []) {
          const splitText = item.split === 'quan_only' ? ' (Trả hộ Quân)' : item.split === 'tri_only' ? ' (Khoản riêng)' : ' (Chia đôi)'
          lines.push(`  • ${item.name}: ${formatVND(item.amount)}${splitText}`)
        }
      }

      lines.push('────────────────────────────')
      lines.push(`📊 TỔNG CHI PHÍ THÁNG: ${formatVND(summary.totalExpense)}`)
      const p1ShareCalc = summary.quanShareFormula ? ` (${summary.quanShareFormula})` : ''
      const p2ShareCalc = summary.triShareFormula ? ` (${summary.triShareFormula})` : ''
      lines.push(`• ${p1} phải chịu: ${formatVND(summary.quanShare)}${p1ShareCalc} | Đã chi: ${formatVND(summary.totalQuanPaid)}`)
      lines.push(`• ${p2} phải chịu: ${formatVND(summary.triShare)}${p2ShareCalc} | Đã chi: ${formatVND(summary.totalTriPaid)}`)
      lines.push('────────────────────────────')

      if (summary.settlement.direction === 'balanced') {
        lines.push(`🎉 KẾT QUẢ: Hai bên đã cân bằng chi phí (0đ)!`)
        if (summary.settlement.formula) {
          lines.push(`   Phép tính: ${summary.settlement.formula} = 0đ`)
        }
      } else {
        lines.push(`👉 KẾT QUẢ QUYẾT TOÁN:`)
        lines.push(`   ${summary.settlement.from} chuyển cho ${summary.settlement.to}: ${formatVND(summary.settlement.amount)}`)
        if (summary.settlement.formula) {
          lines.push(`   Phép tính: ${summary.settlement.formula} = ${formatVND(summary.settlement.amount)}`)
        }
      }

      lines.push(`📌 Trạng thái: ${session.isSettled ? '✅ ĐÃ THANH TOÁN' : '⏳ CHỜ CHUYỂN KHOẢN'}`)

      return lines.join('\n')
    }

