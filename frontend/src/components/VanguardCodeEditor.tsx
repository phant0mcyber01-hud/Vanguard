import React, { useEffect, useRef } from 'react';
import * as monaco from 'monaco-editor';
import editorWorker from 'monaco-editor/editor/editor.worker.js?worker';
import jsonWorker from 'monaco-editor/language/json/json.worker.js?worker';
import cssWorker from 'monaco-editor/language/css/css.worker.js?worker';
import htmlWorker from 'monaco-editor/language/html/html.worker.js?worker';
import tsWorker from 'monaco-editor/language/typescript/ts.worker.js?worker';
import type { RichInlineFinding } from '../types';
import type { Lang } from '../i18n/translations';

// Configure offline bundled workers (zero external CDN calls, safe under Electron file://)
const globalScope = self as unknown as {
  MonacoEnvironment?: {
    getWorker: (_moduleId: string, label: string) => Worker;
  };
};

if (!globalScope.MonacoEnvironment) {
  globalScope.MonacoEnvironment = {
    getWorker(_moduleId: string, label: string): Worker {
      if (label === 'json') return new jsonWorker();
      if (label === 'css' || label === 'scss' || label === 'less') return new cssWorker();
      if (label === 'html' || label === 'handlebars' || label === 'razor') return new htmlWorker();
      if (label === 'typescript' || label === 'javascript') return new tsWorker();
      return new editorWorker();
    },
  };
}

let themeRegistered = false;

function ensureVanguardTheme() {
  if (themeRegistered) return;
  themeRegistered = true;
  monaco.editor.defineTheme('vanguard-obsidian', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '626B82', fontStyle: 'italic' },
      { token: 'keyword', foreground: 'F06B51', fontStyle: 'bold' },
      { token: 'string', foreground: '9CE0A8' },
      { token: 'number', foreground: 'F6C177' },
      { token: 'type', foreground: '7DCFFF' },
      { token: 'function', foreground: 'E2E8F0' },
      { token: 'variable', foreground: 'CBD5E1' },
    ],
    colors: {
      'editor.background': '#090A0E',
      'editor.foreground': '#E4E4E7',
      'editor.lineHighlightBackground': '#11141E',
      'editor.selectionBackground': '#F0503238',
      'editor.inactiveSelectionBackground': '#272C3D66',
      'editorCursor.foreground': '#F05032',
      'editorLineNumber.foreground': '#3F4759',
      'editorLineNumber.activeForeground': '#A1A1AA',
      'editorIndentGuide.background1': '#171B26',
      'editorIndentGuide.activeBackground1': '#2A3142',
      'editorGutter.background': '#090A0E',
      'editorWidget.background': '#101218',
      'editorWidget.border': '#242936',
      'editorHoverWidget.background': '#101218',
      'editorHoverWidget.border': '#F0503255',
      'editorSuggestWidget.background': '#101218',
      'editorSuggestWidget.border': '#242936',
      'editorSuggestWidget.selectedBackground': '#F0503229',
      'minimap.background': '#090A0E',
      'scrollbarSlider.background': '#23283688',
      'scrollbarSlider.hoverBackground': '#343B4EAA',
      'scrollbarSlider.activeBackground': '#F05032AA',
    },
  });
}

