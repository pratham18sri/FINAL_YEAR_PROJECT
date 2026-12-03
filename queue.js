// Doctors, default consultation times and queue conventions follow SmartQueue's seed and estimator.
export const doctors = [
  {
    code: "A",
    name: "Dr. Ananya Sharma",
    specialty: "General Physician",
    room: 101,
    minutes: 8,
  },
  {
    code: "B",
    name: "Dr. Rajesh Verma",
    specialty: "Paediatrician",
    room: 102,
    minutes: 10,
  },
  {
    code: "C",
    name: "Dr. Meera Iyer",
    specialty: "Dermatologist",
    room: 201,
    minutes: 12,
  },
  {
    code: "D",
    name: "Dr. Arjun Mehta",
    specialty: "Orthopaedic Surgeon",
    room: 202,
    minutes: 15,
  },
];

export function newSession() {
  const rooms = Object.fromEntries(
    doctors.map(({ code }, index) => {
      const serving = 10 + index * 3;
      const waiting = [3, 1, 0, 2][index];
      return [
        code,
        {
          serving,
          waiting: Array.from({ length: waiting }, (_, i) => serving + i + 1),
          last: serving + waiting,
        },
      ];
    }),
  );
  return prepare({ rooms, ticket: null });
}

export function prepare(state) {
  state.events ??= [];
  for (const room of Object.values(state.rooms)) {
    room.held ??= [];
    room.completed ??= 0;
    room.paused ??= false;
  }
  return state;
}

export function label(code, n) {
  return code + "-" + String(n).padStart(3, "0");
}

export function waitMinutes(d, room, ahead = room.waiting.length) {
  return ((room.serving === null ? 0 : 1) + ahead) * d.minutes;
}

export function change(state, action) {
  const { type, code, number } = action;
  const room = state.rooms[code];
  if (!room) throw Error("Select a consultation room.");
  let message;
  let token = number;
  if (type === "join" || type === "walkin") {
    if (room.paused) throw Error("Intake is paused for this room.");
    if (type === "join" && state.ticket)
      throw Error("Close your current ticket first.");
    token = ++room.last;
    room.waiting.push(token);
    if (type === "join")
      state.ticket = { code, number: token, completed: false };
    message = type === "join" ? "Patient token issued" : "Walk-in registered";
  } else if (type === "advance") {
    if (room.serving !== number || (number === null && !room.waiting.length))
      throw Error("Queue changed. Check the current token.");
    if (number !== null) {
      room.completed++;
      if (state.ticket?.code === code && state.ticket.number === number)
        state.ticket.completed = true;
    }
    room.serving = room.waiting.shift() ?? null;
    token = room.serving;
    message = token === null ? "Consultation finished" : "Called to room";
  } else if (type === "hold" || type === "recall") {
    const from = type === "hold" ? room.waiting : room.held;
    const index = from.indexOf(number);
    if (index < 0) throw Error("Token has already moved.");
    from.splice(index, 1);
    if (type === "hold") room.held.push(number);
    else room.waiting.unshift(number);
    message = type === "hold" ? "Token placed on hold" : "Recalled to front";
  } else if (type === "pause" || type === "resume") {
    room.paused = type === "pause";
    message = room.paused ? "Intake paused" : "Intake reopened";
  } else if (type === "release") {
    if (
      state.ticket?.code !== code ||
      state.ticket.number !== number ||
      room.serving === number
    )
      throw Error("Ticket cannot be closed now.");
    room.waiting = room.waiting.filter((n) => n !== number);
    room.held = room.held.filter((n) => n !== number);
    message = state.ticket.completed ? "Ticket archived" : "Patient left queue";
    state.ticket = null;
  } else throw Error("Unknown queue action.");
  const event = { code, token, message, time: Date.now() };
  state.events.unshift(event);
  state.events.length = Math.min(80, state.events.length);
  return event;
}
