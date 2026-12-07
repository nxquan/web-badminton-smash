import { useState, useCallback, useRef, useEffect, useMemo } from 'react'
import { ToastContainer, toast } from 'react-toastify'
import { Plus, Sun, Moon, Monitor } from 'lucide-react'
import SessionForm from './components/SessionForm'
import Sidebar from './components/Sidebar'
import * as mongoApi from './services/mongoApi'
import { DEFAULT_EXPENSE_TYPES, getSessionPeople, sortExpenseTypes, sortPlayerNames, loadCombos, createPlayerResolver } from './constants'
import 'react-toastify/dist/ReactToastify.css'
// Page imports
import HomePage from './pages/HomePage'
import SessionsPage from './pages/SessionsPage'
import MatchHistoryPage from './pages/MatchHistoryPage'
import SessionDetailPage from './pages/SessionDetailPage'
import PlayersPage from './pages/PlayersPage'
import ExpenseTypesPage from './pages/ExpenseTypesPage'
import StatsPage from './pages/StatsPage'
import EmptyPage from './pages/EmptyPage'
import ComboConfigPage from './pages/ComboConfigPage'
import SettingsPage from './pages/SettingsPage'
import RoomExpensesPage from './pages/RoomExpensesPage'
import { getRandomCartoonAvatarUrl } from './utils/avatarUtils'
import { useModalClose } from './hooks/useModalClose'

const EXPENSE_EMOJI_CATEGORIES = [
  {
    label: '🍕 Thức ăn & đồ uống',
    emojis: ['🍕', '🍔', '🍟', '🌭', '🥪', '🌮', '🌯', '🥙', '🧆', '🍱', '🍘', '🍙', '🍚', '🍜', '🍝', '🍠', '🥟', '🦪', '🍤', '🍣', '🍢', '🍡', '🍧', '🍨', '🍦', '🍰', '🎂', '🧁', '🥧', '🍮', '🍭', '🍬', '🍫', '🍿', '🍩', '🍪', '🌰', '🥜', '🍯', '☕', '🍵', '🍶', '🍾', '🍷', '🍸', '🍹', '🍺', '🍻', '🥂', '🥃', '🥤', '🧃', '🧊', '🧈', '🥛', '🥗', '🥘', '🍲', '🍖', '🍗', '🌶️', '🧄', '🧅']
  },
  {
    label: '💰 Tiền & thanh toán',
    emojis: ['💰', '💵', '💴', '💶', '💷', '💳', '🏧']
  },
  {
    label: '🏸 Thể thao & giải trí',
    emojis: ['🏸', '🎾', '⚽', '🏀', '🏐', '🏈', '🎱', '🏓', '🏒', '🥊', '🥋', '🎣', '🎽', '🏅', '🏆', '🥇', '🥈', '🥉']
  },
  {
    label: '🎉 Hoạt động & sự kiện',
    emojis: ['🎉', '🎊', '🎈', '🎀', '🎁', '🎂', '🎃', '🎄', '🎆', '🎇', '✨', '⭐', '🌟', '💫', '🎯', '🎪', '🎭', '🎬', '🎤', '🎧', '🎼', '🎹', '🎸', '🎺', '🎷', '🥁', '🎻']
  },
  {
    label: '🏠 Địa điểm & công cộng',
    emojis: ['🏠', '🏡', '🏘️', '🏢', '🏬', '🏭', '🏯', '🏰', '⛪', '🕌', '🕍', '🛕', '🗼', '🗽', '⛩️', '🛤️', '🛣️', '🗿', '⛲', '⛺', '🏖️', '🏝️', '🏜️', '⛰️', '⛳', '⛸️', '🎡', '🎢', '🎠']
  },
  {
    label: '🔧 Công cụ & đối tượng',
    emojis: ['⚒️', '🛠️', '🔧', '🔨', '🏗️', '⚙️', '🔩', '⛓️', '🧱', '💎', '🔫', '💣', '🧨', '🔪', '🔏', '🔐', '🗝️', '🚪', '⌛', '📱', '💻', '⌨️', '🖱️', '🖨️', '📠', '📺', '📻', '📡']
  }
]