export function detectMonacoLanguage(filePath: string): string {
  const lower = filePath.toLowerCase();
  const base = lower.split('/').pop() || lower;
  if (base === 'dockerfile' || base.startsWith('dockerfile.')) return 'dockerfile';
  if (base === 'makefile') return 'shell';
  if (base.endsWith('.d.ts')) return 'typescript';

  const ext = base.includes('.') ? base.split('.').pop() || '' : '';
  const map: Record<string, string> = {
    py: 'python',
    pyw: 'python',
    js: 'javascript',
    mjs: 'javascript',
    cjs: 'javascript',
    jsx: 'javascript',
    ts: 'typescript',
    tsx: 'typescript',
    go: 'go',
    rs: 'rust',
    java: 'java',
    kt: 'kotlin',
    php: 'php',
    rb: 'ruby',
    c: 'c',
    h: 'c',
    cpp: 'cpp',
    cc: 'cpp',
    hpp: 'cpp',
    cs: 'csharp',
    sh: 'shell',
    bash: 'shell',
    zsh: 'shell',
    ps1: 'powershell',
    sql: 'sql',
    json: 'json',
    yaml: 'yaml',
    yml: 'yaml',
    toml: 'ini',
    ini: 'ini',
    cfg: 'ini',
    conf: 'ini',
    env: 'ini',
    html: 'html',
    htm: 'html',
    css: 'css',
    scss: 'scss',
    less: 'less',
    xml: 'xml',
    svg: 'xml',
    md: 'markdown',
    tf: 'hcl',
    tfvars: 'hcl',
  };
  return map[ext] || 'plaintext';
}

function toMarkerSeverity(severity: string): monaco.MarkerSeverity {
  if (severity === 'CRITICAL' || severity === 'HIGH') return monaco.MarkerSeverity.Error;
  if (severity === 'MEDIUM') return monaco.MarkerSeverity.Warning;
  return monaco.MarkerSeverity.Info;
}

interface VanguardCodeEditorProps {
  filePath: string;
  value: string;
  findings: RichInlineFinding[];
  lang: Lang;
  focusLine?: number | null;
  focusToken?: number;
  readOnly?: boolean;
  onChange: (nextValue: string) => void;
  onSave?: () => void;
  onApplyQuickFix?: (finding: RichInlineFinding) => void;
  onCursorChange?: (line: number, column: number) => void;
}

