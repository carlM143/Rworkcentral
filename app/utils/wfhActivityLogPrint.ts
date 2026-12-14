export interface PrintableActivityLogData {
  requestNo: string
  date: string
  employeeName: string
  empId?: string | null
  position?: string | null
  department?: string | null
  workSchedule?: string | null
  scheduleTime?: string | null
  entries: Array<{
    start_time: string
    end_time: string
    task_description: string
    remarks_output?: string | null
    progress_updated_at?: string | null
    progress_proof_name?: string | null
    duration_minutes?: number
  }>
  endOfDaySummary?: string | null
  totalWorkedMinutes?: number
  employeeCertified?: boolean
  certifiedAt?: string | null
  submittedAt?: string | null
  supervisorStatus?: string | null
  supervisorName?: string | null
  supervisorReviewedAt?: string | null
  supervisorRemarks?: string | null
  hrStatus?: string | null
  hrName?: string | null
  hrReviewedAt?: string | null
  hrRemarks?: string | null
}

const escapeHtml = (value?: string | null): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const formatTime12 = (hhmm: string): string => {
  const [hStr, mStr] = hhmm.split(':')
  const h = Number(hStr)
  const m = Number(mStr ?? 0)
  if (Number.isNaN(h)) return hhmm
  const period = h >= 12 ? 'PM' : 'AM'
  const hour12 = h % 12 === 0 ? 12 : h % 12
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`
}

const formatSlotRange = (start: string, end: string): string => {
  const [sh, sm] = start.split(':').map(Number)
  const [eh, em] = end.split(':').map(Number)
  if (Number.isNaN(sh) || Number.isNaN(eh)) return `${start} – ${end}`
  const s12 = sh % 12 === 0 ? 12 : sh % 12
  const e12 = eh % 12 === 0 ? 12 : eh % 12
  return `${s12}:${String(sm ?? 0).padStart(2, '0')} – ${e12}:${String(em ?? 0).padStart(2, '0')}`
}

const formatStamp = (iso?: string | null): string => {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

const formatFullDate = (dateStr: string): string => {
  const d = new Date(`${dateStr.slice(0, 10)}T12:00:00`)
  if (Number.isNaN(d.getTime())) return dateStr
  return d.toLocaleDateString('en-PH', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

const formatHours = (minutes: number): string => {
  if (!minutes || minutes <= 0) return '0.0 hrs'
  const hrs = Math.floor(minutes / 60)
  const mins = minutes % 60
  return mins > 0 ? `${hrs} hr(s) ${mins} min(s)` : `${hrs} hr(s)`
}

/**
 * Opens a clean, print-ready APS.HRA.FL.079 Work-From-Home Daily Activity Log
 * document and triggers the browser print / Save as PDF dialog.
 */
export const printWfhActivityLogForm = (data: PrintableActivityLogData): void => {
  const win = window.open('', '_blank', 'width=960,height=1100')
  if (!win) {
    alert('Please allow pop-ups to print or save the APS.HRA.FL.079 form as PDF.')
    return
  }

  const totalMins = data.totalWorkedMinutes
    ?? data.entries.reduce((sum, e) => sum + (e.task_description?.trim() ? (e.duration_minutes ?? 0) : 0), 0)

  const rowsHtml = data.entries.map((entry) => {
    const progressMetaParts: string[] = []
    if (entry.progress_updated_at) {
      progressMetaParts.push(`Logged: ${escapeHtml(formatStamp(entry.progress_updated_at))}`)
    }
    if (entry.progress_proof_name) {
      progressMetaParts.push(`Proof: ${escapeHtml(entry.progress_proof_name)}`)
    }
    const progressMetaHtml = progressMetaParts.length
      ? `<div class="sub-time" style="margin-top:3px;">${progressMetaParts.join(' · ')}</div>`
      : ''

    return `
    <tr>
      <td class="col-time">${escapeHtml(formatSlotRange(entry.start_time, entry.end_time))}<div class="sub-time">${escapeHtml(formatTime12(entry.start_time))} – ${escapeHtml(formatTime12(entry.end_time))}</div></td>
      <td class="col-task">${escapeHtml(entry.task_description) || '<span class="muted">—</span>'}</td>
      <td class="col-remarks">${escapeHtml(entry.remarks_output) || '<span class="muted">—</span>'}${progressMetaHtml}</td>
    </tr>
  `
  }).join('')

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>WFH Daily Activity Log — ${escapeHtml(data.requestNo)} (${escapeHtml(data.date)})</title>
  <style>
    @page { size: A4 portrait; margin: 14mm 14mm 16mm 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', Arial, Helvetica, sans-serif;
      color: #111827;
      font-size: 11px;
      line-height: 1.45;
      margin: 0;
      padding: 20px;
      background: #fff;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #1e3a8a;
      padding-bottom: 10px;
      margin-bottom: 12px;
    }
    .header h1 {
      font-size: 16px;
      margin: 0 0 2px;
      letter-spacing: 0.03em;
      color: #1e3a8a;
      text-transform: uppercase;
    }
    .header .subtitle {
      font-size: 10.5px;
      color: #4b5563;
      margin: 0;
    }
    .form-code {
      font-size: 10px;
      font-weight: 700;
      color: #1e3a8a;
      border: 1px solid #bfdbfe;
      background: #eff6ff;
      padding: 4px 8px;
      border-radius: 4px;
      text-align: right;
    }
    .meta-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px 16px;
      border: 1px solid #d1d5db;
      border-radius: 4px;
      padding: 8px 10px;
      margin-bottom: 12px;
      background: #f9fafb;
    }
    .meta-row {
      display: flex;
      gap: 6px;
    }
    .meta-label {
      font-weight: 700;
      color: #374151;
      min-width: 110px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12px;
    }
    th, td {
      border: 1px solid #9ca3af;
      padding: 5px 7px;
      vertical-align: top;
      text-align: left;
    }
    th {
      background: #1e3a8a;
      color: #fff;
      font-size: 10.5px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.02em;
    }
    .col-time { width: 120px; font-weight: 600; white-space: nowrap; }
    .sub-time { font-size: 9px; font-weight: 400; color: #6b7280; }
    .col-task { width: 48%; white-space: pre-wrap; }
    .col-remarks { width: 34%; white-space: pre-wrap; }
    .muted { color: #9ca3af; }
    .total-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-radius: 4px;
      padding: 6px 10px;
      margin-bottom: 12px;
      font-weight: 600;
      color: #1e3a8a;
    }
    .section-box {
      border: 1px solid #d1d5db;
      border-radius: 4px;
      padding: 8px 10px;
      margin-bottom: 10px;
    }
    .section-title {
      font-weight: 700;
      font-size: 10.5px;
      text-transform: uppercase;
      color: #1f2937;
      margin-bottom: 4px;
    }
    .cutoff-note {
      background: #fef3c7;
      border: 1px solid #f59e0b;
      color: #92400e;
      padding: 6px 10px;
      border-radius: 4px;
      font-size: 10px;
      margin-bottom: 12px;
    }
    .signoffs {
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      gap: 10px;
      margin-top: 12px;
    }
    .sign-card {
      border: 1px solid #d1d5db;
      border-radius: 4px;
      padding: 8px 10px;
      min-height: 92px;
    }
    .sign-role {
      font-size: 9.5px;
      font-weight: 700;
      text-transform: uppercase;
      color: #4b5563;
      margin-bottom: 6px;
    }
    .sign-name {
      font-size: 11.5px;
      font-weight: 700;
      color: #111827;
      margin-bottom: 2px;
    }
    .sign-meta {
      font-size: 9.5px;
      color: #6b7280;
    }
    .footer-code {
      margin-top: 14px;
      display: flex;
      justify-content: space-between;
      font-size: 9.5px;
      color: #6b7280;
      border-top: 1px solid #e5e7eb;
      padding-top: 6px;
    }
    .no-print {
      text-align: right;
      margin-bottom: 10px;
    }
    .no-print button {
      background: #1e3a8a;
      color: #fff;
      border: none;
      padding: 7px 14px;
      border-radius: 5px;
      cursor: pointer;
      font-size: 12px;
      font-weight: 600;
    }
    @media print {
      body { padding: 0; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="no-print">
    <button onclick="window.print()">Print / Save as PDF</button>
  </div>

  <div class="header">
    <div>
      <h1>Work-From-Home Daily Activity Log</h1>
      <p class="subtitle">Official Task-Based Attendance Record · RWorkCentral HRIS</p>
    </div>
    <div class="form-code">
      APS.HRA.FL.079<br />
      <span style="font-weight:400;">Ref: ${escapeHtml(data.requestNo)}</span>
    </div>
  </div>

  <div class="meta-grid">
    <div class="meta-row"><span class="meta-label">Employee Name:</span><span>${escapeHtml(data.employeeName)} ${data.empId ? `(${escapeHtml(data.empId)})` : ''}</span></div>
    <div class="meta-row"><span class="meta-label">WFH Date:</span><span>${escapeHtml(formatFullDate(data.date))}</span></div>
    <div class="meta-row"><span class="meta-label">Position / Dept:</span><span>${escapeHtml([data.position, data.department].filter(Boolean).join(' · ') || '—')}</span></div>
    <div class="meta-row"><span class="meta-label">Assigned Shift:</span><span>${escapeHtml(data.scheduleTime || data.workSchedule || 'Regular Shift')}</span></div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Time Slot</th>
        <th>Task / Activity Description</th>
        <th>Remarks / Output / Progress</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="3" style="text-align:center;color:#6b7280;">No activity entries recorded.</td></tr>'}
    </tbody>
  </table>

  <div class="total-bar">
    <span>Total Logged Work Duration (excluding breaks)</span>
    <span>${escapeHtml(formatHours(totalMins))} (${totalMins} mins)</span>
  </div>

  <div class="section-box">
    <div class="section-title">End-of-Day Summary / Remarks</div>
    <div style="white-space:pre-wrap;">${escapeHtml(data.endOfDaySummary) || '<span class="muted">No end-of-day summary provided.</span>'}</div>
  </div>

  <div class="cutoff-note">
    <strong>Submission Policy:</strong> This Work-From-Home Daily Activity Log must be submitted on or before <strong>6:30 PM</strong> on the same WFH day. Late or missing submissions automatically render the WFH record null and void and will not be credited as an official workday.
  </div>

  <div class="signoffs">
    <div class="sign-card">
      <div class="sign-role">Employee Certification</div>
      <div class="sign-name">${escapeHtml(data.employeeName)}</div>
      <div class="sign-meta">
        ${data.employeeCertified ? '✓ Digitally certified true &amp; accurate' : 'Not yet certified'}<br />
        Submitted: ${escapeHtml(formatStamp(data.certifiedAt || data.submittedAt))}
      </div>
    </div>

    <div class="sign-card">
      <div class="sign-role">Noted By (Supervisor)</div>
      <div class="sign-name">${escapeHtml(data.supervisorName || 'Pending Supervisor Review')}</div>
      <div class="sign-meta">
        Status: ${escapeHtml((data.supervisorStatus || 'pending').toUpperCase())}<br />
        Timestamp: ${escapeHtml(formatStamp(data.supervisorReviewedAt))}
        ${data.supervisorRemarks ? `<br />Remarks: ${escapeHtml(data.supervisorRemarks)}` : ''}
      </div>
    </div>

    <div class="sign-card">
      <div class="sign-role">Verified &amp; Posted By (HR)</div>
      <div class="sign-name">${escapeHtml(data.hrName || 'Pending HR Verification')}</div>
      <div class="sign-meta">
        Status: ${escapeHtml((data.hrStatus || 'pending').toUpperCase())}<br />
        Timestamp: ${escapeHtml(formatStamp(data.hrReviewedAt))}
        ${data.hrRemarks ? `<br />Remarks: ${escapeHtml(data.hrRemarks)}` : ''}
      </div>
    </div>
  </div>

  <div class="footer-code">
    <span>Form Code: APS.HRA.FL.079</span>
    <span>Generated via RWorkCentral HRIS · ${escapeHtml(formatStamp(new Date().toISOString()))}</span>
  </div>

  <script>
    window.addEventListener('load', function () {
      setTimeout(function () { window.print(); }, 250);
    });
  </script>
</body>
</html>`

  win.document.open()
  win.document.write(html)
  win.document.close()
}
