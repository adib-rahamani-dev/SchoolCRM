export type ReportAttendanceStatus = "present" | "absent" | "late" | "excused";

export interface AttendanceReportRow {
  rowNumber: number;
  studentName: string;
  nationalId: string;
  classCode: string;
  className: string;
  periodKey: string;
  periodLabel: string;
  persianDate: string;
  status: ReportAttendanceStatus;
  durationSeconds: number;
  durationLabel: string;
}

export interface AttendanceReportOptions {
  title: string;
  persianDate: string;
  fileDateKey: string;
  scopeLabel: string;
  rows: AttendanceReportRow[];
}

const STATUS_LABELS: Record<ReportAttendanceStatus, string> = {
  present: "حاضر",
  absent: "غایب",
  late: "تاخیر",
  excused: "موجه",
};

export function toPersianDigits(value: string | number): string {
  const map = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
  return String(value).replace(/\d/g, (d) => map[Number(d)] ?? d);
}

export function formatPresenceDurationFa(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return "—";
  }
  const totalMinutes = Math.floor(seconds / 60);
  if (totalMinutes <= 0) {
    return "کمتر از ۱ دقیقه";
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours > 0 && mins > 0) {
    return `${toPersianDigits(hours)} ساعت و ${toPersianDigits(mins)} دقیقه`;
  }
  if (hours > 0) {
    return `${toPersianDigits(hours)} ساعت`;
  }
  return `${toPersianDigits(mins)} دقیقه`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildStandaloneAttendanceHtml(
  options: AttendanceReportOptions
): string {
  const uniqueClasses = Array.from(
    new Set(options.rows.map((r) => r.classCode).filter(Boolean))
  ).sort();
  const uniquePeriods = Array.from(
    new Map(
      options.rows
        .filter((r) => r.periodKey)
        .map((r) => [r.periodKey, r.periodLabel])
    ).entries()
  ).sort((a, b) => a[0].localeCompare(b[0], "en", { numeric: true }));

  const totalCount = options.rows.length;
  const presentCount = options.rows.filter((r) => r.status === "present").length;
  const absentCount = options.rows.filter((r) => r.status === "absent").length;
  const lateCount = options.rows.filter((r) => r.status === "late").length;
  const excusedCount = options.rows.filter((r) => r.status === "excused").length;
  const attendancePct =
    totalCount > 0
      ? Math.round(((presentCount + lateCount) / totalCount) * 100)
      : 0;

  const rowsHtml = options.rows
    .map((r) => {
      const statusLabel = STATUS_LABELS[r.status];
      return `<tr data-class="${escapeHtml(r.classCode)}" data-period="${escapeHtml(r.periodKey)}" data-status="${r.status}" data-search="${escapeHtml(
        `${r.studentName} ${r.nationalId} ${r.classCode} ${r.className} ${r.periodLabel}`.toLowerCase()
      )}">
        <td class="num">${toPersianDigits(r.rowNumber)}</td>
        <td class="bold">${escapeHtml(r.studentName)}</td>
        <td class="mono">${escapeHtml(r.nationalId || "—")}</td>
        <td><span class="class-pill">${escapeHtml(r.className || r.classCode)}</span></td>
        <td><span class="period-pill">${escapeHtml(r.periodLabel)}</span></td>
        <td>${escapeHtml(r.persianDate)}</td>
        <td><span class="badge badge-${r.status}">${statusLabel}</span></td>
        <td class="duration">${escapeHtml(r.durationLabel)}</td>
      </tr>`;
    })
    .join("\n");

  const classOptionsHtml = uniqueClasses
    .map((c) => `<option value="${escapeHtml(c)}">کلاس ${escapeHtml(c)}</option>`)
    .join("");
  const periodOptionsHtml = uniquePeriods
    .map(
      ([key, label]) =>
        `<option value="${escapeHtml(key)}">${escapeHtml(label)}</option>`
    )
    .join("");

  const safeTitle = escapeHtml(options.title);
  const safeScope = escapeHtml(options.scopeLabel);
  const safeDate = escapeHtml(options.persianDate);
  const safeFileDate = escapeHtml(options.fileDateKey);

  return `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    :root {
      --bg: #f6f7f9;
      --card: #ffffff;
      --border: #e5e7eb;
      --text: #111827;
      --muted: #6b7280;
      --primary: #0f766e;
      --primary-soft: #ecfdf5;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px 16px;
      font-family: Tahoma, "Vazirmatn", "Segoe UI", Arial, sans-serif;
      background: var(--bg);
      color: var(--text);
      direction: rtl;
      line-height: 1.6;
    }
    .container {
      max-width: 1120px;
      margin: 0 auto;
    }
    .header-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 20px 24px;
      margin-bottom: 16px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }
    .header-title {
      margin: 0;
      font-size: 20px;
      font-weight: 800;
    }
    .header-meta {
      margin: 4px 0 0;
      font-size: 13px;
      color: var(--muted);
    }
    .actions {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
    }
    .btn {
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 10px 16px;
      font-family: inherit;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .btn-excel {
      background: var(--primary);
      color: #ffffff;
      border-color: var(--primary);
    }
    .btn-print {
      background: #f9fafb;
      color: var(--text);
    }
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }
    .stat-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 14px 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .stat-label { font-size: 12px; color: var(--muted); font-weight: 600; }
    .stat-value { font-size: 20px; font-weight: 800; }
    .c-present { color: #059669; }
    .c-absent { color: #dc2626; }
    .c-late { color: #d97706; }
    .c-excused { color: #2563eb; }
    .c-rate { color: var(--primary); }
    .toolbar {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 14px 16px;
      margin-bottom: 16px;
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
      justify-content: space-between;
    }
    .toolbar-inputs {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
    }
    .input, .select {
      border: 1px solid var(--border);
      background: #f9fafb;
      border-radius: 10px;
      padding: 8px 12px;
      font-family: inherit;
      font-size: 13px;
      color: var(--text);
    }
    .table-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 16px;
      overflow: hidden;
    }
    .table-wrap { overflow-x: auto; }
    table {
      width: 100%;
      border-collapse: collapse;
      text-align: right;
      font-size: 13px;
    }
    thead th {
      background: #f9fafb;
      color: var(--muted);
      font-weight: 700;
      padding: 12px 14px;
      border-bottom: 1px solid var(--border);
      white-space: nowrap;
    }
    tbody td {
      padding: 11px 14px;
      border-bottom: 1px solid #f1f5f9;
      vertical-align: middle;
    }
    tbody tr:hover { background: #f9fafb; }
    .bold { font-weight: 700; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; direction: ltr; text-align: right; color: var(--muted); }
    .num { color: var(--muted); font-weight: 700; width: 52px; }
    .duration { font-weight: 700; color: var(--primary); white-space: nowrap; }
    .class-pill {
      display: inline-block;
      padding: 2px 9px;
      border-radius: 8px;
      background: #f3f4f6;
      font-size: 12px;
      font-weight: 700;
    }
    .period-pill {
      display: inline-block;
      padding: 2px 9px;
      border-radius: 8px;
      background: #eff6ff;
      color: #1d4ed8;
      font-size: 12px;
      font-weight: 700;
      white-space: nowrap;
    }
    .badge {
      display: inline-block;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 700;
      white-space: nowrap;
    }
    .badge-present { background: #d1fae5; color: #065f46; }
    .badge-absent { background: #fee2e2; color: #991b1b; }
    .badge-late { background: #fef3c7; color: #92400e; }
    .badge-excused { background: #dbeafe; color: #1e40af; }
    .empty-row { text-align: center; padding: 28px; color: var(--muted); }
    @media print {
      body { background: #ffffff; padding: 0; }
      .no-print { display: none !important; }
      .header-card, .stat-card, .table-card { border-color: #d1d5db; box-shadow: none; }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header-card">
      <div>
        <h1 class="header-title">${safeTitle}</h1>
        <p class="header-meta">محدوده گزارش: ${safeScope} • تاریخ: ${safeDate}</p>
      </div>
      <div class="actions no-print">
        <button type="button" class="btn btn-excel" onclick="downloadExcelCsv()">
          دانلود اکسل
        </button>
        <button type="button" class="btn btn-print" onclick="window.print()">
          چاپ گزارش
        </button>
      </div>
    </div>

    <div class="stats-grid">
      <div class="stat-card"><span class="stat-label">تعداد کل</span><span class="stat-value" id="stat-total">${toPersianDigits(totalCount)}</span></div>
      <div class="stat-card"><span class="stat-label">حاضر</span><span class="stat-value c-present" id="stat-present">${toPersianDigits(presentCount)}</span></div>
      <div class="stat-card"><span class="stat-label">غایب</span><span class="stat-value c-absent" id="stat-absent">${toPersianDigits(absentCount)}</span></div>
      <div class="stat-card"><span class="stat-label">تاخیر</span><span class="stat-value c-late" id="stat-late">${toPersianDigits(lateCount)}</span></div>
      <div class="stat-card"><span class="stat-label">موجه</span><span class="stat-value c-excused" id="stat-excused">${toPersianDigits(excusedCount)}</span></div>
      <div class="stat-card"><span class="stat-label">درصد حضور</span><span class="stat-value c-rate" id="stat-rate">${toPersianDigits(attendancePct)}٪</span></div>
    </div>

    <div class="toolbar no-print">
      <div class="toolbar-inputs">
        <input type="text" id="filter-search" class="input" placeholder="جستجوی نام یا کد ملی..." oninput="applyFilters()" />
        <select id="filter-class" class="select" onchange="applyFilters()">
          <option value="all">همه کلاس‌ها</option>
          ${classOptionsHtml}
        </select>
        <select id="filter-period" class="select" onchange="applyFilters()">
          <option value="all">همه زنگ‌ها</option>
          ${periodOptionsHtml}
        </select>
        <select id="filter-status" class="select" onchange="applyFilters()">
          <option value="all">همه وضعیت‌ها</option>
          <option value="present">حاضر</option>
          <option value="absent">غایب</option>
          <option value="late">تاخیر</option>
          <option value="excused">موجه</option>
        </select>
      </div>
      <span id="visible-count" style="font-size:12px;color:#6b7280;font-weight:700;">نمایش ${toPersianDigits(totalCount)} مورد</span>
    </div>

    <div class="table-card">
      <div class="table-wrap">
        <table id="attendance-table">
          <thead>
            <tr>
              <th>ردیف</th>
              <th>نام و نام خانوادگی</th>
              <th>کد ملی / شناسه</th>
              <th>کلاس</th>
              <th>زنگ</th>
              <th>تاریخ</th>
              <th>وضعیت حضور</th>
              <th>مدت زمان حضور</th>
            </tr>
          </thead>
          <tbody id="table-body">
            ${rowsHtml || '<tr><td colspan="8" class="empty-row">داده‌ای برای نمایش وجود ندارد.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  </div>

  <script>
    function toFa(n) {
      var map = ['۰','۱','۲','۳','۴','۵','۶','۷','۸','۹'];
      return String(n).replace(/\\d/g, function(d){ return map[Number(d)] || d; });
    }

    function applyFilters() {
      var q = (document.getElementById('filter-search').value || '').trim().toLowerCase();
      var cls = document.getElementById('filter-class').value;
      var per = document.getElementById('filter-period').value;
      var st = document.getElementById('filter-status').value;
      var rows = document.querySelectorAll('#table-body tr[data-status]');
      var total = 0, present = 0, absent = 0, late = 0, excused = 0;

      rows.forEach(function(row) {
        var rowCls = row.getAttribute('data-class') || '';
        var rowPer = row.getAttribute('data-period') || '';
        var rowSt = row.getAttribute('data-status') || '';
        var rowSearch = row.getAttribute('data-search') || '';
        var show =
          (cls === 'all' || rowCls === cls) &&
          (per === 'all' || rowPer === per) &&
          (st === 'all' || rowSt === st) &&
          (!q || rowSearch.indexOf(q) !== -1);

        row.style.display = show ? '' : 'none';
        if (show) {
          total++;
          row.cells[0].textContent = toFa(total);
          if (rowSt === 'present') present++;
          else if (rowSt === 'absent') absent++;
          else if (rowSt === 'late') late++;
          else if (rowSt === 'excused') excused++;
        }
      });

      var pct = total > 0 ? Math.round(((present + late) / total) * 100) : 0;
      document.getElementById('stat-total').textContent = toFa(total);
      document.getElementById('stat-present').textContent = toFa(present);
      document.getElementById('stat-absent').textContent = toFa(absent);
      document.getElementById('stat-late').textContent = toFa(late);
      document.getElementById('stat-excused').textContent = toFa(excused);
      document.getElementById('stat-rate').textContent = toFa(pct) + '٪';
      document.getElementById('visible-count').textContent = 'نمایش ' + toFa(total) + ' مورد';
    }

    function csvCell(val) {
      var text = String(val == null ? '' : val).replace(/\\r?\\n/g, ' ').trim();
      return '"' + text.replace(/"/g, '""') + '"';
    }

    function downloadExcelCsv() {
      var headers = ['ردیف','نام و نام خانوادگی','کد ملی / شناسه','کلاس','زنگ','تاریخ','وضعیت حضور','مدت زمان حضور'];
      var lines = [headers.map(csvCell).join(',')];
      var rows = document.querySelectorAll('#table-body tr[data-status]');
      var idx = 0;
      rows.forEach(function(row) {
        if (row.style.display === 'none') return;
        idx++;
        var cells = row.querySelectorAll('td');
        lines.push([
          idx,
          cells[1].textContent,
          cells[2].textContent,
          cells[3].textContent,
          cells[4].textContent,
          cells[5].textContent,
          cells[6].textContent,
          cells[7].textContent
        ].map(csvCell).join(','));
      });
      var blob = new Blob(['\\uFEFF' + lines.join('\\r\\n')], { type: 'text/csv;charset=utf-8;' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'attendance-report-${safeFileDate}.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
  </script>
</body>
</html>`;
}
