import { doctors, newSession, waitMinutes, takeToken, advance, releaseToken, label } from './queue.js';

const $ = id => document.getElementById(id);
const key = 'smartqueue-demo-v1';
let state = newSession();
try {
  const saved = JSON.parse(sessionStorage.getItem(key));
  if (saved && doctors.every(d => Array.isArray(saved.rooms?.[d.code]?.waiting))) state = saved;
} catch { /* A fresh demo also works when browser storage is disabled. */ }

function update(message) {
  try { sessionStorage.setItem(key, JSON.stringify(state)); } catch { /* Keep the session in memory. */ }
  render();
  $('notice').textContent = message;
}

function render() {
  const query = $('search').value.trim().toLowerCase();
  const visible = doctors.filter(d => (d.name + ' ' + d.specialty).toLowerCase().includes(query));
  const nextWait = d => waitMinutes(d, state.rooms[d.code], state.rooms[d.code].waiting.length);
  if ($('sort').value === 'wait') visible.sort((a, b) => nextWait(a) - nextWait(b));
  $('rooms').innerHTML = visible.map(d => {
    const room = state.rooms[d.code];
    return `<article><div class="roomhead"><span class="roomcode">ROOM ${d.room}</span><span>Serving <strong>${room.serving === null ? '—' : label(d.code, room.serving)}</strong></span></div>
    <h3>${d.name}</h3><p>${d.specialty}</p><div class="roomfoot"><span><strong>${nextWait(d)} min</strong> est. wait<br>${room.waiting.length} waiting</span>
    <button data-code="${d.code}" aria-label="Take a token for ${d.name}" ${state.ticket ? 'disabled' : ''}>Take token</button></div></article>`;
  }).join('') || '<p class="empty">No matching doctors. Try another name or specialty.</p>';
  const t = state.ticket;
  const room = state.rooms[$('demo-room').value];
  $('advance').disabled = room.serving === null && !room.waiting.length;
  if (!t) {
    $('ticket').innerHTML = '<div class="stub">— — —</div><h3>No active token</h3><p>Take a token from a consultation room. Your number and estimated wait will appear here.</p>';
    return;
  }
  const d = doctors.find(d => d.code === t.code);
  const line = state.rooms[t.code];
  const serving = line.serving === t.number;
  const ahead = line.waiting.indexOf(t.number);
  const status = t.completed ? 'Visit complete' : serving ? 'Your turn' : ahead === 0 ? 'Next in line' : 'In the queue';
  const detail = t.completed ? 'Your consultation has finished.' : serving ? 'Please proceed to room ' + d.room + '.' :
    `${ahead} waiting ahead · Est. ${waitMinutes(d, line, ahead)} min`;
  $('ticket').innerHTML = `<div class="stub">${label(t.code, t.number)}</div><h3>${status}</h3><p>${detail}</p><p>${d.name}<br>Room ${d.room}</p>
  ${serving ? '' : '<button id="release">' + (t.completed ? 'Close token' : 'Leave queue') + '</button>'}`;
  $('release')?.addEventListener('click', () => { releaseToken(state); update('Token closed.'); });
}

$('demo-room').innerHTML = doctors.map(d => `<option value="${d.code}">${d.room} · ${d.specialty}</option>`).join('');
$('rooms').addEventListener('click', event => {
  const button = event.target.closest('button[data-code]');
  if (!button || state.ticket) return;
  const code = button.dataset.code;
  takeToken(state, code);
  $('demo-room').value = code;
  update('Your token is ' + label(code, state.ticket.number) + '.');
  $('mytoken').setAttribute('tabindex', '-1');
  $('mytoken').focus();
});
$('advance').addEventListener('click', () => {
  advance(state, $('demo-room').value);
  update('Consultation advanced.');
  $('notice').textContent = 'Consultation advanced. ' + $('ticket h3').textContent + '.';
});
$('demo-room').addEventListener('change', render);
$('search').addEventListener('input', render);
$('sort').addEventListener('change', render);
render();
