/// <reference types="vite/client" />
interface Window { ukolix?: { notify(n: { id: string; title: string; body: string; go?: string }): void; hideQuick(): void; openMain(go?: string): void; onGo(fn: (go: string) => void): void; onQuick(fn: () => void): void; badge(n: number): void; speechReady(): Promise<boolean>; transcribe(pcm: ArrayBuffer | null): Promise<{ text: string; error?: string }>; onProgress(f: (n: number) => void): () => void; shortcut: string } }
declare module '@fontsource/figtree/*';
