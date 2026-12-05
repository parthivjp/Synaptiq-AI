import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import App from "./App.jsx";

describe("App", () => {
  it("renders the chatbot landing view", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "A clearer way to think." })).toBeInTheDocument();
  });
});
