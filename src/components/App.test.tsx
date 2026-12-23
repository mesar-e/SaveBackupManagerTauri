import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { App } from "../App";
import { resetMockState } from "../lib/mockIpc";

describe("SaveBackupManager M3 UI shell", () => {
  beforeEach(() => {
    resetMockState();
    document.documentElement.classList.remove("no-blur");
  });

  it("renders MasterDetail layout with sidebar, search filtering, and profile switching", async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Baldur's Gate 3" })).toBeInTheDocument();
    });

    // Zero bottom status bar invariant
    expect(document.querySelector(".statusbar")).toBeNull();

    // Instant search filtering
    const search = screen.getByLabelText("Filter games");
    fireEvent.change(search, { target: { value: "ELDEN" } });
    expect(screen.getByText("ELDEN RING")).toBeInTheDocument();
    expect(screen.queryByText("Hollow Knight")).not.toBeInTheDocument();

    // Select game & switch profile
    fireEvent.click(screen.getByText("ELDEN RING"));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "ELDEN RING" })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("tab", { name: "Modded" }));
    await waitFor(() => {
      expect(screen.getByText(/Seamless Co-op/i)).toBeInTheDocument();
    });
  });

  it("toggles between MasterDetail and CardGrid layouts with drill-in navigation", async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Grid/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Grid/i }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Your Games" })).toBeInTheDocument();
    });
    expect(document.querySelector(".sidebar")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Open Hades II" }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Hades II" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /All Games/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /All Games/i }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Your Games" })).toBeInTheDocument();
    });
  });
});
