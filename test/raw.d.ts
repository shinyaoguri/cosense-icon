// Vite / Vitest の `?raw` 読み込み (ファイルの中身を文字列で受け取る)
declare module "*?raw" {
  const content: string;
  export default content;
}
