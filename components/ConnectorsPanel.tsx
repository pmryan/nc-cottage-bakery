'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';

type FieldStatus = {
  key: string;
  label: string;
  secret: boolean;
  help?: string;
  placeholder?: string;
  options?: string[];
  configured: boolean;
  value: string | null;
};

type ConnectorStatus = {
  id: string;
  name: string;
  group: string;
  description: string;
  docsUrl?: string;
  enabled: boolean;
  callbackUrl: string | null;
  fields: FieldStatus[];
};

type ConnectorsResponse = {
  writable: boolean;
  origin: string;
  store: string;
  connectors: ConnectorStatus[];
};

const GROUP_LABEL: Record<string, string> = {
  app: 'App',
  auth: 'Customer logins',
  email: 'Email',
  payments: 'Payments',
  storage: 'Uploads',
};

export function ConnectorsPanel() {
  const [data, setData] = useState<ConnectorsResponse | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [open, setOpen] = useState(true);

  async function load() {
    const res = await fetch('/api/admin/connectors', { credentials: 'include' });
    if (!res.ok) {
      toast.error('Could not load connector status');
      return;
    }
    const json = (await res.json()) as ConnectorsResponse;
    setData(json);
  }

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      load().catch(() => undefined);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  function setDraft(connectorId: string, key: string, value: string) {
    setDrafts((prev) => ({
      ...prev,
      [connectorId]: { ...prev[connectorId], [key]: value },
    }));
  }

  async function save(connector: ConnectorStatus) {
    const values = drafts[connector.id] || {};
    if (Object.values(values).every((value) => !value.trim())) {
      toast.error('Enter at least one value to save');
      return;
    }
    setSaving(connector.id);
    try {
      const res = await fetch('/api/admin/connectors', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connectorId: connector.id, values }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Save failed');
        return;
      }
      setDrafts((prev) => ({ ...prev, [connector.id]: {} }));
      toast.success(`Saved ${connector.name} to .env.local`);
      await load();
    } catch {
      toast.error('Save failed');
    } finally {
      setSaving(null);
    }
  }

  async function clear(connector: ConnectorStatus) {
    if (!connector.fields.some((field) => field.configured)) {
      toast.error('Nothing saved for this connector');
      return;
    }
    setSaving(connector.id);
    try {
      const res = await fetch('/api/admin/connectors', {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connectorId: connector.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Remove failed');
        return;
      }
      setDrafts((prev) => ({ ...prev, [connector.id]: {} }));
      toast.success(`Removed ${connector.name} from .env.local`);
      await load();
    } catch {
      toast.error('Remove failed');
    } finally {
      setSaving(null);
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Copied callback URL');
    } catch {
      toast.error('Could not copy');
    }
  }

  if (!data) return null;

  const grouped = data.connectors.reduce<Record<string, ConnectorStatus[]>>((acc, connector) => {
    (acc[connector.group] ||= []).push(connector);
    return acc;
  }, {});

  return (
    <section className="bg-white rounded-3xl border border-[#D4C5B0] p-6 mb-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Connectors &amp; tokens</h2>
          <p className="text-sm text-[#5C4636] mt-1 max-w-2xl">
            Secrets stay on the server in <code className="text-xs">{data.store}</code>. This
            screen never shows secret values. Customer login buttons appear only for providers that
            are fully configured.
          </p>
        </div>
        <button
          onClick={() => setOpen((value) => !value)}
          className="text-sm px-4 py-2 rounded-full border border-[#D4C5B0] hover:bg-[#F1EBE0]"
        >
          {open ? 'Hide' : 'Show'}
        </button>
      </div>

      {open && (
        <div className="mt-6 space-y-8">
          {!data.writable && (
            <p className="text-sm bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl px-4 py-3">
              This environment is read-only. Add tokens in the Vercel dashboard under Settings →
              Environment Variables, then redeploy.
            </p>
          )}

          {Object.entries(grouped).map(([group, connectors]) => (
            <div key={group}>
              <h3 className="text-xs uppercase tracking-wide text-[#6B5F52] mb-3">
                {GROUP_LABEL[group] || group}
              </h3>
              <div className="grid gap-4 md:grid-cols-2">
                {connectors.map((connector) => (
                  <article
                    key={connector.id}
                    className="rounded-2xl border border-[#E6DCCD] p-4 bg-[#FDFAF6]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-medium">{connector.name}</div>
                        <p className="text-xs text-[#6B5F52] mt-1">{connector.description}</p>
                      </div>
                      <span
                        className={`shrink-0 text-xs px-2 py-0.5 rounded-full ${
                          connector.enabled
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-[#F1EBE0] text-[#6B5F52]'
                        }`}
                      >
                        {connector.enabled ? 'Configured' : 'Missing'}
                      </span>
                    </div>

                    {connector.callbackUrl && (
                      <div className="mt-3">
                        <div className="text-[11px] uppercase tracking-wide text-[#6B5F52]">
                          OAuth callback URL
                        </div>
                        <div className="mt-1 flex items-center gap-2">
                          <code className="text-[11px] break-all text-[#3F2A1E] flex-1">
                            {connector.callbackUrl}
                          </code>
                          <button
                            type="button"
                            onClick={() => copy(connector.callbackUrl!)}
                            className="text-xs px-2 py-1 rounded-full border border-[#D4C5B0] hover:bg-white"
                          >
                            Copy
                          </button>
                        </div>
                      </div>
                    )}

                    {connector.docsUrl && (
                      <a
                        href={connector.docsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-block mt-2 text-xs text-[#5C6B57] underline"
                      >
                        Provider console
                      </a>
                    )}

                    <div className="mt-3 space-y-3">
                      {connector.fields.map((field) => (
                        <label key={field.key} className="block">
                          <span className="text-xs text-[#5C4636]">
                            {field.label}
                            {field.configured ? ' (set)' : ''}
                          </span>
                          {field.options ? (
                            <select
                              disabled={!data.writable}
                              value={
                                drafts[connector.id]?.[field.key] ??
                                field.value ??
                                field.placeholder ??
                                ''
                              }
                              onChange={(event) =>
                                setDraft(connector.id, field.key, event.target.value)
                              }
                              className="mt-1 w-full rounded-xl border border-[#D4C5B0] bg-white px-3 py-2 text-sm disabled:opacity-60"
                            >
                              {field.options.map((option) => (
                                <option key={option} value={option}>
                                  {option}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type={field.secret ? 'password' : 'text'}
                              autoComplete="off"
                              disabled={!data.writable}
                              placeholder={
                                field.secret
                                  ? field.configured
                                    ? 'Leave blank to keep the current value'
                                    : field.placeholder || 'Paste token'
                                  : field.value || field.placeholder || ''
                              }
                              value={
                                drafts[connector.id]?.[field.key] ??
                                (field.secret ? '' : field.value ?? '')
                              }
                              onChange={(event) =>
                                setDraft(connector.id, field.key, event.target.value)
                              }
                              className="mt-1 w-full rounded-xl border border-[#D4C5B0] bg-white px-3 py-2 text-sm disabled:opacity-60"
                            />
                          )}
                          {field.help && (
                            <span className="block text-[11px] text-[#6B5F52] mt-1">{field.help}</span>
                          )}
                        </label>
                      ))}
                    </div>

                    {data.writable && (
                      <div className="mt-4 flex flex-col gap-2">
                        <button
                          type="button"
                          onClick={() => save(connector)}
                          disabled={saving === connector.id}
                          className="w-full h-10 rounded-xl bg-[#5C6B57] text-white text-sm font-medium disabled:opacity-60"
                        >
                          {saving === connector.id ? 'Saving...' : 'Save to .env.local'}
                        </button>
                        {connector.fields.some((field) => field.configured) && (
                          <button
                            type="button"
                            onClick={() => clear(connector)}
                            disabled={saving === connector.id}
                            className="w-full h-10 rounded-xl border border-[#D4C5B0] text-sm text-[#5C4636] hover:bg-white disabled:opacity-60"
                          >
                            Remove saved values
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
