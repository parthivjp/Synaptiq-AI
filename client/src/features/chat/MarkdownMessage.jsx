import { Children, isValidElement, useState } from "react";
import ReactMarkdown from "react-markdown";
import hljs from "highlight.js/lib/core";
import remarkGfm from "remark-gfm";
import bash from "highlight.js/lib/languages/bash";
import css from "highlight.js/lib/languages/css";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import markdown from "highlight.js/lib/languages/markdown";
import python from "highlight.js/lib/languages/python";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";
import { Check, Copy } from "lucide-react";
import { useToast } from "../../components/ui/ToastProvider.jsx";

hljs.registerLanguage("bash", bash);
hljs.registerLanguage("css", css);
hljs.registerLanguage("javascript", javascript);
hljs.registerLanguage("json", json);
hljs.registerLanguage("markdown", markdown);
hljs.registerLanguage("python", python);
hljs.registerLanguage("sql", sql);
hljs.registerLanguage("typescript", typescript);
hljs.registerLanguage("xml", xml);
hljs.registerLanguage("yaml", yaml);

const languageAliases = { js: "javascript", py: "python", sh: "bash", ts: "typescript", yml: "yaml" };

function getPlainText(node) {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(getPlainText).join("");
  return isValidElement(node) ? getPlainText(node.props.children) : "";
}

function CodeBlock({ children }) {
  const { notify } = useToast();
  const [copied, setCopied] = useState(false);
  const codeElement = Children.toArray(children).find(isValidElement);
  const code = codeElement ? getPlainText(codeElement.props.children) : "";

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      notify("Code copied to clipboard.", "success");
    } catch {
      notify("Could not copy code to the clipboard.", "error");
    }
  }

  return (
    <div className="group relative my-3 overflow-hidden rounded-xl border border-slate-700 bg-slate-950">
      <button
        aria-label={copied ? "Code copied" : "Copy code"}
        className="absolute right-2 top-2 z-10 rounded-md border border-slate-700 bg-slate-900 p-2 text-slate-300 opacity-0 transition hover:text-white group-hover:opacity-100 focus:opacity-100"
        onClick={copyCode}
        type="button"
      >
        {copied ? <Check aria-hidden="true" size={14} /> : <Copy aria-hidden="true" size={14} />}
      </button>
      <pre className="overflow-x-auto p-4 pr-14 text-sm">{children}</pre>
    </div>
  );
}

function HighlightedCode({ children, className, node: _node, ...props }) {
  const source = getPlainText(children);
  const languageClass = className?.match(/language-([\w-]+)/)?.[1];
  if (!languageClass) {
    return (
      <code {...props} className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-cyan-100">
        {children}
      </code>
    );
  }

  const language = languageAliases[languageClass] ?? languageClass;
  if (!hljs.getLanguage(language)) {
    return <code className={className}>{children}</code>;
  }

  const highlighted = hljs.highlight(source, { language }).value;
  return (
    <code
      {...props}
      className={`hljs language-${language} ${className ?? ""}`}
      dangerouslySetInnerHTML={{ __html: highlighted }}
    />
  );
}

export default function MarkdownMessage({ content }) {
  return (
    <div className="markdown-content text-sm leading-7 text-slate-200">
      <ReactMarkdown
        components={{
          a: ({ children, href, node: _node, ...props }) => (
            <a
              {...props}
              className="text-cyan-300 underline underline-offset-2"
              href={href}
              rel="noreferrer"
              target="_blank"
            >
              {children}
            </a>
          ),
          code: HighlightedCode,
          pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
          li: ({ children, node: _node }) => <li className="ml-5 list-disc">{children}</li>,
          ol: ({ children, node: _node }) => <ol className="my-3 list-decimal space-y-1">{children}</ol>,
          p: ({ children, node: _node }) => <p className="my-2 whitespace-pre-wrap">{children}</p>,
          ul: ({ children, node: _node }) => <ul className="my-3 space-y-1">{children}</ul>,
        }}
        remarkPlugins={[remarkGfm]}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
