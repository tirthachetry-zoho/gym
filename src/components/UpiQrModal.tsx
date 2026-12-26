import { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import { Modal } from './ui'
import { Icon } from './Icon'
import { useData } from '../data/DataContext'
import { useToast } from './Toast'
import { buildUpiUri, inr, toNumber } from '../lib/format'
import { memberStatus } from '../lib/derive'

interface UpiQrModalProps {
  open: boolean
  onClose: () => void
  /** When set, the QR is generated for this member only. */
  memberId?: number | null
  lockMember?: boolean
}

export function UpiQrModal({ open, onClose, memberId = null, lockMember = false }: UpiQrModalProps) {
  const { data } = useData()
  const { toast } = useToast()
  const settings = data.settings
  const [selectedId, setSelectedId] = useState<number | null>(memberId)
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [qr, setQr] = useState<string | null>(null)
  const [qrError, setQrError] = useState<string | null>(null)

  const member = useMemo(
    () => data.members.find((m) => m.id === (lockMember ? memberId : selectedId)) ?? null,
    [data.members, lockMember, memberId, selectedId],
  )

  // Reset when opened.
  useEffect(() => {
    if (!open) return
    setQr(null)
    setQrError(null)
    if (lockMember) {
      setSelectedId(memberId)
      if (member) {
        const info = memberStatus(member)
        setAmount(String(Math.round(info.dueAmount > 0 ? info.dueAmount : member.plan_amount || 0)))
        setNote(member.plan_name ? `${member.plan_name} membership` : '')
      }
      return
    }
    const id = memberId ?? null
    setSelectedId(id)
    if (id) {
      const m = data.members.find((x) => x.id === id)
      if (m) {
        const info = memberStatus(m)
        setAmount(String(Math.round(info.dueAmount > 0 ? info.dueAmount : m.plan_amount || 0)))
        setNote(m.plan_name ? `${m.plan_name} membership` : '')
        return
      }
    }
    setAmount('')
    setNote('')
    // Only react to opening / target member; member list updates must not reset typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, memberId, lockMember])

  const upiId = settings.upi_id.trim()
  const numericAmount = toNumber(amount)

  const uri = useMemo(() => {
    if (!upiId) return ''
    return buildUpiUri({
      pa: upiId,
      pn: settings.upi_name || settings.gym_name,
      amount: numericAmount > 0 ? numericAmount : null,
      note: note.trim() || (member ? `${member.full_name} ${member.plan_name || 'fees'}` : `${settings.gym_name} fees`),
    })
  }, [upiId, settings.upi_name, settings.gym_name, numericAmount, note, member])

  useEffect(() => {
    let cancelled = false
    if (!open || !uri) {
      setQr(null)
      return
    }
    QRCode.toDataURL(uri, {
      width: 520,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#14432fff', light: '#fffdf8ff' },
    })
      .then((url) => {
        if (!cancelled) {
          setQr(url)
          setQrError(null)
        }
      })
      .catch(() => {
        if (!cancelled) setQrError("Couldn't draw the QR code. Copy the UPI link instead.")
      })
    return () => {
      cancelled = true
    }
  }, [open, uri])

  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value)
      toast(`${label} copied`)
    } catch {
      toast("Couldn't copy. Select and copy manually.", 'error')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="UPI payment QR"
      subtitle={member ? `For ${member.full_name}` : 'Let members scan and pay by any UPI app'}
      size="md"
    >
      {!upiId ? (
        <div className="alert alert-warn">
          <Icon name="alert" size={17} />
          <div className="alert-body">
            Add the gym&apos;s UPI ID in <strong>Settings → Gym profile</strong> to generate payment QR codes.
          </div>
        </div>
      ) : (
        <div className="upi-layout">
          <div className="upi-form">
            {lockMember ? null : (
              <div className="field">
                <label className="label" htmlFor="upi-member">
                  Member (optional)
                </label>
                <select
                  id="upi-member"
                  className="input"
                  value={selectedId ?? ''}
                  onChange={(e) => {
                    const id = e.target.value ? Number(e.target.value) : null
                    setSelectedId(id)
                    const m = data.members.find((x) => x.id === id)
                    if (m) {
                      const info = memberStatus(m)
                      setAmount(String(Math.round(info.dueAmount > 0 ? info.dueAmount : m.plan_amount || 0)))
                      setNote(m.plan_name ? `${m.plan_name} membership` : '')
                    }
                  }}
                >
                  <option value="">No specific member</option>
                  {data.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name} · {m.plan_name || 'No plan'}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="field">
              <label className="label" htmlFor="upi-amount">
                Amount to request (optional)
              </label>
              <div className="input-prefix">
                <span>₹</span>
                <input
                  id="upi-amount"
                  className="input"
                  inputMode="decimal"
                  placeholder="Leave blank to let member enter"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
                />
              </div>
            </div>

            <div className="field">
              <label className="label" htmlFor="upi-note">
                Note on payment
              </label>
              <input
                id="upi-note"
                className="input"
                maxLength={50}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Monthly membership"
              />
            </div>

            <div className="upi-id-row">
              <div>
                <div className="eyebrow">Receiving UPI ID</div>
                <div className="upi-id">{upiId}</div>
                <div className="muted small">{settings.upi_name || settings.gym_name}</div>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void copy(upiId, 'UPI ID')}>
                <Icon name="copy" size={14} />
                Copy
              </button>
            </div>

            <div className="upi-actions">
              <a className="btn btn-primary" href={uri}>
                <Icon name="smartphone" size={15} />
                Open UPI app
              </a>
              <button type="button" className="btn btn-ghost" onClick={() => void copy(uri, 'UPI link')}>
                <Icon name="copy" size={15} />
                Copy link
              </button>
            </div>
            <p className="hint">
              Works with GPay, PhonePe, Paytm and any UPI app. The member scans the QR or taps “Open UPI app” on their
              phone. Mark the fee as paid in <strong>Payments</strong> once you receive it.
            </p>
          </div>

          <div className="qr-panel">
            {qrError ? (
              <div className="alert alert-error">{qrError}</div>
            ) : qr ? (
              <>
                <div className="qr-box">
                  <img src={qr} alt={`UPI QR code for ${settings.upi_name || settings.gym_name}`} width={220} height={220} />
                </div>
                <div className="qr-amount">{numericAmount > 0 ? inr(numericAmount) : 'Any amount'}</div>
                <div className="qr-gym">{settings.upi_name || settings.gym_name}</div>
                <a className="btn btn-ghost btn-sm" href={qr} download={`kaustav-fitness-upi-${numericAmount > 0 ? Math.round(numericAmount) : 'qr'}.png`}>
                  <Icon name="download" size={14} />
                  Download QR
                </a>
              </>
            ) : (
              <div className="qr-box qr-loading">
                <span className="spinner" aria-hidden="true" />
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  )
}
