const DAY = 86400000;
export const addDays = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
export const lateBy = (inv, today) => Math.round((Date.parse(today) - Date.parse(inv.dueDate)) / DAY);
export const cooling = (inv, today) => (!!inv.promisedDate && today <= inv.promisedDate) || !!inv.lastContacted && (Date.parse(today) - Date.parse(inv.lastContacted)) / DAY < 3;
export const usd = (cents) => '$' + (cents / 100).toFixed(2);

export const KINDS = {
  heads_up: { title: 'Due date heads-up', subject: 'Upcoming payment' },
  friendly: { title: 'Friendly reminder', subject: 'Payment reminder', level: 1 },
  firm: { title: 'Firm reminder', subject: 'Overdue payment', level: 2 },
  final: { title: 'Final notice', subject: 'Final notice: payment overdue', level: 3 },
  plan: { title: 'Offer a payment plan', subject: 'A payment plan for your invoice' },
  clarify: { title: 'Ask about the dispute', subject: 'About your concern' },
  thanks: { title: 'Thank-you note', subject: 'Payment received, thank you' },
};

// which emails make sense right now, the recommended one first
export function options(inv, today) {
  if (inv.paid) return ['thanks'];
  if (inv.disputed) return ['clarify'];
  if (cooling(inv, today)) return [];
  const late = lateBy(inv, today);
  if (late <= 0) return ['heads_up'];
  const list = late >= 14 ? ['final', 'firm', 'friendly'] : late >= 7 ? ['firm', 'friendly'] : ['friendly', 'firm'];
  if (inv.cents >= 50000) list.push('plan');
  return list.filter((k) => !KINDS[k].level || KINDS[k].level >= (inv.highest || 0));   // never go softer
}

export function split(cents, today) {
  const part = Math.floor(cents / 3);
  return [part, part, cents - 2 * part].map((c, i) => ({ cents: c, due: addDays(today, 14 * (i + 1)) }));
}

export function template(kind, inv, plan, sender) {
  const amount = usd(inv.cents);
  const body = {
    heads_up: `A quick note that your invoice of ${amount} is due on ${inv.dueDate}. Let me know if you need anything from me.`,
    friendly: `I hope you're doing well. Your invoice of ${amount} was due on ${inv.dueDate}. Could you take a look when you get a chance?`,
    firm: `Your invoice of ${amount}, due on ${inv.dueDate}, is still unpaid. Please arrange payment, or tell me the date I can expect it.`,
    final: `This is a final reminder that ${amount}, due on ${inv.dueDate}, is still unpaid. Please pay now or contact me today.`,
    plan: `To make your invoice of ${amount} easier to pay, you can split it: ${plan.map((p) => `${usd(p.cents)} by ${p.due}`).join(', ')}. Does that work for you?`,
    clarify: `Thanks for raising your concern about the invoice of ${amount}. Could you tell me which part doesn't match what we agreed, so we can sort it out?`,
    thanks: `I've received your payment of ${amount}. Thank you, it was a pleasure working with you.`,
  }[kind];
  return `Hi ${inv.client},\n\n${body}\n\nBest regards,\n${sender}`;
}

// an AI draft may only use numbers we calculated
export function safe(message, inv, plan) {
  let rest = message.replaceAll(',', '').replaceAll(inv.client, '');
  for (const d of [inv.dueDate, ...plan.map((p) => p.due)]) rest = rest.replaceAll(d, '');
  const ok = [inv.cents / 100, ...plan.map((p) => p.cents / 100)];
  return message.replaceAll(',', '').includes((inv.cents / 100).toFixed(2))
    && (rest.match(/\d+(\.\d+)?/g) || []).every((n) => ok.includes(Number(n)));
}