export default function App() {
  const [sessions, setSessions] = useState([])
  const [players, setPlayers] = useState([]) // array of { id, name }
  const [expenseTypes, setExpenseTypes] = useState(DEFAULT_EXPENSE_TYPES)
  const [combos, setCombos] = useState(() => loadCombos())
  const [roomExpenses, setRoomExpenses] = useState(() => {
    try {
      const raw = localStorage.getItem('badminton_room_expenses')
      return raw ? JSON.parse(raw) : []
    } catch {
      return []
    }
  })
  const [currentSession, setCurrentSession] = useState(null)
  const [viewingSession, setViewingSession] = useState(null)
  const [activeTab, setActiveTab] = useState('history')
  const [sidebarView, setSidebarView] = useState({ view: 'home', session: null })
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [dbStatus, setDbStatus] = useState(mongoApi.isConfigured ? 'loading' : 'offline')
  const [appSettings, setAppSettings] = useState({ defaultPayer: '' })
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('badminton_app_theme') || 'system'
  })
  const importRef = useRef(null)
  const lastNavStateRef = useRef({ view: 'home', scrollTop: 0 })

  const handleViewSession = useCallback((s) => {
    const contentEl = document.querySelector('.app-content')
    const currentScrollTop = contentEl ? contentEl.scrollTop : 0
    lastNavStateRef.current = {
      view: sidebarView.view,
      scrollTop: currentScrollTop,
    }
    setViewingSession(s)
    setSidebarView({ view: 'session', session: s })
  }, [sidebarView.view])

  const handleBackFromSessionDetail = useCallback(() => {
    const previousView = lastNavStateRef.current.view || 'home'
    const previousScrollTop = lastNavStateRef.current.scrollTop || 0

    setViewingSession(null)
    setSidebarView({ view: previousView, session: null })

    requestAnimationFrame(() => {
      setTimeout(() => {
        const contentEl = document.querySelector('.app-content')
        if (contentEl) {
          contentEl.scrollTop = previousScrollTop
        }
      }, 50)
    })
  }, [])

  useEffect(() => {
    const applyTheme = () => {
      let activeTheme = theme
      if (theme === 'system') {
        activeTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
      }
      document.documentElement.setAttribute('data-theme', activeTheme)
    }

    applyTheme()
    localStorage.setItem('badminton_app_theme', theme)

    if (theme === 'system') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
      const handleChange = () => applyTheme()
      mediaQuery.addEventListener('change', handleChange)
      return () => mediaQuery.removeEventListener('change', handleChange)
    }
  }, [theme])

  const cycleTheme = useCallback(() => {
    setTheme((prev) => {
      if (prev === 'light') return 'dark'
      if (prev === 'dark') return 'system'
      return 'light'
    })
  }, [])

  // Modal states
  const [isAddPlayerModalOpen, setIsAddPlayerModalOpen] = useState(false)
  const [playerInputValue, setPlayerInputValue] = useState('')
  const [playerAvatarSource, setPlayerAvatarSource] = useState('')
  const [isEditPlayerModalOpen, setIsEditPlayerModalOpen] = useState(false)
  const [editPlayerId, setEditPlayerId] = useState('')
  const [editPlayerNewName, setEditPlayerNewName] = useState('')
  const [editPlayerAvatarSource, setEditPlayerAvatarSource] = useState('')
  
  const [isAddExpenseTypeModalOpen, setIsAddExpenseTypeModalOpen] = useState(false)
  const [expenseTypeLabel, setExpenseTypeLabel] = useState('')
  const [expenseTypeEmoji, setExpenseTypeEmoji] = useState('🧾')
  const [isEditExpenseTypeModalOpen, setIsEditExpenseTypeModalOpen] = useState(false)
  const [editExpenseTypeValue, setEditExpenseTypeValue] = useState('')
  const [editExpenseTypeLabel, setEditExpenseTypeLabel] = useState('')
  const [editExpenseTypeEmoji, setEditExpenseTypeEmoji] = useState('🧾')
  
  const [isAddSessionModalOpen, setIsAddSessionModalOpen] = useState(false)
  const [newSessionDate, setNewSessionDate] = useState(new Date().toISOString().split('T')[0])
  const [isEditingSessionInModal, setIsEditingSessionInModal] = useState(false)
  const [isSessionFormDirty, setIsSessionFormDirty] = useState(false)
  const dbInitializedRef = useRef(false)

  const getErrorMessage = useCallback((err, fallback) => {
    const message = String(err?.message || err?.error || err || '').trim()
    return message || fallback
  }, [])

  const verifyImage = useCallback((url, timeout = 5000) => {
    return new Promise((resolve) => {
      if (!url) return resolve(false)
      let settled = false
      const img = new Image()
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true
          try { img.src = '' } catch {}
          resolve(false)
        }
      }, timeout)
      img.onload = () => {
        if (!settled) {
          settled = true
          clearTimeout(timer)
          resolve(true)
        }
      }
      img.onerror = () => {
        if (!settled) {
          settled = true
          clearTimeout(timer)
          resolve(false)
        }
      }
      try {
        img.src = url
      } catch (e) {
        if (!settled) {
          settled = true
          clearTimeout(timer)
          resolve(false)
        }
      }
    })
  }, [])

  const pendingMutationsRef = useRef(0)
  const runToastMutation = useCallback((promise, messages) => {
    if (!mongoApi.isConfigured) return promise
    pendingMutationsRef.current += 1
    Promise.resolve(promise).finally(() => {
      pendingMutationsRef.current = Math.max(0, pendingMutationsRef.current - 1)
    })
    return toast.promise(promise, {
      pending: messages.pending,
      success: messages.success,
      error: {
        render({ data }) {
          if (typeof messages.error === 'function') return messages.error(data)
          if (messages.error) return messages.error
          const raw = data?.message || data?.error || data
          return raw ? String(raw) : 'Có lỗi xảy ra'
        },
      },
    })
  }, [])

  const getNameById = useCallback((id) => {
    const p = players.find((pp) => pp.id === id)
    return p ? p.name : id
  }, [players])

  const getIdByName = useCallback((name) => {
    const p = players.find((pp) => pp.name === name)
    return p ? p.id : null
  }, [players])

  const normalizeSessionForStorage = useCallback((session, sourcePlayers) => {
    const resolveId = (value) => {
      if (!value && value !== 0) return ''
      if (typeof value === 'object') {
        const rawId = value.id != null ? String(value.id).trim() : ''
        if (rawId) return rawId
        const rawName = String(value.name || '').trim()
        if (!rawName) return ''
        const byName = (sourcePlayers || []).find((p) => String(p.name || '').trim() === rawName)
        return byName ? String(byName.id) : rawName
      }
      const raw = String(value).trim()
      if (!raw) return ''
      const byId = (sourcePlayers || []).find((p) => String(p.id) === raw)
      if (byId) return String(byId.id)
      const byName = (sourcePlayers || []).find((p) => String(p.name || '').trim() === raw)
      return byName ? String(byName.id) : raw
    }

    return {
      ...session,
      entries: (session.entries || []).map((entry) => ({
        ...entry,
        payer: resolveId(entry.payer),
      })),
    }
  }, [])

  const syncPlayersForNames = useCallback((names) => {
    const toAdd = []
    for (const item of names || []) {
      const name = typeof item === 'object' ? String(item?.name || item?.id || '').trim() : String(item || '').trim()
      if (!name || name === '[object Object]') continue
      if (!players.some((p) => p.name === name)) {
        toAdd.push({ id: crypto.randomUUID(), name, avatarSource: '' })
      }
    }
    if (toAdd.length === 0) return []
    setPlayers((prev) => [...prev, ...toAdd])
    return toAdd
  }, [players])

  const extractNamesFromSession = useCallback((session) => {
    // returns array of names (resolve ids to names if needed)
    const raw = getSessionPeople([session])
    return raw.map((r) => {
      // if r matches an id in players, return name
      const found = players.find((p) => p.id === r)
      return found ? found.name : r
    }).filter((name) => Boolean(name) && name !== '[object Object]')
  }, [players])

  const handleAddPlayerName = useCallback(async (name) => {
    const trimmed = String(name || '').trim()
    if (!trimmed) return null

    const existing = players.find((player) => player.name.trim().toLowerCase() === trimmed.toLowerCase())
    if (existing) return existing.id

    const player = { id: crypto.randomUUID(), name: trimmed, avatarSource: '' }

    if (mongoApi.isConfigured) {
      try {
        await runToastMutation(
          mongoApi.createPlayer(player),
          {
            pending: 'Đang tạo người chơi...',
            success: 'Đã tạo người chơi',
            error: 'Không thể tạo người chơi',
          }
        )
        setPlayers((prev) => (prev.some((item) => item.id === player.id || item.name.trim().toLowerCase() === trimmed.toLowerCase()) ? prev : [...prev, player]))
        return player.id
      } catch (error) {
        console.error(error)
        return null
      }
    }

    setPlayers((prev) => (prev.some((item) => item.id === player.id || item.name.trim().toLowerCase() === trimmed.toLowerCase()) ? prev : [...prev, player]))
    return player.id
  }, [players, runToastMutation])

  const handleCreatePlayer = useCallback(async () => {
    const name = playerInputValue.trim()
    if (!name) return

    if (players.some((player) => player.name === name)) {
      setPlayerInputValue('')
      setIsAddPlayerModalOpen(false)
      return
    }

    const avatarTrim = String(playerAvatarSource || '').trim()
    if (avatarTrim) {
      const ok = await verifyImage(avatarTrim)
      if (!ok) {
        toast.error('Link avatar không hợp lệ hoặc không truy cập được')
        return
      }
    }

    const id = crypto.randomUUID()
    const player = { id, name, avatarSource: avatarTrim }
    setPlayerInputValue('')
    setPlayerAvatarSource('')
    setIsAddPlayerModalOpen(false)

    if (mongoApi.isConfigured) {
      try {
        await runToastMutation(
          mongoApi.createPlayer(player),
          {
            pending: 'Đang tạo người chơi...',
            success: 'Đã tạo người chơi',
            error: 'Không thể tạo người chơi',
          }
        )
        const fresh = await mongoApi.getAllPlayers()
        setPlayers(Array.isArray(fresh) ? fresh : [])
      } catch (e) {
        console.error(e)
      }
    } else {
      setPlayers((prev) => [...prev, player])
    }
  }, [playerAvatarSource, playerInputValue, players, runToastMutation])

  const playerNames = useMemo(() => sortPlayerNames(players.map((p) => p.name)), [players])

  const persistExpenseTypes = useCallback((types) => {
    if (!types.length) return
    const nextTypes = sortExpenseTypes(types)
    setExpenseTypes((prev) => sortExpenseTypes([...prev, ...nextTypes]))
    if (mongoApi.isConfigured) {
      void runToastMutation(
        mongoApi.upsertExpenseTypes(nextTypes),
        {
          pending: 'Đang lưu loại kinh phí...',
          success: 'Đã lưu loại kinh phí',
          error: 'Không thể lưu loại kinh phí',
        }
      )
    }
  }, [runToastMutation])

  const handleAddExpenseType = useCallback((type) => {
    persistExpenseTypes([type])
  }, [persistExpenseTypes])

  // Tải dữ liệu từ MongoDB khi app khởi động
  useEffect(() => {
    if (!mongoApi.isConfigured || dbInitializedRef.current) return
    dbInitializedRef.current = true
    setDbStatus('loading')
    Promise.allSettled([
      mongoApi.getAllSessions(),
      mongoApi.getAllPlayers(),
      mongoApi.getAllExpenseTypes(),
      mongoApi.getAllCombos(),
      mongoApi.getSettings(),
      mongoApi.getAllRoomExpenses(),
    ])
      .then(async ([sessionsResult, playersResult, typesResult, combosResult, settingsResult, roomExpensesResult]) => {
        if (settingsResult.status === 'fulfilled' && settingsResult.value) {
          setAppSettings(settingsResult.value)
        }
        if (roomExpensesResult && roomExpensesResult.status === 'fulfilled' && Array.isArray(roomExpensesResult.value)) {
          setRoomExpenses(roomExpensesResult.value)
          try {
            localStorage.setItem('badminton_room_expenses', JSON.stringify(roomExpensesResult.value))
          } catch (_) {}
        }
        if (sessionsResult.status === 'rejected') toast.error(getErrorMessage(sessionsResult.reason, 'Không thể tải danh sách phiên'))
        if (playersResult.status === 'rejected') toast.error(getErrorMessage(playersResult.reason, 'Không thể tải danh sách người chơi'))
        if (typesResult.status === 'rejected') toast.error(getErrorMessage(typesResult.reason, 'Không thể tải danh sách loại kinh phí'))
        if (combosResult.status === 'rejected') toast.error(getErrorMessage(combosResult.reason, 'Không thể tải danh sách combo'))

        const docs = sessionsResult.status === 'fulfilled' ? sessionsResult.value : []
        const fetchedPlayersRaw = playersResult.status === 'fulfilled' ? playersResult.value : []
        // players: API returns array of { id, name } or legacy array of strings
        let resolvedPlayers = []
        if (Array.isArray(fetchedPlayersRaw) && fetchedPlayersRaw.length && typeof fetchedPlayersRaw[0] === 'string') {
          // legacy: convert strings to objects with generated ids
          resolvedPlayers = fetchedPlayersRaw
            .filter((n) => Boolean(n) && n !== '[object Object]')
            .map((n) => ({ id: crypto.randomUUID(), name: n, avatarSource: '' }))
        } else if (Array.isArray(fetchedPlayersRaw)) {
          resolvedPlayers = fetchedPlayersRaw.filter(
            (p) => p && p.name && p.name !== '[object Object]' && String(p.name).trim() !== '[object Object]'
          )
        }
        setPlayers(resolvedPlayers)
        const types = typesResult.status === 'fulfilled' ? typesResult.value : []
        const resolvedSessions = (docs || []).map((s) => normalizeSessionForStorage(s, resolvedPlayers))

        setSessions(resolvedSessions)

        // If no players in DB but sessions have names, ensure players exist
        const derived = getSessionPeople(resolvedSessions).filter((n) => Boolean(n) && n !== '[object Object]')
        if (resolvedPlayers.length === 0 && derived.length > 0) {
          const toCreate = [...new Set(derived)].map((n) => {
            const id = crypto.randomUUID()
            return { id, name: n, avatarSource: '' }
          })
          setPlayers(toCreate)
        }

        const resolvedTypes = sortExpenseTypes([...DEFAULT_EXPENSE_TYPES, ...types])
        setExpenseTypes(resolvedTypes)

        // combos from DB (fallback to local storage)
        try {
          const fetchedCombos = combosResult.status === 'fulfilled' ? combosResult.value : null
          if (Array.isArray(fetchedCombos) && fetchedCombos.length) {
            setCombos(fetchedCombos)
          } else {
            setCombos(loadCombos())
          }
        } catch (e) {
          setCombos(loadCombos())
        }

        if (types.length === 0) {
          void runToastMutation(
            mongoApi.upsertExpenseTypes(DEFAULT_EXPENSE_TYPES),
            {
              pending: 'Đang đồng bộ loại kinh phí...',
              success: 'Đã đồng bộ loại kinh phí mặc định',
              error: 'Không thể đồng bộ loại kinh phí',
            }
          )
        }

        if (sessionsResult.status === 'rejected' && playersResult.status === 'rejected' && typesResult.status === 'rejected') {
          throw sessionsResult.reason || playersResult.reason
        }

        setDbStatus('ready')
      })
      .catch((err) => {
        console.error('MongoDB load error:', err)
        toast.error(getErrorMessage(err, 'Không thể tải dữ liệu từ server'))
        setDbStatus('error')
      })
  }, [getErrorMessage, normalizeSessionForStorage])

  // Background refresh: the initial load runs once, so re-fetch when the user
  // navigates in the sidebar or comes back to the tab, to pick up changes made
  // elsewhere (another device, the API, ...). Silent; skipped while a save is in flight.
  const lastRefreshRef = useRef(0)
  const refreshData = useCallback(async (view, { force = false } = {}) => {
    if (!mongoApi.isConfigured || !dbInitializedRef.current) return
    if (pendingMutationsRef.current > 0) return
    const now = Date.now()
    if (!force && now - lastRefreshRef.current < 3000) return
    lastRefreshRef.current = now

    try {
      if (view === 'room-expenses') {
        const list = await mongoApi.getAllRoomExpenses()
        if (pendingMutationsRef.current > 0 || !Array.isArray(list)) return
        setRoomExpenses(list)
        try {
          localStorage.setItem('badminton_room_expenses', JSON.stringify(list))
        } catch (_) {}
        return
      }

      const [docs, fetchedPlayers] = await Promise.all([mongoApi.getAllSessions(), mongoApi.getAllPlayers()])
      if (pendingMutationsRef.current > 0 || !Array.isArray(docs) || !Array.isArray(fetchedPlayers)) return
      // Legacy string player lists are only handled by the initial load
      if (fetchedPlayers.length && typeof fetchedPlayers[0] === 'string') return
      const resolvedPlayers = fetchedPlayers.filter(
        (p) => p && p.name && String(p.name).trim() !== '[object Object]'
      )
      setPlayers(resolvedPlayers)
      setSessions(docs.map((doc) => normalizeSessionForStorage(doc, resolvedPlayers)))
    } catch (err) {
      console.warn('Background refresh failed:', err)
    }
  }, [normalizeSessionForStorage])

  const currentViewRef = useRef(sidebarView.view)
  currentViewRef.current = sidebarView.view
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refreshData(currentViewRef.current)
    }
    window.addEventListener('focus', onVisible)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('focus', onVisible)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refreshData])

  const handleSaveSession = useCallback((session) => {
    const normalizedSession = normalizeSessionForStorage(session, players)
    const isExisting = sessions.some((item) => item.id === normalizedSession.id)
    syncPlayersForNames(extractNamesFromSession(normalizedSession))
    setSessions((prev) => {
      const next = isExisting
        ? prev.map((item) => (item.id === normalizedSession.id ? normalizedSession : item))
        : [normalizedSession, ...prev]
      return next
    })
    setIsSessionFormDirty(false)
    setCurrentSession(null)
    setIsAddSessionModalOpen(false)
    setViewingSession(normalizedSession)
    if (mongoApi.isConfigured) {
      void runToastMutation(
        isExisting ? mongoApi.updateSession(normalizedSession) : mongoApi.insertSession(normalizedSession),
        {
          pending: isExisting ? 'Đang cập nhật phiên...' : 'Đang tạo phiên...',
          success: isExisting ? 'Đã cập nhật phiên' : 'Đã tạo phiên',
          error: isExisting ? 'Không thể cập nhật phiên' : 'Không thể tạo phiên',
        }
      )
    }
  }, [extractNamesFromSession, normalizeSessionForStorage, sessions, players, runToastMutation, syncPlayersForNames])

  const handleDeleteSession = useCallback((id) => {
    setSessions((prev) => prev.filter((s) => s.id !== id))
    if (viewingSession?.id === id) {
      setViewingSession(null)
    }
    if (mongoApi.isConfigured) {
      void runToastMutation(
        mongoApi.removeSession(id),
        {
          pending: 'Đang xóa phiên...',
          success: 'Đã xóa phiên',
          error: 'Không thể xóa phiên',
        }
      )
    }
  }, [viewingSession, runToastMutation])

  const handleUpdateSession = useCallback((updatedSession) => {
    const normalizedSession = normalizeSessionForStorage(updatedSession, players)
    syncPlayersForNames(extractNamesFromSession(normalizedSession))
    setSessions((prev) => prev.map((s) => (s.id === normalizedSession.id ? normalizedSession : s)))

    setViewingSession((prev) => (prev?.id === normalizedSession.id ? normalizedSession : prev))

    if (mongoApi.isConfigured) {
      void runToastMutation(
        mongoApi.updateSession(normalizedSession),
        {
          pending: 'Đang cập nhật phiên...',
          success: 'Đã cập nhật phiên',
          error: 'Không thể cập nhật phiên',
        }
      )
    }
  }, [extractNamesFromSession, normalizeSessionForStorage, players, runToastMutation, syncPlayersForNames])

  const handleSaveRoomExpense = useCallback((roomExpense) => {
    setRoomExpenses((prev) => {
      const isExisting = prev.some((item) => item.id === roomExpense.id)
      const next = isExisting
        ? prev.map((item) => (item.id === roomExpense.id ? roomExpense : item))
        : [roomExpense, ...prev]
      try {
        localStorage.setItem('badminton_room_expenses', JSON.stringify(next))
      } catch (_) {}
      return next
    })

    if (mongoApi.isConfigured) {
      void runToastMutation(
        mongoApi.insertRoomExpense(roomExpense),
        {
          pending: 'Đang lưu phiên chi phí trọ...',
          success: 'Đã lưu phiên chi phí trọ',
          error: 'Không thể lưu phiên chi phí trọ lên server',
        }
      )
    }
  }, [runToastMutation])

  const handleDeleteRoomExpense = useCallback((id) => {
    const target = roomExpenses.find((item) => item.id === id)
    if (target?.isSettled) {
      toast.warning('Phiên chi phí đã thanh toán không thể xoá.')
      return
    }

    setRoomExpenses((prev) => {
      const next = prev.filter((item) => item.id !== id)
      try {
        localStorage.setItem('badminton_room_expenses', JSON.stringify(next))
      } catch (_) {}
      return next
    })

    if (mongoApi.isConfigured) {
      void runToastMutation(
        mongoApi.removeRoomExpense(id),
        {
          pending: 'Đang xoá phiên chi phí trọ...',
          success: 'Đã xoá phiên chi phí trọ',
          error: 'Không thể xoá phiên chi phí trọ',
        }
      )
    }
  }, [roomExpenses, runToastMutation])

  const handleNewSession = useCallback(() => {
    setNewSessionDate(new Date().toISOString().split('T')[0])
    setCurrentSession({ id: crypto.randomUUID(), date: new Date().toISOString().split('T')[0], entries: [] })
    setIsEditingSessionInModal(false)
    setIsAddSessionModalOpen(true)
  }, [])

  const handleCreateSessionFromModal = useCallback(() => {
    setCurrentSession({ id: crypto.randomUUID(), date: newSessionDate, entries: [] })
    setViewingSession(null)
    setIsAddSessionModalOpen(false)
    setNewSessionDate(new Date().toISOString().split('T')[0])
  }, [newSessionDate])

  const handleBack = useCallback(() => {
    setIsSessionFormDirty(false)
    setCurrentSession(null)
    setIsAddSessionModalOpen(false)
    if (!isEditingSessionInModal) {
      setViewingSession(null)
      setSidebarView({ view: lastNavStateRef.current.view || 'sessions', session: null })
    }
    setIsEditingSessionInModal(false)
  }, [isEditingSessionInModal])

  const handleEditSession = useCallback(async (session) => {
    // Ensure players exist for any legacy names in session, then normalize entries to ids
    syncPlayersForNames(extractNamesFromSession(session))
    let freshPlayers = players
    if (mongoApi.isConfigured) {
      try {
        const fetched = await mongoApi.getAllPlayers()
        if (Array.isArray(fetched) && fetched.length) freshPlayers = fetched
      } catch (e) {
        /* ignore */
      }
    }
    const nameToId = Object.fromEntries((freshPlayers || []).map((p) => [p.name, p.id]))
    const normalized = {
      ...session,
      entries: (session.entries || []).map((entry) => ({
        ...entry,
        payer: nameToId[entry.payer] || entry.payer,
        people: (entry.people || []).map((p) => nameToId[p] || p),
      })),
    }
    setCurrentSession(normalized)
    setIsEditingSessionInModal(true)
    setIsAddSessionModalOpen(true)
  }, [extractNamesFromSession, players, syncPlayersForNames])

  const handleExport = useCallback(() => {
    const data = JSON.stringify(sessions, null, 2)
    const blob = new Blob([data], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `badminton-${new Date().toISOString().split('T')[0]}.json`
    a.click()
    URL.revokeObjectURL(url)
  }, [sessions])

  const handleImport = useCallback((e) => {
    const file = e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => {
      try {
        const imported = JSON.parse(ev.target.result)
        if (!Array.isArray(imported)) {
          toast.error('File không hợp lệ')
          return
        }
        const existingIds = new Set(sessions.map((s) => s.id))
        const normalizedImported = imported.map((s) => normalizeSessionForStorage(s))
        const newOnes = normalizedImported.filter((s) => !existingIds.has(s.id))
        syncPlayersForNames(getSessionPeople(newOnes))
        setSessions((prev) => {
          const merged = [...newOnes, ...prev]
          if (mongoApi.isConfigured && newOnes.length) {
            void runToastMutation(
              mongoApi.importSessions(newOnes),
              {
                pending: 'Đang nhập các phiên...',
                success: `Đã nhập ${newOnes.length} phiên`,
                error: 'Không thể nhập phiên',
              }
            )
          }
          return merged
        })
        toast.success(`Đã import ${imported.length} phiên`)
      } catch {
        toast.error('Không đọc được file JSON')
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }, [normalizeSessionForStorage, runToastMutation, sessions, syncPlayersForNames])

  const handleEditPlayer = useCallback(async (player, newName, avatarSource) => {
    // player: object { id, name } passed from PlayersPage
    const id = player.id
    const newNameTrim = String(newName || '').trim()
    if (!newNameTrim) return
    const avatarSourceProvided = avatarSource !== undefined
    const avatarSourceTrim = avatarSourceProvided ? String(avatarSource || '').trim() : undefined
    const nextAvatarSource = avatarSourceProvided ? (avatarSourceTrim) : (player.avatarSource || '')
    if (newNameTrim === player.name && nextAvatarSource === (player.avatarSource || '')) return

    // No need to update sessions (they reference ids). Only persist player name change.
    if (mongoApi.isConfigured) {
      const result = await runToastMutation(
        mongoApi.updatePlayer(id, { name: newNameTrim, avatarSource: nextAvatarSource }),
        {
          pending: 'Đang cập nhật người chơi...',
          success: 'Đã cập nhật người chơi',
          error: 'Không thể cập nhật người chơi',
        }
      )
      const savedPlayer = result?.player
      if (savedPlayer) {
        setPlayers((prev) => prev.map((p) => (p.id === id ? { ...p, ...savedPlayer } : p)))
      }
    } else {
      setPlayers((prev) => prev.map((p) => (p.id === id ? { ...p, name: newNameTrim, avatarSource: nextAvatarSource } : p)))
    }
  }, [runToastMutation])

  const handleDeletePlayer = useCallback(async (player) => {
    // Prevent deletion if player appears in any existing sessions (local check)
    const inUseLocal = sessions.some((s) => (s.entries || []).some((e) => {
      // payer may be id or name or object
      const payerMatch = e.payer === player.id || e.payer === player.name || (e.payer && e.payer.id === player.id) || (e.payer && e.payer.name === player.name)
      // people may be array of ids, names, or objects
      const people = e.people || []
      const peopleMatch = people.includes && (people.includes(player.id) || people.includes(player.name)) || people.some && people.some((p) => (p && (p.id === player.id || p.name === player.name)))
      return payerMatch || peopleMatch
    }))
    if (inUseLocal) return toast.error('Không thể xóa: người chơi đã tham gia session')

    // Only remove locally after backend confirms deletion. If no backend, allow local delete.
    if (!mongoApi.isConfigured) {
      setPlayers((prev) => prev.filter((p) => p.id !== player.id))
      return
    }

    try {
      await runToastMutation(
        mongoApi.removePlayer(player.id),
        {
          pending: 'Đang xóa người chơi...',
          success: 'Đã xóa người chơi',
          error: (err) => {
            const msg = String(err?.message || '')
            if (msg.includes('player_in_sessions') || msg.includes('409')) {
              return 'Không thể xóa: người chơi đã tham gia session'
            }
            if (msg.includes('404')) {
              return 'Người chơi không tồn tại'
            }
            return 'Lỗi khi xóa người chơi'
          },
        }
      )
      setPlayers((prev) => prev.filter((p) => p.id !== player.id))
    } catch (err) {
      console.error('Delete player error:', err)
    }
  }, [])

  const handleEditExpenseType = useCallback((value, updated) => {
    setExpenseTypes((prev) => prev.map((t) => (t.value === value ? updated : t)))
    if (mongoApi.isConfigured) {
      void runToastMutation(
        mongoApi.updateExpenseType(value, updated),
        {
          pending: 'Đang cập nhật loại kinh phí...',
          success: 'Đã cập nhật loại kinh phí',
          error: 'Không thể cập nhật loại kinh phí',
        }
      )
    }
  }, [runToastMutation])

  const handleDeleteExpenseType = useCallback((value) => {
    // only delete if no session uses this type
    const inUse = sessions.some((s) => (s.entries || []).some((e) => e.type === value))
    if (inUse) return toast.error('Không thể xóa: loại này đang được sử dụng trong phiên')
    setExpenseTypes((prev) => prev.filter((t) => t.value !== value))
    if (mongoApi.isConfigured) {
      void runToastMutation(
        mongoApi.removeExpenseType(value),
        {
          pending: 'Đang xóa loại kinh phí...',
          success: 'Đã xóa loại kinh phí',
          error: 'Không thể xóa loại kinh phí',
        }
      )
    }
  }, [sessions, runToastMutation])

  const handleSaveSettings = useCallback(async (newSettings) => {
    setAppSettings((prev) => ({ ...prev, ...newSettings }))
    if (mongoApi.isConfigured) {
      try {
        await runToastMutation(
          mongoApi.updateSettings(newSettings),
          {
            pending: 'Đang lưu cài đặt...',
            success: 'Đã lưu cài đặt hệ thống',
            error: 'Không thể lưu cài đặt',
          }
        )
      } catch (e) {
        console.error('Failed to save settings:', e)
      }
    } else {
      toast.success('Đã lưu cài đặt')
    }
  }, [runToastMutation])

  const handleBulkRandomizeAvatars = useCallback(async (styleId = 'random', onlyMissing = false) => {
    const targetPlayers = players.filter((p) => !onlyMissing || !p.avatarSource?.trim())
    if (targetPlayers.length === 0) {
      toast.info('Tất cả vận động viên đều đã có Avatar')
      return
    }

    const updatedPlayers = targetPlayers.map((p) => ({
      ...p,
      avatarSource: getRandomCartoonAvatarUrl(p.name || p.id, styleId),
    }))

    if (mongoApi.isConfigured) {
      try {
        await runToastMutation(
          Promise.all(updatedPlayers.map((u) => mongoApi.updatePlayer(u.id, { name: u.name, avatarSource: u.avatarSource }))),
          {
            pending: 'Đang tạo Avatar hoạt hình ngẫu nhiên...',
            success: `Đã cập nhật Avatar cho ${updatedPlayers.length} vận động viên`,
            error: 'Lỗi khi cập nhật Avatar',
          }
        )
      } catch (e) {
        console.error('Failed bulk update avatars:', e)
      }
    } else {
      toast.success(`Đã cập nhật Avatar cho ${updatedPlayers.length} vận động viên`)
    }

    setPlayers((prev) =>
      prev.map((p) => {
        const found = updatedPlayers.find((u) => u.id === p.id)
        return found ? found : p
      })
    )
  }, [players, runToastMutation])

  const handleCreateExpenseType = useCallback(() => {
    const label = expenseTypeLabel.trim()
    if (!label) return
    const value = label.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    handleAddExpenseType({ value, label, emoji: expenseTypeEmoji })
    setExpenseTypeLabel('')
    setExpenseTypeEmoji('🧾')
    setIsAddExpenseTypeModalOpen(false)
  }, [expenseTypeLabel, expenseTypeEmoji, handleAddExpenseType])

  const handleUpdatePlayerFromModal = useCallback(() => {
    const newName = editPlayerNewName.trim()
    if (!newName) return
    // find player by id
    const player = players.find((p) => p.id === editPlayerId)
    const nextAvatarSource = editPlayerAvatarSource.trim()
    if (!player) return
    if (player.name === newName && (player.avatarSource || '') === nextAvatarSource) return
    void handleEditPlayer(player, newName, nextAvatarSource)
    setIsEditPlayerModalOpen(false)
    setEditPlayerId('')
    setEditPlayerNewName('')
    setEditPlayerAvatarSource('')
  }, [editPlayerAvatarSource, editPlayerId, editPlayerNewName, handleEditPlayer, players])

  const handleUpdateExpenseTypeFromModal = useCallback(() => {
    const label = editExpenseTypeLabel.trim()
    if (!label) return
    handleEditExpenseType(editExpenseTypeValue, { value: editExpenseTypeValue, label, emoji: editExpenseTypeEmoji })
    setIsEditExpenseTypeModalOpen(false)
    setEditExpenseTypeValue('')
    setEditExpenseTypeLabel('')
    setEditExpenseTypeEmoji('🧾')
  }, [editExpenseTypeValue, editExpenseTypeLabel, editExpenseTypeEmoji, handleEditExpenseType])

  // ESC / ✕ / Đóng: close modals, warn when the form has unsaved changes
  const editingPlayer = players.find((p) => p.id === editPlayerId)
  const editingExpenseType = expenseTypes.find((t) => t.value === editExpenseTypeValue)

  const requestCloseAddPlayer = useModalClose({
    isOpen: isAddPlayerModalOpen,
    isDirty: Boolean(playerInputValue.trim() || playerAvatarSource.trim()),
    onClose: () => {
      setIsAddPlayerModalOpen(false)
      setPlayerAvatarSource('')
    },
  })
  const requestCloseEditPlayer = useModalClose({
    isOpen: isEditPlayerModalOpen,
    isDirty: Boolean(editingPlayer) && (
      editPlayerNewName.trim() !== String(editingPlayer.name || '').trim() ||
      editPlayerAvatarSource.trim() !== String(editingPlayer.avatarSource || '').trim()
    ),
    onClose: () => {
      setIsEditPlayerModalOpen(false)
      setEditPlayerAvatarSource('')
    },
  })
  const requestCloseAddExpenseType = useModalClose({
    isOpen: isAddExpenseTypeModalOpen,
    isDirty: Boolean(expenseTypeLabel.trim()) || expenseTypeEmoji !== '🧾',
    onClose: () => setIsAddExpenseTypeModalOpen(false),
  })
  const requestCloseEditExpenseType = useModalClose({
    isOpen: isEditExpenseTypeModalOpen,
    isDirty: Boolean(editingExpenseType) && (
      editExpenseTypeLabel.trim() !== String(editingExpenseType.label || '').trim() ||
      editExpenseTypeEmoji !== editingExpenseType.emoji
    ),
    onClose: () => setIsEditExpenseTypeModalOpen(false),
  })
  const requestCloseSessionModal = useModalClose({
    isOpen: isAddSessionModalOpen && Boolean(currentSession),
    isDirty: isSessionFormDirty,
    onClose: handleBack,
  })

  const playerStats = useMemo(() => {
    const playerNames = sortPlayerNames(players.map((p) => p.name))
    const stats = {}
    for (const name of playerNames) {
      stats[name] = { total: 0, avgPerMonth: 0, totalSpent: 0, participationRate: 0, totalSessions: 0 }
    }

    if (!sessions || sessions.length === 0) return stats
    const totalSessions = sessions.length

    const resolveParticipantName = createPlayerResolver(players)

    // compute date span in months (inclusive)
    const dates = sessions
      .map((s) => new Date(s.date))
      .filter((d) => !Number.isNaN(d.getTime()))
    const monthsSpan = (() => {
      if (dates.length === 0) return 1
      const minDate = new Date(Math.min(...dates))
      const maxDate = new Date(Math.max(...dates))
      return (maxDate.getFullYear() - minDate.getFullYear()) * 12 + (maxDate.getMonth() - minDate.getMonth()) + 1
    })()

    for (const session of sessions) {
      const sessionParticipants = new Set()

      for (const entry of session.entries || []) {
        const people = Array.isArray(entry.people) ? entry.people : []
        const amounts = Array.isArray(entry.amounts) ? entry.amounts : []
        const shareCount = people.length

        for (let i = 0; i < shareCount; i++) {
          const rawPerson = people[i]
          const pName = resolveParticipantName(rawPerson)
          if (pName) {
            sessionParticipants.add(pName)
            if (entry.amount && Number(entry.amount) > 0) {
              const share = amounts.length === shareCount ? Number(amounts[i]) : Number(entry.amount) / shareCount
              if (Number.isFinite(share) && share > 0) {
                if (!stats[pName]) {
                  stats[pName] = { total: 0, avgPerMonth: 0, totalSpent: 0, participationRate: 0, totalSessions: 0 }
                }
                stats[pName].totalSpent += share
              }
            }
          }
        }
      }

      for (const name of sessionParticipants) {
        if (!stats[name]) {
          stats[name] = { total: 0, avgPerMonth: 0, totalSpent: 0, participationRate: 0, totalSessions: 0 }
        }
        stats[name].total += 1
      }
    }

    for (const name of Object.keys(stats)) {
      const total = stats[name].total || 0
      stats[name].avgPerMonth = monthsSpan > 0 ? Number((total / monthsSpan).toFixed(1)) : 0
      stats[name].participationRate = totalSessions > 0 ? Number(((total / totalSessions) * 100).toFixed(1)) : 0
      stats[name].totalSessions = totalSessions
    }

    return stats
  }, [sessions, players])

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-content">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <img src="./src/files/icon.png" alt="Badminton" className="header-icon" />
            <div className="header-info">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h1>🏸 SMASH CALCULATOR</h1>
                {dbStatus === 'ready' && <span className="db-badge db-ready">🟢 MongoDB</span>}
                {dbStatus === 'loading' && <span className="db-badge db-loading">🟡 Đang kết nối...</span>}
                {dbStatus === 'error' && <span className="db-badge db-error">🔴 Lỗi DB</span>}
                {dbStatus === 'offline' && <span className="db-badge db-loading">⚪ Offline</span>}
              </div>
              <p>Quản lý chi phí & Bảng xếp hạng Cầu Lông</p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
            <button
              type="button"
              className="theme-toggle-header-btn"
              onClick={cycleTheme}
              title={`Giao diện: ${theme === 'light' ? 'Sáng' : theme === 'dark' ? 'Tối' : 'Tự động (Hệ thống)'}. Click để đổi.`}
            >
              {theme === 'light' && <><Sun size={15} /> Sáng</>}
              {theme === 'dark' && <><Moon size={15} /> Tối</>}
              {theme === 'system' && <><Monitor size={15} /> Auto</>}
            </button>
            <a href="https://github.com/nxquan/badminton-calculator" target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"></path><path d="M9 18c-4.51 2-5-2-7-2"></path></svg> GitHub
            </a>
          </div>
        </div>
      </header>

      <div className="app-layout">
        <Sidebar
          currentView={sidebarView.view}
          theme={theme}
          onSelectTheme={setTheme}
          className={isSidebarOpen ? 'mobile-open' : 'collapsed'}
          onSelectMenu={(view) => {
            setSidebarView({ view, session: null })
            setIsSidebarOpen(false)
            void refreshData(view, { force: true })
          }}
        />

          <div className="app-content" style={{ flex: 1 }}>
            {/* Page routing based on sidebar selection */}
            {sidebarView.view === 'home' && (
              <HomePage
                sessions={sessions}
                players={players}
                expenseTypes={expenseTypes}
                onNewSession={handleNewSession}
                onViewSession={handleViewSession}
                onNavigateTab={(view) => { setSidebarView({ view, session: null }); void refreshData(view, { force: true }) }}
              />
            )}
            {sidebarView.view === 'room-expenses' && (
              <RoomExpensesPage
                roomExpenses={roomExpenses}
                onSaveRoomExpense={handleSaveRoomExpense}
                onDeleteRoomExpense={handleDeleteRoomExpense}
              />
            )}
            {sidebarView.view === 'sessions' && (
              <SessionsPage
                sessions={sessions}
                players={players}
                expenseTypes={expenseTypes}
                onViewSession={handleViewSession}
                onDeleteSession={handleDeleteSession}
                onNewSession={handleNewSession}
                onSyncPlayers={() => syncPlayersForNames(getSessionPeople(sessions))}
              />
            )}
            {sidebarView.view === 'match-history' && (
              <MatchHistoryPage
                sessions={sessions}
                onViewSession={handleViewSession}
              />
            )}
            {sidebarView.view === 'session' && viewingSession && (
              <SessionDetailPage
                session={viewingSession}
                expenseTypes={expenseTypes}
                players={players}
                onBack={handleBackFromSessionDetail}
                onUpdateSession={handleUpdateSession}
                onEditSession={handleEditSession}
              />
            )}
            {sidebarView.view === 'players' && (
              <PlayersPage
                players={players}
                playerStats={playerStats}
                sessions={sessions}
                onAddClick={() => {
                  setPlayerInputValue('')
                  setPlayerAvatarSource('')
                  setIsAddPlayerModalOpen(true)
                }}
                onEditClick={(p) => {
                  setEditPlayerId(p.id)
                  setEditPlayerNewName(p.name)
                  setEditPlayerAvatarSource(p.avatarSource || '')
                  setIsEditPlayerModalOpen(true)
                }}
                onDeleteClick={handleDeletePlayer}
              />
            )}
            {sidebarView.view === 'combo-T3' && (
              <ComboConfigPage
                label="T3"
                combos={combos}
                players={players}
                onSave={async (updatedCombo) => {
                  try {
                    // replace or append in local combos list
                    const next = (() => {
                      const found = combos.find((c) => c.label === updatedCombo.label)
                      if (found) return combos.map((c) => (c.label === updatedCombo.label ? updatedCombo : c))
                      return [...combos, updatedCombo]
                    })()
                    setCombos(next)
                    if (mongoApi.isConfigured) {
                      await runToastMutation(
                        mongoApi.upsertCombos(next),
                        {
                          pending: 'Đang lưu combo...',
                          success: 'Đã lưu combo',
                          error: 'Không thể lưu combo',
                        }
                      )
                    } else {
                      // fallback to localStorage
                      const { saveCombos } = await import('./constants')
                      saveCombos(next)
                    }
                  } catch (e) {
                    console.error(e)
                    if (!mongoApi.isConfigured) toast.error('Lỗi khi lưu combo')
                  }
                }}
              />
            )}
            {sidebarView.view === 'combo-T7' && (
              <ComboConfigPage
                label="T7"
                combos={combos}
                players={players}
                onSave={async (updatedCombo) => {
                  try {
                    const next = (() => {
                      const found = combos.find((c) => c.label === updatedCombo.label)
                      if (found) return combos.map((c) => (c.label === updatedCombo.label ? updatedCombo : c))
                      return [...combos, updatedCombo]
                    })()
                    setCombos(next)
                    if (mongoApi.isConfigured) {
                      await runToastMutation(
                        mongoApi.upsertCombos(next),
                        {
                          pending: 'Đang lưu combo...',
                          success: 'Đã lưu combo',
                          error: 'Không thể lưu combo',
                        }
                      )
                    } else {
                      const { saveCombos } = await import('./constants')
                      saveCombos(next)
                    }
                  } catch (e) {
                    console.error(e)
                    if (!mongoApi.isConfigured) toast.error('Lỗi khi lưu combo')
                  }
                }}
              />
            )}
            {sidebarView.view === 'types' && (
              <ExpenseTypesPage
                expenseTypes={expenseTypes}
                sessions={sessions}
                onAddClick={() => {
                  setExpenseTypeLabel('')
                  setExpenseTypeEmoji('🧾')
                  setIsAddExpenseTypeModalOpen(true)
                }}
                onEditClick={(t) => {
                  setEditExpenseTypeValue(t.value)
                  setEditExpenseTypeLabel(t.label)
                  setEditExpenseTypeEmoji(t.emoji)
                  setIsEditExpenseTypeModalOpen(true)
                }}
                onDeleteClick={handleDeleteExpenseType}
              />
            )}
            {sidebarView.view === 'stats' && (
              <StatsPage
                sessions={sessions}
                expenseTypes={expenseTypes}
                players={players}
              />
            )}
            {sidebarView.view === 'settings' && (
              <SettingsPage
                players={players}
                settings={appSettings}
                theme={theme}
                onSelectTheme={setTheme}
                onSaveSettings={handleSaveSettings}
                onUpdatePlayerAvatar={(id, avatar) => {
                  const p = players.find((pl) => pl.id === id)
                  if (p) void handleEditPlayer(p, p.name, avatar)
                }}
                onBulkUpdateAvatars={handleBulkRandomizeAvatars}
              />
            )}
            {!['home', 'sessions', 'match-history', 'session', 'players', 'types', 'stats', 'settings', 'combo-T3', 'combo-T7', 'room-expenses'].includes(sidebarView.view) && (
              <EmptyPage />
            )}
          </div>
        </div>

      {/* Modal thêm người chơi */}
      {isAddPlayerModalOpen && (
        <div className="modal-backdrop" style={{ pointerEvents: 'auto' }}>
          <div className="modal-content">
            <div className="modal-header">
              <h2>Thêm người chơi</h2>
              <button className="modal-close" onClick={requestCloseAddPlayer}>✕</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>Tên người chơi</label>
                <input
                  type="text"
                  placeholder="Nhập tên người chơi..."
                  value={playerInputValue}
                  onChange={(e) => setPlayerInputValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleCreatePlayer()
                  }}
                  autoFocus
                />
              </div>
              <div className="form-group">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                  <label style={{ margin: 0 }}>Link avatar hoặc profile</label>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setPlayerAvatarSource(getRandomCartoonAvatarUrl(playerInputValue || 'player'))}
                    style={{ padding: '2px 8px', fontSize: '0.75rem' }}
                  >
                    🎲 Avatar hoạt hình ngẫu nhiên
                  </button>
                </div>
                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    inputMode="url"
                    placeholder="Dán link hoặc bấm nút Tạo ngẫu nhiên bên trên..."
                    value={playerAvatarSource}
                    onChange={(e) => setPlayerAvatarSource(e.target.value)}
                    style={{ width: '100%', paddingRight: 36 }}
                  />
                  <button
                    type="button"
                    aria-label="Clear avatar"
                    className="btn btn-outline"
                    onClick={() => setPlayerAvatarSource('')}
                    style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', padding: '4px 8px', border: 'none' }}
                  >
                    ✕
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal thêm loại kinh phí */}
      {isAddExpenseTypeModalOpen && (
        <div className="modal-backdrop" style={{ pointerEvents: 'auto' }}>
          <div className="modal-content">
            <div className="modal-header">
              <h2>Thêm loại kinh phí</h2>
              <button className="modal-close" onClick={requestCloseAddExpenseType}>✕</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>Tên loại</label>
                <input
                  type="text"
                  placeholder="Nhập tên loại kinh phí..."
                  value={expenseTypeLabel}
                  onChange={(e) => setExpenseTypeLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCreateExpenseType()
                  }}
                  autoFocus
                />
              </div>
              <div className="form-group">
                <label>Chọn Icon</label>
                <div className="emoji-categories">
                  {EXPENSE_EMOJI_CATEGORIES.map((category) => (
                    <div key={category.label} className="emoji-category">
                      <div className="emoji-category-label">{category.label}</div>
                      <div className="emoji-picker">
                        {category.emojis.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            className={`emoji-btn ${expenseTypeEmoji === emoji ? 'selected' : ''}`}
                            onClick={() => setExpenseTypeEmoji(emoji)}
                            title={emoji}
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-outline" onClick={requestCloseAddExpenseType}>Đóng</button>
              <button className="btn btn-primary" onClick={handleCreateExpenseType}>Tạo</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal chỉnh sửa người chơi */}
      {isEditPlayerModalOpen && (
        <div className="modal-backdrop" style={{ pointerEvents: 'auto' }}>
          <div className="modal-content">
            <div className="modal-header">
              <h2>Chỉnh sửa người chơi</h2>
              <button className="modal-close" onClick={requestCloseEditPlayer}>✕</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>Tên người chơi</label>
                <input
                  type="text"
                  placeholder="Nhập tên người chơi..."
                  value={editPlayerNewName}
                  onChange={(e) => setEditPlayerNewName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleUpdatePlayerFromModal()
                  }}
                  autoFocus
                />
              </div>
              <div className="form-group">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                  <label style={{ margin: 0 }}>Link avatar hoặc profile</label>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setEditPlayerAvatarSource(getRandomCartoonAvatarUrl(editPlayerNewName || 'player'))}
                    style={{ padding: '2px 8px', fontSize: '0.75rem' }}
                  >
                    🎲 Avatar hoạt hình ngẫu nhiên
                  </button>
                </div>
                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    inputMode="url"
                    placeholder="Dán link hoặc bấm nút Tạo ngẫu nhiên bên trên..."
                    value={editPlayerAvatarSource}
                    onChange={(e) => setEditPlayerAvatarSource(e.target.value)}
                    style={{ width: '100%', paddingRight: 36 }}
                  />
                  <button
                    type="button"
                    aria-label="Clear avatar"
                    className="btn btn-outline"
                    onClick={() => setEditPlayerAvatarSource('')}
                    style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', padding: '4px 8px', border: 'none' }}
                  >
                    ✕
                  </button>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-outline" onClick={requestCloseEditPlayer}>Đóng</button>
              <button className="btn btn-primary" onClick={handleUpdatePlayerFromModal}>Lưu</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal chỉnh sửa loại kinh phí */}
      {isEditExpenseTypeModalOpen && (
        <div className="modal-backdrop" style={{ pointerEvents: 'auto' }}>
          <div className="modal-content">
            <div className="modal-header">
              <h2>Chỉnh sửa loại kinh phí</h2>
              <button className="modal-close" onClick={requestCloseEditExpenseType}>✕</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>Tên loại</label>
                <input
                  type="text"
                  placeholder="Nhập tên loại kinh phí..."
                  value={editExpenseTypeLabel}
                  onChange={(e) => setEditExpenseTypeLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleUpdateExpenseTypeFromModal()
                  }}
                  autoFocus
                />
              </div>
              <div className="form-group">
                <label>Chọn Icon</label>
                <div className="emoji-categories">
                  {EXPENSE_EMOJI_CATEGORIES.map((category) => (
                    <div key={category.label} className="emoji-category">
                      <div className="emoji-category-label">{category.label}</div>
                      <div className="emoji-picker">
                        {category.emojis.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            className={`emoji-btn ${editExpenseTypeEmoji === emoji ? 'selected' : ''}`}
                            onClick={() => setEditExpenseTypeEmoji(emoji)}
                            title={emoji}
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-outline" onClick={requestCloseEditExpenseType}>Đóng</button>
              <button className="btn btn-primary" onClick={handleUpdateExpenseTypeFromModal}>Lưu</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal SessionForm - Phiên đánh mới / Chỉnh sửa */}
      {isAddSessionModalOpen && currentSession && (
        <div className="modal-backdrop" style={{ pointerEvents: 'auto' }}>
          <div className="modal-content" style={{ maxWidth: '1400px', maxHeight: '90vh', padding: 16 }}>
            <div className="modal-header">
              <h2>{isEditingSessionInModal ? 'Chỉnh sửa phiên' : 'Phiên đánh mới'}</h2>
              <button className="modal-close" onClick={requestCloseSessionModal}>✕</button>
            </div>
            <div style={{ overflow: 'auto', flex: 1 }}>
              <SessionForm
                session={currentSession}
                defaultPayer={appSettings.defaultPayer}
                players={players}
                expenseTypes={expenseTypes}
                combos={combos}
                onAddPlayerName={handleAddPlayerName}
                onAddExpenseType={handleAddExpenseType}
                onSave={handleSaveSession}
                onCancel={requestCloseSessionModal}
                onDirtyChange={setIsSessionFormDirty}
              />
            </div>
          </div>
        </div>
      )}
      <ToastContainer position="top-right" autoClose={2200} newestOnTop closeOnClick pauseOnHover theme={theme === 'dark' ? 'dark' : theme === 'light' ? 'light' : 'colored'} />
    </div>
  )
}
