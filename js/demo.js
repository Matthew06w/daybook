// Sample entries for trying the app: open it with ?demo. Saved separately from real entries.
import { today, toNum, fromNum } from './dates.js';
import { clean } from './store.js';

export function sample() {
  const t = toNum(today());
  const from = fromNum(t - 200);
  const habits = ['Read 10 pages', 'Exercise', 'Drink 2 L of water', 'Practise Chinese'].map((name, i) => ({ id: `h${i}`, name, from, rules: [] }));
  const weekly = { id: 'w', name: 'Clean the room', from, rules: [{ from, kind: 'days', days: [(t + 3) % 7] }] };
  const plants = { id: 'p', name: 'Water the plants', from, rules: [{ from, kind: 'every', every: 4, start: from }] };
  const notes = ['Agree the demo date\nAsk about the sensor order\nSend photos after', 'Went through the budget\nNext call in two weeks'];
  const journal = ['Good progress today. The wiring finally works and I finished early enough to go for a run.', 'Slow start, but I got the important things done.', 'Long day. Tomorrow I want to start with the hardest task.'];
  const classes = [
    { name: 'Circuits', room: 'Room 2.501', days: [0, 2, 4], start: '09:00', end: '10:30' },
    { name: 'Calculus', room: 'Lecture Hall 3', days: [1, 3], start: '10:00', end: '11:30' },
    { name: 'Design Studio', room: 'Studio 5', days: [2, 4], start: '13:00', end: '16:00' },
  ].map((c, i) => ({ ...c, id: `c${i}`, from }));
  const days = {};
  for (let n = 0; n <= 200; n++) {
    const seed = (n * 7919) % 97;
    days[fromNum(t - n)] = {
      h: habits.filter((_, i) => (n === 0 ? i % 2 === 0 : n < 6 - i || (seed + i * 31) % 10 > 2)).map((h) => h.id).concat(n && seed % 5 ? ['w', 'p'] : []),
      t: n === 0
        ? [{ id: 'a', text: 'Send the circuit drawing', done: true }, { id: 'b', text: 'Buy M3 screws', done: false }, { id: 'c', text: 'Edit the short video', done: false }]
        : [{ id: 'a', text: 'Reply to messages', done: true }, { id: 'b', text: 'Plan tomorrow', done: seed % 3 > 0 }],
      m: n === 0 || seed % 6 === 0 ? [{ id: 'm', title: n % 2 ? 'Budget call' : 'Mentor check-in', time: '14:30', notes: notes[n % 2] }] : [],
      j: n && seed % 3 === 0 ? journal[n % 3] : '',
    };
  }
  return clean({ v: 1, name: 'Sam', classes, habits: [...habits, weekly, plants], days });
}
