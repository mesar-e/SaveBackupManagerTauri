import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { App } from "../App";
import { resetMockState } from "../lib/mockIpc";

describe("M4 dialogs & end-to-end flows", () => {
  beforeEach(() => {
    resetMockState();
    document.documentElement.classList.remove("no-blur");
  });

  it("shows LockWarningDialog on Baldur's Gate 3 and completes backup on Retry", async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Baldur's Gate 3" })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Back Up Now/i }));

    await waitFor(() => {
      expect(screen.getByText(/Game is running or save files are locked/i)).toBeInTheDocument();
      expect(screen.getByText("bg3_dx11.exe")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));

    await waitFor(
      () => {
        expect(screen.getByText(/Backup complete/i)).toBeInTheDocument();
      },
      { timeout: 3000 }
    );
  });

  it("shows duplicate backup ConfirmDialog on Hollow Knight and allows force duplicate", async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("Hollow Knight")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Hollow Knight"));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Hollow Knight" })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Back Up Now/i }));

    await waitFor(() => {
      expect(screen.getByText(/No changes detected/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Create Backup Anyway/i }));

    await waitFor(
      () => {
        expect(screen.getByText(/Backup complete/i)).toBeInTheDocument();
      },
      { timeout: 3000 }
    );
  });

  it("applies live theme, density, and no-blur changes from SettingsDialog", async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByLabelText("Open settings")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByLabelText("Open settings"));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Porcelain Light" })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Porcelain Light" }));
    fireEvent.click(screen.getByRole("button", { name: "Compact" }));
    fireEvent.click(screen.getByRole("switch", { name: "Reduce transparency" }));

    await waitFor(() => {
      expect(document.documentElement.getAttribute("data-theme")).toBe("light");
      expect(document.documentElement.getAttribute("data-density")).toBe("compact");
      expect(document.documentElement.classList.contains("no-blur")).toBe(true);
    });
  });

  it("marks auto-detected game as Customized when editing its save path", async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Baldur's Gate 3" })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /^Edit$/i }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Edit Game" })).toBeInTheDocument();
    });

    const pathInput = screen.getByLabelText("Save path 1");
    fireEvent.change(pathInput, { target: { value: "D:\\CustomSaves\\BG3" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() => {
      expect(screen.getByText("Customized")).toBeInTheDocument();
      expect(screen.getByText("D:\\CustomSaves\\BG3")).toBeInTheDocument();
    });
  });
});
