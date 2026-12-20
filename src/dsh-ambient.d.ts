declare module '@deepseek-ai/dsh-tools' {
  export function defineTool<T = any>(def: T): T
}
declare module '@deepseek-ai/dsh-skill' {
  export const BUNDLED_SKILL_RANK: number
}
declare module '@deepseek-ai/schemastery' {
  const z: any
  export default z
}
declare module 'node:fs' {
  export function readFileSync(path: URL, encoding: 'utf8'): string
}
