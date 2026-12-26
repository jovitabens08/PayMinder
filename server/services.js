import nodemailer from 'nodemailer';
import { PayPalAgentToolkit } from '@paypal/agent-toolkit/ai-sdk';

export const hasPayPal = !!(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET);

// returns null when there is no key or the call fails, so callers can fall back
export async function claude(system, content) {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'claude-haiku-5-5', max_tokens: 600, system, messages: [{ role: 'user', content }] }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(await res.text());
    const data = await res.json();
    return data.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
  } catch (e) {
    console.error('Claude failed:', e.message);
    return null;
  }
}

let tools;
export async function paypal(name, args) {
  tools ||= new PayPalAgentToolkit({
    clientId: process.env.PAYPAL_CLIENT_ID,
    clientSecret: process.env.PAYPAL_CLIENT_SECRET,
    configuration: { actions: { invoices: { create: true, get: true, send: true, sendReminder: true } }, context: { sandbox: true } },
  }).getTools();
  const out = await tools[name].execute(args, {});
  const text = typeof out === 'string' ? out : JSON.stringify(out);
  if (/failed to|"error"|_ERROR|INVALID_/i.test(text)) throw new Error('PayPal: ' + text.slice(0, 300));
  return text;
}


export async function sendMail(to, subject, text, name = 'PayMinder', replyTo) {
  const { MAIL_USER: user, MAIL_PASS: pass } = process.env;
  if (!user || !pass) throw Object.assign(new Error('Add MAIL_USER and MAIL_PASS to .env to send email'), { status: 409 });
  await nodemailer.createTransport({ service: 'gmail', auth: { user, pass } })
    .sendMail({ from: { name, address: user }, replyTo, to, subject, text });
}
