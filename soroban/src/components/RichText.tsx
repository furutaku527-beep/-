/** 改行で段落、**太字** を扱う簡易テキスト */
export function RichText({ text, className }: { text: string; className?: string }) {
  return (
    <div className={`rich ${className ?? ''}`}>
      {text.split('\n').map((line, i) => (
        <p key={i} className={/^[・①②③④⑤⑥]/.test(line) ? 'li' : ''}>
          {line.split(/(\*\*[^*]+\*\*)/).map((seg, j) =>
            seg.startsWith('**') && seg.endsWith('**') ? <strong key={j}>{seg.slice(2, -2)}</strong> : seg,
          )}
        </p>
      ))}
    </div>
  )
}
