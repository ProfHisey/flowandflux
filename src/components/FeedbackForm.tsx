import { useState, type FormEvent } from 'react';

/**
 * The feedback form on the About page. It posts straight to Formspree, which
 * emails each note to the site's author; no Formspree code loads, and nothing
 * leaves the browser until Send is pressed. Only what the visitor enters here
 * is sent: never a tool's settings, and nothing from the usage counting.
 *
 * Deliberately no name or school fields (the site is used by the author's own
 * students, and a form service keeps a copy). The email field is optional
 * and only there for anyone who wants a reply; Formspree uses it as the
 * reply-to address.
 */
export const FEEDBACK_ENDPOINT = 'https://formspree.io/f/mjyrygvb';

export interface FeedbackToolGroup {
  title: string;
  items: { id: string; name: string }[];
}

type Status =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'sent' }
  | { kind: 'error'; message: string };

const ROLES = [
  { value: '', label: 'Prefer not to say' },
  { value: 'student', label: 'A student' },
  { value: 'instructor', label: 'An instructor' },
  { value: 'other', label: 'Something else' },
];

const field =
  'w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 ' +
  'placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500';
const label = 'block text-sm font-medium text-slate-700 dark:text-slate-300';

export function FeedbackForm({
  tools,
  initialTool = '',
}: {
  tools: FeedbackToolGroup[];
  /** Module id to preselect: the tool the visitor came from, if any. */
  initialTool?: string;
}) {
  const known = (id: string) => tools.some((g) => g.items.some((m) => m.id === id));
  const [message, setMessage] = useState('');
  const [tool, setTool] = useState(known(initialTool) ? initialTool : '');
  const [role, setRole] = useState('');
  const [email, setEmail] = useState('');
  const [gotcha, setGotcha] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  const toolName = tools.flatMap((g) => g.items).find((m) => m.id === tool)?.name ?? 'The whole site';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!message.trim() || status.kind === 'sending') return;
    setStatus({ kind: 'sending' });
    const body = new FormData();
    body.append('message', message.trim());
    body.append('tool', toolName);
    if (role) body.append('role', role);
    // Formspree validates an `email` field when present, so an empty one is left out.
    if (email.trim()) body.append('email', email.trim());
    body.append('_subject', `FlowAndFlux feedback: ${toolName}`);
    body.append('_gotcha', gotcha);
    try {
      const res = await fetch(FEEDBACK_ENDPOINT, {
        method: 'POST',
        body,
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        setStatus({ kind: 'sent' });
        setMessage('');
        return;
      }
      const data = (await res.json().catch(() => null)) as { errors?: { field?: string; message?: string }[] } | null;
      // Field errors come as "should be an email", so name the field.
      const why = data?.errors
        ?.filter((x) => x.message)
        .map((x) => (x.field ? `${x.field} ${x.message}` : x.message))
        .join('; ');
      setStatus({ kind: 'error', message: why || `the form service answered ${res.status}` });
    } catch {
      setStatus({ kind: 'error', message: 'the form service could not be reached. Check your connection' });
    }
  };

  if (status.kind === 'sent') {
    return (
      <div role="status" className="space-y-3 rounded-lg bg-emerald-50 px-4 py-3 dark:bg-emerald-950/40">
        <p className="text-sm leading-relaxed text-emerald-900 dark:text-emerald-200">
          Thanks. Your note is on its way.
        </p>
        <button
          type="button"
          onClick={() => setStatus({ kind: 'idle' })}
          className="text-sm font-medium text-sky-700 underline decoration-sky-300 underline-offset-2 hover:text-sky-900 dark:text-sky-400 dark:decoration-sky-700 dark:hover:text-sky-300"
        >
          Send another
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="fb-message" className={label}>Your note</label>
        <textarea
          id="fb-message"
          required
          rows={5}
          maxLength={5000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="A bug, a confusing label, a number that looks wrong, or a tool you wish were here"
          className={field + ' resize-y leading-relaxed'}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="fb-tool" className={label}>Which tool?</label>
          <select id="fb-tool" value={tool} onChange={(e) => setTool(e.target.value)} className={field}>
            <option value="">The whole site</option>
            {tools.map((g) => (
              <optgroup key={g.title} label={g.title}>
                {g.items.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="fb-role" className={label}>You are</label>
          <select id="fb-role" value={role} onChange={(e) => setRole(e.target.value)} className={field}>
            {ROLES.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="fb-email" className={label}>
          Email <span className="font-normal text-slate-500 dark:text-slate-400">(only if you would like a reply)</span>
        </label>
        <input
          id="fb-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={field}
        />
      </div>

      {/* A trap for bots: hidden from people, and Formspree drops any note that fills it. */}
      <input
        type="text"
        name="_gotcha"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        value={gotcha}
        onChange={(e) => setGotcha(e.target.value)}
        style={{ display: 'none' }}
      />

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={status.kind === 'sending' || !message.trim()}
          className="rounded-lg bg-sky-600 px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
        >
          {status.kind === 'sending' ? 'Sending…' : 'Send'}
        </button>
        <p role="status" aria-live="polite" className="text-sm text-rose-700 dark:text-rose-300">
          {status.kind === 'error' && `That did not go through: ${status.message}. Your note is still here, so you can try again.`}
        </p>
      </div>

      <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
        Only what you enter here is sent, and only when you press Send. It goes through
        Formspree, a form service, which emails it to the site's author, and it is read only
        to improve the site. No name or school is needed.
      </p>
    </form>
  );
}
