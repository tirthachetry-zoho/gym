import { Badge, Modal } from './ui'
import { Icon } from './Icon'
import { fmtDate, inr, numberToWordsIndian, waLink } from '../lib/format'
import type { GymSettings, Member, Payment } from '../lib/types'

const METHOD_LABEL: Record<Payment['method'], string> = {
  cash: 'Cash',
  upi: 'UPI',
  card: 'Card',
  other: 'Other',
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function receiptHtml(payment: Payment, member: Member, settings: GymSettings): string {
  const rows: [string, string][] = [
    ['Payment method', METHOD_LABEL[payment.method]],
    ['Membership plan', member.plan_name || '—'],
  ]
  if (payment.period_start && payment.period_end) {
    rows.push(['Plan period', `${fmtDate(payment.period_start)} to ${fmtDate(payment.period_end)}`])
  }
  if (payment.note) rows.push(['Note', payment.note])
  const contact = [settings.phone, settings.email].filter(Boolean).join(' · ')
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Receipt ${escapeHtml(payment.receipt_no || '')}</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; padding: 28px; font-family: -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; color: #15241d; background: #fff; }
  .sheet { max-width: 560px; margin: 0 auto; border: 1px solid #ded5c4; border-radius: 18px; padding: 28px; }
  .top { display: flex; justify-content: space-between; gap: 16px; border-bottom: 2px solid #14432f; padding-bottom: 14px; }
  h1 { margin: 0; font-size: 22px; color: #14432f; letter-spacing: -0.02em; }
  .sub { color: #65736c; font-size: 12.5px; margin-top: 4px; white-space: pre-line; }
  .tag { font-size: 11px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: #65736c; }
  .right { text-align: right; font-size: 12.5px; }
  .amount { margin: 20px 0 6px; padding: 18px; background: #e4efe8; border-radius: 14px; display: flex; justify-content: space-between; align-items: center; }
  .amount .big { font-size: 30px; font-weight: 800; color: #14432f; letter-spacing: -0.02em; }
  .words { font-size: 12.5px; color: #65736c; margin-bottom: 16px; }
  table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
  td { padding: 8px 0; border-bottom: 1px solid #ece5d7; vertical-align: top; }
  td.k { color: #65736c; width: 42%; }
  td.v { font-weight: 600; text-align: right; }
  .foot { margin-top: 26px; display: flex; justify-content: space-between; align-items: flex-end; font-size: 12px; color: #65736c; }
  .sign { text-align: right; }
  .sign .line { margin-top: 34px; border-top: 1px solid #15241d; padding-top: 5px; color: #15241d; font-weight: 600; }
  @media print { body { padding: 0; } .sheet { border: 0; padding: 12px; } }
</style></head><body><div class="sheet">
  <div class="top">
    <div><h1>${escapeHtml(settings.gym_name)}</h1><div class="sub">${escapeHtml(settings.address)}${contact ? `<br>${escapeHtml(contact)}` : ''}</div></div>
    <div class="right"><div class="tag">Payment receipt</div><div style="margin-top:6px"><b>${escapeHtml(payment.receipt_no || '—')}</b></div><div>${fmtDate(payment.paid_on)}</div></div>
  </div>
  <div class="amount"><div><div class="tag">Received with thanks from</div><div style="font-size:16px;font-weight:700;margin-top:3px">${escapeHtml(member.full_name)}</div><div style="font-size:12.5px;color:#65736c">${escapeHtml(member.phone)}</div></div><div class="big">${inr(payment.amount)}</div></div>
  <div class="words">${escapeHtml(numberToWordsIndian(payment.amount))}</div>
  <table>${rows.map(([k, v]) => `<tr><td class="k">${escapeHtml(k)}</td><td class="v">${escapeHtml(v)}</td></tr>`).join('')}<tr><td class="k">Receipt no.</td><td class="v">${escapeHtml(payment.receipt_no || '—')}</td></tr></table>
  <div class="foot"><div>Computer-generated receipt<br>${escapeHtml(settings.gym_name)}</div><div class="sign"><div class="line">Authorised signatory</div></div></div>
</div></body></html>`
}

export function printReceipt(payment: Payment, member: Member, settings: GymSettings): void {
  const win = window.open('', '_blank', 'width=680,height=820')
  if (!win) {
    window.print()
    return
  }
  win.document.open()
  win.document.write(receiptHtml(payment, member, settings))
  win.document.close()
  win.focus()
  window.setTimeout(() => win.print(), 350)
}

export function receiptShareText(payment: Payment, member: Member, settings: GymSettings): string {
  const lines = [
    `*${settings.gym_name} — Payment Receipt*`,
    `Receipt: ${payment.receipt_no || '—'}`,
    `Date: ${fmtDate(payment.paid_on)}`,
    `Member: ${member.full_name}`,
    `Amount: ${inr(payment.amount)}`,
    `Method: ${METHOD_LABEL[payment.method]}`,
  ]
  if (payment.period_start && payment.period_end) {
    lines.push(`Period: ${fmtDate(payment.period_start)} – ${fmtDate(payment.period_end)}`)
  }
  lines.push('', 'Thank you for training with us!')
  return lines.join('\n')
}

interface ReceiptModalProps {
  open: boolean
  payment: Payment | null
  member: Member | null
  settings: GymSettings
  onClose: () => void
}

export function ReceiptModal({ open, payment, member, settings, onClose }: ReceiptModalProps) {
  if (!payment || !member) return null
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Payment receipt"
      subtitle={payment.receipt_no || undefined}
      size="md"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Close
          </button>
          {member.phone ? (
            <a
              className="btn btn-ghost"
              href={waLink(member.phone, receiptShareText(payment, member, settings))}
              target="_blank"
              rel="noreferrer"
            >
              <Icon name="chat" size={15} />
              WhatsApp
            </a>
          ) : null}
          <button type="button" className="btn btn-primary" onClick={() => printReceipt(payment, member, settings)}>
            <Icon name="printer" size={15} />
            Print receipt
          </button>
        </>
      }
    >
      <div className="receipt">
        <div className="receipt-top">
          <div>
            <div className="receipt-gym">{settings.gym_name}</div>
            <div className="receipt-addr">{settings.address}</div>
            {settings.phone || settings.email ? (
              <div className="receipt-addr">{[settings.phone, settings.email].filter(Boolean).join(' · ')}</div>
            ) : null}
          </div>
          <div className="receipt-meta">
            <div className="eyebrow">Payment receipt</div>
            <div className="receipt-no">{payment.receipt_no || '—'}</div>
            <div className="receipt-addr">{fmtDate(payment.paid_on)}</div>
          </div>
        </div>

        <div className="receipt-amount-box">
          <div>
            <div className="eyebrow">Received with thanks from</div>
            <div className="receipt-member">{member.full_name}</div>
            <div className="receipt-addr">{member.phone}</div>
          </div>
          <div className="receipt-amount">{inr(payment.amount)}</div>
        </div>
        <div className="receipt-words">{numberToWordsIndian(payment.amount)}</div>

        <dl className="receipt-rows">
          <div>
            <dt>Payment method</dt>
            <dd>
              <Badge tone={payment.method === 'upi' ? 'sky' : 'green'}>{METHOD_LABEL[payment.method]}</Badge>
            </dd>
          </div>
          <div>
            <dt>Membership plan</dt>
            <dd>{member.plan_name || '—'}</dd>
          </div>
          {payment.period_start && payment.period_end ? (
            <div>
              <dt>Plan period</dt>
              <dd>
                {fmtDate(payment.period_start)} – {fmtDate(payment.period_end)}
              </dd>
            </div>
          ) : null}
          {payment.note ? (
            <div>
              <dt>Note</dt>
              <dd>{payment.note}</dd>
            </div>
          ) : null}
        </dl>

        <div className="receipt-foot">
          <span>Computer-generated receipt</span>
          <span className="receipt-sign">Authorised signatory</span>
        </div>
      </div>
    </Modal>
  )
}
