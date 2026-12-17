"use client";

import * as React from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import { cn } from "@/lib/utils";

export function RichTextEditor({ value, onChange, placeholder = "Tulis konten...", className }: { value: string; onChange: (html: string) => void; placeholder?: string; className?: string }) {
  const editor = useEditor({ extensions: [StarterKit, Link.configure({ openOnClick: false }), Placeholder.configure({ placeholder })], content: value, immediatelyRender: false, onUpdate: ({ editor: instance }) => onChange(instance.getHTML()) });
  React.useEffect(() => { if (editor && value !== editor.getHTML()) editor.commands.setContent(value, { emitUpdate: false }); }, [editor, value]);
  if (!editor) return <div className={cn("min-h-40 animate-pulse rounded-xl border border-slate-200 bg-slate-50", className)} />;
  const actions = [{ label: "B", run: () => editor.chain().focus().toggleBold().run(), active: editor.isActive("bold") }, { label: "I", run: () => editor.chain().focus().toggleItalic().run(), active: editor.isActive("italic") }, { label: "• List", run: () => editor.chain().focus().toggleBulletList().run(), active: editor.isActive("bulletList") }, { label: "1. List", run: () => editor.chain().focus().toggleOrderedList().run(), active: editor.isActive("orderedList") }, { label: "Quote", run: () => editor.chain().focus().toggleBlockquote().run(), active: editor.isActive("blockquote") }];
  return <div className={cn("overflow-hidden rounded-xl border border-slate-200 bg-white", className)}><div className="flex flex-wrap gap-1 border-b border-slate-200 bg-slate-50 p-2">{actions.map((action) => <button key={action.label} type="button" onClick={action.run} className={cn("rounded-md px-2 py-1 text-sm", action.active ? "bg-emerald-100 text-emerald-700" : "hover:bg-white")}>{action.label}</button>)}</div><EditorContent editor={editor} className="prose prose-slate max-w-none min-h-40 p-4 focus-within:outline-none" /></div>;
}
