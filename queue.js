// Doctors, default consultation times and queue conventions follow SmartQueue's seed and estimator.
export const doctors = [
  { code: 'A', name: 'Dr. Ananya Sharma', specialty: 'General Physician', room: 101, minutes: 8 },
  { code: 'B', name: 'Dr. Rajesh Verma', specialty: 'Paediatrician', room: 102, minutes: 10 },
  { code: 'C', name: 'Dr. Meera Iyer', specialty: 'Dermatologist', room: 201, minutes: 12 },
  { code: 'D', name: 'Dr. Arjun Mehta', specialty: 'Orthopaedic Surgeon', room: 202, minutes: 15 },
];

export function newSession() {
  const rooms = Object.fromEntries(doctors.map(({ code }, index) => {
    const serving = 10 + index * 3;
    const waiting = [3, 1, 0, 2][index];
    return [code, { serving, waiting: Array.from({ length: waiting }, (_, i) => serving + i + 1), last: serving + waiting }];
  }));
  return { rooms, ticket: null };
}

export function waitMinutes(doctor, room, ahead) {
  // In the step-based simulation each active consultation starts at elapsed time zero.
  return ((room.serving === null ? 0 : 1) + ahead) * doctor.minutes;
}

export function takeToken(state, code) {
  if (state.ticket) return;
  const room = state.rooms[code];
  const number = ++room.last;
  room.waiting.push(number);
  state.ticket = { code, number, completed: false };
}

export function advance(state, code) {
  const room = state.rooms[code];
  if (state.ticket?.code === code && state.ticket.number === room.serving) state.ticket.completed = true;
  room.serving = room.waiting.shift() ?? null;
}

export function releaseToken(state) {
  const ticket = state.ticket;
  if (!ticket) return;
  const room = state.rooms[ticket.code];
  if (room.serving === ticket.number) return;
  room.waiting = room.waiting.filter(number => number !== ticket.number);
  state.ticket = null;
}

export function label(code, number) {
  return code + '-' + String(number).padStart(3, '0');
}
