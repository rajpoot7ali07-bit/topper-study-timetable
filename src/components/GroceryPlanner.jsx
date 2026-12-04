import { useMemo, useState } from 'react'
import { aggregateGrocery, groceryPeriodDays, groceryQuantity, round } from '../utils/diet.js'
import { uid } from '../utils/id.js'
import FoodImage from './FoodImage.jsx'

const PERIODS = [
  { id: '1', label: '1 day' },
  { id: '3', label: '3 days' },
  { id: '7', label: '7 days' },
  { id: 'custom', label: 'Custom dates' },
]

const amountText = (row) => `${row.amount} ${row.unit}${row.detail ? ` (${row.detail})` : ''}`
const lineText = (row) => `${row.purchased ? '[x]' : '[ ]'} ${row.name} — ${amountText(row)}`

// Food and grocery names are the visitor's own text and also arrive through
// restored backups, so the printed page escapes them instead of trusting them.
const escapeHtml = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]
  )

/**
 * Grocery list built from the meal plan. One row per food no matter how many
 * meals use it; quantities are estimated and labelled as estimates.
 */
export default function GroceryPlanner({ diet, patchDiet, dateKey }) {
  const grocery = diet.grocery
  const days = groceryPeriodDays(grocery)
  const [draft, setDraft] = useState({ name: '', quantity: '', unit: '' })
  const [notice, setNotice] = useState('')

  const foodRows = useMemo(() => {
    const hidden = new Set(grocery.hidden || [])
    return aggregateGrocery(diet, days)
      .filter((row) => !hidden.has(row.key))
      .map((row) => {
        const manual = Number(grocery.manual?.[row.key]) || 0
        const override = Number(grocery.overrides?.[row.key]) || 0
        const grams = override > 0 ? override : row.grams + manual
        const qty = groceryQuantity(row.food, grams)
        return {
          key: row.key,
          name: row.food.name,
          food: row.food,
          grams,
          amount: qty.value,
          unit: qty.unit,
          detail: qty.detail,
          purchased: Boolean(grocery.purchased?.[row.key]),
          overridden: override > 0,
        }
      })
  }, [diet, days, grocery])

  const customRows = (grocery.custom || []).map((entry) => ({
    key: `custom:${entry.id}`,
    name: entry.name,
    amount: entry.quantity || '—',
    unit: entry.unit,
    detail: 'custom item',
    purchased: Boolean(grocery.purchased?.[`custom:${entry.id}`]),
    custom: entry,
  }))

  const rows = [...foodRows, ...customRows]
  const purchasedCount = rows.filter((row) => row.purchased).length
  const remaining = rows.length - purchasedCount
  const toBuy = rows.filter((row) => !row.purchased)

  const patchGrocery = (patch) =>
    patchDiet((current) => ({ ...current, grocery: { ...current.grocery, ...patch } }))

  const togglePurchased = (key) => {
    patchGrocery({
      purchased: { ...grocery.purchased, [key]: !grocery.purchased?.[key] },
    })
  }

  const setAmount = (key, grams) => {
    const value = Math.max(1, Math.round(Number(grams) || 1))
    patchGrocery({ overrides: { ...grocery.overrides, [key]: value } })
  }

  const resetAmount = (key) => {
    const overrides = { ...grocery.overrides }
    delete overrides[key]
    const manual = { ...(grocery.manual || {}) }
    delete manual[key]
    patchGrocery({ overrides, manual })
  }

  const removeRow = (row) => {
    if (row.custom) {
      patchGrocery({ custom: grocery.custom.filter((entry) => entry.id !== row.custom.id) })
      return
    }
    patchGrocery({ hidden: [...(grocery.hidden || []), row.key] })
  }

  const clearPurchased = () => {
    if (!purchasedCount) return
    const custom = (grocery.custom || []).filter((entry) => !grocery.purchased?.[`custom:${entry.id}`])
    const hidden = new Set(grocery.hidden || [])
    foodRows.filter((row) => row.purchased).forEach((row) => hidden.add(row.key))
    patchGrocery({ custom, hidden: [...hidden], purchased: {} })
    setNotice('Purchased items cleared')
  }

  const regenerate = () => {
    if (!window.confirm('Rebuild the list from your current meal plan? Quantity edits and hidden items are reset.')) return
    patchGrocery({ hidden: [], overrides: {}, manual: {}, purchased: {} })
    setNotice('List rebuilt from the meal plan')
  }

  const addCustom = () => {
    const name = draft.name.trim()
    if (!name) return
    const entry = {
      id: uid('gr'),
      name,
      quantity: draft.quantity.trim(),
      unit: draft.unit.trim() || 'packet',
      note: '',
    }
    patchGrocery({ custom: [...(grocery.custom || []), entry] })
    setDraft({ name: '', quantity: '', unit: '' })
    setNotice(`${name} added to the list`)
  }

  const copyList = async () => {
    const lines = [
      `Grocery list · ${days} ${days === 1 ? 'day' : 'days'}`,
      ...rows.map(lineText),
      '',
      'Quantities are estimates from your meal plan.',
    ]
    const text = lines.join('\n')
    try {
      await navigator.clipboard.writeText(text)
      setNotice('List copied to the clipboard')
    } catch (error) {
      const area = document.createElement('textarea')
      area.value = text
      document.body.appendChild(area)
      area.select()
      try {
        document.execCommand('copy')
        setNotice('List copied to the clipboard')
      } catch (copyError) {
        setNotice('Copy failed — select the list and copy manually')
      }
      document.body.removeChild(area)
    }
  }

  const printList = () => {
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Grocery list</title>
      <style>body{font-family:system-ui,sans-serif;padding:24px;color:#111}h1{font-size:20px}li{margin:6px 0;font-size:14px}.muted{color:#666;font-size:12px}</style>
      </head><body><h1>Grocery list · ${days} ${days === 1 ? 'day' : 'days'}</h1>
      <ul>${rows
        .map(
          (row) =>
            `<li>${row.purchased ? '☑' : '☐'} ${escapeHtml(row.name)} — ${escapeHtml(amountText(row))}</li>`
        )
        .join('')}</ul>
      <p class="muted">Estimates from the meal plan. Generated ${new Date().toLocaleDateString()}.</p>
      </body></html>`
    const win = window.open('', '_blank')
    if (!win) {
      copyList()
      return
    }
    win.document.write(html)
    win.document.close()
    win.focus()
    win.print()
  }

  const exportCsv = () => {
    const escape = (value) => `"${String(value).replace(/"/g, '""')}"`
    const csv = [
      ['Purchased', 'Item', 'Quantity', 'Unit', 'Detail'].map(escape).join(','),
      ...rows.map((row) => [row.purchased ? 'yes' : 'no', row.name, row.amount, row.unit, row.detail || ''].map(escape).join(',')),
    ].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `grocery-list-${dateKey || 'plan'}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    setNotice('CSV exported')
  }

  return (
    <div className="grocery">
      <div className="panel grocery-controls">
        <div className="grocery-period">
          <p className="eyebrow">Planning period</p>
          <div className="grocery-period__chips" role="group" aria-label="Grocery planning period">
            {PERIODS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={`chip chip-filter${grocery.period === entry.id ? ' is-on' : ''}`}
                aria-pressed={grocery.period === entry.id}
                onClick={() => patchGrocery({ period: entry.id })}
              >
                {entry.label}
              </button>
            ))}
          </div>
          {grocery.period === 'custom' && (
            <div className="field-row grocery-dates">
              <label className="field">
                <span>From</span>
                <input type="date" value={grocery.from || dateKey} onChange={(event) => patchGrocery({ from: event.target.value })} />
              </label>
              <label className="field">
                <span>To</span>
                <input type="date" value={grocery.to || dateKey} onChange={(event) => patchGrocery({ to: event.target.value })} />
              </label>
            </div>
          )}
          <p className="form-note">
            Quantities come from {days} {days === 1 ? 'day' : 'days'} of your saved meal plan. They are
            estimates, not exact shop weights.
          </p>
        </div>

        <label className="field grocery-budget">
          <span>Optional budget</span>
          <input
            type="number"
            min="0"
            placeholder="e.g. 4000"
            value={grocery.budget}
            onChange={(event) => patchGrocery({ budget: event.target.value })}
          />
          <small className="form-note">A note for yourself — prices are not estimated.</small>
        </label>
      </div>

      <div className="grocery-summary panel">
        <div>
          <p className="eyebrow">Weekly grocery planner</p>
          <p className="grocery-summary__numbers">
            <span>
              <b>{rows.length}</b> items
            </span>
            <span>
              <b>{remaining}</b> still to buy
            </span>
            <span>
              <b>{purchasedCount}</b> purchased
            </span>
            {grocery.budget ? (
              <span>
                budget <b>{grocery.budget}</b>
              </span>
            ) : null}
          </p>
        </div>
        <div className="grocery-progress" aria-hidden="true">
          <i style={{ width: `${rows.length ? Math.round((purchasedCount / rows.length) * 100) : 0}%` }} />
        </div>
      </div>

      {notice && (
        <p className="food-notice" role="status">
          ✓ {notice}
        </p>
      )}

      <div className="grocery-actions">
        <button type="button" className="btn btn-primary" onClick={regenerate}>
          ↻ Regenerate from meal plan
        </button>
        <button type="button" className="btn btn-ghost" onClick={copyList}>
          Copy list
        </button>
        <button type="button" className="btn btn-ghost" onClick={printList}>
          Print
        </button>
        <button type="button" className="btn btn-ghost" onClick={exportCsv}>
          Export CSV
        </button>
        <button type="button" className="btn btn-danger" onClick={clearPurchased} disabled={!purchasedCount}>
          Clear purchased
        </button>
      </div>

      {rows.length === 0 ? (
        <p className="diet-empty">Add foods to your meal plan and a shopping list appears here.</p>
      ) : (
        <ul className="grocery-list panel">
          {rows.map((row) => (
            <li key={row.key} className={row.purchased ? 'is-purchased' : ''}>
              <label className="grocery-check">
                <input
                  type="checkbox"
                  checked={row.purchased}
                  onChange={() => togglePurchased(row.key)}
                  aria-label={`Mark ${row.name} purchased`}
                />
              </label>
              {row.food ? <FoodImage food={row.food} size="sm" /> : <span className="food-img food-img--sm"><span className="food-img__emoji" aria-hidden="true">🛒</span></span>}
              <div className="grocery-item">
                <strong>{row.name}</strong>
                <small>
                  ≈ <b>{row.amount}</b> {row.unit}
                  {row.detail ? ` · ${row.detail}` : ''}
                </small>
              </div>
              {row.food ? (
                <div className="grocery-amount">
                  <input
                    type="number"
                    min="1"
                    value={round(row.grams)}
                    aria-label={`Amount of ${row.name} in grams or millilitres`}
                    onChange={(event) => setAmount(row.key, event.target.value)}
                  />
                  <span>{row.food.unit}</span>
                  {row.overridden && (
                    <button type="button" className="diet-x" aria-label={`Reset ${row.name} quantity`} onClick={() => resetAmount(row.key)}>
                      ↺
                    </button>
                  )}
                </div>
              ) : (
                <span className="grocery-custom-qty">
                  {row.amount} {row.unit}
                </span>
              )}
              <button type="button" className="diet-x" aria-label={`Remove ${row.name} from the list`} onClick={() => removeRow(row)}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}

      <form
        className="panel grocery-add"
        onSubmit={(event) => {
          event.preventDefault()
          addCustom()
        }}
      >
        <p className="eyebrow">Add a custom item</p>
        <div className="field-row">
          <label className="field">
            <span>Item</span>
            <input value={draft.name} placeholder="e.g. Dish soap" onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
          </label>
          <label className="field">
            <span>Quantity</span>
            <input value={draft.quantity} placeholder="2" onChange={(event) => setDraft({ ...draft, quantity: event.target.value })} />
          </label>
          <label className="field">
            <span>Unit</span>
            <input value={draft.unit} placeholder="packets" onChange={(event) => setDraft({ ...draft, unit: event.target.value })} />
          </label>
          <button type="submit" className="btn btn-primary diet-add-btn">
            Add item
          </button>
        </div>
      </form>

      {toBuy.length > 0 && (
        <p className="form-note">
          Still to buy: {toBuy.slice(0, 6).map((row) => row.name).join(', ')}
          {toBuy.length > 6 ? ` and ${toBuy.length - 6} more` : ''}.
        </p>
      )}
    </div>
  )
}
