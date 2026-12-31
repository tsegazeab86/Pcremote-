/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Sparkles, Copy, Check, RefreshCw, Download, Trash2, FileText, ArrowRight, ShieldCheck, Zap, Sliders, History } from 'lucide-react';

const SAMPLE_AI_TEXT = `In today's fast-paced digital world, artificial intelligence plays a crucial role in enhancing productivity. Furthermore, it is important to note that machine learning algorithms facilitate seamless automation across diverse industries. Delving deeper into this paradigm, organizations must leverage innovative technological solutions to maintain a competitive edge. Moreover, as a testament to these advancements, digital transformation remains a pivotal milestone for modern enterprises.`;

const TONES = [
  { id: 'Natural', label: 'Natural & Conversational', desc: 'Friendly, authentic, everyday human voice' },
  { id: 'Professional', label: 'Professional & Executive', desc: 'Polished business tone without corporate jargon' },
  { id: 'Academic', label: 'Academic & Research', desc: 'Scholarly depth with natural cadence' },
  { id: 'Storytelling', label: 'Storytelling & Engaging', desc: 'Captivating narrative flow with high emotion' },
  { id: 'Persuasive', label: 'Persuasive & Marketing', desc: 'Compelling copy that drives action' },
  { id: 'Blog', label: 'Blog Post & Article', desc: 'Reader-friendly structure with smooth transitions' },
];

const LEVELS = [
  { id: 'Light', label: 'Light Polish', desc: 'Fixes AI markers & smooths flow' },
  { id: 'Balanced', label: 'Balanced Natural', desc: 'Optimizes sentence variety & tone' },
  { id: 'Deep Humanize', label: 'Deep Humanize', desc: 'Maximum burstiness & authentic cadence' },
];

