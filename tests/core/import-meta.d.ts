// The part of Vite's `import.meta.glob` the architecture test uses (no Node typings in this project).
interface ImportMeta {
  glob(pattern: string, options: { query: '?raw'; import: 'default'; eager: true }): Record<string, string>;
}
