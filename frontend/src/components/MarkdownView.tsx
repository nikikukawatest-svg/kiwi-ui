import React from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

export function MarkdownView({
  content,
  className = '',
}: {
  content: string
  className?: string
}) {
  if (!content || !content.trim()) {
    return <p className="text-sm italic text-slate-400">（本文なし）</p>
  }
  return (
    <div
      className={`prose prose-sm prose-slate max-w-none prose-headings:font-semibold prose-headings:text-slate-800 prose-pre:bg-slate-900 prose-pre:text-slate-100 prose-code:rounded prose-code:bg-slate-100 prose-code:px-1 prose-code:py-0.5 prose-code:before:content-none prose-code:after:content-none ${className}`}
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
    </div>
  )
}
