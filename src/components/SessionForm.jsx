import { useEffect, useId, useMemo, useState, useCallback, useRef, Fragment } from 'react'
import { createPortal } from 'react-dom'
import { useModalClose, isSameData } from '../hooks/useModalClose'
import { Calendar } from 'lucide-react'
import { PLAYERS, DEFAULT_PAYER, formatMoney, calculateTotals, getEntryLabel, sortExpenseTypes, sortPlayerNames, shouldResetPeopleSelection } from '../constants'
import PlayerAvatar from './PlayerAvatar'
import QuickBatchForm from './QuickBatchForm'

function PeoplePicker({ selected, onToggle, players = [], combos = [], onAddName, customName, onCustomNameChange, badmintonPlayers = [] }) {
  const sortedPlayers = useMemo(() => players.slice().sort((a, b) => a.name.localeCompare(b.name, 'vi', { sensitivity: 'base' })), [players])
  const targetBadmintonPlayers = useMemo(() => {
    if (badmintonPlayers && badmintonPlayers.length > 0) return badmintonPlayers
    return sortedPlayers.map((p) => p.id)
  }, [badmintonPlayers, sortedPlayers])

  const isBadmintonActive = useMemo(() => {
    return targetBadmintonPlayers.length > 0 &&
      targetBadmintonPlayers.every((id) => selected.includes(id)) &&
      selected.every((id) => targetBadmintonPlayers.includes(id))
  }, [targetBadmintonPlayers, selected])

  const handleBadmintonToggle = () => {
    onToggle(isBadmintonActive ? [] : [...targetBadmintonPlayers])
  }
  const [isNameDropdownOpen, setIsNameDropdownOpen] = useState(false)
  const [highlightedNameIndex, setHighlightedNameIndex] = useState(0)
  const customInputRef = useRef(null)
  const displayPlayers = useMemo(() => {
    const ids = new Set(sortedPlayers.map((p) => p.id))
    // include selected ids that may not be in players list
    const extras = selected.filter((id) => !ids.has(id)).map((id) => ({ id, name: id }))
    return [...sortedPlayers, ...extras]
  }, [sortedPlayers, selected])

  // Sort combo members alphabetically by name
  const sortedCombos = useMemo(() => {
    return (combos || []).map((combo) => ({
      ...combo,
      members: (combo.members || [])
        .slice()
        .sort((a, b) => {
          const nameA = (players.find((p) => p.id === a)?.name) || String(a)
          const nameB = (players.find((p) => p.id === b)?.name) || String(b)
          return nameA.localeCompare(nameB, 'vi', { sensitivity: 'base' })
        })
    }))
  }, [combos, players])

  const allSelected = sortedPlayers.length > 0 && sortedPlayers.every((p) => selected.includes(p.id))
  const customQuery = String(customName || '').trim()
  const customQueryLower = customQuery.toLowerCase()

  const matchingPlayers = useMemo(() => {
    if (!customQuery) return sortedPlayers
    return sortedPlayers.filter((player) => {
      const haystack = `${player.name || ''} ${player.id || ''}`.toLowerCase()
      return haystack.includes(customQueryLower)
    })
  }, [customQuery, customQueryLower, sortedPlayers])

  const exactMatchedPlayer = useMemo(() => {
    if (!customQuery) return null
    return sortedPlayers.find((player) => player.name.trim().toLowerCase() === customQueryLower) || null
  }, [customQuery, customQueryLower, sortedPlayers])

  useEffect(() => {
    setHighlightedNameIndex(0)
  }, [customQuery, isNameDropdownOpen])

  const selectPlayerId = useCallback((playerId) => {
    if (!playerId) return
    const next = selected.includes(playerId)
      ? selected.filter((id) => id !== playerId)
      : [...selected, playerId]
    onToggle(next)
  }, [onToggle, selected])

  const addOrSelectCustomName = useCallback(async (value) => {
    const raw = String(value || '').trim()
    if (!raw) return

    const existing = sortedPlayers.find((player) => player.name.trim().toLowerCase() === raw.toLowerCase())
    const resolvedId = existing?.id || (await Promise.resolve(onAddName?.(raw)))
    const playerId = typeof resolvedId === 'object' && resolvedId ? resolvedId.id : resolvedId

    if (!playerId) return

    const next = selected.includes(playerId) ? selected : [...selected, playerId]
    onToggle(next)
    onCustomNameChange?.('')
    setIsNameDropdownOpen(false)
    setHighlightedNameIndex(0)
    customInputRef.current?.focus()
  }, [onAddName, onCustomNameChange, onToggle, selected, sortedPlayers])

  const handleNameKeyDown = async (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      if (matchingPlayers.length > 0) {
        const chosen = matchingPlayers[highlightedNameIndex] || matchingPlayers[0]
        if (chosen) {
          selectPlayerId(chosen.id)
          onCustomNameChange?.('')
          setIsNameDropdownOpen(false)
          setHighlightedNameIndex(0)
        }
        return
      }
      await addOrSelectCustomName(customQuery)
      return
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setIsNameDropdownOpen(true)
      setHighlightedNameIndex((index) => Math.min(index + 1, Math.max(matchingPlayers.length - 1, 0)))
      return
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault()
      setIsNameDropdownOpen(true)
      setHighlightedNameIndex((index) => Math.max(index - 1, 0))
    }
  }

  const resolveMemberId = (value) => {
    const raw = String(value || '').trim()
    if (!raw) return null
    const byId = players.find((p) => String(p.id) === raw)
    if (byId) return byId.id
    const byName = players.find((p) => p.name === raw)
    if (byName) return byName.id
    // Fallback: if not found by id or name, return raw (it might be a valid id not in players list yet)
    return raw
  }

  const comboMemberIds = (combo) => (combo.members || []).map(resolveMemberId).filter(Boolean)

  const isComboActive = (combo) => {
    const memberIds = comboMemberIds(combo)
    return memberIds.length > 0 && memberIds.every((m) => selected.includes(m)) && selected.every((s) => memberIds.includes(s))
  }

  const handleCombo = (combo) => {
    const memberIds = comboMemberIds(combo)
    onToggle(isComboActive(combo) ? [] : [...memberIds])
  }

  return (
    <div>
      <div className="form-group" style={{ marginBottom: '10px', position: 'relative' }}>
        <div style={{display: 'flex', alignItems: 'center', gap: 10}}>
          <label>Thêm người chơi:</label>
          <div style={{ position: 'relative', flex: 1 }}>
            <input
              ref={customInputRef}
              type="text"
              value={customName}
              placeholder="Nhập tên để thêm hoặc tìm nhanh..."
              onChange={(e) => {
                onCustomNameChange?.(e.target.value)
                setIsNameDropdownOpen(true)
              }}
              onClick={() => setIsNameDropdownOpen(true)}
              onFocus={() => setIsNameDropdownOpen(true)}
              onKeyDown={handleNameKeyDown}
              onBlur={() => setTimeout(() => setIsNameDropdownOpen(false), 120)}
              style={{ paddingRight: '92px' }}
            />
          </div>
        </div>

        {isNameDropdownOpen && (customQuery || matchingPlayers.length > 0) && (
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: 'calc(100% + 4px)',
              zIndex: 30,
              background: 'var(--card-bg)',
              border: '1px solid var(--border)',
              borderRadius: '8px',
              boxShadow: 'var(--shadow-lg)',
              maxHeight: '240px',
              overflow: 'auto',
            }}
          >
            {(customQuery ? matchingPlayers.slice(0, 8) : matchingPlayers).map((player, index) => (
              <button
                key={player.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  selectPlayerId(player.id)
                  onCustomNameChange?.('')
                  setIsNameDropdownOpen(false)
                  setHighlightedNameIndex(0)
                }}
                onMouseEnter={() => setHighlightedNameIndex(index)}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 10px',
                  border: 'none',
                  background: highlightedNameIndex === index ? 'rgba(255, 147, 46, 0.12)' : 'transparent',
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                <span style={{ fontSize: 14, width: 18, textAlign: 'center' }}>👤</span>
                <span>{player.name}</span>
                {selected.includes(player.id) && (
                  <span style={{ marginLeft: 'auto', color: 'var(--success)', fontSize: 12, fontWeight: 700 }}>✓</span>
                )}
              </button>
            ))}

            {customQuery && !exactMatchedPlayer && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => addOrSelectCustomName(customQuery)}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 10px',
                  border: 'none',
                  borderTop: '1px solid var(--border)',
                  background: 'transparent',
                  textAlign: 'left',
                  cursor: 'pointer',
                  fontWeight: 600,
                }}
              >
                <span style={{ fontSize: 14, width: 18, textAlign: 'center' }}>＋</span>
                <span>Thêm "{customQuery}"</span>
              </button>
            )}
          </div>
        )}
      </div>

      <div className="select-actions">
        <button
          type="button"
          className={`btn btn-sm ${isBadmintonActive ? 'btn-primary' : 'btn-outline'}`}
          onClick={handleBadmintonToggle}
        >
          🏸 Tham gia chơi cầu
        </button>
        {(sortedCombos || []).map((combo) => (
          <button
            key={combo.label}
            type="button"
            className={`btn btn-sm ${isComboActive(combo) ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => handleCombo(combo)}
          >
            {combo.emoji} {combo.label}
          </button>
        ))}
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => {
            const next = allSelected ? [] : sortedPlayers.map((p) => p.id)
            onToggle(next)
          }}
        >
          {allSelected ? 'Bỏ tất cả' : 'Tất cả'}
        </button>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => onToggle([])}
          disabled={selected.length === 0}
          style={{ opacity: selected.length === 0 ? 0.5 : 1 }}
        >
          Clear
        </button>
        <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', alignSelf: 'center' }}>
          {selected.length} người
        </span>
      </div>
      
      <div
        className="people-picker"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
        }}
      >
        {displayPlayers.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`people-chip ${selected.includes(p.id) ? 'selected' : ''}`}
            onClick={() => {
              selectPlayerId(p.id)
            }}
            style={{ display: 'flex', alignItems: 'center', gap: 8 }}
          >
            <PlayerAvatar player={p} size={24} />
            <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
          </button>
        ))}
      </div>
    </div>
  )
}


function ExpenseTypePicker({ value, expenseTypes = [], onSelect }) {
  const sortedTypes = useMemo(() => sortExpenseTypes(expenseTypes), [expenseTypes])
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState(0)

  const selectedType = useMemo(
    () => sortedTypes.find((t) => t.value === value) || null,
    [sortedTypes, value]
  )

  const inputRef = useRef(null)

  useEffect(() => {
    setQuery(selectedType ? selectedType.label : '')
  }, [selectedType])

  useEffect(() => {
    setHighlightedIndex(0)
  }, [query, open])

  const filteredTypes = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return sortedTypes
    return sortedTypes.filter((t) => {
      const haystack = `${t.label || ''} ${t.value || ''}`.toLowerCase()
      return haystack.includes(q)
    })
  }, [query, sortedTypes])

  const chooseType = (type) => {
    onSelect(type.value)
    setQuery(type.label)
    setOpen(false)
    setHighlightedIndex(0)
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      if (filteredTypes.length > 0) chooseType(filteredTypes[highlightedIndex] || filteredTypes[0])
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setHighlightedIndex((index) => Math.min(index + 1, filteredTypes.length - 1))
      return
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      setOpen(true)
      setHighlightedIndex((index) => Math.max(index - 1, 0))
    }
  }

  return (
    <div style={{ position: 'relative' }}>
      <div style={{ position: 'relative' }}>
        {selectedType && (
          <span
            style={{
              position: 'absolute',
              left: 10,
              top: '50%',
              transform: 'translateY(-50%)',
              zIndex: 2,
              pointerEvents: 'none',
              fontSize: 18,
            }}
          >
            {selectedType.emoji || '🧾'}
          </span>
        )}
      <input
        ref={inputRef}
        type="text"
        value={query}
        placeholder="Nhập tên chi phí..."
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        style={{ paddingLeft: selectedType ? '38px' : undefined, paddingRight: '34px' }}
      />
        {selectedType && (
          <button
            type="button"
            aria-label="Clear expense"
            onClick={(e) => {
              e.stopPropagation()
              onSelect('')
              setQuery('')
              setHighlightedIndex(0)
              setOpen(true)
              inputRef.current?.focus()
            }}
            style={{
              position: 'absolute',
              right: 8,
              top: '50%',
              transform: 'translateY(-50%)',
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              fontSize: 14,
              zIndex: 3,
              padding: '2px 6px'
            }}
          >
            ×
          </button>
        )}
      </div>

      {open && filteredTypes.length > 0 && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            zIndex: 20,
            background: 'var(--card-bg)',
            border: '1px solid var(--border)',
            borderRadius: '8px',
            boxShadow: 'var(--shadow-lg)',
            maxHeight: '220px',
            overflow: 'auto',
          }}
        >
          {filteredTypes.slice(0, 8).map((t) => (
            <button
              key={t.value}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => chooseType(t)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '8px 10px',
                border: 'none',
                background: filteredTypes[highlightedIndex]?.value === t.value ? 'rgba(255, 147, 46, 0.12)' : 'transparent',
                textAlign: 'left',
                cursor: 'pointer',
              }}
              onMouseEnter={() => setHighlightedIndex(filteredTypes.findIndex((item) => item.value === t.value))}
            >
              <span style={{ fontSize: 18, width: 24, textAlign: 'center' }}>{t.emoji || '🧾'}</span>
              <span>{t.label}</span>
              {t.value === value && (
                <span style={{ marginLeft: 'auto', color: 'var(--success)', fontSize: 12, fontWeight: 700 }}>✓</span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function PayerPicker({ value, players = [], onSelect }) {
  const sortedPlayers = useMemo(
    () => players.slice().sort((a, b) => a.name.localeCompare(b.name, 'vi', { sensitivity: 'base' })),
    [players]
  )
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState(0)

  const selectedPlayer = useMemo(
    () => sortedPlayers.find((p) => p.id === value) || null,
    [sortedPlayers, value]
  )

  const inputRef = useRef(null)

  useEffect(() => {
    setQuery(selectedPlayer ? selectedPlayer.name : '')
  }, [selectedPlayer])

  useEffect(() => {
    setHighlightedIndex(0)
  }, [query, open])

  const filteredPlayers = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return sortedPlayers
    return sortedPlayers.filter((player) => {
      const haystack = `${player.name || ''} ${player.id || ''}`.toLowerCase()
      return haystack.includes(q)
    })
  }, [query, sortedPlayers])

  const choosePlayer = (player) => {
    onSelect(player.id)
    setQuery(player.name)
    setOpen(false)
    setHighlightedIndex(0)
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      if (filteredPlayers.length > 0) choosePlayer(filteredPlayers[highlightedIndex] || filteredPlayers[0])
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setHighlightedIndex((index) => Math.min(index + 1, filteredPlayers.length - 1))
      return
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      setOpen(true)
      setHighlightedIndex((index) => Math.max(index - 1, 0))
    }
  }

  return (
    <div style={{ position: 'relative' }}>
      <input
        ref={inputRef}
        type="text"
        value={query}
        placeholder="Chọn người trả..."
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        style={{ paddingRight: '34px' }}
      />

      {selectedPlayer && (
        <button
          type="button"
          aria-label="Clear payer"
          onClick={(e) => {
            e.stopPropagation()
            onSelect('')
            setQuery('')
            setHighlightedIndex(0)
            setOpen(true)
            inputRef.current?.focus()
          }}
          style={{
            position: 'absolute',
            right: 8,
            top: '50%',
            transform: 'translateY(-50%)',
            border: 'none',
            background: 'transparent',
            cursor: 'pointer',
            fontSize: 14,
            zIndex: 3,
            padding: '2px 6px'
          }}
        >
          ×
        </button>
      )}

      {open && filteredPlayers.length > 0 && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            zIndex: 20,
            background: 'var(--card-bg)',
            border: '1px solid var(--border)',
            borderRadius: '8px',
            boxShadow: 'var(--shadow-lg)',
            maxHeight: '220px',
            overflow: 'auto',
          }}
        >
          {filteredPlayers.map((player) => (
            <button
              key={player.id}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choosePlayer(player)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '8px 10px',
                border: 'none',
                background: filteredPlayers[highlightedIndex]?.id === player.id ? 'rgba(255, 147, 46, 0.12)' : 'transparent',
                textAlign: 'left',
                cursor: 'pointer',
              }}
              onMouseEnter={() => setHighlightedIndex(filteredPlayers.findIndex((item) => item.id === player.id))}
            >
              <span style={{ fontSize: 14, width: 18, textAlign: 'center' }}>👤</span>
              <span>{player.name}</span>
              {player.id === value && (
                <span style={{ marginLeft: 'auto', color: 'var(--success)', fontSize: 12, fontWeight: 700 }}>✓</span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}


function EntryForm({ onAdd, lastPeople, lastPayer, lastType, players = [], names = [], expenseTypes, combos = [], badmintonPlayers = [], onAddName, onAddExpenseType, onAdded, onDirtyChange }) {
  const [type, setType] = useState(lastType)
  const [hours, setHours] = useState(type === 'san' ? '2' : '')
  const [amount, setAmount] = useState(type === 'san' ? 240 : '')
  const [note, setNote] = useState('')
  const [people, setPeople] = useState(lastPeople)
  const [amounts, setAmounts] = useState([])
  const [useDetailedAmounts, setUseDetailedAmounts] = useState(false)
  const [payer, setPayer] = useState(lastPayer)
  const [customName, setCustomName] = useState('')
  const sortedTypes = useMemo(() => sortExpenseTypes(expenseTypes), [expenseTypes])

  const formSnapshot = { type, hours: String(hours), amount: String(amount), note, people, amounts, useDetailedAmounts, payer }
  const initialSnapshotRef = useRef(formSnapshot)
  const isDirty = !isSameData(formSnapshot, initialSnapshotRef.current) || Boolean(customName.trim())
  useEffect(() => {
    if (onDirtyChange) onDirtyChange(isDirty)
  }, [isDirty, onDirtyChange])
  useEffect(() => () => onDirtyChange && onDirtyChange(false), [onDirtyChange])

  const handleSubmit = (e) => {
    e.preventDefault()
    const numAmount = Number(amount)
    const numHours = Number(hours)
    if (numAmount <= 0 || people.length === 0) return
    if (type === 'san' && numHours <= 0) return

    onAdd({
      id: crypto.randomUUID(),
      type,
      amount: numAmount,
      hours: type === 'san' ? numHours : undefined,
      note: note.trim(),
      payer,
      people: [...people],
      amounts: useDetailedAmounts && amounts.length === people.length ? amounts : undefined,
      useDetailedAmounts: useDetailedAmounts && people.length > 0,
    })

    setHours(type === 'san' ? '2' : '')
    setAmount(type === 'san' ? 240 : '')
    setNote('')
    setPayer(lastPayer)
    setCustomName('')
    setPeople(shouldResetPeopleSelection(type) ? [] : people)
    setAmounts([])
    setUseDetailedAmounts(false)
  }



  return (
    <form onSubmit={handleSubmit}>
      <div className="form-row">
        <div className="form-group" style={{ flex: '0 0 auto', minWidth: '150px' }}>
          <label>Loại chi phí</label>
          <ExpenseTypePicker
            value={type}
            expenseTypes={sortedTypes}
            onSelect={(newType) => {
            setType(newType)
            if (newType === 'san') {
              setHours('2')
              setAmount('240')
            } else {
              setHours('') 
              setAmount('')
            }
            
            if (shouldResetPeopleSelection(newType)) {
              setPeople([])
            } else if (people.length === 0 && lastPeople.length > 0) {
              setPeople(lastPeople)
            }
            }}
          />
        </div>
        <div className="form-group" style={{ flex: '0 0 auto', minWidth: '140px' }}>
          <label>Số tiền (nghìn đồng)</label>
          <input
            type="number"
            min="1"
            step="1"
            placeholder="VD: 240"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        {type === 'san' && (
          <>
            <div className="form-group" style={{ flex: '0 0 auto', minWidth: '120px' }}>
              <label>Số giờ</label>
              <input
                type="number"
                min="0.5"
                step="0.5"
                placeholder="VD: 2"
                value={hours ?? 2}
                onChange={(e) => setHours(e.target.value)}
              />
            </div>
        
          </>
        )}
        <div className="form-group" style={{ flex: '1 1 auto', minWidth: '140px' }}>
          <label>Ghi chú (tuỳ chọn)</label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </div>



      <div className="form-row" style={{ alignItems: 'flex-start' }}>
        <div className="form-group" style={{ flex: '0 0 220px' }}>
          <label>Người chi trả</label>
          <PayerPicker value={payer} players={players} onSelect={setPayer} />
        </div>

        {type && (
          <div className="form-group" style={{ flex: '1 1 auto', minWidth: '280px' }}>
            <div style={{ display: 'flex',  lignItems: 'center', justifyContent: 'flex-end', gap: '8px', marginBottom: '6px' }}>
              <button
                type="button"
                className={`btn btn-sm ${useDetailedAmounts ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setUseDetailedAmounts((value) => !value)}
                style={{ minWidth: '120px', marginBottom: 0 }}
              >
                {useDetailedAmounts ? 'Đang bật' : 'Bật tính chi tiết'}
              </button>
            </div>
            {useDetailedAmounts && (
              <div style={{ background: 'var(--card-bg)' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
                  {people.map((personId, index) => {
                    const personLabel = players.find((p) => p.id === personId)?.name || personId
                    const currentValue = amounts[index] ?? ''
                    return (
                      <div key={personId} style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                        <span style={{ minWidth: '70px', fontSize: '0.85rem', whiteSpace: 'nowrap' }}>{personLabel}</span>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          placeholder="0"
                          value={currentValue}
                          style={{ width: '200px', maxWidth: '200px' }}
                          onChange={(e) => {
                            const next = [...amounts]
                            next[index] = e.target.value
                            setAmounts(next)
                          }}
                        />
                      </div>
                    )
                  })}
                </div>
                {people.length === 0 && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '8px' }}>
                    Chọn người tham gia trước để nhập giá riêng cho từng người.
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div style={{ marginBottom: '12px' }}>
        <label style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--text-secondary)', marginBottom: '4px', display: 'block' }}>
          Người tham gia
        </label>
        <PeoplePicker 
          selected={people} 
          onToggle={setPeople} 
          players={players}
          combos={combos}
          onAddName={onAddName}
          customName={customName}
          onCustomNameChange={setCustomName}
          badmintonPlayers={badmintonPlayers}
        />
      </div>

      <button
        type="submit"
        className="btn btn-primary"
        disabled={!amount || Number(amount) <= 0 || people.length === 0 || (type === 'san' && (!hours || Number(hours) <= 0))}
        style={{ opacity: (!amount || Number(amount) <= 0 || people.length === 0 || (type === 'san' && (!hours || Number(hours) <= 0))) ? 0.5 : 1 }}
      >
        Thêm khoản chi
        {amount && people.length > 0 && (
          <span style={{ opacity: 0.8, fontSize: '0.8rem' }}>
            ({formatMoney(Math.round(Number(amount) * 1000 / people.length))}/người)
          </span>
        )}
      </button>
    </form>
  )
}

function EditEntryForm({ entry, players = [], expenseTypes, combos = [], badmintonPlayers = [], onAddName, onSave, onCancel, onDirtyChange }) {
  const [type, setType] = useState(entry.type)
  const [hours, setHours] = useState(entry.hours ? String(entry.hours) : '')
  const [amount, setAmount] = useState(String(entry.amount))
  const [note, setNote] = useState(entry.note || '')
  const [payer, setPayer] = useState(entry.payer)
  const [people, setPeople] = useState(entry.people)
  const [amounts, setAmounts] = useState(Array.isArray(entry.amounts) ? entry.amounts : [])
  const [useDetailedAmounts, setUseDetailedAmounts] = useState(Boolean(entry.useDetailedAmounts))
  const [customName, setCustomName] = useState('')
  const sortedTypes = useMemo(() => sortExpenseTypes(expenseTypes), [expenseTypes])

  useEffect(() => {
    setType(entry.type)
    setHours(entry.hours ? String(entry.hours) : '')
    setAmount(String(entry.amount))
    setNote(entry.note || '')
    setPayer(entry.payer)
    setPeople(entry.people)
    setAmounts(Array.isArray(entry.amounts) ? entry.amounts : [])
    setUseDetailedAmounts(Boolean(entry.useDetailedAmounts))
    setCustomName('')
  }, [entry])

  const isDirty = !isSameData(
    { type, hours, amount, note: note || '', payer, people, amounts, useDetailedAmounts },
    {
      type: entry.type,
      hours: entry.hours ? String(entry.hours) : '',
      amount: String(entry.amount),
      note: entry.note || '',
      payer: entry.payer,
      people: entry.people,
      amounts: Array.isArray(entry.amounts) ? entry.amounts : [],
      useDetailedAmounts: Boolean(entry.useDetailedAmounts),
    }
  ) || Boolean(customName.trim())
  useEffect(() => {
    if (onDirtyChange) onDirtyChange(isDirty)
  }, [isDirty, onDirtyChange])
  useEffect(() => () => onDirtyChange && onDirtyChange(false), [onDirtyChange])

  const handleSubmit = (e) => {
    e.preventDefault()
    const numAmount = Number(amount)
    const numHours = Number(hours)
    if (numAmount <= 0 || people.length === 0) return
    if (type === 'san' && numHours <= 0) return

    onSave({
      ...entry,
      type,
      amount: numAmount,
      hours: type === 'san' ? numHours : undefined,
      
      note: note.trim(),
      payer,
      people: [...people],
      amounts: useDetailedAmounts && amounts.length === people.length ? amounts : undefined,
      useDetailedAmounts: useDetailedAmounts && people.length > 0,
    })
  }

  return (
    <form onSubmit={handleSubmit}>
      <div className="form-row">
        <div className="form-group" style={{ flex: '0 0 auto', minWidth: '150px' }}>
          <label>Loại chi phí</label>
          <ExpenseTypePicker
            value={type}
            expenseTypes={sortedTypes}
            onSelect={(newType) => {
            setType(newType)
            if (shouldResetPeopleSelection(newType)) {
              setPeople([])
            }
            }}
          />
        </div>
        <div className="form-group" style={{ flex: '0 0 auto', minWidth: '140px' }}>
          <label>Số tiền (nghìn đồng)</label>
          <input
            type="number"
            min="1"
            step="1"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        {type === 'san' && (
          <div className="form-group" style={{ flex: '0 0 auto', minWidth: '120px' }}>
            <label>Số giờ</label>
            <input
              type="number"
              min="0.5"
              step="0.5"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
            />
          </div>
        )}
        <div className="form-group" style={{ flex: '1 1 auto', minWidth: '140px' }}>
          <label>Ghi chú (tuỳ chọn)</label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </div>

      <div className="form-row" style={{ alignItems: 'flex-start' }}>
        <div className="form-group" style={{ flex: '0 0 auto', minWidth: '150px' }}>
          <label>Người trả</label>
          <PayerPicker value={payer} players={players} onSelect={setPayer} />
        </div>

        {type && (
          <div className="form-group" style={{ flex: '1 1 auto', minWidth: '280px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '6px' }}>
              <button
                type="button"
                className={`btn btn-sm ${useDetailedAmounts ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setUseDetailedAmounts((value) => !value)}
                style={{ minWidth: '120px' }}
              >
                {useDetailedAmounts ? 'Đang bật' : 'Bật tính chi tiết'}
              </button>
            </div>
            {useDetailedAmounts && (
              <div style={{ background: 'var(--card-bg)' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
                  {people.map((personId, index) => {
                    const personLabel = players.find((p) => p.id === personId)?.name || personId
                    const currentValue = amounts[index] ?? ''
                    return (
                      <div key={personId} style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                        <span style={{ minWidth: '70px', fontSize: '0.85rem', whiteSpace: 'nowrap' }}>{personLabel}</span>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          placeholder="0"
                          value={currentValue}
                          style={{ width: '200px', maxWidth: '200px' }}
                          onChange={(e) => {
                            const next = [...amounts]
                            next[index] = e.target.value
                            setAmounts(next)
                          }}
                        />
                      </div>
                    )
                  })}
                </div>
                {people.length === 0 && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '8px' }}>
                    Chọn người tham gia trước để nhập giá riêng cho từng người.
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div style={{ marginBottom: '12px' }}>
        <label style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--text-secondary)', marginBottom: '4px', display: 'block' }}>
          Người tham gia
        </label>
        <PeoplePicker selected={people} onToggle={setPeople} players={players} combos={combos} onAddName={onAddName} customName={customName} onCustomNameChange={setCustomName} badmintonPlayers={badmintonPlayers} />
      </div>

      <div className="actions-bar">
        <button type="button" className="btn btn-outline btn-surface-strong" onClick={onCancel}>
          Hủy
        </button>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={!amount || Number(amount) <= 0 || people.length === 0 || (type === 'san' && (!hours || Number(hours) <= 0))}
          style={{ opacity: (!amount || Number(amount) <= 0 || people.length === 0 || (type === 'san' && (!hours || Number(hours) <= 0))) ? 0.5 : 1 }}
        >
          ✓ Lưu thay đổi
        </button>
      </div>
    </form>
  )
}

function formatDisplayDate(iso) {
  if (!iso) return ''
  try {
    const [y, m, d] = String(iso).split('-')
    if (!d || !m || !y) return iso
    return `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`
  } catch (e) {
    return iso
  }
}

function DateField({ id, value, onChange }) {
  const inputRef = useRef(null)
  const wrapperRef = useRef(null)
  const popoverRef = useRef(null)
  const [open, setOpen] = useState(false)
  const [viewYear, setViewYear] = useState(() => (value ? Number(String(value).slice(0, 4)) : new Date().getFullYear()))
  const [viewMonth, setViewMonth] = useState(() => (value ? Number(String(value).slice(5, 7)) - 1 : new Date().getMonth()))
  const [showMonthModal, setShowMonthModal] = useState(false)
  const [showYearModal, setShowYearModal] = useState(false)

  const getPopoverPos = useCallback(() => {
    if (!wrapperRef.current) return { top: 0, left: 0 }
    const rect = wrapperRef.current.getBoundingClientRect()
    const popoverWidth = 320
    const vw = window.innerWidth || document.documentElement.clientWidth || 360
    let left = rect.left
    if (left + popoverWidth > vw - 12) {
      left = Math.max(12, vw - popoverWidth - 12)
    }
    const popoverHeight = 360
    let top = rect.bottom + 6
    if (top + popoverHeight > window.innerHeight && rect.top - popoverHeight - 6 > 0) {
      top = rect.top - popoverHeight - 6
    }
    return { top, left }
  }, [])

  const [popoverPos, setPopoverPos] = useState({ top: 0, left: 0 })

  const updatePosition = useCallback(() => {
    setPopoverPos(getPopoverPos())
  }, [getPopoverPos])

  const toggleOpen = () => {
    setOpen((prev) => {
      const next = !prev
      if (next) {
        setPopoverPos(getPopoverPos())
      }
      return next
    })
  }

  useEffect(() => {
    if (value && /^\d{4}-\d{2}-\d{2}$/.test(String(value))) {
      setViewYear(Number(String(value).slice(0, 4)))
      setViewMonth(Number(String(value).slice(5, 7)) - 1)
    }
  }, [value])

  useEffect(() => {
    if (!open) return
    updatePosition()
    window.addEventListener('scroll', updatePosition, true)
    window.addEventListener('resize', updatePosition)
    return () => {
      window.removeEventListener('scroll', updatePosition, true)
      window.removeEventListener('resize', updatePosition)
    }
  }, [open, updatePosition])

  useEffect(() => {
    if (!open) return

    const onMouseDown = (e) => {
      if (wrapperRef.current && wrapperRef.current.contains(e.target)) return
      if (popoverRef.current && popoverRef.current.contains(e.target)) return
      if (e.target && e.target.closest && (e.target.closest('.cdp-month-modal') || e.target.closest('.cdp-year-modal'))) return
      setOpen(false)
    }

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault() // keep the surrounding modal open
        setOpen(false)
      }
    }

    document.addEventListener('mousedown', onMouseDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onMouseDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const changeMonth = (delta) => {
    let m = viewMonth + delta
    let y = viewYear
    if (m < 0) {
      m = 11
      y -= 1
    } else if (m > 11) {
      m = 0
      y += 1
    }
    setViewMonth(m)
    setViewYear(y)
  }

  const selectDay = (d) => {
    const mm = String(viewMonth + 1).padStart(2, '0')
    const dd = String(d).padStart(2, '0')
    const iso = `${viewYear}-${mm}-${dd}`
    onChange(iso)
    setOpen(false)
  }

  const selectToday = () => {
    const today = new Date()
    const y = today.getFullYear()
    const m = String(today.getMonth() + 1).padStart(2, '0')
    const d = String(today.getDate()).padStart(2, '0')
    onChange(`${y}-${m}-${d}`)
    setViewYear(y)
    setViewMonth(today.getMonth())
    setOpen(false)
  }

  const buildDays = (y, m) => {
    const first = new Date(y, m, 1)
    const firstWeekday = (first.getDay() + 6) % 7
    const daysInMonth = new Date(y, m + 1, 0).getDate()
    const cells = []
    for (let i = 0; i < firstWeekday; i++) cells.push(null)
    for (let d = 1; d <= daysInMonth; d++) cells.push(d)
    while (cells.length % 7 !== 0) cells.push(null)
    const weeks = []
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
    return weeks
  }

  const weeks = buildDays(viewYear, viewMonth)

  const monthNames = [
    'Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6',
    'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12'
  ]

  return (
    <div className="form-group" style={{ position: 'relative', display: 'inline-block' }} ref={wrapperRef}>
      <label
        htmlFor={id}
        style={{ display: 'block', cursor: 'pointer', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}
        onClick={(e) => {
          e.preventDefault()
          toggleOpen()
        }}
      >
        Ngày đánh
      </label>
      <div
        onClick={toggleOpen}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            toggleOpen()
          }
        }}
        className="date-picker-trigger"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '10px',
          padding: '10px 14px',
          borderRadius: 'var(--radius)',
          border: open ? '1.5px solid var(--color-court-green)' : '1.5px solid var(--border)',
          background: 'var(--card-bg)',
          minWidth: '170px',
          cursor: 'pointer',
          position: 'relative',
          boxShadow: open ? '0 0 0 3px rgba(22, 163, 74, 0.15)' : 'var(--shadow)',
          transition: 'all 0.2s ease',
          userSelect: 'none'
        }}
      >
        <span style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--text)' }}>
          {formatDisplayDate(value) || 'Chọn ngày'}
        </span>
        <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', color: 'var(--color-court-green)' }}>
          <Calendar size={18} />
        </span>

        <input
          ref={inputRef}
          id={id}
          type="date"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          style={{
            position: 'absolute',
            opacity: 0,
            pointerEvents: 'none',
            width: 0,
            height: 0,
          }}
          aria-label="Chọn ngày đánh"
          tabIndex={-1}
        />
      </div>

      {open && createPortal(
        <div
          ref={popoverRef}
          className="custom-datepicker-popover"
          role="dialog"
          aria-modal="true"
          style={{ top: `${popoverPos.top}px`, left: `${popoverPos.left}px` }}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="cdp-header">
            <button
              type="button"
              className="cdp-nav-button"
              onClick={(e) => {
                e.stopPropagation()
                changeMonth(-1)
              }}
              title="Tháng trước"
              aria-label="Tháng trước"
            >
              ‹
            </button>
            <div className="cdp-month-year">
              <button
                type="button"
                className="cdp-month-button"
                onClick={(e) => {
                  e.stopPropagation()
                  setShowMonthModal(true)
                }}
              >
                <strong>{monthNames[viewMonth]}</strong>
              </button>
              <button
                type="button"
                className="cdp-year-button"
                onClick={(e) => {
                  e.stopPropagation()
                  setShowYearModal(true)
                }}
              >
                <div className="cdp-year">{viewYear}</div>
              </button>
            </div>
            <button
              type="button"
              className="cdp-nav-button"
              onClick={(e) => {
                e.stopPropagation()
                changeMonth(1)
              }}
              title="Tháng sau"
              aria-label="Tháng sau"
            >
              ›
            </button>
          </div>

          <div className="cdp-weekdays">
            <div>T2</div>
            <div>T3</div>
            <div>T4</div>
            <div>T5</div>
            <div>T6</div>
            <div>T7</div>
            <div>CN</div>
          </div>

          <div className="cdp-grid">
            {weeks.map((week, wi) => (
              <div className="cdp-week" key={wi}>
                {week.map((d, di) => {
                  if (!d) {
                    return <div key={di} className="cdp-day empty" />
                  }
                  const todayStr = new Date().toISOString().slice(0, 10)
                  const cellStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
                  const isToday = todayStr === cellStr
                  const selected = value === cellStr
                  return (
                    <button
                      key={di}
                      type="button"
                      className={`cdp-day ${isToday ? 'today' : ''} ${selected ? 'selected' : ''}`}
                      onClick={() => selectDay(d)}
                    >
                      {d}
                    </button>
                  )
                })}
              </div>
            ))}
          </div>

          <div className="cdp-footer">
            <button
              type="button"
              className="cdp-today-button"
              onClick={(e) => {
                e.stopPropagation()
                selectToday()
              }}
            >
              Hôm nay
            </button>
            <button
              type="button"
              className="cdp-close-button"
              onClick={(e) => {
                e.stopPropagation()
                setOpen(false)
              }}
            >
              Đóng
            </button>
          </div>
        </div>,
        document.body
      )}

      {showMonthModal && createPortal(
        <div
          className="cdp-month-modal"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)',
            WebkitBackdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10005,
            padding: 16
          }}
          onClick={() => setShowMonthModal(false)}
        >
          <div
            className="card"
            style={{ width: '100%', maxWidth: '380px', padding: 18 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="card-title" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
              <span>📅 Chọn tháng</span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setShowMonthModal(false)}
              >
                ✕
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, padding: '4px 0' }}>
              {monthNames.map((m, idx) => (
                <button
                  key={m}
                  type="button"
                  className={`cdp-month-cell ${idx === viewMonth ? 'selected' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation()
                    setViewMonth(idx)
                    setShowMonthModal(false)
                  }}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>,
        document.body
      )}

      {showYearModal && createPortal(
        <div
          className="cdp-year-modal"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)',
            WebkitBackdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10005,
            padding: 16
          }}
          onClick={() => setShowYearModal(false)}
        >
          <div
            className="card"
            style={{ width: '100%', maxWidth: '320px', padding: 18 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="card-title" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
              <span>📅 Chọn năm</span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setShowYearModal(false)}
              >
                ✕
              </button>
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'center', padding: '12px 0' }}>
              <button
                type="button"
                className="cdp-nav-button"
                onClick={(e) => {
                  e.stopPropagation()
                  setViewYear((y) => y - 1)
                }}
              >
                -
              </button>
              <input
                type="number"
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value) || viewYear)}
                style={{ width: 110, textAlign: 'center', fontSize: '1.1rem', fontWeight: 700 }}
              />
              <button
                type="button"
                className="cdp-nav-button"
                onClick={(e) => {
                  e.stopPropagation()
                  setViewYear((y) => y + 1)
                }}
              >
                +
              </button>
            </div>
            <div style={{ textAlign: 'center', marginTop: 12 }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ width: '100%' }}
                onClick={() => setShowYearModal(false)}
              >
                Xong
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}

export default function SessionForm({ session, defaultPayer, players = [], expenseTypes, combos = [], onAddPlayerName, onAddExpenseType, onSave, onCancel, onDirtyChange }) {
  const [date, setDate] = useState(session.date || new Date().toISOString().split('T')[0])
  const dateInputId = useId()
  const [entries, setEntries] = useState(session.entries || [])
  const [editingEntry, setEditingEntry] = useState(null)
  const [isEntryModalOpen, setIsEntryModalOpen] = useState(false)
  const [isEntryFormDirty, setIsEntryFormDirty] = useState(false)
  const [isEditEntryFormDirty, setIsEditEntryFormDirty] = useState(false)

  // Unsaved-changes tracking for the session modal (reported up to App)
  const initialSessionRef = useRef({ date: session.date || '', entries: session.entries || [] })
  const isSessionDirty =
    date !== (initialSessionRef.current.date || date) || !isSameData(entries, initialSessionRef.current.entries)
  useEffect(() => {
    if (onDirtyChange) onDirtyChange(isSessionDirty)
  }, [isSessionDirty, onDirtyChange])

  // Nested modals: Escape closes only the top one, with a warning if its form was changed
  const requestCloseEntryModal = useModalClose({
    isOpen: isEntryModalOpen,
    isDirty: isEntryFormDirty,
    onClose: () => setIsEntryModalOpen(false),
  })
  const requestCloseEditEntry = useModalClose({
    isOpen: Boolean(editingEntry),
    isDirty: isEditEntryFormDirty,
    onClose: () => setEditingEntry(null),
  })
  const [showQuickBuilder, setShowQuickBuilder] = useState(() => (session.entries || []).length === 0)
  const [sessionCustomName, setSessionCustomName] = useState('')
  const [isPeopleExpanded, setIsPeopleExpanded] = useState(false)
  const [lastPeople, setLastPeople] = useState(() => {
    const existingCore = (session.entries || []).find((e) => ['san', 'cau', 'tra-da'].includes(e.type) && Array.isArray(e.people) && e.people.length > 0)
    if (existingCore) return existingCore.people
    const anyWithPeople = (session.entries || []).find((e) => Array.isArray(e.people) && e.people.length > 0)
    return anyWithPeople ? anyWithPeople.people : []
  })

  const resolvedDefaultPayerId = useMemo(() => {
    if (!defaultPayer) return ''
    const byId = (players || []).find((p) => p.id === defaultPayer)
    if (byId) return byId.id
    const byName = (players || []).find((p) => p.name === defaultPayer)
    if (byName) return byName.id
    return defaultPayer
  }, [defaultPayer, players])

  const [lastPayer, setLastPayer] = useState(() => {
    if (resolvedDefaultPayerId) return resolvedDefaultPayerId
    const found = (players || []).find((p) => p.name === DEFAULT_PAYER)
    return found ? found.id : DEFAULT_PAYER
  })

  // if defaultPayer or players load after mount, ensure lastPayer uses defaultPayer if available
  useEffect(() => {
    if (resolvedDefaultPayerId) {
      setLastPayer(resolvedDefaultPayerId)
      return
    }
    if (!players || players.length === 0) return
    const found = players.find((p) => p.name === DEFAULT_PAYER)
    if (found) {
      const currentIsValid = players.some((pl) => pl.id === lastPayer)
      if (!currentIsValid || lastPayer === DEFAULT_PAYER) {
        setLastPayer(found.id)
      }
    }
  }, [resolvedDefaultPayerId, players])
  const [lastType, setLastType] = useState('san')

  const badmintonPlayers = useMemo(() => {
    // Ưu tiên lấy danh sách người tham gia từ Tiền cầu ('cau')
    const cauEntry = (entries || []).find((e) => e.type === 'cau' && Array.isArray(e.people) && e.people.length > 0)
    if (cauEntry) return cauEntry.people

    // Nếu chưa có Tiền cầu, lấy từ Tiền sân ('san')
    const sanEntry = (entries || []).find((e) => e.type === 'san' && Array.isArray(e.people) && e.people.length > 0)
    if (sanEntry) return sanEntry.people

    return lastPeople
  }, [entries, lastPeople])

  const handleAddEntry = useCallback((entry) => {
    setLastPeople(entry.people)
    setLastPayer(entry.payer)
    setLastType(entry.type)
    setEntries((prev) => [...prev, entry])
  }, [])

  const handleUpdateEntry = useCallback((updated) => {
    setEntries((prev) => prev.map((e) => e.id === updated.id ? updated : e))
    setEditingEntry(null)
  }, [])

  const handleRemoveEntry = useCallback((id) => {
    setEntries((prev) => prev.filter((e) => e.id !== id))
  }, [])

  const handleSave = () => {
    if (entries.length === 0) return
    onSave({
      ...session,
      date,
      entries,
      createdAt: session.createdAt || new Date().toISOString(),
    })
  }

  const totals = calculateTotals(entries)
  const grandTotal = Object.values(totals).reduce((s, v) => s + v, 0)
  const idToName = useMemo(() => Object.fromEntries(players.map((p) => [p.id, p.name])), [players])
  // build ordered expense types present in this session (objects with emoji/label/value)
  const sessionExpenseTypes = useMemo(() => {
    const typeSet = new Set((entries || []).map(e => e.type))
    const arr = [...typeSet].map(t => {
      const found = expenseTypes?.find(et => et.value === t)
      return found || { value: t, label: t, emoji: '' }
    })
    return sortExpenseTypes(arr)
  }, [entries, expenseTypes])

  const perPlayerDetail = useMemo(() => {
    const detail = {}
    ;(entries || []).forEach((entry) => {
      const label = String(getEntryLabel(entry, expenseTypes) || entry.type)
      const people = entry.people || []
      const amounts = Array.isArray(entry.amounts) ? entry.amounts : []
      people.forEach((p, index) => {
        const name = idToName[p] || p
        const amountForPerson = amounts.length === people.length ? Number(amounts[index]) : (entry.amount || 0) / Math.max(people.length, 1)
        if (!detail[name]) detail[name] = { total: 0, types: {} }
        if (Number.isFinite(amountForPerson) && amountForPerson >= 0) {
          detail[name].total += amountForPerson
          detail[name].types[label] = (detail[name].types[label] || 0) + amountForPerson
        }
      })
    })
    return detail
  }, [entries, expenseTypes, idToName])
  const participantNames = useMemo(() => {
    return sortPlayerNames([...new Set(entries.flatMap((entry) => (entry.people || []).map((p) => idToName[p] || p)))])
  }, [entries, idToName])
  const playerColumns = useMemo(() => {
    return sortPlayerNames([...new Set(entries.flatMap((entry) => (entry.people || []).map((p) => idToName[p] || p)))])
  }, [entries, idToName])

  const sortedEntries = useMemo(() => {
    const orderMap = sortExpenseTypes(expenseTypes || []).reduce((m, t, i) => {
      m[t.value] = i
      return m
    }, {})

    return [...entries].sort((a, b) => {
      const ia = orderMap[a.type] ?? 9999
      const ib = orderMap[b.type] ?? 9999
      if (ia !== ib) return ia - ib
      return String(getEntryLabel(a, expenseTypes)).localeCompare(String(getEntryLabel(b, expenseTypes)), 'vi', { sensitivity: 'base' })
    })
  }, [entries, expenseTypes])

  const groupedEntries = useMemo(() => {
    const groups = {}
    sortedEntries.forEach((entry) => {
      if (!groups[entry.type]) {
        groups[entry.type] = []
      }
      groups[entry.type].push(entry)
    })
    return Object.entries(groups).map(([type, items]) => ({ type, items }))
  }, [sortedEntries])

  return (
    <div>
      <div className="card" style={{ marginBottom: '16px' }}>
        <div className="card-title" style={{ marginBottom: '10px' }}>📅 Thiết lập chung phiên đánh</div>
        <div className="form-row" style={{ alignItems: 'flex-start', marginBottom: '10px' }}>
          <div className="form-group" style={{ flex: '0 0 auto', minWidth: '170px' }}>
            <DateField id={dateInputId} value={date} onChange={setDate} />
          </div>
          <div className="form-group" style={{ flex: '0 0 220px' }}>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Người trả chính (mặc định)</label>
            <PayerPicker value={lastPayer} players={players} onSelect={setLastPayer} />
          </div>
        </div>

        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px', flexWrap: 'wrap', gap: '6px' }}>
            <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text)', margin: 0 }}>
              👥 Người tham gia buổi đánh ({lastPeople.length} người):
            </label>
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              {(combos || []).map((combo) => {
                const memberIds = (combo.members || []).map((m) => {
                  const p = players.find((pl) => pl.id === m || pl.name === m)
                  return p ? p.id : m
                })
                const isActive = memberIds.length > 0 && memberIds.every((id) => lastPeople.includes(id)) && lastPeople.every((id) => memberIds.includes(id))
                return (
                  <button
                    key={combo.label}
                    type="button"
                    className={`btn btn-sm ${isActive ? 'btn-primary' : 'btn-outline'}`}
                    style={{ padding: '2px 8px', fontSize: '0.75rem' }}
                    onClick={() => setLastPeople(isActive ? [] : [...memberIds])}
                  >
                    {combo.emoji} {combo.label}
                  </button>
                )
              })}
              <button
                type="button"
                className="btn btn-outline btn-sm"
                style={{ padding: '2px 8px', fontSize: '0.75rem' }}
                onClick={() => setIsPeopleExpanded((v) => !v)}
              >
                {isPeopleExpanded ? '▲ Thu gọn' : '✏️ Chọn chi tiết / Thêm mới'}
              </button>
            </div>
          </div>

          {isPeopleExpanded ? (
            <PeoplePicker
              selected={lastPeople}
              onToggle={setLastPeople}
              players={players}
              combos={combos}
              onAddName={onAddPlayerName}
              customName={sessionCustomName}
              onCustomNameChange={setSessionCustomName}
              badmintonPlayers={badmintonPlayers}
            />
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', padding: '8px 10px', background: 'var(--color-bg-app)', borderRadius: '8px', border: '1px solid var(--border)', minHeight: '38px', alignItems: 'center' }}>
              {lastPeople.length === 0 ? (
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Chưa chọn người tham gia nào. Vui lòng chọn Combo ở trên hoặc bấm "✏️ Chọn chi tiết".</span>
              ) : (
                lastPeople.map((id) => {
                  const playerObj = players.find((p) => p.id === id)
                  const name = playerObj ? playerObj.name : id
                  return (
                    <span
                      key={id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '2px 8px',
                        borderRadius: '6px',
                        background: 'var(--card-bg)',
                        border: '1px solid var(--border)',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        color: 'var(--primary)',
                      }}
                    >
                      <PlayerAvatar player={playerObj || { id, name }} size={16} />
                      <span>{name}</span>
                    </span>
                  )
                })
              )}
            </div>
          )}
        </div>
      </div>

      {showQuickBuilder && (
        <QuickBatchForm
          defaultPayer={lastPayer}
          defaultPeople={lastPeople}
          players={players}
          expenseTypes={expenseTypes}
          combos={combos}
          badmintonPlayers={badmintonPlayers}
          onApplyEntries={(batchEntries) => {
            setEntries((prev) => [...prev, ...batchEntries])
            setShowQuickBuilder(false)
          }}
        />
      )}

      <div className="card">
        <div className="card-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <span>📋 Danh sách chi phí ({entries.length} khoản)</span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className={`btn btn-sm ${showQuickBuilder ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setShowQuickBuilder((v) => !v)}
            >
              {showQuickBuilder ? '▲ Ẩn nhập nhanh' : '⚡ Nhập nhanh đồng loạt'}
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setIsEntryModalOpen(true)}>
              + Thêm lẻ khoản chi
            </button>
          </div>
        </div>
        
        <div className="table-wrap">
          <table className="result-table">
            <colgroup>
              <col style={{ width: '160px' }} />
              <col style={{ width: '120px' }} />
              <col style={{ width: '100px' }} />
              <col />
              <col style={{ width: '80px' }} />
            </colgroup>
            <thead>
              <tr>
                <th>Khoản</th>
                <th>Người trả</th>
                <th>Số tiền</th>
                <th>Người chơi</th>
                {/* <th>/người</th> */}
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>
                    Chưa có khoản chi nào.
                  </td>
                </tr>
              ) : (
                groupedEntries.map((group, groupIndex) => {
                  return (
                    <Fragment key={group.type}>
                      {group.items.map((entry, itemIndex) => {
                        const perPerson = entry.amount / entry.people.length
                        const isFirstInGroup = itemIndex === 0
                        const bgColor = groupIndex % 2 === 0 ? 'rgba(59, 130, 246, 0.15)' : 'rgba(255, 255, 255, 0.5)'
                        const borderTop = isFirstInGroup ? '1px solid rgba(59, 130, 246, 1)' : 'none'

                        return (
                          <tr
                            key={entry.id}
                            className="entry-editable-row"
                            style={{ backgroundColor: bgColor, borderTop }}
                          >
                            <td>
                              <span className={`type-badge ${entry.type}`}>
                                {getEntryLabel(entry, expenseTypes)}
                              </span>
                            </td>
                            <td style={{ whiteSpace: 'nowrap' }}>
                              {idToName[entry.payer] || entry.payer}
                            </td>
                            <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
                              {formatMoney(entry.amount * 1000)}
                            </td>
                            <td style={{ fontSize: '0.75rem', color: 'rgb(73, 101, 243)', minWidth: 0 }}>
                              <div
                                style={{
                                  display: 'grid',
                                  gridTemplateColumns: `repeat(${Math.max(playerColumns.length, 1)}, minmax(1px, 1fr))`,
                                  gap: '4px',
                                  width: '100%',
                                }}
                              >
                                {playerColumns.map((name) => {
                                  const playerObj = players.find((p) => p.name === name)
                                  const id = playerObj ? playerObj.id : null
                                  const active = id ? entry.people.includes(id) : entry.people.includes(name)
                                  return (
                                    <span
                                      key={name}
                                      style={{
                                        backgroundColor: active ? 'rgba(73, 101, 243, 0.2)' : 'transparent',
                                        padding: '1px 3px',
                                        borderRadius: '3px',
                                        fontWeight: 500,
                                        fontSize: '0.7rem',
                                        whiteSpace: 'nowrap',
                                        textAlign: 'center',
                                        minHeight: '18px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                      }}
                                    >
                                      {active ? name : ''}
                                    </span>
                                  )
                                })}
                              </div>
                            </td>
                            {/* <td style={{ whiteSpace: 'nowrap', color: 'var(--success)', fontWeight: 600, fontSize: '0.8rem' }}>
                              {formatMoney(Math.round(perPerson * 1000))}
                            </td> */}
                            <td>
                              <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                                <button
                                  className="btn btn-outline btn-sm"
                                  onClick={() => setEditingEntry(entry)}
                                >
                                  ✎
                                </button>
                                <button
                                  className="btn btn-danger btn-sm"
                                  onClick={() => handleRemoveEntry(entry.id)}
                                >
                                  ✕
                                </button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </Fragment>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="card-title">📊 Tạm tính</div>
        <table className="result-table">
          <thead>
            <tr>
              <th>Người chơi</th>
              <th>Loại chi phí</th>
              <th>Chia đều (/người)</th>
            </tr>
          </thead>
          <tbody>
            {entries.length === 0 ? (
              <tr>
                <td colSpan={3} style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>
                  Chưa có dữ liệu tạm tính.
                </td>
              </tr>
            ) : (
              (() => {
                const detail = {}
                entries.forEach((entry) => {
                  const label = String(getEntryLabel(entry, expenseTypes) || entry.type)
                  const people = entry.people || []
                  const amounts = Array.isArray(entry.amounts) ? entry.amounts : []
                  people.forEach((p, index) => {
                    const name = idToName[p] || p
                    const amountForPerson = amounts.length === people.length ? Number(amounts[index]) : (entry.amount || 0) / Math.max(people.length, 1)
                    if (!detail[name]) detail[name] = { total: 0, types: {} }
                    if (Number.isFinite(amountForPerson) && amountForPerson >= 0) {
                      detail[name].total += amountForPerson
                      detail[name].types[label] = (detail[name].types[label] || 0) + amountForPerson
                    }
                  })
                })

                const rows = Object.entries(detail).sort((a, b) => b[1].total - a[1].total).map(([name, data]) => (
                  <tr key={name}>
                    <td>{name}</td>
                    <td style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                      {Object.entries(data.types).map(([tLabel, amt]) => `${tLabel}: ${formatMoney(Math.round(amt * 1000))}`).join(', ')}
                    </td>
                    <td style={{ whiteSpace: 'nowrap', color: 'var(--success)', fontWeight: 600, fontSize: '0.9rem' }}>{formatMoney(Math.round(data.total * 1000))}</td>
                  </tr>
                ))

                return (
                  <>
                    {rows}
                    <tr className="result-total">
                      <td>Tổng cộng</td>
                      <td />
                      <td>{formatMoney(Math.round(grandTotal * 1000))}</td>
                    </tr>
                  </>
                )
              })()
            )}
          </tbody>
        </table>
      </div>

      {isEntryModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(2px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
            zIndex: 1000,
          }}
        >
          <div
            className="card"
            style={{
              width: '100%',
              maxWidth: '1024px',
              marginBottom: 0,
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.15)',
              maxHeight: '85vh',
              display: 'flex',
              flexDirection: 'column',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="card-title" style={{ justifyContent: 'space-between', flexShrink: 0 }}>
              <span>💰 Thêm khoản chi</span>
              <button className="btn btn-outline btn-surface-strong btn-sm" onClick={requestCloseEntryModal}>
                Đóng
              </button>
            </div>
            <div style={{ flex: 1, overflow: 'auto', paddingBottom: '16px' }}>
              <EntryForm
                key={entries.length}
                onAdd={handleAddEntry}
                onAdded={() => setIsEntryModalOpen(false)}
                onDirtyChange={setIsEntryFormDirty}
                lastPeople={lastPeople}
                lastPayer={lastPayer}
                lastType={lastType}
                players={players}
                expenseTypes={expenseTypes}
                combos={combos}
                badmintonPlayers={badmintonPlayers}
                onAddName={onAddPlayerName}
                onAddExpenseType={onAddExpenseType}
              />
            </div>
          </div>
        </div>
      )}

      {editingEntry && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(2px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
            zIndex: 1000,
          }}
        >
          <div
            className="card"
            style={{
              width: '100%',
              maxWidth: '860px',
              marginBottom: 0,
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.15)',
              maxHeight: '85vh',
              display: 'flex',
              flexDirection: 'column',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="card-title" style={{ justifyContent: 'space-between', flexShrink: 0 }}>
              <span>✏️ Chỉnh sửa khoản chi</span>
              <button className="btn btn-outline btn-surface-strong btn-sm" onClick={requestCloseEditEntry}>
                Đóng
              </button>
            </div>
            <div style={{ flex: 1, overflow: 'auto', paddingBottom: '16px' }}>
              <EditEntryForm
                entry={editingEntry}
                players={players}
                expenseTypes={expenseTypes}
                combos={combos}
                badmintonPlayers={badmintonPlayers}
                onAddName={onAddPlayerName}
                onSave={handleUpdateEntry}
                onCancel={requestCloseEditEntry}
                onDirtyChange={setIsEditEntryFormDirty}
              />
            </div>
          </div>
        </div>
      )}

      <div className="actions-bar" style={{ marginTop: '8px' }}>
        <button className="btn btn-outline btn-surface-strong" onClick={onCancel}>
          <span className="btn-icon" aria-hidden="true">↩</span>
          Quay lại
        </button>
        <button
          className="btn btn-primary"
          onClick={handleSave}
          disabled={entries.length === 0}
          style={{ opacity: entries.length === 0 ? 0.5 : 1 }}
        >
          <span className="btn-icon" aria-hidden="true">✓</span>
          Lưu phiên đánh
        </button>
      </div>
    </div>
  )
}
