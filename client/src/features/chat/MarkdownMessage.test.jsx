import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../../components/ui/ToastProvider.jsx";
import MarkdownMessage from "./MarkdownMessage.jsx";

describe("MarkdownMessage", () => {
  it("renders a syntax-highlighted code block and copies its plain source", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    const { container } = render(
      <ToastProvider>
        <MarkdownMessage content={'```js\nconsole.log("hello");\n```'} />
      </ToastProvider>,
    );

    expect(container.querySelector("pre")).toHaveTextContent('console.log("hello");');
    fireEvent.click(screen.getByRole("button", { name: "Copy code" }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('console.log("hello");\n');
      expect(screen.getByRole("status")).toHaveTextContent("Code copied to clipboard.");
    });
  });

  it("does not render raw HTML from message content", () => {
    const { container } = render(
      <ToastProvider>
        <MarkdownMessage content={'<img src=x onerror="alert(1)" />'} />
      </ToastProvider>,
    );
    expect(container.querySelector("img")).toBeNull();
  });
});
