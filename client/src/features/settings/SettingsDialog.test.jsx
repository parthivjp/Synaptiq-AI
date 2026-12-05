import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../../components/ui/ToastProvider.jsx";
import SettingsDialog from "./SettingsDialog.jsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("SettingsDialog", () => {
  it("saves a chatbot name and theme and returns the persisted preferences", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onSaved = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            user: { preferences: { theme: "dark", chatbotName: "Quill" } },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );
    render(
      <ToastProvider>
        <SettingsDialog
          accessToken="access-token"
          onClose={onClose}
          onSaved={onSaved}
          preferences={{ theme: "system", chatbotName: "Synaptiq AI" }}
        />
      </ToastProvider>,
    );

    await user.clear(screen.getByLabelText("Chatbot name"));
    await user.type(screen.getByLabelText("Chatbot name"), "Quill");
    await user.selectOptions(screen.getByLabelText("Theme"), "dark");
    await user.click(screen.getByRole("button", { name: "Save preferences" }));

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalledWith({ theme: "dark", chatbotName: "Quill" });
      expect(onClose).toHaveBeenCalled();
    });
  });
});