export default function App() {
  const [inputText, setInputText] = useState('');
  const [tone, setTone] = useState('Natural');
  const [level, setLevel] = useState('Balanced');
  const [purpose, setPurpose] = useState('General Writing');
  const [humanizedText, setHumanizedText] = useState('');
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [history, setHistory] = useState<Array<{ id: string; input: string; output: string; date: string }>>([]);
  const [activeTab, setActiveTab] = useState<'result' | 'history'>('result');

  useEffect(() => {
    const saved = localStorage.getItem('ai_humanizer_history');
    if (saved) {
      try { setHistory(JSON.parse(saved)); } catch (e) {}
    }
  }, []);

  const saveToHistory = (input: string, output: string) => {
    const newItem = { id: Date.now().toString(), input: input.slice(0, 80) + '...', output, date: new Date().toLocaleTimeString() };
    const updated = [newItem, ...history.slice(0, 19)];
    setHistory(updated);
    localStorage.setItem('ai_humanizer_history', JSON.stringify(updated));
  };

  const handleHumanize = async () => {
    if (!inputText.trim()) {
      setError('Please enter or paste some text to humanize.');
      return;
    }
    setError('');
    setLoading(true);
    setHumanizedText('');
    setStats(null);

    try {
      const res = await fetch('/api/humanize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: inputText, tone, level, purpose }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to humanize text.');

      setHumanizedText(data.humanizedText);
      setStats(data.stats);
      saveToHistory(inputText, data.humanizedText);
    } catch (err: any) {
      setError(err.message || 'An error occurred while humanizing text.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    if (!humanizedText) return;
    navigator.clipboard.writeText(humanizedText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    if (!humanizedText) return;
    const blob = new Blob([humanizedText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `humanized-text-${Date.now()}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const inputWordCount = inputText.trim() ? inputText.trim().split(/\s+/).length : 0;
  const inputCharCount = inputText.length;

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col font-sans">
      {/* Top Navbar */}
      <header className="border-b border-slate-200 bg-white sticky top-0 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-200">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent">
                AI Text Humanizer Pro
              </h1>
              <p className="text-xs text-slate-500">Bypass AI Detectors & Write Naturally</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-medium border border-emerald-200">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Gemini 2.5 Flash Engine Active</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Left Column: Input & Controls (7 Cols) */}
          <div className="lg:col-span-7 flex flex-col gap-6">
            
            {/* Input Card */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <label className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-indigo-600" />
                  <span>AI-Generated Input Text</span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setInputText(SAMPLE_AI_TEXT)}
                    className="text-xs font-medium text-indigo-600 hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 rounded-lg transition"
                  >
                    Load AI Sample
                  </button>
                  {inputText && (
                    <button
                      onClick={() => setInputText('')}
                      className="text-xs text-slate-400 hover:text-red-600 p-1 rounded transition"
                      title="Clear text"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <textarea
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Paste your ChatGPT, Claude, or AI-generated text here to make it sound 100% human..."
                rows={8}
                className="w-full bg-white border border-slate-200 rounded-xl p-4 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-sm resize-y"
              />

              <div className="flex items-center justify-between mt-3 text-xs text-slate-500">
                <span>{inputWordCount} words • {inputCharCount} characters</span>
                <span className="text-slate-400">Ready to transform</span>
              </div>
            </div>

            {/* Customization Toolbar */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col gap-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <Sliders className="w-4 h-4 text-indigo-600" />
                <span>Humanization Settings</span>
              </div>

              {/* Tone Selection */}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-2">Writing Tone</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {TONES.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setTone(t.id)}
                      className={`text-left p-2.5 rounded-xl border text-xs transition ${
                        tone === t.id
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                      }`}
                    >
                      <div className="font-semibold">{t.id}</div>
                      <div className={`text-[10px] mt-0.5 truncate ${tone === t.id ? 'text-indigo-100' : 'text-slate-400'}`}>
                        {t.desc}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Level Selection */}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-2">Humanization Intensity</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {LEVELS.map((l) => (
                    <button
                      key={l.id}
                      onClick={() => setLevel(l.id)}
                      className={`p-2.5 rounded-xl border text-xs text-left transition ${
                        level === l.id
                          ? 'bg-violet-600 text-white border-violet-600 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-violet-300'
                      }`}
                    >
                      <div className="font-semibold">{l.label}</div>
                      <div className={`text-[10px] mt-0.5 ${level === l.id ? 'text-violet-100' : 'text-slate-400'}`}>
                        {l.desc}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Action Button */}
              <button
                onClick={handleHumanize}
                disabled={loading || !inputText.trim()}
                className="w-full mt-2 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 disabled:bg-slate-300 text-white font-semibold py-3.5 px-6 rounded-xl shadow-md shadow-indigo-100 transition flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <RefreshCw className="w-5 h-5 animate-spin" />
                    <span>Humanizing text with AI...</span>
                  </>
                ) : (
                  <>
                    <Zap className="w-5 h-5 fill-current" />
                    <span>Humanize Text Now</span>
                  </>
                )}
              </button>

              {error && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
                  {error}
                </div>
              )}
            </div>

          </div>

          {/* Right Column: Output & History (5 Cols) */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            
            {/* Tabs Header */}
            <div className="flex border-b border-slate-200">
              <button
                onClick={() => setActiveTab('result')}
                className={`pb-3 px-4 text-sm font-semibold border-b-2 transition flex items-center gap-2 ${
                  activeTab === 'result'
                    ? 'border-indigo-600 text-indigo-600'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                <Sparkles className="w-4 h-4" />
                <span>Humanized Result</span>
              </button>
              <button
                onClick={() => setActiveTab('history')}
                className={`pb-3 px-4 text-sm font-semibold border-b-2 transition flex items-center gap-2 ${
                  activeTab === 'history'
                    ? 'border-indigo-600 text-indigo-600'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                <History className="w-4 h-4" />
                <span>History ({history.length})</span>
              </button>
            </div>

            {activeTab === 'result' ? (
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col flex-1 min-h-[480px]">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>Humanized Output</span>
                  </span>
                  {humanizedText && (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleCopy}
                        className="flex items-center gap-1.5 text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 px-3 py-1.5 rounded-lg shadow-2xs transition"
                      >
                        {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
                        <span>{copied ? 'Copied!' : 'Copy'}</span>
                      </button>
                      <button
                        onClick={handleDownload}
                        className="flex items-center gap-1.5 text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 px-3 py-1.5 rounded-lg shadow-2xs transition"
                        title="Download as TXT"
                      >
                        <Download className="w-3.5 h-3.5 text-slate-500" />
                        <span>Save</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Stats bar */}
                {stats && (
                  <div className="grid grid-cols-3 gap-2 mb-4 p-3 bg-white border border-slate-200 rounded-xl text-center">
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">AI Detection</div>
                      <div className="text-sm font-bold text-emerald-600">{stats.aiProbability}</div>
                    </div>
                    <div className="border-x border-slate-200">
                      <div className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Word Count</div>
                      <div className="text-sm font-bold text-slate-800">{stats.wordCount}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Readability</div>
                      <div className="text-sm font-bold text-indigo-600">{stats.readability}</div>
                    </div>
                  </div>
                )}

                <div className="flex-1 bg-white border border-slate-200 rounded-xl p-4 text-slate-900 text-sm overflow-y-auto max-h-[360px] whitespace-pre-wrap select-text leading-relaxed">
                  {loading ? (
                    <div className="h-full flex flex-col items-center justify-center text-slate-400 py-16 gap-3">
                      <RefreshCw className="w-8 h-8 animate-spin text-indigo-600" />
                      <p className="text-xs">Applying human cadence, burstiness, and tone tuning...</p>
                    </div>
                  ) : humanizedText ? (
                    humanizedText
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center text-slate-400 py-16 text-center px-4">
                      <Sparkles className="w-8 h-8 text-slate-300 mb-2" />
                      <p className="text-xs">Your humanized text will appear here once you click humanize.</p>
                    </div>
                  )}
                </div>

                {humanizedText && (
                  <button
                    onClick={handleHumanize}
                    disabled={loading}
                    className="mt-4 w-full bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 py-2.5 px-4 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-2"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Regenerate Human Version</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col flex-1 min-h-[480px]">
                <div className="flex items-center justify-between mb-4">
                  <span className="text-sm font-semibold text-slate-800">Recent Humanizations</span>
                  {history.length > 0 && (
                    <button
                      onClick={() => { setHistory([]); localStorage.removeItem('ai_humanizer_history'); }}
                      className="text-xs text-red-600 hover:underline"
                    >
                      Clear All
                    </button>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto max-h-[400px] flex flex-col gap-3">
                  {history.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-slate-400 py-16 text-center">
                      <History className="w-8 h-8 text-slate-300 mb-2" />
                      <p className="text-xs">No recent history yet.</p>
                    </div>
                  ) : (
                    history.map((item) => (
                      <div
                        key={item.id}
                        onClick={() => { setInputText(item.input); setHumanizedText(item.output); setActiveTab('result'); }}
                        className="bg-white border border-slate-200 hover:border-indigo-300 rounded-xl p-3.5 cursor-pointer transition shadow-2xs"
                      >
                        <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                          <span>{item.date}</span>
                          <span className="text-indigo-600 font-medium">Load Result</span>
                        </div>
                        <p className="text-xs text-slate-800 font-medium truncate">{item.input}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

          </div>

        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-4 mt-auto text-center text-xs text-slate-400">
        AI Text Humanizer Pro &copy; {new Date().getFullYear()} • Powered by Gemini 2.5 Flash
      </footer>
    </div>
  );
}
