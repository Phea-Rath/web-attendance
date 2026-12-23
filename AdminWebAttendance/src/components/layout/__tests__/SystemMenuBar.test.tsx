import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SystemMenuBar } from "../SystemMenuBar";

vi.mock("@/providers/I18nProvider", () => ({ useI18n: () => ({ t: (k: string) => k }) }));

const icon = () => null;
const home = { label: "Home", href: "/dashboard", icon };
const groups = [{ title: "People", items: [{ label: "Employees", href: "/employees", icon }] }];

describe("SystemMenuBar dropdown", () => {
  const showPopover = vi.fn();

  beforeEach(() => {
    showPopover.mockClear();
    // jsdom has no popover support.
    Object.defineProperty(HTMLElement.prototype, "showPopover", {
      configurable: true,
      value: showPopover,
    });
  });

  afterEach(() => {
    cleanup();
    delete (HTMLElement.prototype as Partial<HTMLElement>).showPopover;
  });

  it("opens in the browser's top layer, above the snow", () => {
    render(<SystemMenuBar home={home} groups={groups} pathname="/dashboard" />);
    fireEvent.click(screen.getByRole("button", { name: "People" }));

    const panel = screen.getByText("Employees").closest("[popover]");
    expect(panel).toHaveAttribute("popover", "manual");
    expect(showPopover).toHaveBeenCalledTimes(1);
    expect(showPopover.mock.contexts[0]).toBe(panel);
  });

  it("closes on Escape and on an outside press", () => {
    render(<SystemMenuBar home={home} groups={groups} pathname="/dashboard" />);
    const button = screen.getByRole("button", { name: "People" });

    fireEvent.click(button);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByText("Employees")).toBeNull();

    fireEvent.click(button);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByText("Employees")).toBeNull();
  });
});
