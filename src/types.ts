export type Kind = 'text' | 'sticky' | 'image' | 'link' | 'group';
export interface N { id: string; kind: Kind; x: number; y: number; w: number; h: number; text: string; blob?: string }
export interface E { id: string; a: string; b: string; label: string }
export interface Doc { nodes: N[]; edges: E[] }
export interface View { x: number; y: number; k: number }
