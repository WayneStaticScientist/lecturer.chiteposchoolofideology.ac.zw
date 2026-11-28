"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "react-hot-toast";

export interface QuizOptionDraft {
  text: string;
  isCorrect: boolean;
}

export interface QuizQuestionDraft {
  questionText: string;
  options: QuizOptionDraft[];
}

function emptyQuestion(): QuizQuestionDraft {
  return {
    questionText: "",
    options: [
      { text: "", isCorrect: true },
      { text: "", isCorrect: false },
      { text: "", isCorrect: false },
      { text: "", isCorrect: false },
    ],
  };
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseBulkQuestions(rawText: string): QuizQuestionDraft[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    const parsed = JSON.parse(trimmed) as unknown;
    const arr = Array.isArray(parsed)
      ? parsed
      : (parsed as { questions?: unknown[] }).questions ?? [];
    if (!Array.isArray(arr)) throw new Error("JSON must be an array of questions");
    return arr
      .map((item: any) => {
        const questionText = String(item.questionText ?? item.question ?? "").trim();
        const rawOpts = Array.isArray(item.options) ? item.options : [];
        const options = rawOpts
          .map((o: any) => ({
            text: String(o.text ?? o ?? "").trim(),
            isCorrect: Boolean(o.isCorrect),
          }))
          .filter((o: QuizOptionDraft) => o.text.length > 0);
        if (!questionText || options.length < 2) return null;
        if (!options.some((o: QuizOptionDraft) => o.isCorrect)) {
          options[0].isCorrect = true;
        }
        return { questionText, options };
      })
      .filter((q): q is QuizQuestionDraft => q !== null);
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const firstCells = parseCsvLine(lines[0]).map((c) => c.toLowerCase());
  const startIdx =
    firstCells[0]?.includes("question") ? 1 : 0;

  const out: QuizQuestionDraft[] = [];
  for (let i = startIdx; i < lines.length; i++) {
    const cells = parseCsvLine(lines[i]);
    const questionText = (cells[0] ?? "").trim();
    if (!questionText) continue;

    // Columns: question, optionA, optionB, optionC, optionD, correct (A/B/C/D or 1-4 or exact text)
    const rawOptions = cells.slice(1, Math.max(3, cells.length - 1)).filter(Boolean);
    const correctToken = (cells[cells.length - 1] ?? "A").trim();
    if (rawOptions.length < 2) continue;

    let correctIdx = 0;
    const letterIndex = ["a", "b", "c", "d", "e", "f"].indexOf(
      correctToken.toLowerCase(),
    );
    const numIndex = Number(correctToken) - 1;
    if (letterIndex >= 0 && letterIndex < rawOptions.length) {
      correctIdx = letterIndex;
    } else if (
      Number.isInteger(numIndex) &&
      numIndex >= 0 &&
      numIndex < rawOptions.length
    ) {
      correctIdx = numIndex;
    } else {
      const textIdx = rawOptions.findIndex(
        (opt) => opt.toLowerCase() === correctToken.toLowerCase(),
      );
      if (textIdx >= 0) correctIdx = textIdx;
    }

    out.push({
      questionText,
      options: rawOptions.map((text, idx) => ({
        text,
        isCorrect: idx === correctIdx,
      })),
    });
  }
  return out;
}

export default function QuizBuilderForm({
  heading,
  subtitle,
  backHref,
  submitLabel,
  initialTitle = "",
  initialDurationMinutes = 0,
  initialShuffleQuestions = true,
  initialShuffleOptions = true,
  initialQuestions,
  onSubmit,
}: {
  heading: string;
  subtitle: string;
  backHref: string;
  submitLabel: string;
  initialTitle?: string;
  initialDurationMinutes?: number;
  initialShuffleQuestions?: boolean;
  initialShuffleOptions?: boolean;
  initialQuestions?: QuizQuestionDraft[];
  onSubmit: (data: {
    title: string;
    durationMinutes: number;
    shuffleQuestions: boolean;
    shuffleOptions: boolean;
    questions: QuizQuestionDraft[];
  }) => Promise<void>;
}) {
  const [quizTitle, setQuizTitle] = useState(initialTitle);
  const [durationMinutes, setDurationMinutes] = useState<number>(
    initialDurationMinutes,
  );
  const [shuffleQuestions, setShuffleQuestions] = useState<boolean>(
    initialShuffleQuestions,
  );
  const [shuffleOptions, setShuffleOptions] = useState<boolean>(
    initialShuffleOptions,
  );
  const [questions, setQuestions] = useState<QuizQuestionDraft[]>(
    initialQuestions && initialQuestions.length > 0
      ? initialQuestions
      : [emptyQuestion()],
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState("");
  const [replaceOnImport, setReplaceOnImport] = useState(false);

  const handleAddQuestion = () => {
    setQuestions([...questions, emptyQuestion()]);
  };

  const handleRemoveQuestion = (index: number) => {
    const newQ = [...questions];
    newQ.splice(index, 1);
    setQuestions(newQ);
  };

  const handleQuestionChange = (index: number, value: string) => {
    const newQ = [...questions];
    newQ[index] = { ...newQ[index], questionText: value };
    setQuestions(newQ);
  };

  const handleOptionTextChange = (
    qIndex: number,
    oIndex: number,
    value: string,
  ) => {
    const newQ = [...questions];
    const opts = [...newQ[qIndex].options];
    opts[oIndex] = { ...opts[oIndex], text: value };
    newQ[qIndex] = { ...newQ[qIndex], options: opts };
    setQuestions(newQ);
  };

  const handleSetCorrectOption = (qIndex: number, oIndex: number) => {
    const newQ = [...questions];
    const opts = newQ[qIndex].options.map((opt, idx) => ({
      ...opt,
      isCorrect: idx === oIndex,
    }));
    newQ[qIndex] = { ...newQ[qIndex], options: opts };
    setQuestions(newQ);
  };

  const handleAddOption = (qIndex: number) => {
    const newQ = [...questions];
    newQ[qIndex] = {
      ...newQ[qIndex],
      options: [...newQ[qIndex].options, { text: "", isCorrect: false }],
    };
    setQuestions(newQ);
  };

  const handleRemoveOption = (qIndex: number, oIndex: number) => {
    const newQ = [...questions];
    const opts = [...newQ[qIndex].options];
    const wasCorrect = opts[oIndex].isCorrect;
    opts.splice(oIndex, 1);
    if (wasCorrect && opts.length > 0) {
      opts[0] = { ...opts[0], isCorrect: true };
    }
    newQ[qIndex] = { ...newQ[qIndex], options: opts };
    setQuestions(newQ);
  };

  const handleDownloadCsvTemplate = () => {
    const sample = [
      "question,optionA,optionB,optionC,optionD,correct",
      '"What year was the Chitepo School of Ideology founded?","2016","2018","2020","2014","A"',
      '"Which option represents collective responsibility?","Individualism","Democratic centralism","Factionalism","Isolation","B"',
    ].join("\n");
    const blob = new Blob([sample], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "quiz-questions-template.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const content = await file.text();
    setImportText(content);
  };

  const handleApplyImport = () => {
    try {
      const parsed = parseBulkQuestions(importText);
      if (parsed.length === 0) {
        toast.error("No valid questions found in input");
        return;
      }
      if (replaceOnImport) {
        setQuestions(parsed);
      } else {
        const cleaned = questions.filter((q) => q.questionText.trim().length > 0);
        setQuestions([...cleaned, ...parsed]);
      }
      toast.success(`Imported ${parsed.length} question(s)`);
      setImportText("");
      setShowImport(false);
    } catch (err) {
      console.error(err);
      toast.error("Could not parse CSV/JSON questions");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await onSubmit({
        title: quizTitle.trim(),
        durationMinutes,
        shuffleQuestions,
        shuffleOptions,
        questions,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-10 pb-32 scroll-smooth bg-slate-50 h-full">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link
              href={backHref}
              className="p-2 hover:bg-slate-200 rounded-full transition-colors"
            >
              <ArrowLeft size={24} className="text-slate-600" />
            </Link>
            <div>
              <h1 className="text-3xl font-bold text-slate-800">{heading}</h1>
              <p className="text-slate-500 mt-1">{subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowImport((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 shadow-sm hover:border-primary/40 hover:text-primary"
          >
            <FileSpreadsheet size={16} />
            Bulk import CSV / JSON
          </button>
        </div>

        {showImport && (
          <section className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-800">
                  Bulk Import Questions (CSV or JSON)
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  CSV columns: <code>question,optionA,optionB,optionC,optionD,correct</code> (correct = A/B/C/D or 1–4).
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadCsvTemplate}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-50"
              >
                <Download size={14} />
                Download template
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-primary/40">
                <Upload size={14} />
                Choose .csv or .json file
                <input
                  type="file"
                  accept=".csv,.json,text/csv,application/json"
                  onChange={handleImportFile}
                  className="hidden"
                />
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={replaceOnImport}
                  onChange={(e) => setReplaceOnImport(e.target.checked)}
                  className="rounded border-slate-300 text-primary focus:ring-primary"
                />
                Replace existing questions
              </label>
            </div>

            <textarea
              rows={5}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder='Paste CSV rows or JSON array here...'
              className="w-full rounded-xl border border-slate-200 bg-white p-3 font-mono text-xs text-slate-800 outline-none focus:border-primary"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowImport(false)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleApplyImport}
                className="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white hover:bg-primary/90"
              >
                Import questions
              </button>
            </div>
          </section>
        )}

        <form onSubmit={handleSubmit} className="space-y-8">
          <div className="bg-white rounded-3xl p-8 border border-slate-100 shadow-sm flex flex-col md:flex-row gap-6">
            <div className="flex-1">
              <label className="block text-sm font-semibold text-slate-700 mb-2">
                Quiz Title
              </label>
              <input
                required
                type="text"
                value={quizTitle}
                onChange={(e) => setQuizTitle(e.target.value)}
                placeholder="e.g. Midterm Evaluation"
                className="w-full px-4 py-3 rounded-xl border bg-slate-50 focus:bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>
            <div className="md:w-1/3">
              <label className="block text-sm font-semibold text-slate-700 mb-2">
                Time Limit (Minutes)
              </label>
              <input
                type="number"
                min="0"
                value={durationMinutes}
                onChange={(e) =>
                  setDurationMinutes(parseInt(e.target.value, 10) || 0)
                }
                placeholder="0 for no limit"
                className="w-full px-4 py-3 rounded-xl border bg-slate-50 focus:bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
              />
              <p className="text-xs text-slate-500 mt-2">
                Set to 0 for no time limit.
              </p>
            </div>
          </div>

          <div className="bg-white rounded-3xl px-8 py-5 border border-slate-100 shadow-sm flex flex-wrap gap-6">
            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={shuffleQuestions}
                onChange={(e) => setShuffleQuestions(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              Shuffle question order per student
            </label>
            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={shuffleOptions}
                onChange={(e) => setShuffleOptions(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              Shuffle answer options per student
            </label>
          </div>

          <div className="space-y-6">
            {questions.map((q, qIndex) => (
              <div
                key={qIndex}
                className="bg-white rounded-3xl p-8 border border-slate-100 shadow-sm space-y-6 relative group"
              >
                <div className="flex justify-between items-start">
                  <h3 className="text-lg font-bold text-slate-800">
                    Question {qIndex + 1}
                  </h3>
                  {questions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveQuestion(qIndex)}
                      className="text-red-400 hover:text-red-600 p-2 opacity-80 group-hover:opacity-100 transition-opacity"
                    >
                      <Trash2 size={20} />
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">
                    Question Text
                  </label>
                  <input
                    required
                    value={q.questionText}
                    onChange={(e) =>
                      handleQuestionChange(qIndex, e.target.value)
                    }
                    placeholder="Enter the question..."
                    className="w-full px-4 py-3 rounded-xl border bg-slate-50 focus:bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>

                <div className="space-y-3">
                  <label className="block text-sm font-semibold text-slate-700">
                    Options (Select the correct answer)
                  </label>
                  {q.options.map((opt, oIndex) => (
                    <div key={oIndex} className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleSetCorrectOption(qIndex, oIndex)}
                        className={`p-2 rounded-full border transition-colors ${
                          opt.isCorrect
                            ? "bg-emerald-500 border-emerald-500 text-white"
                            : "border-slate-300 text-transparent hover:border-emerald-300"
                        }`}
                        title="Mark as correct option"
                      >
                        <CheckCircle2 size={18} />
                      </button>
                      <input
                        required
                        value={opt.text}
                        onChange={(e) =>
                          handleOptionTextChange(qIndex, oIndex, e.target.value)
                        }
                        placeholder={`Option ${oIndex + 1}`}
                        className={`flex-1 px-4 py-2.5 rounded-xl border outline-none transition-all ${
                          opt.isCorrect
                            ? "bg-emerald-50/50 border-emerald-300 focus:ring-2 focus:ring-emerald-500"
                            : "bg-slate-50 focus:bg-white focus:ring-2 focus:ring-slate-300"
                        }`}
                      />
                      {q.options.length > 2 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveOption(qIndex, oIndex)}
                          className="text-slate-400 hover:text-red-500 p-1"
                        >
                          <X size={18} />
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => handleAddOption(qIndex)}
                    className="text-sm font-medium text-emerald-600 hover:text-emerald-700 flex items-center gap-1 pt-2"
                  >
                    <Plus size={16} /> Add another option
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-4 justify-between items-center pt-4">
            <button
              type="button"
              onClick={handleAddQuestion}
              className="w-full sm:w-auto px-6 py-4 rounded-xl border-2 border-dashed border-slate-300 text-slate-600 hover:border-emerald-500 hover:text-emerald-600 font-semibold transition-all flex items-center justify-center gap-2"
            >
              <Plus size={20} /> Add Question
            </button>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full sm:w-auto px-10 py-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-lg shadow-emerald-600/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isSubmitting ? (
                <Loader2 className="animate-spin" size={20} />
              ) : (
                submitLabel
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
