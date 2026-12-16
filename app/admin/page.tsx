'use client';

import { useState, useEffect } from 'react';
import { getActiveMenuConfig, saveMenuConfig, resetMenuConfig } from '@/lib/menu-config';
import { MenuConfig, MenuItem, Question, QuestionOption, AnswerValue, Operator } from '@/lib/types';

type MenuBackup = {
  id: string;
  timestamp: string;
  note?: string;
  config: MenuConfig;
};

type ScrapedQuestion = {
  label: string;
  options: QuestionOption[];
};
import { QuestionRenderer } from '@/components/QuestionRenderer';
import { ConnectorsPanel } from '@/components/ConnectorsPanel';
import { bakeryName, backupsStorageKey, brandEmoji, storagePrefix } from '@/lib/site';
import { toast } from 'sonner';
import Link from 'next/link';

export default function MenuAdmin() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [password, setPassword] = useState('');
  const [config, setConfig] = useState<MenuConfig | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [backups, setBackups] = useState<MenuBackup[]>([]);

  // Live preview state for the currently selected question
  const [previewSelections, setPreviewSelections] = useState<Record<string, AnswerValue>>({});

  // Load config on mount
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const active = getActiveMenuConfig();
      setConfig(active);
      if (active.items.length > 0) setSelectedItemId(active.items[0].id);
      try {
        const raw = localStorage.getItem(backupsStorageKey());
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        setBackups(Array.isArray(parsed) ? (parsed as MenuBackup[]) : []);
      } catch {
        setBackups([]);
      }
    });
    fetch('/api/admin/session')
      .then((res) => {
        if (res.ok) setIsAuthenticated(true);
      })
      .catch(() => undefined);
    return () => cancelAnimationFrame(frame);
  }, []);

  const selectedItem = config?.items.find((i) => i.id === selectedItemId) || null;

  async function handleLogin() {
    if (loginBusy) return;
    setLoginBusy(true);
    setLoginError('');
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setIsAuthenticated(true);
        setPassword('');
        setLoginError('');
        toast.success('Welcome to the Menu Editor');
      } else {
        const message = typeof data.error === 'string' ? data.error : 'Incorrect password';
        setLoginError(message);
        toast.error(message);
      }
    } catch {
      const message = 'Could not reach the admin login service';
      setLoginError(message);
      toast.error(message);
    } finally {
      setLoginBusy(false);
    }
  }

  function updateConfig(updater: (prev: MenuConfig) => MenuConfig) {
    if (!config) return;
    const next = updater(config);
    setConfig(next);
    setHasUnsavedChanges(true);
  }

  function updateSelectedItem(updates: Partial<MenuItem>) {
    if (!selectedItemId) return;
    updateConfig((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === selectedItemId ? { ...item, ...updates } : item
      ),
    }));
  }

  function updateQuestion(questionId: string, updates: Partial<Question>) {
    if (!selectedItemId) return;
    updateConfig((prev) => ({
      ...prev,
      items: prev.items.map((item) => {
        if (item.id !== selectedItemId) return item;
        return {
          ...item,
          questions: item.questions.map((q) =>
            q.id === questionId ? { ...q, ...updates } : q
          ),
        };
      }),
    }));
  }

  function addNewQuestion() {
    if (!selectedItemId) return;

    const newQ: Question = {
      id: `q-${Date.now()}`,
      label: 'New Question',
      type: 'select',
      required: false,
      options: [
        { value: 'option-1', label: 'Option 1' },
        { value: 'option-2', label: 'Option 2 (+$5)', priceDelta: 5 },
      ],
    };

    updateConfig((prev) => ({
      ...prev,
      items: prev.items.map((item) => {
        if (item.id !== selectedItemId) return item;
        return {
          ...item,
          questions: [...item.questions, newQ],
        };
      }),
    }));
    toast.success('New question added');
  }

  function deleteQuestion(questionId: string) {
    if (!selectedItemId) return;
    if (!confirm('Delete this question?')) return;

    updateConfig((prev) => ({
      ...prev,
      items: prev.items.map((item) => {
        if (item.id !== selectedItemId) return item;
        return {
          ...item,
          questions: item.questions.filter((q) => q.id !== questionId),
        };
      }),
    }));
    toast.info('Question deleted');
  }

  function moveQuestion(questionId: string, direction: 'up' | 'down') {
    if (!selectedItemId) return;

    updateConfig((prev) => {
      return {
        ...prev,
        items: prev.items.map((item) => {
          if (item.id !== selectedItemId) return item;

          const questions = [...item.questions];
          const index = questions.findIndex(q => q.id === questionId);
          if (index === -1) return item;

          const newIndex = direction === 'up' ? index - 1 : index + 1;
          if (newIndex < 0 || newIndex >= questions.length) return item;

          // Swap
          [questions[index], questions[newIndex]] = [questions[newIndex], questions[index]];

          return { ...item, questions };
        }),
      };
    });
  }

  // Drag and Drop reordering for questions
  function handleQuestionDragStart(e: React.DragEvent, questionId: string) {
    e.dataTransfer.setData('text/plain', questionId);
  }

  function handleQuestionDragOver(e: React.DragEvent) {
    e.preventDefault();
  }

  function handleQuestionDrop(e: React.DragEvent, targetQuestionId: string) {
    e.preventDefault();
    if (!selectedItemId) return;

    const draggedId = e.dataTransfer.getData('text/plain');
    if (draggedId === targetQuestionId) return;

    updateConfig((prev) => {
      return {
        ...prev,
        items: prev.items.map((item) => {
          if (item.id !== selectedItemId) return item;

          const questions = [...item.questions];
          const fromIndex = questions.findIndex(q => q.id === draggedId);
          const toIndex = questions.findIndex(q => q.id === targetQuestionId);

          if (fromIndex === -1 || toIndex === -1) return item;

          const [moved] = questions.splice(fromIndex, 1);
          questions.splice(toIndex, 0, moved);

          return { ...item, questions };
        }),
      };
    });
  }

  function addOptionToQuestion(questionId: string) {
    if (!selectedItemId) return;

    const newOpt: QuestionOption = {
      value: `opt-${Date.now()}`,
      label: 'New Option',
      priceDelta: 0,
    };

    updateConfig((prev) => ({
      ...prev,
      items: prev.items.map((item) => {
        if (item.id !== selectedItemId) return item;
        return {
          ...item,
          questions: item.questions.map((q) => {
            if (q.id !== questionId) return q;
            return {
              ...q,
              options: [...(q.options || []), newOpt],
            };
          }),
        };
      }),
    }));
  }

  function updateOption(questionId: string, optIndex: number, updates: Partial<QuestionOption>) {
    if (!selectedItemId) return;

    updateConfig((prev) => ({
      ...prev,
      items: prev.items.map((item) => {
        if (item.id !== selectedItemId) return item;
        return {
          ...item,
          questions: item.questions.map((q) => {
            if (q.id !== questionId) return q;
            const options = [...(q.options || [])];
            options[optIndex] = { ...options[optIndex], ...updates };
            return { ...q, options };
          }),
        };
      }),
    }));
  }

  function deleteOption(questionId: string, optIndex: number) {
    if (!selectedItemId) return;

    updateConfig((prev) => ({
      ...prev,
      items: prev.items.map((item) => {
        if (item.id !== selectedItemId) return item;
        return {
          ...item,
          questions: item.questions.map((q) => {
            if (q.id !== questionId) return q;
            const options = (q.options || []).filter((_, i) => i !== optIndex);
            return { ...q, options };
          }),
        };
      }),
    }));
  }

  function saveToLocalStorage() {
    if (!config) return;
    saveMenuConfig(config);
    setHasUnsavedChanges(false);
    toast.success('Menu saved! Changes are now live on this device.', {
      description: 'Refresh the home page to see updates.',
    });
  }

  function handleExport() {
    if (!config) return;
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${storagePrefix()}-menu-config.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Config exported as JSON');
  }

  function handleReset() {
    if (!confirm('Reset to the original default menu? All your edits will be lost.')) return;
    resetMenuConfig();
    const fresh = getActiveMenuConfig();
    setConfig(fresh);
    setSelectedItemId(fresh.items[0]?.id || null);
    setHasUnsavedChanges(false);
    toast.success('Menu reset to original defaults');
  }

  // Import support (full JSON or quick Bakesy PDF text scrape)
  const [importText, setImportText] = useState("");
  const [importMode, setImportMode] = useState<'json' | 'bakesy-text'>('json');
  const [showImportModal, setShowImportModal] = useState(false);

  // Backup system (versioned snapshots of the full menu + options config)
  const BACKUPS_KEY = backupsStorageKey();
  const MAX_BACKUPS = 10;
  const [showBackupsModal, setShowBackupsModal] = useState(false);

  function loadBackups(): MenuBackup[] {
    try {
      const raw = localStorage.getItem(BACKUPS_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed as MenuBackup[] : [];
    } catch {
      return [];
    }
  }

  function persistBackups(list: MenuBackup[]) {
    localStorage.setItem(BACKUPS_KEY, JSON.stringify(list.slice(0, MAX_BACKUPS)));
    setBackups(list.slice(0, MAX_BACKUPS));
  }

  function createBackup(note?: string) {
    if (!config) return;
    const timestamp = new Date().toISOString();
    const backup = {
      id: 'backup-' + Date.now(),
      timestamp,
      config: JSON.parse(JSON.stringify(config)), // deep clone
      note: note || `Manual backup (${new Date().toLocaleString()})`,
    };
    const current = loadBackups();
    const updated = [backup, ...current];
    persistBackups(updated);

    // Also download a dated file for off-browser safety
    const filename = `${storagePrefix()}-menu-backup-${timestamp.slice(0,19).replace(/[:T]/g, '-')}.json`;
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);

    toast.success('Backup created and downloaded', {
      description: filename,
    });
  }

  function restoreBackup(backup: MenuBackup) {
    if (!confirm('Restore this backup? Current editor changes will be replaced (you can backup first).')) return;

    const restoredConfig = JSON.parse(JSON.stringify(backup.config));
    setConfig(restoredConfig);
    setSelectedItemId(restoredConfig.items?.[0]?.id || null);
    setHasUnsavedChanges(true);
    setShowBackupsModal(false);

    toast.success('Backup restored to editor', {
      description: 'Click "Save Changes (Live)" to make it active.',
    });
  }

  function deleteBackup(id: string) {
    if (!confirm('Delete this backup permanently?')) return;
    const current = loadBackups();
    const filtered = current.filter((b: MenuBackup) => b.id !== id);
    persistBackups(filtered);
    toast.info('Backup deleted');
  }

  function openBackupsModal() {
    const list = loadBackups();
    setBackups(list);
    setShowBackupsModal(true);
  }

  function openImportModal() {
    setImportText("");
    setImportMode('json');
    setShowImportModal(true);
  }

  // Lightweight scraper for text you copy-paste from a Bakesy PDF (open PDF → select all → copy)
  function scrapeBakesyRawText(raw: string) {
    const lines = raw.split('\n').map(l => l.trim()).filter(Boolean);
    const qMap = new Map<string, ScrapedQuestion>();

    const qRegex = /^([A-Z][A-Za-z\s\-\/()]{3,50}?)\s*[:\-–—]\s*(.+)$/;

    lines.forEach(line => {
      const m = line.match(qRegex);
      if (m) {
        const label = m[1].trim();
        const val = m[2].trim();
        const price = (val.match(/\(\s*\+?\s*\$?\s*([\d.]+)\s*\)/) || [])[1];
        const clean = val.replace(/\(\s*\+?\s*\$?\s*[\d.]+\s*\)/, '').trim();

        if (!qMap.has(label)) qMap.set(label, { label, options: [] });
        const q = qMap.get(label)!;
        if (clean) {
          q.options.push({ value: `opt-${q.options.length}`, label: clean, priceDelta: price ? parseFloat(price) : undefined });
        }
      }
    });
    return Array.from(qMap.values());
  }

  function executeImport() {
    if (!importText.trim()) {
      toast.error("Please provide some content.");
      return;
    }

    try {
      let newConfig: MenuConfig;

      if (importMode === 'json') {
        const parsed = JSON.parse(importText) as MenuConfig;
        if (!parsed || !Array.isArray(parsed.items)) throw new Error("Must be a MenuConfig with 'items' array.");
        const valid = parsed.items.filter((it: MenuItem) => it.id && it.name);
        if (!valid.length) throw new Error("No valid items.");
        newConfig = { ...parsed, items: valid };
      } else {
        const scrapedQs = scrapeBakesyRawText(importText);
        if (!scrapedQs.length) throw new Error("No clear questions found. Try the Node script on the actual PDF files.");
        const itemName = prompt("Name for this imported item?", "Bakesy Imported Item") || "Bakesy Imported Item";
        newConfig = {
          bakeryName: bakeryName(),
          tagline: "Questions scraped from Bakesy PDF(s)",
          location: "North Carolina",
          contactPhone: "",
          contactEmail: "",
          pickupAddress: "",
          cottageLawNotice: "North Carolina cottage food laws apply.",
          items: [{
            id: `bakesy-${Date.now()}`,
            name: itemName,
            description: "Scraped from Bakesy PDF text. Please review every price and condition.",
            category: "From Bakesy",
            basePrice: 50,
            questions: scrapedQs.map((q: ScrapedQuestion, i: number) => ({
              id: `qb-${i}`,
              label: q.label,
              type: q.options.length > 4 ? 'select' : 'radio',
              required: false,
              options: q.options,
            })),
            leadTimeDays: 5,
            notes: "Auto-scraped from Bakesy PDF. Double-check everything.",
          }],
        };
      }

      if (!confirm(`Replace current editor content with ${newConfig.items.length} item(s)?`)) return;

      setConfig(newConfig);
      setSelectedItemId(newConfig.items[0].id);
      setHasUnsavedChanges(true);
      setShowImportModal(false);

      toast.success(`Loaded ${newConfig.items.length} item(s).`);

      if (confirm("Save live to localStorage now?")) {
        saveMenuConfig(newConfig);
        setHasUnsavedChanges(false);
        toast.success("Live! Refresh the customer site.");
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Import failed';
      toast.error(`Import error: ${message}`);
    }
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F4EC] p-6">
        <div className="max-w-sm w-full bg-white rounded-3xl p-8 border border-[#D4C5B0]">
          <div className="text-center">
            <div className="mx-auto mb-4 h-12 w-12 rounded-full bg-[#5C6B57] flex items-center justify-center text-white text-2xl">{brandEmoji()}</div>
            <h1 className="text-2xl font-semibold tracking-tight">{bakeryName()}</h1>
            <p className="text-[#5C4636] mt-1">Menu Editor</p>
          </div>

          <div className="mt-8">
            <label className="text-sm text-[#5C4636]">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
              className="mt-2 w-full rounded-2xl border border-[#D4C5B0] px-4 py-3 text-lg"
              placeholder="Enter password"
            />
            <button
              onClick={handleLogin}
              disabled={loginBusy}
              className="mt-4 w-full h-12 rounded-2xl bg-[#5C6B57] text-white font-semibold disabled:opacity-60"
            >
              {loginBusy ? 'Checking...' : 'Enter Editor'}
            </button>
            {loginError && (
              <p className="mt-3 text-sm text-red-700 text-center" data-testid="admin-login-error">
                {loginError}
              </p>
            )}
            <p className="mt-4 text-center text-xs text-[#6B5F52]">
              For the bakery owners. It opens the menu editor and the shop report.
            </p>
          </div>

          <div className="mt-6 text-center">
            <Link href="/" className="text-sm text-[#5C6B57] underline">← Back to customer site</Link>
          </div>
        </div>
      </div>
    );
  }

  if (!config) return <div className="p-8">Loading...</div>;

  return (
    <div className="min-h-screen bg-[#F8F4EC]">
      {/* Top bar */}
      <div className="bg-white border-b border-[#D4C5B0] sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="text-xl font-semibold tracking-tight">{bakeryName()} — Menu Editor</div>
            {hasUnsavedChanges && (
              <span className="text-xs bg-amber-100 text-amber-800 px-2 py-0.5 rounded">Unsaved changes</span>
            )}
          </div>
          <div className="flex gap-3">
            <button onClick={saveToLocalStorage} className="px-5 py-2 rounded-full bg-[#5C6B57] text-white text-sm font-medium">
              Save Changes (Live)
            </button>
            <button onClick={openImportModal} className="px-5 py-2 rounded-full border border-[#D4C5B0] text-sm hover:bg-[#F1EBE0]">
              Import JSON
            </button>
            <button onClick={() => createBackup()} className="px-5 py-2 rounded-full bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700">
              Backup Now
            </button>
            <button onClick={openBackupsModal} className="px-5 py-2 rounded-full border border-[#D4C5B0] text-sm hover:bg-[#F1EBE0]">
              Backups ({backups.length || loadBackups().length})
            </button>
            <button onClick={handleReset} className="px-5 py-2 rounded-full text-sm text-red-600 hover:bg-red-50">
              Reset to Defaults
            </button>
            <button onClick={handleExport} className="px-5 py-2 rounded-full border border-[#D4C5B0] text-sm">Export JSON</button>
            <Link href="/analytics" className="px-5 py-2 rounded-full border text-sm">Shop report</Link>
            <Link href="/" className="px-5 py-2 rounded-full border text-sm">View customer site</Link>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 pt-8">
        <ConnectorsPanel />
      </div>

      <div className="max-w-7xl mx-auto px-6 pb-8 grid grid-cols-12 gap-6">
        {/* Sidebar - Items list */}
        <div className="col-span-12 md:col-span-4 lg:col-span-3">
          <div className="bg-white rounded-3xl border border-[#D4C5B0] p-5">
            <div className="flex justify-between items-center mb-4">
              <div className="font-medium">Menu Items</div>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    const name = prompt('New item name?');
                    if (!name) return;
                    const newItem: MenuItem = {
                      id: `item-${Date.now()}`,
                      name,
                      description: 'New custom item description.',
                      category: 'Custom',
                      basePrice: 45,
                      questions: [],
                    };
                    updateConfig((prev) => ({ ...prev, items: [...prev.items, newItem] }));
                    setSelectedItemId(newItem.id);
                  }}
                  className="text-xs bg-[#5C6B57] text-white px-3 py-1 rounded-full"
                >
                  + Add
                </button>

                {selectedItemId && (
                  <button
                    onClick={() => {
                      const itemToDuplicate = config.items.find(i => i.id === selectedItemId);
                      if (!itemToDuplicate) return;

                      const duplicated: MenuItem = {
                        ...itemToDuplicate,
                        id: `item-${Date.now()}`,
                        name: `${itemToDuplicate.name} (Copy)`,
                        questions: itemToDuplicate.questions.map(q => ({
                          ...q,
                          id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
                        }))
                      };

                      updateConfig((prev) => ({ ...prev, items: [...prev.items, duplicated] }));
                      setSelectedItemId(duplicated.id);
                      toast.success('Item duplicated');
                    }}
                    className="text-xs px-3 py-1 border border-[#D4C5B0] rounded-full hover:bg-[#F1EBE0]"
                  >
                    Duplicate
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-1">
              {config.items.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setSelectedItemId(item.id)}
                  className={`w-full text-left px-4 py-3 rounded-2xl text-sm transition ${
                    selectedItemId === item.id
                      ? 'bg-[#5C6B57] text-white'
                      : 'hover:bg-[#F1EBE0]'
                  }`}
                >
                  <div className="font-medium">{item.name}</div>
                  <div className="text-xs opacity-70">${item.basePrice} • {item.questions.length} questions</div>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 text-xs text-[#6B5F52] px-2 space-y-2">
            <div>Changes live in this browser. Use <strong>Backup Now</strong> for timestamped file + history (recommended for safety after big edits).</div>
            <div className="pt-1 border-t border-[#E8DFD3]">
              <strong>Migrating from Bakesy PDFs?</strong><br />
              Two easy options:<br />
              • Run <code>npx tsx scripts/extract-bakesy-questions-from-pdfs.ts ./pdfs-folder</code> (best for many files)<br />
              • Or click <strong>Import JSON</strong> and switch to the Bakesy PDF text tab, then paste copied text from a PDF.
            </div>
          </div>
        </div>

        {/* Main Editor */}
        <div className="col-span-12 md:col-span-8 lg:col-span-9">
          {!selectedItem ? (
            <div className="bg-white rounded-3xl border p-8 text-center text-[#5C4636]">
              Select an item on the left to start editing.
            </div>
          ) : (
            <div className="bg-white rounded-3xl border border-[#D4C5B0] p-8 space-y-8">
              {/* Item Basics */}
              <div>
                <h2 className="text-lg font-semibold mb-4">Item Details</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm">Name</label>
                    <input
                      value={selectedItem.name}
                      onChange={(e) => updateSelectedItem({ name: e.target.value })}
                      className="mt-1 w-full rounded-2xl border px-4 py-2.5"
                    />
                  </div>
                  <div>
                    <label className="text-sm">Base Price</label>
                    <input
                      type="number"
                      value={selectedItem.basePrice}
                      onChange={(e) => updateSelectedItem({ basePrice: Number(e.target.value) })}
                      className="mt-1 w-full rounded-2xl border px-4 py-2.5"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="text-sm">Description</label>
                    <textarea
                      value={selectedItem.description}
                      onChange={(e) => updateSelectedItem({ description: e.target.value })}
                      className="mt-1 w-full rounded-2xl border px-4 py-2.5 min-h-[70px]"
                    />
                  </div>
                  <div>
                    <label className="text-sm">Category</label>
                    <input
                      value={selectedItem.category}
                      onChange={(e) => updateSelectedItem({ category: e.target.value })}
                      className="mt-1 w-full rounded-2xl border px-4 py-2.5"
                    />
                  </div>
                  <div>
                    <label className="text-sm">Lead Time (days)</label>
                    <input
                      type="number"
                      value={selectedItem.leadTimeDays || 5}
                      onChange={(e) => updateSelectedItem({ leadTimeDays: Number(e.target.value) })}
                      className="mt-1 w-full rounded-2xl border px-4 py-2.5"
                    />
                  </div>

                  {/* NEW: Visible toggle for customers */}
                  <div className="md:col-span-2 flex items-center gap-3 pt-2">
                    <label className="text-sm font-medium">Visible to customers?</label>
                    <button
                      type="button"
                      onClick={() => updateSelectedItem({ visible: selectedItem.visible === false ? true : false })}
                      className={`relative inline-flex h-7 w-12 items-center rounded-full transition ${selectedItem.visible !== false ? 'bg-[#5C6B57]' : 'bg-[#D4C5B0]'}`}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${selectedItem.visible !== false ? 'translate-x-6' : 'translate-x-1'}`}
                      />
                    </button>
                    <span className="text-sm text-[#5C4636]">
                      {selectedItem.visible !== false ? 'Shown on menu' : 'Hidden from customers'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Questions Editor */}
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold">Questions &amp; Customizations</h2>
                  <button onClick={addNewQuestion} className="text-sm bg-[#5C6B57] text-white px-4 py-2 rounded-full">
                    + Add New Question
                  </button>
                </div>

                <div className="space-y-6">
                  {selectedItem.questions.map((question, qIndex) => (
                    <div 
                      key={question.id} 
                      className="border border-[#D4C5B0] rounded-2xl p-5 bg-[#F8F4EC] cursor-grab active:cursor-grabbing"
                      draggable
                      onDragStart={(e) => handleQuestionDragStart(e, question.id)}
                      onDragOver={handleQuestionDragOver}
                      onDrop={(e) => handleQuestionDrop(e, question.id)}
                    >
                      <div className="flex justify-between items-center mb-4">
                        <div className="font-medium flex items-center gap-2">
                          Question #{qIndex + 1}
                          <span className="text-[10px] text-[#6B5F52] font-normal">(drag to reorder)</span>
                        </div>
                        <div className="flex gap-2">
                          <button onClick={() => moveQuestion(question.id, 'up')} className="text-xs px-2 py-0.5 border rounded hover:bg-white" title="Move up">↑</button>
                          <button onClick={() => moveQuestion(question.id, 'down')} className="text-xs px-2 py-0.5 border rounded hover:bg-white" title="Move down">↓</button>
                          <button
                            onClick={() => deleteQuestion(question.id)}
                            className="text-xs text-red-600 hover:underline px-2"
                          >
                            Delete
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="text-xs">Label (shown to customer)</label>
                          <input
                            value={question.label}
                            onChange={(e) => updateQuestion(question.id, { label: e.target.value })}
                            className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="text-xs">Type</label>
                          <select
                            value={question.type}
                            onChange={(e) => updateQuestion(question.id, { type: e.target.value as Question['type'] })}
                            className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                          >
                            <option value="select">Select (dropdown)</option>
                            <option value="radio">Radio buttons</option>
                            <option value="multi">Multi-select checkboxes</option>
                            <option value="checkbox">Single Yes/No checkbox</option>
                            <option value="text">Short text</option>
                            <option value="textarea">Long text / description</option>
                            <option value="number">Number</option>
                          </select>
                        </div>
                      </div>

                      <div className="mt-3 flex gap-4 items-center">
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={!!question.required}
                            onChange={(e) => updateQuestion(question.id, { required: e.target.checked })}
                          />
                          Required
                        </label>
                      </div>

                      {/* Options editor (only for choice types) */}
                      {(question.type === 'select' || question.type === 'radio' || question.type === 'multi') && (
                        <div className="mt-5">
                          <div className="flex items-center justify-between mb-2">
                            <div className="text-xs font-medium text-[#5C4636]">Options &amp; Pricing</div>
                            <button
                              onClick={() => addOptionToQuestion(question.id)}
                              className="text-xs px-3 py-1 border rounded-full"
                            >
                              + Add Option
                            </button>
                          </div>

                          <div className="space-y-2">
                            {(question.options || []).map((opt, optIndex) => (
                              <div key={optIndex} className="flex gap-2 items-center bg-white p-2 rounded-xl border">
                                <input
                                  value={opt.label}
                                  onChange={(e) => updateOption(question.id, optIndex, { label: e.target.value })}
                                  className="flex-1 rounded-lg border px-3 py-1.5 text-sm"
                                  placeholder="Option label"
                                />
                                <div className="flex items-center gap-1 text-sm">
                                  <span className="text-[#6B5F52]">+$</span>
                                  <input
                                    type="number"
                                    value={opt.priceDelta || 0}
                                    onChange={(e) =>
                                      updateOption(question.id, optIndex, { priceDelta: Number(e.target.value) })
                                    }
                                    className="w-20 rounded-lg border px-2 py-1.5 text-sm"
                                  />
                                </div>
                                <button
                                  onClick={() => deleteOption(question.id, optIndex)}
                                  className="text-red-500 px-2"
                                >
                                  ×
                                </button>
                              </div>
                            ))}
                          </div>
                          <p className="text-[10px] text-[#6B5F52] mt-1">Tip: Put the price in the label too (e.g. “Fondant (+$28)”) for clarity.</p>
                        </div>
                      )}

                      {/* ========== LIVE PREVIEW (what customer will see) ========== */}
                      <div className="mt-6 border-t border-[#D4C5B0] pt-4">
                        <div className="flex items-center gap-2 mb-2">
                          <span className="text-xs font-semibold uppercase tracking-widest text-[#5C6B57]">Live Preview (what customer sees)</span>
                          <button
                            onClick={() => setPreviewSelections({})}
                            className="text-[10px] text-[#6B5F52] hover:text-[#5C6B57] underline"
                          >
                            Reset preview
                          </button>
                        </div>

                        <div className="rounded-2xl border border-[#D4C5B0] bg-white p-4">
                          <QuestionRenderer
                            question={question}
                            value={previewSelections[question.id]}
                            onChange={(val) => setPreviewSelections(prev => ({ ...prev, [question.id]: val }))}
                            allSelections={previewSelections}
                          />
                        </div>
                        <p className="text-[10px] text-[#6B5F52] mt-1.5">This updates live as you edit the question above.</p>
                      </div>

                      {/* ========== VISIBLE IF EDITOR (Dependencies) ========== */}
                      <div className="mt-4 border-t border-[#D4C5B0] pt-4">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-semibold uppercase tracking-widest text-[#5C6B57]">
                            Show this question only when...
                          </span>
                          <button
                            onClick={() => {
                              const current = question.visibleIf || [];
                              updateQuestion(question.id, {
                                visibleIf: [...current, { questionId: '', operator: 'equals', value: '' }]
                              });
                            }}
                            className="text-xs px-3 py-1 border border-[#D4C5B0] rounded-full hover:bg-[#F1EBE0]"
                          >
                            + Add Condition
                          </button>
                        </div>

                        {(question.visibleIf || []).length === 0 && (
                          <p className="text-xs text-[#6B5F52] italic">Always visible (no conditions)</p>
                        )}

                        {(question.visibleIf || []).map((cond, condIndex) => {
                          // Get list of other questions that can be used as dependencies
                          const possibleDeps = selectedItem.questions
                            .filter(q => q.id !== question.id)
                            .map(q => ({ id: q.id, label: q.label }));

                          return (
                            <div key={condIndex} className="flex flex-wrap gap-2 items-end bg-white p-3 rounded-xl border mb-2">
                              <div className="flex-1 min-w-[140px]">
                                <label className="text-[10px] text-[#6B5F52]">Depends on</label>
                                <select
                                  value={cond.questionId}
                                  onChange={(e) => {
                                    const newVisibleIf = [...(question.visibleIf || [])];
                                    newVisibleIf[condIndex] = { ...newVisibleIf[condIndex], questionId: e.target.value };
                                    updateQuestion(question.id, { visibleIf: newVisibleIf });
                                  }}
                                  className="w-full rounded-lg border px-2 py-1 text-sm mt-0.5"
                                >
                                  <option value="">Select question...</option>
                                  {possibleDeps.map(dep => (
                                    <option key={dep.id} value={dep.id}>{dep.label}</option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label className="text-[10px] text-[#6B5F52]">Condition</label>
                                <select
                                  value={cond.operator}
                                  onChange={(e) => {
                                    const newVisibleIf = [...(question.visibleIf || [])];
                                    newVisibleIf[condIndex] = { ...newVisibleIf[condIndex], operator: e.target.value as Operator };
                                    updateQuestion(question.id, { visibleIf: newVisibleIf });
                                  }}
                                  className="rounded-lg border px-2 py-1 text-sm mt-0.5"
                                >
                                  <option value="equals">equals</option>
                                  <option value="notEquals">does not equal</option>
                                  <option value="includes">includes</option>
                                  <option value="greaterThan">greater than</option>
                                </select>
                              </div>

                              <div className="flex-1 min-w-[100px]">
                                <label className="text-[10px] text-[#6B5F52]">Value</label>
                                <input
                                  value={String(cond.value ?? '')}
                                  onChange={(e) => {
                                    const newVisibleIf = [...(question.visibleIf || [])];
                                    newVisibleIf[condIndex] = { ...newVisibleIf[condIndex], value: e.target.value };
                                    updateQuestion(question.id, { visibleIf: newVisibleIf });
                                  }}
                                  className="w-full rounded-lg border px-2 py-1 text-sm mt-0.5"
                                  placeholder="e.g. 2-tier-6-8"
                                />
                              </div>

                              <button
                                onClick={() => {
                                  const newVisibleIf = (question.visibleIf || []).filter((_, i) => i !== condIndex);
                                  updateQuestion(question.id, { visibleIf: newVisibleIf.length > 0 ? newVisibleIf : undefined });
                                }}
                                className="text-red-500 px-2 py-1 text-sm"
                              >
                                ✕
                              </button>
                            </div>
                          );
                        })}

                        <p className="text-[10px] text-[#6B5F52] mt-1">All conditions must be true (AND logic) for the question to appear.</p>
                      </div>
                    </div>
                  ))}

                  {selectedItem.questions.length === 0 && (
                    <div className="text-sm text-[#6B5F52] italic">No questions yet. Click “Add New Question” above.</div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 pb-12 text-xs text-[#6B5F52]">
        Pro tip: Use <strong>Backup Now</strong> frequently (especially after big changes or migrations). It creates a dated JSON file + keeps a history in this browser. Download the files for real off-device backups.
      </div>

      {/* Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-2xl rounded-3xl bg-white p-6 border border-[#D4C5B0]">
            <div className="flex gap-2 mb-3">
              <button
                onClick={() => setImportMode('json')}
                className={`px-4 py-1 rounded-full text-sm ${importMode === 'json' ? 'bg-[#5C6B57] text-white' : 'border'}`}
              >
                Full JSON Config
              </button>
              <button
                onClick={() => setImportMode('bakesy-text')}
                className={`px-4 py-1 rounded-full text-sm ${importMode === 'bakesy-text' ? 'bg-[#5C6B57] text-white' : 'border'}`}
              >
                Bakesy PDF Text (paste raw)
              </button>
            </div>

            <h3 className="text-lg font-semibold mb-2">
              {importMode === 'json' ? 'Import Full MenuConfig JSON' : 'Quick Scrape from Bakesy PDF Text'}
            </h3>

            {importMode === 'json' ? (
              <p className="text-sm text-[#6B5F52] mb-4">
                Paste the complete JSON from the extraction script or a previous Export.
              </p>
            ) : (
              <p className="text-sm text-[#6B5F52] mb-4">
                Open a Bakesy order PDF → Select All → Copy → Paste the text here.
                We will try to pull out the questions and options automatically.
              </p>
            )}

            <textarea
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              className="w-full h-64 font-mono text-sm border border-[#D4C5B0] rounded-2xl p-4 resize-y"
              placeholder={importMode === 'json' 
                ? '{\n  "bakeryName": "...",\n  "items": [...]\n}' 
                : 'Custom Celebration Cake\nSize: 8-inch (+$22)\nCake Flavor: Rich Chocolate Fudge\n...'}
            />

            <div className="flex gap-3 mt-4 justify-end">
              <button
                onClick={() => setShowImportModal(false)}
                className="px-5 py-2 rounded-full border text-sm"
              >
                Cancel
              </button>
              <button
                onClick={executeImport}
                className="px-5 py-2 rounded-full bg-[#5C6B57] text-white text-sm font-medium"
              >
                Import &amp; Replace
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Backups Modal */}
      {showBackupsModal && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-2xl rounded-3xl bg-white p-6 border border-[#D4C5B0] max-h-[80vh] overflow-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Menu Backups ({backups.length})</h3>
              <button
                onClick={() => { createBackup('Backup from modal'); }}
                className="px-4 py-1.5 rounded-full bg-emerald-600 text-white text-sm"
              >
                + Create New Backup
              </button>
            </div>

            {backups.length === 0 ? (
              <p className="text-sm text-[#6B5F52]">No backups yet. Use Backup Now to create your first snapshot of the full menu and options.</p>
            ) : (
              <div className="space-y-3">
                {backups.map((b) => (
                  <div key={b.id} className="flex items-center justify-between border border-[#D4C5B0] rounded-2xl p-4 bg-[#F8F4EC]">
                    <div>
                      <div className="font-medium text-sm">{new Date(b.timestamp).toLocaleString()}</div>
                      <div className="text-xs text-[#6B5F52]">{b.note || 'Backup'}</div>
                      <div className="text-[10px] text-[#6B5F52] mt-0.5">{b.config?.items?.length || 0} items • {Object.keys(b.config || {}).length} top-level keys</div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => restoreBackup(b)}
                        className="px-3 py-1 text-sm rounded-full border border-[#5C6B57] hover:bg-white"
                      >
                        Restore
                      </button>
                      <button
                        onClick={() => {
                          const blob = new Blob([JSON.stringify(b.config, null, 2)], { type: 'application/json' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `${storagePrefix()}-menu-backup-${b.timestamp.slice(0,19).replace(/[:T]/g,'-')}.json`;
                          a.click();
                          URL.revokeObjectURL(url);
                        }}
                        className="px-3 py-1 text-sm rounded-full border"
                      >
                        Download
                      </button>
                      <button
                        onClick={() => deleteBackup(b.id)}
                        className="px-3 py-1 text-sm rounded-full text-red-600 hover:bg-red-50"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4 flex justify-end">
              <button onClick={() => setShowBackupsModal(false)} className="px-5 py-2 rounded-full border text-sm">
                Close
              </button>
            </div>

            <p className="mt-3 text-[10px] text-[#6B5F52]">
              Backups are stored in this browser only. Use Download for a copy off this device. Restoring loads into the editor. Remember to save changes afterward.
            </p>
          </div>
        </div>
      )}

    </div>
  );
}
