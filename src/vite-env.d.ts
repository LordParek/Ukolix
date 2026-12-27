/// <reference types="vite/client" />
interface Window { ukolix?: { notify(n: { id: string; title: string; body: string; go?: string }): void; hideQuick(): void; openMain(go?: string): void; onGo(fn: (go: string) => void): void; onQuick(fn: () => void): void; badge(n: number): void; shortcut: string } }
declare module '@fontsource/figtree/*';
