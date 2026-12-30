# Render comments on the server, with their own sanitising renderer

Comments are markdown written by Students, so they are untrusted. The server renders each body with `renderComment` (`app/lib/comment-markdown.server.ts`) and sends the page a `RenderedComment` that carries both the raw markdown, for the edit box, and the finished HTML. The client never renders a comment itself, because the sanitising renderer and its highlighter are server-only.

## Considered Options

- **Reuse `renderMarkdown`.** Rejected: it lets raw HTML through for instructor-written lessons and sales copy, which would make every comment stored XSS against its readers.
- **Render on the client.** Rejected: it would ship the renderer and highlighter to every browser, and make the client the place that has to get escaping right.

## Consequences

Comment HTML is injected with `dangerouslySetInnerHTML`, so any change to `renderComment` needs security review. A page that shows comments has to load them through the server.
