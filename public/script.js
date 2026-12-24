// Attendance Manager Plus - frontend

// Backend API. The Express server also serves this page, so a relative URL works.
// If you host the frontend separately, put the full backend URL here,
// e.g. 'https://your-backend.onrender.com/api'

const API = location.hostname.endsWith('vercel.app')
    ? 'https://attendancemanager-twilio.onrender.com/api'
    : '/api';

const STATUSES = ['Present', 'Absent', 'Late'];
const ROW_COLORS = { Present: 'table-success', Absent: 'table-danger', Late: 'table-warning' };

const $ = (id) => document.getElementById(id);
let students = []; // students for the selected date

// Today's date as YYYY-MM-DD (local time)
function today() {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
}

// Escape text before putting it into HTML
function esc(value) {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(value ?? '').replace(/[&<>"']/g, (c) => map[c]);
}

// Small fetch helper: sends/receives JSON and throws the server's error message
async function api(path, method = 'GET', body) {
    const res = await fetch(API + path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || `Request failed (${res.status})`);
    return data;
}

function showMessage(text, type = 'success') {
    const box = $('message');
    box.className = `alert alert-${type} shadow`;
    box.textContent = text;
    clearTimeout(showMessage.timer);
    showMessage.timer = setTimeout(() => box.classList.add('d-none'), 5000);
}

// ---------- Load & display ----------
async function loadStudents() {
    try {
        students = await api(`/students?date=${$('date').value}`);
    } catch (err) {
        students = [];
        showMessage(err.message, 'danger');
    }
    render();
}

function percentCell(s) {
    if (s.percentage === null) return '<span class="text-muted">-</span>';
    const color = s.percentage < 75 ? 'text-danger fw-bold' : '';
    return `<span class="${color}">${s.percentage}%</span> <small class="text-muted">(${s.attended}/${s.total} days)</small>`;
}

function rowHtml(s) {
    const options = STATUSES
        .map((status) => `<option ${s.status === status ? 'selected' : ''}>${status}</option>`)
        .join('');
    return `
        <tr class="${ROW_COLORS[s.status] || ''}">
            <td>${esc(s.rollNumber)}</td>
            <td>
                ${esc(s.name)}
                ${s.smsSent ? '<span class="badge bg-danger ms-1">SMS sent</span>' : ''}
            </td>
            <td class="d-none d-md-table-cell">${esc(s.phoneNumber)}</td>
            <td>${percentCell(s)}</td>
            <td>
                <select class="form-select form-select-sm" style="min-width: 8rem" data-id="${esc(s._id)}">
                    <option value="" disabled ${s.status ? '' : 'selected'}>Not marked</option>
                    ${options}
                </select>
            </td>
            <td><button class="btn btn-sm btn-outline-danger" data-delete="${esc(s._id)}">Delete</button></td>
        </tr>`;
}

function render() {
    $('student-rows').innerHTML = students.length
        ? students.map(rowHtml).join('')
        : '<tr><td colspan="6" class="text-center text-muted py-4">No students yet. Add students using the form above.</td></tr>';

    const count = (status) => students.filter((s) => s.status === status).length;
    $('summary').innerHTML = `
        <span class="badge bg-secondary fs-6">Total: ${students.length}</span>
        <span class="badge bg-success fs-6">Present: ${count('Present')}</span>
        <span class="badge bg-danger fs-6">Absent: ${count('Absent')}</span>
        <span class="badge bg-warning text-dark fs-6">Late: ${count('Late')}</span>
        <span class="badge bg-light text-dark border fs-6">Not marked: ${count(null)}</span>`;

    $('mark-rest').disabled = count(null) === 0;
    $('send-sms').disabled = count('Absent') === 0;
}

// Save one or more statuses for the selected date, then refresh the table
async function saveAttendance(records) {
    try {
        await api('/attendance', 'PUT', { date: $('date').value, records });
    } catch (err) {
        showMessage(err.message, 'danger');
    }
    await loadStudents();
}

// ---------- Events ----------

// Add a student
$('student-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    try {
        const data = await api('/students', 'POST', Object.fromEntries(new FormData(form)));
        showMessage(data.message);
        form.reset();
        await loadStudents();
    } catch (err) {
        showMessage(err.message, 'danger');
    }
});

// Change a student's status (saved immediately)
$('student-rows').addEventListener('change', (e) => {
    if (e.target.dataset.id) {
        saveAttendance([{ studentId: e.target.dataset.id, status: e.target.value }]);
    }
});

// Delete a student
$('student-rows').addEventListener('click', async (e) => {
    const id = e.target.dataset.delete;
    if (!id) return;
    const student = students.find((s) => String(s._id) === id);
    if (!confirm(`Delete ${student.name} and all of their attendance records?`)) return;
    try {
        const data = await api(`/students/${encodeURIComponent(id)}`, 'DELETE');
        showMessage(data.message);
    } catch (err) {
        showMessage(err.message, 'danger');
    }
    await loadStudents();
});

// Mark every student who is not marked yet as Present
$('mark-rest').addEventListener('click', () => {
    const records = students
        .filter((s) => !s.status)
        .map((s) => ({ studentId: s._id, status: 'Present' }));
    saveAttendance(records);
});

// Send SMS alerts to absent students
$('send-sms').addEventListener('click', async () => {
    const button = $('send-sms');
    button.disabled = true;
    button.textContent = 'Sending...';
    try {
        const data = await api('/send-sms', 'POST', { date: $('date').value });
        showMessage(data.message);
    } catch (err) {
        showMessage(err.message, 'danger');
    }
    button.textContent = 'Send SMS to Absentees';
    await loadStudents();
});

$('date').addEventListener('change', loadStudents);

// Start with today's attendance
$('date').max = today();
$('date').value = today();
loadStudents();