export const VanguardCodeEditor: React.FC<VanguardCodeEditorProps> = ({
  filePath,
  value,
  findings,
  lang,
  focusLine,
  focusToken,
  readOnly = false,
  onChange,
  onSave,
  onApplyQuickFix,
  onCursorChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const decorationsRef = useRef<string[]>([]);
  const suppressingChangeRef = useRef(false);

  // Keep latest callbacks/findings in refs so Monaco providers never go stale
  const findingsRef = useRef<RichInlineFinding[]>(findings);
  const langRef = useRef<Lang>(lang);
  const onChangeRef = useRef(onChange);
  const onSaveRef = useRef(onSave);
  const onApplyQuickFixRef = useRef(onApplyQuickFix);
  const onCursorChangeRef = useRef(onCursorChange);

  findingsRef.current = findings;
  langRef.current = lang;
  onChangeRef.current = onChange;
  onSaveRef.current = onSave;
  onApplyQuickFixRef.current = onApplyQuickFix;
  onCursorChangeRef.current = onCursorChange;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    ensureVanguardTheme();

    const language = detectMonacoLanguage(filePath);
    const editor = monaco.editor.create(el, {
      value,
      language,
      theme: 'vanguard-obsidian',
      readOnly,
      automaticLayout: true,
      fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
      fontSize: 13,
      lineHeight: 21,
      fontLigatures: true,
      minimap: { enabled: true, scale: 1, showSlider: 'mouseover' },
      scrollBeyondLastLine: false,
      smoothScrolling: true,
      cursorBlinking: 'smooth',
      cursorSmoothCaretAnimation: 'on',
      renderLineHighlight: 'all',
      bracketPairColorization: { enabled: true },
      guides: { indentation: true, bracketPairs: true },
      padding: { top: 10, bottom: 16 },
      tabSize: 4,
      wordWrap: 'off',
      lightbulb: { enabled: monaco.editor.ShowLightbulbIconMode.On },
      quickSuggestions: true,
      suggestOnTriggerCharacters: true,
      folding: true,
      glyphMargin: true,
      fixedOverflowWidgets: true,
    });

    editorRef.current = editor;

    // Ctrl+S / Cmd+S saves file directly to disk
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      onSaveRef.current?.();
    });

    const changeSub = editor.onDidChangeModelContent(() => {
      if (suppressingChangeRef.current) return;
      onChangeRef.current(editor.getValue());
    });

    const cursorSub = editor.onDidChangeCursorPosition((e) => {
      onCursorChangeRef.current?.(e.position.lineNumber, e.position.column);
    });

    // Security Hover Provider — shows Attack Scenario & Fix right on hover
    const hoverProvider = monaco.languages.registerHoverProvider('*', {
      provideHover(model, position) {
        if (model !== editor.getModel()) return null;
        const hits = findingsRef.current.filter((f) => {
          const start = f.line_start || 1;
          const end = f.line_end || start;
          return position.lineNumber >= start && position.lineNumber <= end;
        });
        if (hits.length === 0) return null;

        const isRu = langRef.current === 'ru';
        const contents: monaco.IMarkdownString[] = hits.map((f) => {
          const lines = [
            `**[${f.severity}] ${f.title}**`,
            `\`${f.rule_id}\`${f.owasp ? ` · \`${f.owasp}\`` : ''}${f.cwe ? ` · \`${f.cwe}\`` : ''}`,
            '',
            f.description,
          ];
          if (f.attack_scenario) {
            lines.push(
              '',
              `**${isRu ? 'Сценарий атаки:' : 'Attack scenario:'}** ${f.attack_scenario}`,
            );
          }
          if (f.recommendation) {
            lines.push(
              '',
              `**${isRu ? 'Как исправить:' : 'How to fix:'}** ${f.recommendation}`,
            );
          }
          if (f.suggested_fix) {
            lines.push(
              '',
              `\`\`\`\n${f.suggested_fix}\n\`\`\``,
              `_${isRu ? 'Нажмите Ctrl+. для применения исправления' : 'Press Ctrl+. to apply Quick Fix'}_`,
            );
          }
          return { value: lines.join('\n') };
        });

        return {
          range: new monaco.Range(position.lineNumber, 1, position.lineNumber, model.getLineMaxColumn(position.lineNumber)),
          contents,
        };
      },
    });

    // Real Monaco Quick Fix (Lightbulb / Ctrl+.) for one-click security patching inside the editor
    const codeActionProvider = monaco.languages.registerCodeActionProvider('*', {
      provideCodeActions(model, range) {
        if (model !== editor.getModel()) return { actions: [], dispose: () => {} };
        const isRu = langRef.current === 'ru';
        const actions: monaco.languages.CodeAction[] = [];

        for (const f of findingsRef.current) {
          if (!f.suggested_fix || f.suggested_fix.includes('[REDACTED')) continue;
          const lineNo = f.line_start || 1;
          const endLine = f.line_end || lineNo;
          if (range.startLineNumber < lineNo || range.startLineNumber > endLine) continue;

          const existingLine = model.getLineContent(lineNo);
          const leadingWs = existingLine.slice(0, existingLine.length - existingLine.trimStart().length);
          const replacementBody = f.suggested_fix.replace(/\r?\n$/, '');
          const indentedFix =
            !replacementBody.includes('\n') && !/^[ \t]/.test(replacementBody)
              ? `${leadingWs}${replacementBody.trimStart()}`
              : replacementBody;

          actions.push({
            title: isRu
              ? `Vanguard Fix: ${f.title} (${f.rule_id})`
              : `Vanguard Fix: ${f.title} (${f.rule_id})`,
            kind: 'quickfix',
            isPreferred: true,
            edit: {
              edits: [
                {
                  resource: model.uri,
                  textEdit: {
                    range: new monaco.Range(
                      lineNo,
                      1,
                      lineNo,
                      model.getLineMaxColumn(lineNo),
                    ),
                    text: indentedFix,
                  },
                  versionId: model.getVersionId(),
                },
              ],
            },
          });
        }

        return { actions, dispose: () => {} };
      },
    });

    return () => {
      hoverProvider.dispose();
      codeActionProvider.dispose();
      changeSub.dispose();
      cursorSub.dispose();
      editor.dispose();
      editorRef.current = null;
    };
    // Mount editor once; model content/language updates are handled cleanly below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update language when switching files
  useEffect(() => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    if (!model) return;
    const nextLang = detectMonacoLanguage(filePath);
    if (model.getLanguageId() !== nextLang) {
      monaco.editor.setModelLanguage(model, nextLang);
    }
  }, [filePath]);

  // Update readOnly dynamically
  useEffect(() => {
    editorRef.current?.updateOptions({ readOnly });
  }, [readOnly]);

  // Sync external value updates (tab switch, disk patch, reload) without losing cursor while typing
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    if (editor.getValue() === value) return;
    suppressingChangeRef.current = true;
    const prevPos = editor.getPosition();
    const model = editor.getModel();
    if (model) {
      model.setValue(value);
      if (prevPos) {
        const clampedLine = Math.min(prevPos.lineNumber, model.getLineCount());
        const clampedCol = Math.min(prevPos.column, model.getLineMaxColumn(clampedLine));
        editor.setPosition({ lineNumber: clampedLine, column: clampedCol });
      }
    }
    suppressingChangeRef.current = false;
  }, [value, filePath]);

  // Apply live Vanguard security markers (squiggly underlines + line highlights)
  useEffect(() => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    if (!editor || !model) return;

    const lineCount = model.getLineCount();
    const markers: monaco.editor.IMarkerData[] = findings.map((f) => {
      const startLine = Math.max(1, Math.min(f.line_start || 1, lineCount));
      const endLine = Math.max(startLine, Math.min(f.line_end || startLine, lineCount));
      const maxCol = model.getLineMaxColumn(endLine);
      return {
        severity: toMarkerSeverity(f.severity),
        startLineNumber: startLine,
        startColumn: 1,
        endLineNumber: endLine,
        endColumn: maxCol,
        message: `[${f.severity}] ${f.title} (${f.rule_id})${
          f.attack_scenario ? `\n${f.attack_scenario}` : ''
        }`,
        source: 'Vanguard Security',
        code: f.cwe || f.rule_id,
      };
    });

    monaco.editor.setModelMarkers(model, 'vanguard-security', markers);

    const newDecorations: monaco.editor.IModelDeltaDecoration[] = findings.map((f) => {
      const startLine = Math.max(1, Math.min(f.line_start || 1, lineCount));
      const endLine = Math.max(startLine, Math.min(f.line_end || startLine, lineCount));
      const isCrit = f.severity === 'CRITICAL';
      const isHigh = f.severity === 'HIGH';
      const isMed = f.severity === 'MEDIUM';
      return {
        range: new monaco.Range(startLine, 1, endLine, 1),
        options: {
          isWholeLine: true,
          className: isCrit
            ? 'vg-monaco-line-crit'
            : isHigh
              ? 'vg-monaco-line-high'
              : isMed
                ? 'vg-monaco-line-med'
                : 'vg-monaco-line-low',
          glyphMarginClassName: isCrit
            ? 'vg-monaco-glyph-crit'
            : isHigh
              ? 'vg-monaco-glyph-high'
              : isMed
                ? 'vg-monaco-glyph-med'
                : 'vg-monaco-glyph-low',
          glyphMarginHoverMessage: { value: `**${f.severity}**: ${f.title}` },
        },
      };
    });

    decorationsRef.current = editor.deltaDecorations(decorationsRef.current, newDecorations);
  }, [findings, filePath, value]);

  // Smooth jump to requested line (from Problems panel or Project Search)
  useEffect(() => {
    if (!focusLine || focusLine < 1) return;
    const editor = editorRef.current;
    const model = editor?.getModel();
    if (!editor || !model) return;
    const clamped = Math.min(focusLine, model.getLineCount());
    editor.revealLineInCenter(clamped);
    editor.setPosition({ lineNumber: clamped, column: 1 });
    editor.focus();
  }, [focusLine, focusToken, filePath]);

  return <div ref={containerRef} className="h-full w-full" />;
};
