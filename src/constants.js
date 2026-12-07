export const PLAYERS = ['Trí', 'Tỷ', 'Khánh', 'Bin', 'Tèo', 'Khoa', 'Thành', 'Bình', 'Quân', 'Long']

const COMBOS_STORAGE_KEY = 'badminton-combos'

export function loadCombos() {
  try {
    const raw = localStorage.getItem(COMBOS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
  } catch {
    return []
  }
}

export function saveCombos(list) {
  try {
    localStorage.setItem(COMBOS_STORAGE_KEY, JSON.stringify(list))
  } catch (e) {
    console.error('saveCombos error', e)
  }
}

export const DEFAULT_EXPENSE_TYPES = [
  { value: 'san', label: 'Tiền sân', emoji: '🏟️' },
  { value: 'cau', label: 'Tiền cầu', emoji: '🏸' },
  { value: 'tra-da', label: 'Tiền trà đá', emoji: '🧊' },
  { value: 'com', label: 'Tiền cơm', emoji: '🍚' },
]

export const EXPENSE_TYPES = DEFAULT_EXPENSE_TYPES

export function formatMoney(amount) {
  return new Intl.NumberFormat('vi-VN').format(amount) + 'đ'
}

export const DEFAULT_PAYER = 'Minh Trí'

export function sortExpenseTypes(types) {
  return [...new Map(types.map((type) => [type.value, type])).values()].sort((a, b) =>
    String(a.label || a.value).localeCompare(String(b.label || b.value), 'vi', { sensitivity: 'base' })
  )
}

export function normalizeExpenseTypeLabel(label) {
  return String(label || '').trim()
}

export function expenseTypeValueFromLabel(label) {
  return normalizeExpenseTypeLabel(label)
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'chi-phi-moi'
}

export function normalizeStr(str) {
  return String(str || '')
    .trim()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

export function createPlayerResolver(players = []) {
  const map = new Map()
  for (const p of players || []) {
    if (!p) continue
    const canonical = typeof p === 'object' ? String(p.name || p.id || '').trim() : String(p).trim()
    if (!canonical || canonical === '[object Object]') continue
    if (p.id != null) map.set(String(p.id), canonical)
    map.set(canonical.toLowerCase(), canonical)
    map.set(normalizeStr(canonical), canonical)
  }

  return function resolvePlayerName(value) {
    if (!value && value !== 0) return ''
    let key = value
    if (value && typeof value === 'object') {
      key = value.name || value.id || ''
    }
    const str = String(key).trim()
    if (!str || str === '[object Object]') return ''
    if (map.has(str)) return map.get(str)
    if (map.has(str.toLowerCase())) return map.get(str.toLowerCase())
    if (map.has(normalizeStr(str))) return map.get(normalizeStr(str))
    return str
  }
}

export function sortPlayerNames(names) {
  return [
    ...new Set(
      (names || [])
        .map((item) => {
          if (!item && item !== 0) return ''
          if (typeof item === 'object') return String(item.name || item.id || '').trim()
          const s = String(item).trim()
          return s === '[object Object]' ? '' : s
        })
        .filter(Boolean)
    ),
  ].sort((a, b) => a.localeCompare(b, 'vi', { sensitivity: 'base' }))
}

export function isCoreBadmintonType(type) {
  return ['san', 'cau', 'tra-da'].includes(String(type || '').trim())
}

export function shouldResetPeopleSelection(type) {
  return !isCoreBadmintonType(type)
}

export function getSessionPeople(sessions) {
  return sortPlayerNames(
    (sessions || []).flatMap((session) =>
      (session?.entries || []).flatMap((entry) =>
        (entry?.people || []).map((p) => (typeof p === 'object' ? p.name || p.id || '' : p))
      )
    )
  )
}

export function getEntryLabel(entry, expenseTypes = DEFAULT_EXPENSE_TYPES) {
  const typeInfo = expenseTypes.find((t) => t.value === entry.type)
  const label = typeInfo ? `${typeInfo.emoji || '🧾'} ${typeInfo.label}` : entry.type
  return entry.note ? `${label} : ${entry.note}` : label
}

// Per-person share of one entry, in the same order as entry.people.
// Equal split by default; `amounts` (one per person) when the entry uses detailed amounts.
export function getEntryShares(entry, peopleCount = (entry?.people || []).length) {
  if (!entry || peopleCount <= 0) return []
  const amounts = Array.isArray(entry.amounts) ? entry.amounts : []
  const useDetailedAmounts =
    (entry.useDetailedAmounts === true ||
      (entry.useDetailedAmounts === undefined && amounts.length === peopleCount)) &&
    amounts.length === peopleCount

  return Array.from({ length: peopleCount }, (_, index) =>
    useDetailedAmounts ? Number(amounts[index]) : Number(entry.amount) / peopleCount
  )
}

// Display text for the "per person" column: one value when everyone pays the same,
// otherwise the min–max range. Amounts are in thousands of VND.
export function formatEntryPerPerson(entry) {
  const shares = getEntryShares(entry).filter((v) => Number.isFinite(v) && v >= 0)
  if (shares.length === 0) return '-'
  const min = Math.min(...shares)
  const max = Math.max(...shares)
  const fmt = (v) => formatMoney(Math.round(v * 1000))
  return Math.round(min * 1000) === Math.round(max * 1000) ? fmt(min) : `${fmt(min)} – ${fmt(max)}`
}

export function calculateTotals(entries) {
  const totals = {}

  const normalizePersonKey = (value) => {
    if (!value && value !== 0) return ''
    if (typeof value === 'object') {
      const k = String(value.name || value.id || '').trim()
      return k === '[object Object]' ? '' : k
    }
    const s = String(value).trim()
    return s === '[object Object]' ? '' : s
  }

  for (const entry of entries || []) {
    const payerKey = normalizePersonKey(entry.payer)
    if (payerKey) {
      totals[payerKey] = totals[payerKey] || 0
    }

    const people = Array.isArray(entry.people) ? entry.people.map(normalizePersonKey).filter(Boolean) : []
    if (people.length === 0 || entry.amount <= 0) continue

    const shares = getEntryShares(entry, people.length)

    for (let index = 0; index < people.length; index += 1) {
      const person = people[index]
      const amountForPerson = shares[index]
      if (!Number.isFinite(amountForPerson) || amountForPerson < 0) continue
      totals[person] = (totals[person] || 0) + amountForPerson
    }
  }

  return totals
}
